/**
 * Ethical HTTP client enforcing:
 *  - Honest SkopsLvBot User-Agent
 *  - Live robots.txt fetching, caching, and rule evaluation per origin
 *  - Polite per-domain minimum delay (>= 500ms default, configurable higher per store)
 *  - Strict NO-bypass policy on 403 / Cloudflare / CAPTCHA / 429
 */

export const BOT_USER_AGENT =
	'SkopsLvBot/0.1 (+https://skops.lv; price-comparison-cv-project)';

export const DEFAULT_MIN_DELAY_MS = 650;
const REQUEST_TIMEOUT_MS = 15000;

interface RobotsRule {
	allow: boolean;
	pattern: string;
}

interface CachedRobots {
	fetchedAt: number;
	rules: RobotsRule[];
	crawlDelayMs: number | null;
	unreachable: boolean;
}

const robotsCache = new Map<string, CachedRobots>();
const lastRequestAt = new Map<string, number>();

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function matchRobotsPattern(pathAndQuery: string, pattern: string): boolean {
	if (!pattern) return false;
	const endAnchored = pattern.endsWith('$');
	const raw = endAnchored ? pattern.slice(0, -1) : pattern;
	const escaped = raw
		.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
		.replace(/\*/g, '.*');
	const regex = new RegExp('^' + escaped + (endAnchored ? '$' : ''));
	return regex.test(pathAndQuery);
}

function parseRobotsTxt(content: string): { rules: RobotsRule[]; crawlDelayMs: number | null } {
	const lines = content.split(/\r?\n/);
	let activeForStar = false;
	let activeForBot = false;
	let sawAnyBotBlock = false;
	const starRules: RobotsRule[] = [];
	const botRules: RobotsRule[] = [];
	let starDelay: number | null = null;
	let botDelay: number | null = null;
	let inRuleGroup = false;

	for (const rawLine of lines) {
		const line = rawLine.replace(/#.*$/, '').trim();
		if (!line) {
			inRuleGroup = false;
			continue;
		}
		const colon = line.indexOf(':');
		if (colon === -1) continue;
		const key = line.slice(0, colon).trim().toLowerCase();
		const value = line.slice(colon + 1).trim();

		if (key === 'user-agent') {
			if (!inRuleGroup) {
				activeForStar = false;
				activeForBot = false;
				inRuleGroup = true;
			}
			const ua = value.toLowerCase();
			if (ua === '*') activeForStar = true;
			if (ua.includes('skopslvbot')) {
				activeForBot = true;
				sawAnyBotBlock = true;
			}
			continue;
		}

		if (key === 'disallow' || key === 'allow') {
			const rule: RobotsRule = { allow: key === 'allow', pattern: value };
			if (activeForBot) botRules.push(rule);
			if (activeForStar) starRules.push(rule);
		} else if (key === 'crawl-delay') {
			const sec = Number.parseFloat(value);
			if (Number.isFinite(sec) && sec > 0) {
				const ms = Math.min(Math.round(sec * 1000), 10000);
				if (activeForBot) botDelay = ms;
				if (activeForStar) starDelay = ms;
			}
		}
	}

	if (sawAnyBotBlock) {
		return { rules: botRules, crawlDelayMs: botDelay ?? starDelay };
	}
	return { rules: starRules, crawlDelayMs: starDelay };
}

async function getRobotsForOrigin(origin: string): Promise<CachedRobots> {
	const cached = robotsCache.get(origin);
	if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
		return cached;
	}

	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), 10000);
	try {
		const res = await fetch(`${origin}/robots.txt`, {
			headers: {
				'User-Agent': BOT_USER_AGENT,
				Accept: 'text/plain,*/*;q=0.5'
			},
			signal: ctrl.signal,
			redirect: 'follow'
		});
		clearTimeout(timer);
		lastRequestAt.set(new URL(origin).hostname, Date.now());

		if (!res.ok) {
			const entry: CachedRobots = {
				fetchedAt: Date.now(),
				rules: [],
				crawlDelayMs: null,
				unreachable: res.status === 403 || res.status === 429
			};
			robotsCache.set(origin, entry);
			return entry;
		}
		const text = await res.text();
		const parsed = parseRobotsTxt(text);
		const entry: CachedRobots = {
			fetchedAt: Date.now(),
			rules: parsed.rules,
			crawlDelayMs: parsed.crawlDelayMs,
			unreachable: false
		};
		robotsCache.set(origin, entry);
		return entry;
	} catch {
		clearTimeout(timer);
		const entry: CachedRobots = {
			fetchedAt: Date.now(),
			rules: [],
			crawlDelayMs: null,
			unreachable: false
		};
		robotsCache.set(origin, entry);
		return entry;
	}
}

