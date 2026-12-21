/**
 * Category-agnostic text normalization, alpha/digit splitting, canonical model
 * formatting, synonym expansion, model-family derivation, and natural sorting.
 *
 * Pure module — zero database or framework dependencies.
 */

const DIACRITIC_MAP: Record<string, string> = {
	ā: 'a',
	č: 'c',
	ē: 'e',
	ģ: 'g',
	ī: 'i',
	ķ: 'k',
	ļ: 'l',
	ņ: 'n',
	š: 's',
	ū: 'u',
	ž: 'z',
	ą: 'a',
	ę: 'e',
	ė: 'e',
	į: 'i',
	ų: 'u',
	ä: 'a',
	ö: 'o',
	õ: 'o',
	ü: 'u',
	ß: 'ss',
	ø: 'o',
	å: 'a',
	æ: 'ae',
	œ: 'oe',
	ł: 'l',
	ń: 'n',
	ś: 's',
	ź: 'z',
	ż: 'z',
	ć: 'c',
	ё: 'е'
};

const SYNONYM_GROUPS: readonly string[][] = [
	['4k', 'uhd', '2160p', '3840x2160'],
	['qhd', 'wqhd', '1440p', '2560x1440'],
	['fhd', 'fullhd', '1080p', '1920x1080'],
	// Multi-locale category & hardware synonyms (LV / EN / LT / ET / RU)
	['videokarte', 'videokartes', 'grafikas karte', 'gpu', 'graphics card', 'vaizdo plokste', 'videokaart', 'видеокарта', 'видеокарты'],
	['monitors', 'monitori', 'displejs', 'monitor', 'monitorius', 'monitorid', 'монитор', 'мониторы'],
	['procesors', 'procesori', 'cpu', 'processor', 'procesorius', 'protsessor', 'процессор', 'процессоры'],
	['atmina', 'ram', 'memory', 'operativa atmina', 'operatyvioji atmintis', 'malu', 'память', 'озу'],
	['ssd', 'cietais disks', 'solid state', 'kaupiklis', 'pooljuhtketas', 'накопитель'],
	['matesplate', 'matesplates', 'pamatplate', 'pamatplates', 'motherboard', 'mainboard', 'emaplaat', 'pagrindine plokste', 'материнская плата', 'материнка']
];

const SYNONYM_LOOKUP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
	const folded = group.map((g) => foldDiacritics(g));
	for (const term of folded) {
		SYNONYM_LOOKUP.set(term, folded);
	}
}

const NATURAL_COLLATOR = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export interface NormalizedSearchText {
	/** Normalized spaced tokens (alpha↔digit split + folded diacritics). */
	spaced: string;
	/** Compact joined tokens (e.g. `rtx3060`, `2tb`, `m2`, `7800x3d`, `snv3s2000g`). */
	compact: string;
	/** Individual normalized search tokens. */
	tokens: string[];
	/** Expanded synonym terms triggered by this text (single-word folded terms). */
	expandedTerms: string[];
}

export interface NormalizedAttrValue {
	/** Canonical grouping / matching key (lowercase, punctuation/whitespace collapsed). */
	valueNorm: string;
	/** Clean human-readable display string (canonical spacing & casing). */
	displayValue: string;
}

/**
 * Normalizes Unicode (NFKC), lowercases, and folds Baltic/European diacritics.
 */
export function foldDiacritics(str: string): string {
	if (!str) return '';
	const normalized = str.normalize('NFKC').toLowerCase();
	let out = '';
	for (const ch of normalized) {
		out += DIACRITIC_MAP[ch] ?? ch;
	}
	return out.normalize('NFD').replace(/\p{Diacritic}+/gu, '').normalize('NFC');
}

/**
 * Splits boundaries between letters and digits (`RTX3060Ti` -> `RTX 3060 Ti`,
 * `2TB` -> `2 TB`, `144Hz` -> `144 Hz`, `7800X3D` -> `7800 X 3 D`, `DDR5` -> `DDR 5`).
 */
export function splitAlphaDigit(str: string): string {
	if (!str) return '';
	return str
		.replace(/(\p{L})(\p{N})/gu, '$1 $2')
		.replace(/(\p{N})(\p{L})/gu, '$1 $2')
		.replace(/\s+/g, ' ')
		.trim();
}