/**
 * Checks robots.txt for the given URL. Returns false when explicitly disallowed
 * or when robots.txt itself blocks us with 403/429.
 */
export async function canFetch(url: string): Promise<boolean> {
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return false;
	}
	const robots = await getRobotsForOrigin(parsed.origin);
	if (robots.unreachable) return false;

	const pathAndQuery = parsed.pathname + parsed.search;
	// Standard robots.txt longest-match precedence (Allow wins ties)
	let bestMatch: { allow: boolean; len: number } | null = null;
	for (const rule of robots.rules) {
		if (!rule.pattern) continue;
		if (matchRobotsPattern(pathAndQuery, rule.pattern)) {
			const len = rule.pattern.length;
			if (!bestMatch || len > bestMatch.len || (len === bestMatch.len && rule.allow)) {
				bestMatch = { allow: rule.allow, len };
			}
		}
	}
	return bestMatch ? bestMatch.allow : true;
}

export interface PoliteFetchResult {
	ok: boolean;
	status: number;
	url: string;
	text: string;
	blockedReason?: string;
}

/**
 * Performs a robots-checked, rate-limited GET request with honest User-Agent.
 * Never retries past 403/Cloudflare/CAPTCHA — immediately surfaces blockedReason.
 */
export async function politeFetch(
	url: string,
	options?: { minDelayMs?: number; retries?: number }
): Promise<PoliteFetchResult> {
	const allowed = await canFetch(url);
	if (!allowed) {
		return {
			ok: false,
			status: 0,
			url,
			text: '',
			blockedReason: 'Disallowed by robots.txt'
		};
	}

	const parsed = new URL(url);
	const host = parsed.hostname;
	const cachedRobots = robotsCache.get(parsed.origin);
	const minDelayMs = Math.max(
		DEFAULT_MIN_DELAY_MS,
		options?.minDelayMs ?? 0,
		cachedRobots?.crawlDelayMs ?? 0
	);
	const retries = options?.retries ?? 1;

	for (let attempt = 0; attempt <= retries; attempt++) {
		const last = lastRequestAt.get(host) ?? 0;
		const waitMs = last + minDelayMs - Date.now();
		if (waitMs > 0) {
			await sleep(waitMs);
		}
		lastRequestAt.set(host, Date.now());

		const ctrl = new AbortController();
		const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
		try {
			const res = await fetch(url, {
				headers: {
					'User-Agent': BOT_USER_AGENT,
					'Accept-Language': 'lv,en;q=0.8,ru;q=0.5',
					Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
				},
				signal: ctrl.signal,
				redirect: 'follow'
			});
			clearTimeout(timer);

			const cfMitigated = res.headers.get('cf-mitigated');
			const text = await res.text();

			// Respect bot-blocks immediately without retrying or bypassing
			if (res.status === 403 || cfMitigated === 'challenge') {
				return {
					ok: false,
					status: res.status,
					url: res.url,
					text: '',
					blockedReason: cfMitigated
						? `Cloudflare challenge (${res.status})`
						: `HTTP ${res.status} Forbidden`
				};
			}
			if (res.status === 429) {
				return {
					ok: false,
					status: 429,
					url: res.url,
					text: '',
					blockedReason: 'HTTP 429 Rate Limited'
				};
			}
			if (res.status >= 500 && attempt < retries) {
				await sleep(1500 * (attempt + 1));
				continue;
			}
			return {
				ok: res.ok,
				status: res.status,
				url: res.url,
				text,
				blockedReason: res.ok ? undefined : `HTTP ${res.status}`
			};
		} catch (err) {
			clearTimeout(timer);
			if (attempt < retries) {
				await sleep(1200 * (attempt + 1));
				continue;
			}
			return {
				ok: false,
				status: 0,
				url,
				text: '',
				blockedReason: err instanceof Error ? err.message : String(err)
			};
		}
	}

	return { ok: false, status: 0, url, text: '', blockedReason: 'Exhausted retries' };
}