function normalizeGenericUnits(folded: string): string {
	return folded
		.replace(/(\d),(\d)/g, '$1.$2')
		.replace(/[″”]/g, ' in ')
		.replace(/(\d)"/g, '$1 in ')
		.replace(/\b(col\.|coll\.|colla|collas|inch|inches|collu|дюйм\p{L}*)\b/gu, ' in ')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Produces both spaced and compact representations for dual FTS5 indexing and
 * query parity (`RTX 3060` === `RTX3060`, `M.2` === `M2`, `2TB` === `2 TB`,
 * `DDR5` === `DDR 5`, `144Hz` === `144 Hz`, `7800X3D` === `7800 X3D`).
 */
export function normalizeSearchText(raw: string): NormalizedSearchText {
	if (!raw) {
		return { spaced: '', compact: '', tokens: [], expandedTerms: [] };
	}

	const base = normalizeGenericUnits(foldDiacritics(raw));
	// Raw chunks preserve separator-joined codes like `M.2`, `PCIe 4.0`, `SNV3S/2000G`
	const rawChunks = base
		.replace(/[()[\]{},;:|!?"'`~@#$%^&*+=<>]/g, ' ')
		.split(/\s+/)
		.filter(Boolean);

	const spacedSet = new Set<string>();
	const compactSet = new Set<string>();
	const spacedSequence: string[] = [];

	for (const chunk of rawChunks) {
		// Compact form of separator-joined chunk (e.g. `m.2` -> `m2`, `snv3s/2000g` -> `snv3s2000g`)
		const stripped = chunk.replace(/[/._\-\\]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
		if (stripped) {
			compactSet.add(stripped);
		}

		// Sub-parts split on separators (slash/dash/dot/underscore)
		const subParts = chunk.split(/[/._\-\\]+/).filter((p) => /[\p{L}\p{N}]/u.test(p));
		for (const part of subParts) {
			const cleanPart = part.replace(/[^\p{L}\p{N}]/gu, '');
			if (!cleanPart) continue;
			compactSet.add(cleanPart);
			const split = splitAlphaDigit(cleanPart);
			for (const tok of split.split(/\s+/).filter(Boolean)) {
				spacedSet.add(tok);
				spacedSequence.push(tok);
			}
		}
	}

	// Build adjacent bigram/trigram compact forms so `"RTX 3060"`, `"2 TB"`,
	// `"DDR 5"`, `"144 Hz"`, `"7800 X3D"`, `"M 2"`, `"PCIe 4.0"` all index compactly.
	for (let i = 0; i < spacedSequence.length - 1; i++) {
		const a = spacedSequence[i];
		const b = spacedSequence[i + 1];
		const pair = a + b;
		if (pair.length >= 2 && pair.length <= 24) {
			compactSet.add(pair);
		}
		// Keep short suffix combos like `7800x3d` (4 tokens: `7800` + `x` + `3` + `d`)
		if (i < spacedSequence.length - 2) {
			const c = spacedSequence[i + 2];
			const tri = a + b + c;
			if (tri.length <= 20 && (b.length <= 2 || c.length <= 2)) {
				compactSet.add(tri);
			}
			if (i < spacedSequence.length - 3) {
				const d = spacedSequence[i + 3];
				if (b.length <= 2 && c.length <= 2 && d.length <= 2) {
					compactSet.add(a + b + c + d);
					compactSet.add(b + c + d);
				}
			}
		}
	}

	// Expand synonyms matched by single tokens, bigrams, or full normalized string
	const expandedSet = new Set<string>();
	const probeCandidates = new Set<string>([base, ...spacedSet, ...compactSet]);
	for (let i = 0; i < rawChunks.length - 1; i++) {
		probeCandidates.add(`${rawChunks[i]} ${rawChunks[i + 1]}`);
	}

	for (const cand of probeCandidates) {
		const group = SYNONYM_LOOKUP.get(cand);
		if (!group) continue;
		for (const syn of group) {
			expandedSet.add(syn);
			for (const st of syn.split(/\s+/)) {
				if (st.length >= 2) expandedSet.add(st);
			}
		}
	}

	const tokens = Array.from(spacedSet);
	return {
		spaced: Array.from(spacedSet).join(' '),
		compact: Array.from(compactSet).join(' '),
		tokens,
		expandedTerms: Array.from(expandedSet)
	};
}

/**
 * Formats a model code consistently (e.g. `RTX3060` -> `RTX 3060`,
 * `RTX5060Ti` -> `RTX 5060 Ti`, `RX9070XT` -> `RX 9070 XT`, `GT1030` -> `GT 1030`).
 */
export function canonicalizeModelCode(raw: string): string {
	if (!raw) return '';
	let s = raw.normalize('NFKC').trim().replace(/\s+/g, ' ');

	// Specific panel/form-factor canonicalizations
	const lower = s.toLowerCase().replace(/[\s\-_]/g, '');
	if (lower === 'woled') return 'WOLED';
	if (lower === 'qdoled') return 'QD-OLED';
	if (lower === 'matx' || lower === 'microatx' || lower === 'uatx') return 'Micro-ATX';
	if (lower === 'mitx' || lower === 'miniitx') return 'Mini-ITX';
	if (lower === 'eatx' || lower === 'extendedatx') return 'E-ATX';
	if (lower === 'atx') return 'ATX';

	// Normalize common GPU prefixes with consistent spacing & casing
	s = s
		.replace(/\b(geforce|nvidia|amd|radeon|intel)\s+(?=(rtx|gtx|gt|rx|arc)\b)/gi, '')
		.replace(/\b(rtx|gtx|gt|rx)[\s\-]*(\d{3,4})[\s\-]*(ti|xt|xtx|super|gre|lp|oc)?\b/gi, (_, pfx, num, sfx) => {
			const P = String(pfx).toUpperCase();
			if (!sfx) return `${P} ${num}`;
			const sl = String(sfx).toLowerCase();
			const S =
				sl === 'ti'
					? 'Ti'
					: sl === 'super'
						? 'SUPER'
						: sl === 'xt' || sl === 'xtx' || sl === 'gre'
							? sl.toUpperCase()
							: sl.toUpperCase();
			return `${P} ${num} ${S}`;
		})
		.replace(/\brtx[\s\-]*pro[\s\-]*(\d{3,4})\b/gi, 'RTX PRO $1')
		.replace(/\bradeon[\s\-]*pro[\s\-]*([a-z]?\d{3,4})\b/gi, (_, m) => `Radeon PRO ${String(m).toUpperCase()}`)
		.replace(/\barc[\s\-]*([ab]\d{3})\b/gi, (_, m) => `Arc ${String(m).toUpperCase()}`)
		.replace(/\s+/g, ' ')
		.trim();

	// Fix trailing `Ti`/`SUPER`/`XT` attached to digits (e.g. `RTX 5060Ti` -> `RTX 5060 Ti`)
	s = s.replace(/(\d)(Ti|SUPER|XT|XTX|GRE)\b/g, '$1 $2');

	return s;
}

/**
 * Normalizes an attribute value into a canonical dedupe key (`valueNorm`)
 * and clean human-readable label (`displayValue`).
 */
export function normalizeAttrValue(
	attrKey: string,
	dataType: string,
	rawVal: string | number | boolean | null | undefined
): NormalizedAttrValue | null {
	if (rawVal === null || rawVal === undefined) return null;

	if (dataType === 'boolean' || typeof rawVal === 'boolean') {
		const b =
			typeof rawVal === 'boolean'
				? rawVal
				: String(rawVal).toLowerCase() === 'true' || String(rawVal) === '1';
		return {
			valueNorm: b ? 'true' : 'false',
			displayValue: b ? 'true' : 'false'
		};
	}

	if (dataType === 'number' || typeof rawVal === 'number') {
		const num =
			typeof rawVal === 'number'
				? rawVal
				: Number(String(rawVal).replace(',', '.').trim());
		if (!Number.isFinite(num)) {
			const fallback = String(rawVal).trim();
			if (!fallback) return null;
			return {
				valueNorm: foldDiacritics(fallback).replace(/[\s\-_]+/g, ''),
				displayValue: fallback
			};
		}
		const cleanNum = Number.isInteger(num) ? String(num) : String(Math.round(num * 100) / 100);
		return {
			valueNorm: cleanNum,
			displayValue: cleanNum
		};
	}

	const trimmed = String(rawVal).normalize('NFKC').trim().replace(/\s+/g, ' ');
	if (!trimmed) return null;

	let display = trimmed;
	const keyLower = attrKey.toLowerCase();

	if (
		keyLower === 'gpu_chipset' ||
		keyLower === 'panel_type' ||
		keyLower === 'form_factor' ||
		keyLower === 'chipset' ||
		keyLower === 'socket' ||
		keyLower === 'ram_type' ||
		keyLower === 'memory_type'
	) {
		display = canonicalizeModelCode(trimmed);
	}

	if (keyLower === 'panel_type') {
		const p = foldDiacritics(display).replace(/[\s\-_]/g, '');
		if (p === 'woled') display = 'WOLED';
		else if (p === 'qdoled') display = 'QD-OLED';
		else if (p === 'fastips') display = 'Fast IPS';
		else if (p === 'nanoips') display = 'Nano IPS';
		else if (p === 'rapidips') display = 'Rapid IPS';
		else if (p === 'ips' || p === 'va' || p === 'tn' || p === 'oled') display = p.toUpperCase();
	}

	if (keyLower === 'resolution') {
		display = trimmed.replace(/\s*[×xX*]\s*/g, 'x').toLowerCase();
	}

	if (keyLower === 'ram_type' || keyLower === 'memory_type') {
		display = trimmed.toUpperCase().replace(/\s+/g, '');
	}

	if (keyLower === 'socket') {
		display = trimmed.toUpperCase().replace(/^LGA\s+/i, 'LGA');
	}

	const valueNorm = foldDiacritics(display).replace(/[\s\-_/]+/g, '');
	if (!valueNorm) return null;

	return { valueNorm, displayValue: display };
}

/**
 * Automatically derives a parent product/model family from a normalized
 * attribute value (zero hardcoded model lists).
 *
 * Examples:
 * - `RTX 5060 Ti` -> `RTX 50`
 * - `RTX 3060` -> `RTX 30`
 * - `RX 9070 XT` -> `RX 90`
 * - `GTX 1650` -> `GTX 16`
 * - `GT 1030` -> `GT 10`
 * - `Arc B580` -> `Arc B`
 * - `Radeon PRO W7800` -> `Radeon PRO`
 * - `RTX PRO 6000` -> `RTX PRO`
 * - `Ryzen 7 7800X3D` -> `Ryzen 7`
 * - `Core i5-14400F` -> `Core i5`
 * - `B650M` -> `B650`
 * - `X870E` -> `X870`
 */
export function deriveModelFamily(valueText: string): string | null {
	if (!valueText) return null;
	const s = canonicalizeModelCode(valueText).trim();
	if (!s) return null;

	// Workstation GPU lines
	if (/^RTX\s+PRO\b/i.test(s)) return 'RTX PRO';
	if (/^Radeon\s+PRO\b/i.test(s)) return 'Radeon PRO';
	if (/^Instinct\b/i.test(s)) return 'Instinct';

	// Consumer GPUs: `RTX 5060 Ti` -> `RTX 50`, `RX 9070 XT` -> `RX 90`, `RX 580` -> `RX 500`
	const gpu4 = s.match(/^(RTX|GTX|GT)\s+(\d{2})\d{2}\b/i);
	if (gpu4) return `${gpu4[1].toUpperCase()} ${gpu4[2]}`;

	const rx4 = s.match(/^(RX)\s+(\d{2})\d{2}\b/i);
	if (rx4) return `RX ${rx4[2]}`;

	const rx3 = s.match(/^(RX)\s+(\d)\d{2}\b/i);
	if (rx3) return `RX ${rx3[2]}00`;

	const arc = s.match(/^Arc\s+([AB])\d{3}\b/i);
	if (arc) return `Arc ${arc[1].toUpperCase()}`;

	// CPUs
	const ryzen = s.match(/^(Ryzen\s+[3579])\b/i);
	if (ryzen) return `Ryzen ${ryzen[1].slice(-1)}`;

	const coreUltra = s.match(/^(Core\s+Ultra\s+[3579])\b/i);
	if (coreUltra) return `Core Ultra ${coreUltra[1].slice(-1)}`;

	const coreI = s.match(/^Core\s+(i[3579])\b/i);
	if (coreI) return `Core ${coreI[1].toLowerCase()}`;

	if (/^Xeon\b/i.test(s)) return 'Xeon';

	// Motherboard chipsets: `B650M` / `B650E` -> `B650`, `X870E` -> `X870`
	const mb = s.match(/^([ABXZH]\d{3})[A-Z]?$/i);
	if (mb) return mb[1].toUpperCase();

	// Generic pattern fallback: `<ALPHA> <2-digit prefix>` for 4-digit model codes
	const generic = s.match(/^([A-Za-z]+)\s+(\d{2})\d{2}\b/);
	if (generic) return `${generic[1]} ${generic[2]}`;

	return null;
}

/**
 * Numeric-aware natural sort comparator (`RTX 3060` before `RTX 3060 Ti` before `RTX 5060`).
 */
export function naturalCompare(a: string, b: string): number {
	return NATURAL_COLLATOR.compare(a, b);
}

/**
 * Bounded Damerau-Levenshtein distance for lightweight typo fallback when
 * FTS5 trigram tokenization is unavailable or returns few matches.
 */
export function damerauLevenshtein(a: string, b: string, maxDistance = 2): number {
	const la = a.length;
	const lb = b.length;
	if (Math.abs(la - lb) > maxDistance) return maxDistance + 1;
	if (a === b) return 0;

	const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
	for (let i = 0; i <= la; i++) dp[i][0] = i;
	for (let j = 0; j <= lb; j++) dp[0][j] = j;

	for (let i = 1; i <= la; i++) {
		let rowMin = maxDistance + 1;
		for (let j = 1; j <= lb; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
			if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
				val = Math.min(val, dp[i - 2][j - 2] + 1);
			}
			dp[i][j] = val;
			if (val < rowMin) rowMin = val;
		}
		if (rowMin > maxDistance) return maxDistance + 1;
	}
	return dp[la][lb];
}

// Ordered longest-first so multi-word phrases strip cleanly before single words.
const GENERIC_CATEGORY_NOUNS: readonly string[] = [
	// Latvian
	'atmiņas modulis',
	'atminas modulis',
	'operatīvā atmiņa',
	'operatīva atmiņa',
	'operativa atmina',
	'grafiskā karte',
	'grafiska karte',
	'grafikas karte',
	'datora monitors',
	'spēļu monitors',
	'spelu monitors',
	'cietais disks',
	'ssd disks',
	'lcd monitors',
	'led monitors',
	'videokarte',
	'mātesplate',
	'matesplate',
	'pamatplate',
	'procesors',
	'monitors',
	// English
	'solid state drive',
	'computer monitor',
	'gaming monitor',
	'desktop memory',
	'graphics card',
	'memory module',
	'internal ssd',
	'lcd monitor',
	'led monitor',
	'motherboard',
	'video card',
	'ram module',
	'mainboard',
	'processor',
	'monitor',
	// Russian
	'твердотельный накопитель',
	'оперативная память',
	'материнская плата',
	'модуль памяти',
	'видеокарта',
	'процессор',
	'монитор',
	// Lithuanian
	'operatyvioji atmintis',
	'pagrindinė plokštė',
	'pagrindine plokste',
	'atminties modulis',
	'kietasis diskas',
	'vaizdo plokštė',
	'vaizdo plokste',
	'procesorius',
	'monitorius',
	// Estonian
	'graafikakaart',
	'operatiivmälu',
	'operatiivmalu',
	'mälumoodul',
	'malumoodul',
	'videokaart',
	'kõvaketas',
	'kovaketas',
	'protsessor',
	'emaplaat'
];

function escapeRegexLiteral(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const CATEGORY_NOUN_PATTERNS: readonly RegExp[] = GENERIC_CATEGORY_NOUNS.map(
	(phrase) =>
		new RegExp(
			`(?:^|[\\s,;:/\\-|]+)${escapeRegexLiteral(phrase)}(?=$|[\\s,;:/\\-|]+)`,
			'giu'
		)
);

/**
 * Strips redundant language-specific generic category nouns across LV/EN/RU/LT/ET
 * so canonical product titles stay clean and language-neutral (e.g.
 * `"Videokarte GIGABYTE RTX 4070"` -> `"GIGABYTE RTX 4070"`).
 * Preserves the original trimmed string if stripping would leave < 4 chars.
 */
export function stripCategoryNouns(title: string): string {
	const original = (title ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
	if (!original) return '';

	let cleaned = original;
	for (const re of CATEGORY_NOUN_PATTERNS) {
		cleaned = cleaned.replace(re, ' ');
	}

	// Clean dangling punctuation & collapsed whitespace
	cleaned = cleaned
		.replace(/\s+/g, ' ')
		.replace(/^[\s\-/,:;|–—•]+/, '')
		.replace(/[\s\-/,:;|–—•]+$/, '')
		.replace(/\s+([,;:)])/g, '$1')
		.replace(/(\()\s+/g, '$1')
		.replace(/\(\s*\)/g, '')
		.replace(/\s*[-–—|/]\s*[-–—|/]+\s*/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	return cleaned.length >= 4 ? cleaned : original;
}
