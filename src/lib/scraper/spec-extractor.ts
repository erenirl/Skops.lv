import { canonicalizeModelCode, normalizeAttrValue, stripCategoryNouns } from '../search/normalize';
import type {
	CategorySlug,
	NormalizedAttributeValue,
	NormalizedSpec,
	OfferInput
} from './types';
import { cleanMpnDisplay, cleanText, normalizeMpn } from './utils';

const KNOWN_BRANDS: Array<{ canonical: string; patterns: RegExp[] }> = [
	{ canonical: 'Samsung', patterns: [/\bsamsung\b/i] },
	{ canonical: 'LG', patterns: [/\blg\s+electronics\b/i, /\blg\b/i] },
	{ canonical: 'Dell', patterns: [/\bdell\b/i] },
	{ canonical: 'Alienware', patterns: [/\balienware\b/i] },
	{ canonical: 'ASUS', patterns: [/\basus\b/i, /\brog\b/i, /\btuf\s+gaming\b/i] },
	{ canonical: 'MSI', patterns: [/\bmsi\b/i] },
	{ canonical: 'Gigabyte', patterns: [/\bgigabyte\b/i, /\baorus\b/i] },
	{ canonical: 'ASRock', patterns: [/\basrock\b/i] },
	{ canonical: 'AOC', patterns: [/\baoc\b/i] },
	{ canonical: 'Philips', patterns: [/\bphilips\b/i] },
	{ canonical: 'BenQ', patterns: [/\bbenq\b/i, /\bzowie\b/i] },
	{ canonical: 'Acer', patterns: [/\bacer\b/i, /\bpredator\b/i, /\bnitro\b/i] },
	{ canonical: 'ViewSonic', patterns: [/\bviewsonic\b/i] },
	{ canonical: 'Iiyama', patterns: [/\biiyama\b/i] },
	{ canonical: 'Lenovo', patterns: [/\blenovo\b/i, /\blegion\b/i, /\bthinkvision\b/i] },
	{ canonical: 'HP', patterns: [/\bhp\b/i, /\bomen\b/i] },
	{ canonical: 'Xiaomi', patterns: [/\bxiaomi\b/i] },
	{ canonical: 'Huawei', patterns: [/\bhuawei\b/i] },
	{ canonical: 'Apple', patterns: [/\bapple\b/i] },
	{ canonical: 'KOORUI', patterns: [/\bkoorui\b/i] },
	{ canonical: 'Sony', patterns: [/\bsony\b/i] },
	{ canonical: 'Corsair', patterns: [/\bcorsair\b/i] },
	{ canonical: 'Kingston', patterns: [/\bkingston\b/i, /\bfury\b/i] },
	{ canonical: 'Crucial', patterns: [/\bcrucial\b/i] },
	{ canonical: 'G.Skill', patterns: [/\bg\.?\s*skill\b/i] },
	{ canonical: 'ADATA', patterns: [/\badata\b/i, /\bxpg\b/i] },
	{ canonical: 'Patriot', patterns: [/\bpatriot\b/i] },
	{ canonical: 'TeamGroup', patterns: [/\bteam\s*group\b/i, /\bt-force\b/i] },
	{ canonical: 'Lexar', patterns: [/\blexar\b/i] },
	{ canonical: 'Western Digital', patterns: [/\bwestern\s+digital\b/i, /\bwd\b/i, /\bsandisk\b/i] },
	{ canonical: 'Seagate', patterns: [/\bseagate\b/i] },
	{ canonical: 'Kioxia', patterns: [/\bkioxia\b/i] },
	{ canonical: 'Transcend', patterns: [/\btranscend\b/i] },
	{ canonical: 'Silicon Power', patterns: [/\bsilicon\s+power\b/i] },
	{ canonical: 'Goodram', patterns: [/\bgoodram\b/i] },
	{ canonical: 'Intel', patterns: [/\bintel\b/i] },
	{ canonical: 'AMD', patterns: [/\bamd\b/i, /\bryzen\b/i, /\bradeon\b/i] },
	{ canonical: 'Sapphire', patterns: [/\bsapphire\b/i] },
	{ canonical: 'PowerColor', patterns: [/\bpowercolor\b/i] },
	{ canonical: 'XFX', patterns: [/\bxfx\b/i] },
	{ canonical: 'ZOTAC', patterns: [/\bzotac\b/i] },
	{ canonical: 'Palit', patterns: [/\bpalit\b/i] },
	{ canonical: 'Gainward', patterns: [/\bgainward\b/i] },
	{ canonical: 'Inno3D', patterns: [/\binno3d\b/i] },
	{ canonical: 'PNY', patterns: [/\bpny\b/i] },
	{ canonical: 'AFOX', patterns: [/\bafox\b/i] },
	{ canonical: 'Biostar', patterns: [/\bbiostar\b/i] },
	{ canonical: 'Supermicro', patterns: [/\bsupermicro\b/i] },
	{ canonical: 'Synology', patterns: [/\bsynology\b/i] },
	{ canonical: 'Dahua', patterns: [/\bdahua\b/i] },
	{ canonical: 'Hikvision', patterns: [/\bhikvision\b/i, /\bhiksemi\b/i] },
	{ canonical: 'EIZO', patterns: [/\beizo\b/i] },
	{ canonical: 'KTC', patterns: [/\bktc\b/i] },
	{ canonical: 'Titan Army', patterns: [/\btitan\s+army\b/i] },
	{ canonical: 'Arzopa', patterns: [/\barzopa\b/i] },
	{ canonical: 'Apacer', patterns: [/\bapacer\b/i] },
	{ canonical: 'Integral', patterns: [/\bintegral\b/i] },
	{ canonical: 'Intenso', patterns: [/\bintenso\b/i] },
	{ canonical: 'Verbatim', patterns: [/\bverbatims?\b/i] },
	{ canonical: 'Mushkin', patterns: [/\bmushkin\b/i] },
	{ canonical: 'Micron', patterns: [/\bmicron\b/i] },
	{ canonical: 'SK Hynix', patterns: [/\bsk\s*hynix\b/i] },
	{ canonical: 'GeIL', patterns: [/\bgeil\b/i] },
	{ canonical: 'Acer', patterns: [/\bacer\b/i] }
];

function isGarbageBrandToken(token: string): boolean {
	const t = token.trim();
	if (t.length < 2 || t.length > 26) return true;
	if (/^[-_./]/.test(t)) return true;
	// Pure digits, capacities, frequencies, or part-number-like codes
	if (/^\d+(?:[.,]\d+)?\s*(?:gb|tb|mb|kb|hz|mhz|ghz|mm|cm|in|w|v|bit)?$/i.test(t)) return true;
	if (/^\d+[a-z0-9\-/]*$/i.test(t) && !/^(3m|4gamer)$/i.test(t)) return true;
	if (/^(ddr[345]|ssd|hdd|ram|cpu|gpu|pcie|nvme|sata|m\.2|atx|matx|bulk|oem|box|tray|new|black|white|silver|gray|grey|vaikimisi|default|none|unknown|generic)$/i.test(t)) {
		return true;
	}
	return false;
}

export function normalizeBrand(hint: string | null | undefined, title: string): string {
	const candidates = [hint, title].filter(Boolean) as string[];
	for (const candidate of candidates) {
		for (const entry of KNOWN_BRANDS) {
			if (entry.patterns.some((p) => p.test(candidate))) {
				return entry.canonical;
			}
		}
	}
	if (hint) {
		const cleaned = cleanText(hint).replace(/\s+Technology$/i, '');
		if (!isGarbageBrandToken(cleaned)) {
			return cleaned;
		}
	}
	for (const rawWord of cleanText(title).split(/\s+/).slice(0, 4)) {
		const cleaned = rawWord.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.\-+]+$/g, '');
		if (!isGarbageBrandToken(cleaned) && /[A-Za-z]{2,}/.test(cleaned)) {
			return cleaned;
		}
	}
	return 'Generic';
}

const MPN_PATTERNS: RegExp[] = [
	// AMD CPU OPN: 100-100000910WOF / 100-000000910
	/\b(100-[0-9]{9}[A-Z]{0,3})\b/i,
	// Intel CPU BX/CM codes: BX8071514700K
	/\b((?:BX|CM)[0-9]{5}[0-9A-Z]{3,8})\b/i,
	// Samsung SSD / Monitor: MZ-V9P2T0BW, LS27DG500EUXEN
	/\b(MZ-[A-Z0-9]{5,12})\b/i,
	/\b(LS\d{2}[A-Z0-9]{4,12})\b/i,
	// Gigabyte GPU: GV-N507TGAMING OC-16GD, GV-R9070...
	/\b(GV-[A-Z0-9]{4,16}(?:-[A-Z0-9]{2,8})?)\b/i,
	// Dell/Alienware: 210-BWFN
	/\b(210-[A-Z0-9]{4,6})\b/i,
	// Kingston SSD/RAM: SNV3S/1000G, SA400S37/960G, KF560C30BBEK2-32
	/\b(SNV\d[A-Z0-9]*\/[0-9]{3,5}G)\b/i,
	/\b(SA\d{3}[A-Z0-9]*\/[0-9]{3,5}G)\b/i,
	/\b(KF[45][A-Z0-9]{5,16}(?:-[0-9]{2,4})?)\b/i,
	// Corsair RAM: CMK32GX5M2B6000C30, CMH32GX5M2B6000Z30K
	/\b(CM[A-Z][0-9]{2,3}GX[45][A-Z0-9]{5,14})\b/i,
	// G.Skill RAM: F5-6000J3038F16GX2-TZ5NR
	/\b(F[45]-[0-9]{4}[A-Z0-9]{4,14}-[A-Z0-9]{3,10})\b/i,
	// Crucial SSD/RAM: CT1000P3PSSD8, CP2K16G60C36U5B
	/\b(CT[0-9]{3,4}[A-Z0-9]{4,12})\b/i,
	/\b(CP\dK[0-9A-Z]{6,14})\b/i,
	// WD SSD: WDS100T4X0E
	/\b(WDS[0-9]{3,4}[A-Z0-9]{4,10})\b/i,
	// Generic trailing MPN in parentheses: (90YV0...) (100-100000457BOX)
	/\(([A-Z0-9][A-Z0-9\-/]{5,24})\)\s*$/i,
	// ASUS/MSI/Acer monitor or GPU codes with digits & dashes: 90LM0..., 9S6-3PC59H-039
	/\b(90[A-Z]{2}[A-Z0-9]{4,12})\b/i,
	/\b(9S6-[A-Z0-9]{5,8}-[A-Z0-9]{2,5})\b/i
];

function extractMonitorModelCode(title: string, brand: string): string | null {
	// Skip bare generic sizes or chipsets
	const pats: RegExp[] = [
		// Dell/Alienware: P2425H, P2725DE, U2724D, AW3425DWM, S2725DS, G2724D
		/\b(AW\d{4}[A-Z]{0,4}|[UPSG]\d{4}[A-Z]{1,3})\b/i,
		// ASUS: XG27AQWMG, PG32UCDM, VG27AQ3A, PA279CRV, VY249HGR, MB166C
		/\b((?:XG|PG|VG|PA|VY|VA|VP|VZ|MQ|MB|BE|MX|CG)\d{2}[A-Z0-9]{2,8})\b/i,
		// BenQ: PD2705U, EX2710Q, GW2490, XL2546X, MA270U
		/\b((?:PD|EX|GW|EW|SW|XL|RD|MA|BL)\d{3,4}[A-Z0-9]{0,3})\b/i,
		// LG: 27GR95QE-B, 34GS95QE, 24MR400-B, 27UP850K, 32UN650
		/\b(\d{2}[A-Z]{2}\d{2,4}[A-Z0-9]{0,4}(?:-[A-Z])?)\b/i,
		// Lenovo: 27Q-10, 34W-2C, T24i-30, P27h-30, R27fc-30, L24-4e
		/\b([LTPRG]\d{2}[a-z]{0,2}-\d[A-Za-z0-9]{1,3}|\d{2}[QW]-\d[A-Z0-9])\b/,
		// AOC: Q27G4X, 24G4X, U27G3X, AG276QZD2, 27B3HA2
		/\b((?:AG|CU|CQ|Q|U)?\d{2}[A-Z]\d[A-Z0-9]{1,5})\b/i,
		// Philips: 27M2N8500, 24E1N1100A, 27E1N1300A, 34M2C6500
		/\b(\d{2}[EMBV]\d[A-Z]\d{4}[A-Z]?)\b/i,
		// MSI: MAG 271QPX, MPG 321URX, MD342CQPW, G274QPF, MP243X
		/\b((?:MD|MP|G)\d{3}[A-Z0-9]{1,5})\b/i,
		// Samsung: LS27DG500EUXEN, G85SD, G93SD, G70D, G50D, G80SH, G60SD
		/\b(LS\d{2}[A-Z0-9]{6,12})\b/i,
		/\b(G\d{2}[A-Z]{1,3})\b/i,
		// Gigabyte: M27Q, M32U, FO27Q3, GS27Q, AORUS FO32U2P
		/\b((?:FO|FI|GS|G|M)\d{2}[A-Z][A-Z0-9]{0,3})\b/i,
		// Iiyama: GB2770QSU, G2470HSU, XUB2793QSU, ProLite
		/\b((?:GB|G|XUB|XB|XU|B)\d{4}[A-Z]{2,4})\b/i,
		// Acer: XV272U, VG271U, KG241Y, CB272U
		/\b((?:XV|VG|KG|CB|XB|ED|EI|KA|EK|SA)\d{3}[A-Z0-9]{0,4})\b/i
	];
	void brand;
	for (const pat of pats) {
		const m = title.match(pat);
		if (m?.[1]) {
			const val = m[1].toUpperCase().replace(/[^A-Z0-9]/g, '');
			if (val.length >= 4 && !/^(USB3|DDR4|DDR5|HDMI|HD20|DP14|DP21|QHD|UHD|FHD|IPS|LED|LCD|HDR\d+|1080P|1440P|2160P)$/.test(val)) {
				return val;
			}
		}
	}
	return null;
}

function extractModelCode(offer: OfferInput, brand: string): string | null {
	if (offer.categorySlug === 'monitors') {
		return extractMonitorModelCode(offer.rawTitle, brand);
	}
	if (offer.categorySlug === 'cpus') {
		// e.g. Ryzen 7 7800X3D, Ryzen 5 5600X, Core i5-14600K, Core Ultra 7 265K
		const ryzen = offer.rawTitle.match(/\b(Ryzen\s+[3579]\s+\d{4}[A-Z0-9]{0,4})\b/i);
		if (ryzen?.[1]) {
			const box = /\bOEM\b|\bTRAY\b/i.test(offer.rawTitle) ? 'OEM' : 'BOX';
			return ryzen[1].toUpperCase().replace(/[^A-Z0-9]/g, '') + (box === 'OEM' ? 'OEM' : '');
		}
		const intel = offer.rawTitle.match(/\b(i[3579][-\s]\d{4,5}[A-Z]{0,2})\b/i);
		if (intel?.[1]) {
			return intel[1].toUpperCase().replace(/[^A-Z0-9]/g, '');
		}
		const ultra = offer.rawTitle.match(/\b(Ultra\s+[579]\s+\d{3}[A-Z]{0,2})\b/i);
		if (ultra?.[1]) {
			return ultra[1].toUpperCase().replace(/[^A-Z0-9]/g, '');
		}
	}
	if (offer.categorySlug === 'ssds') {
		// Samsung 990 PRO 2TB, Kingston NV3 1TB/2000G, Kingston KC3000 2TB, Crucial P3 Plus 1TB, WD SN850X 2TB
		const m = offer.rawTitle.match(/\b(990\s*PRO|990\s*EVO(?:\s*PLUS)?|980\s*PRO|970\s*EVO(?:\s*PLUS)?|870\s*EVO|870\s*QVO|NV[23]|KC3000|FURY\s*Renegade|A400|SN850X|SN770|SN580|P3\s*PLUS|P310|T500|BX500|NM790|NM620|MP600\s*(?:PRO|CORE|ELITE)|LEGEND\s*\d{3})\b/i);
		const cap = offer.rawTitle.match(/\b(\d+(?:[.,]\d)?)\s*(TB|GB|G)\b/i);
		if (m?.[1] && cap?.[1] && cap?.[2]) {
			const c = cap[2].toUpperCase() === 'TB' ? `${Math.round(Number.parseFloat(cap[1].replace(',', '.')) * 1000)}G` : `${cap[1]}G`;
			return `${m[1].toUpperCase().replace(/[^A-Z0-9]/g, '')}${c}`;
		}
	}
	if (offer.categorySlug === 'motherboards') {
		// Distinct board names: B650M-PLUS, B650 TOMAHAWK WIFI, PRIME B550M-K, PRO Z790-P WIFI, etc.
		const mb = offer.rawTitle.match(/\b([XBAZH]\d{3}[A-Z]?[-\s][A-Z0-9][A-Z0-9\-/\s]{1,18})/i);
		if (mb?.[1]) {
			const cleaned = mb[1]
				.replace(/\b(AM[45]|LGA\s*\d{4}|ATX|MICRO[- ]?ATX|MATX|MINI[- ]?ITX|DDR[45]|INTEL|AMD|SOCKET|MAINBOARD|MATESPLATE).*$/i, '')
				.trim()
				.toUpperCase()
				.replace(/[^A-Z0-9]/g, '');
			if (cleaned.length >= 6 && cleaned.length <= 20) return cleaned;
		}
	}
	return null;
}

function extractMpn(offer: OfferInput): string | null {
	if (offer.mpnHint) {
		const cleaned = cleanMpnDisplay(offer.mpnHint);
		if (cleaned && normalizeMpn(cleaned)) return cleaned;
	}
	const combined = `${offer.rawTitle} ${offer.url.split('/').pop() ?? ''}`;
	for (const pat of MPN_PATTERNS) {
		const m = combined.match(pat);
		if (m?.[1]) {
			const cleaned = cleanMpnDisplay(m[1]);
			if (cleaned && normalizeMpn(cleaned)) return cleaned;
		}
	}
	// Fallback: look for any uppercase SKU-like token containing both letters and digits and hyphen/slash
	const tokens = offer.rawTitle.split(/[\s,;()]+/);
	for (const tok of tokens) {
		if (/^[A-Z]{1,6}[0-9][A-Z0-9\-/]{3,18}$/.test(tok) && !/^(DDR[45]|PCIE|GDDR\d|SATA\d|USB\d|HDMI\d|GEN\d|RX\d{3,4}|RTX\d{3,4}|GTX\d{3,4}|M\.2|\d+GB|\d+TB|\d+MHZ|\d+HZ|[XBAZH]\d{3}M?-[A-Z]{1,2})$/i.test(tok)) {
			const cleaned = cleanMpnDisplay(tok);
			if (cleaned && normalizeMpn(cleaned) && (cleaned.includes('-') || cleaned.includes('/') || cleaned.length >= 8)) {
				return cleaned;
			}
		}
	}
	return null;
}

function pushText(attrs: NormalizedAttributeValue[], key: string, value: string | null | undefined) {
	if (!value) return;
	const norm = normalizeAttrValue(key, 'text', value.trim());
	attrs.push({ key, valueText: norm ? norm.displayValue : value.trim() });
}

function pushNum(attrs: NormalizedAttributeValue[], key: string, value: number | null | undefined) {
	if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return;
	attrs.push({ key, valueNumber: Math.round(value * 100) / 100 });
}

function extractMonitorAttrs(title: string, text: string): NormalizedAttributeValue[] {
	const attrs: NormalizedAttributeValue[] = [];

	// screen_size_in: ALWAYS prefer decimal diagonal from title over M79 truncated integer .card_details!
	const titleQuote = title.match(/\b(\d{2}(?:[.,]\d)?)\s*(?:''+|"|″|collu|inch)/i);
	const titleBare = title.match(/\b(21\.5|23\.8|24\.5|26\.5|27|28|29|31\.5|32|34|38|40|43|45|48\.8|49|24|25)\b(?=\s*(?:IPS|VA|OLED|WOLED|QD-OLED|TN|QHD|FHD|UHD|UWQHD|4K|1080p|1440p|2160p|LED|LCD|Monitors|Monitor|Touch|Curved|USB-C|\d{2,3}\s*Hz))/i);
	const diagSpec = text.match(/diagon[aā]le\s*:?\s*(\d{2}(?:[.,]\d)?)\s*"/i);
	const anyQuote = text.match(/\b(\d{2}(?:[.,]\d)?)\s*(?:''+|"|″|collu|inch)/i);

	const candidates = [titleQuote?.[1], titleBare?.[1], diagSpec?.[1], anyQuote?.[1]].filter(Boolean) as string[];
	let bestSize: number | null = null;
	for (const raw of candidates) {
		const num = Number.parseFloat(raw.replace(',', '.'));
		if (num >= 13 && num <= 65) {
			// Prefer the first candidate that carries a decimal digit (e.g. 31.5 over 31, 23.8 over 23)
			if (bestSize === null) bestSize = num;
			if (!Number.isInteger(num)) {
				bestSize = num;
				break;
			}
		}
	}
	if (bestSize !== null) pushNum(attrs, 'screen_size_in', bestSize);

	// refresh_rate_hz
	const hz = text.match(/\b(60|75|100|120|144|160|165|170|175|180|200|240|260|280|300|360|480|500|540)\s*Hz\b/i);
	if (hz?.[1]) pushNum(attrs, 'refresh_rate_hz', Number.parseInt(hz[1], 10));

	// panel_type
	if (/\bQD[- ]?OLED\b/i.test(text)) pushText(attrs, 'panel_type', 'QD-OLED');
	else if (/\bW[- ]?OLED\b/i.test(text)) pushText(attrs, 'panel_type', 'WOLED');
	else if (/\bOLED\b/i.test(text)) pushText(attrs, 'panel_type', 'OLED');
	else if (/\b(?:Fast\s+|Nano\s+|Rapid\s+)?IPS\b/i.test(text)) pushText(attrs, 'panel_type', 'IPS');
	else if (/\b(?:Fast\s+|Rapid\s+)?VA\b/i.test(text)) pushText(attrs, 'panel_type', 'VA');
	else if (/\bTN\b/i.test(text)) pushText(attrs, 'panel_type', 'TN');

	// resolution
	if (/\b(?:3840\s*[x×]\s*2160|4K|UHD)\b/i.test(text)) pushText(attrs, 'resolution', '3840×2160 (4K)');
	else if (/\b(?:5120\s*[x×]\s*1440|DQHD)\b/i.test(text)) pushText(attrs, 'resolution', '5120×1440 (DQHD)');
	else if (/\b(?:3440\s*[x×]\s*1440|UWQHD)\b/i.test(text)) pushText(attrs, 'resolution', '3440×1440 (UWQHD)');
	else if (/\b(?:2560\s*[x×]\s*1440|QHD|WQHD|1440p)\b/i.test(text)) pushText(attrs, 'resolution', '2560×1440 (QHD)');
	else if (/\b(?:1920\s*[x×]\s*1080|FHD|Full\s*HD|1080p)\b/i.test(text)) pushText(attrs, 'resolution', '1920×1080 (FHD)');

	// response_time_ms
	const rt = text.match(/(?:atbildes\s+laiks\s*:?\s*)?(\d+(?:[.,]\d{1,2})?)\s*ms\b/i);
	if (rt?.[1]) {
		const num = Number.parseFloat(rt[1].replace(',', '.'));
		if (num >= 0.01 && num <= 15) pushNum(attrs, 'response_time_ms', num);
	}

	return attrs;
}

function extractGpuAttrs(text: string): NormalizedAttributeValue[] {
	const attrs: NormalizedAttributeValue[] = [];

	// gpu_chipset (canonicalized via shared normalizeAttrValue)
	const rtxPro = text.match(/\b((?:GeForce\s+|NVIDIA\s+)?RTX\s*PRO\s*\d{3,4}(?:\s*Blackwell|\s*Ada)?)\b/i);
	const rtx = text.match(/\b((?:GeForce\s+)?RTX\s*\d{4}(?:\s*(?:Ti|SUPER))?)\b/i);
	const gtx = text.match(/\b((?:GeForce\s+)?GTX\s*\d{3,4}(?:\s*(?:Ti|SUPER))?)\b/i);
	const gt = text.match(/\b((?:GeForce\s+|GF\s+)?GT\s*\d{3,4})\b/i);
	const radeonPro = text.match(/\b((?:AMD\s+)?Radeon\s+PRO\s+[WV]\d{4}[A-Z]?)\b/i);
	const instinct = text.match(/\b((?:AMD\s+)?Instinct\s+MI\d{2,3}[A-Z]?)\b/i);
	const rx = text.match(/\b((?:Radeon\s+)?RX\s*\d{3,4}(?:\s*(?:XTX|XT|GRE|X))?)\b/i);
	const r57 = text.match(/\b(Radeon\s+R[57]\s*\d{3})\b/i);
	const arc = text.match(/\b((?:Intel\s+)?Arc\s*[AB]\d{3})\b/i);

	const rawChip =
		rtxPro?.[1]?.replace(/^(?:GeForce|NVIDIA)\s+/i, '') ??
		rtx?.[1]?.replace(/^GeForce\s+/i, '') ??
		radeonPro?.[1]?.replace(/^AMD\s+/i, '') ??
		instinct?.[1]?.replace(/^AMD\s+/i, '') ??
		rx?.[1]?.replace(/^Radeon\s+/i, '') ??
		arc?.[1]?.replace(/^Intel\s+/i, '') ??
		gtx?.[1]?.replace(/^GeForce\s+/i, '') ??
		r57?.[1] ??
		gt?.[1]?.replace(/^(?:GeForce|GF)\s+/i, '') ??
		null;
	if (rawChip) {
		pushText(attrs, 'gpu_chipset', canonicalizeModelCode(rawChip) || rawChip);
	}

	// vram_gb (including workstation 64/96 GB)
	const vram = text.match(/(?:atmi[ņn]as\s+apjoms\s*:?\s*)?(\d{1,2})\s*(?:GB|G)\b/i);
	if (vram?.[1]) {
		const num = Number.parseInt(vram[1], 10);
		if ([1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 96].includes(num)) pushNum(attrs, 'vram_gb', num);
	}

	// memory_type
	const mem = text.match(/\b(GDDR7|GDDR6X|GDDR6|GDDR5X|GDDR5|GDDR4|DDR4|DDR3|HBM\d[a-z]?)\b/i);
	if (mem?.[1]) pushText(attrs, 'memory_type', mem[1].toUpperCase());

	return attrs;
}

function extractCpuAttrs(text: string): NormalizedAttributeValue[] {
	const attrs: NormalizedAttributeValue[] = [];

	// socket
	if (/\b(?:AM5|sAM5|Socket\s+AM5)\b/i.test(text)) pushText(attrs, 'socket', 'AM5');
	else if (/\b(?:AM4|sAM4|Socket\s+AM4)\b/i.test(text)) pushText(attrs, 'socket', 'AM4');
	else if (/\b(?:LGA\s*1851|1851)\b/i.test(text)) pushText(attrs, 'socket', 'LGA1851');
	else if (/\b(?:LGA\s*1700|1700)\b/i.test(text)) pushText(attrs, 'socket', 'LGA1700');
	else if (/\b(?:LGA\s*1200|1200)\b/i.test(text)) pushText(attrs, 'socket', 'LGA1200');
	else if (/\bRyzen\s+[3579]\s+(?:7|8|9)\d{3}/i.test(text)) pushText(attrs, 'socket', 'AM5');
	else if (/\bRyzen\s+[3579]\s+(?:3|4|5)\d{3}/i.test(text)) pushText(attrs, 'socket', 'AM4');
	else if (/\bCore\s+Ultra\s+[579]\s+2\d{2}/i.test(text)) pushText(attrs, 'socket', 'LGA1851');
	else if (/\bCore\s+i[3579][-\s](?:12|13|14)\d{3}/i.test(text)) pushText(attrs, 'socket', 'LGA1700');

	// core_count
	const cores = text.match(/\b(\d{1,2})\s*(?:[- ]?core|kodol[iu]|C(?=\s|\/))/i);
	if (cores?.[1]) {
		const num = Number.parseInt(cores[1], 10);
		if (num >= 2 && num <= 96) pushNum(attrs, 'core_count', num);
	}

	// base_clock_ghz
	const ghz = text.match(/\b(\d[.,]\d{1,2})\s*GHz\b/i);
	if (ghz?.[1]) {
		const num = Number.parseFloat(ghz[1].replace(',', '.'));
		if (num >= 1.0 && num <= 6.5) pushNum(attrs, 'base_clock_ghz', num);
	} else {
		const mhz = text.match(/\b(2\d{3}|3\d{3}|4\d{3}|5\d{3})\s*MHz\b/i);
		if (mhz?.[1]) pushNum(attrs, 'base_clock_ghz', Number.parseInt(mhz[1], 10) / 1000);
	}

	return attrs;
}

function extractRamAttrs(text: string, mpn: string | null): NormalizedAttributeValue[] {
	const attrs: NormalizedAttributeValue[] = [];

	// ram_type
	const rt = text.match(/\b(DDR5|DDR4|DDR3)\b/i);
	if (rt?.[1]) pushText(attrs, 'ram_type', rt[1].toUpperCase());
	else if (mpn && /^F5-|^KF5/i.test(mpn)) pushText(attrs, 'ram_type', 'DDR5');
	else if (mpn && /^F4-|^KF4/i.test(mpn)) pushText(attrs, 'ram_type', 'DDR4');

	// capacity_gb
	const cap = text.match(/\b(4|8|16|24|32|48|64|96|128)\s*GB\b/i);
	if (cap?.[1]) pushNum(attrs, 'capacity_gb', Number.parseInt(cap[1], 10));

	// ram_speed_mhz (title/specs first, then deterministic MPN decoding)
	const spd = text.match(/\b(2133|2400|2666|3000|3200|3600|4000|4400|4800|5200|5600|6000|6200|6400|6600|6800|7000|7200|7600|8000|8200|8400)\s*(?:MHz|MT\/s)?\b/i);
	let speedNum: number | null = spd?.[1] ? Number.parseInt(spd[1], 10) : null;
	if (!speedNum && mpn) {
		const mpnSource = `${mpn} ${text}`;
		const fM = mpnSource.match(/\bF[45]-(\d{4})/i);
		const grM = mpnSource.match(/\bGR(\d{4})/i);
		const irM = mpnSource.match(/\bIR-X(\d{4})/i);
		const kfM = mpnSource.match(/\bKF[45](\d{2})[A-Z]/i);
		const ctM = mpnSource.match(/\b(?:CT|CP\dK)\d+G(\d{2})[CU]/i);
		const ctSofM = mpnSource.match(/\bCT\d+G4SFRA(\d{2})A/i);
		const pcM = mpnSource.match(/\b(?:PC|CB\d+GS)(\d{4})/i);
		const ffM = mpnSource.match(/\bFF\dD\d+(\d{4})HC/i);

		const fourDigit = fM?.[1] ?? grM?.[1] ?? irM?.[1] ?? pcM?.[1] ?? ffM?.[1];
		const twoDigit = kfM?.[1] ?? ctM?.[1] ?? ctSofM?.[1];
		if (fourDigit) {
			const n = Number.parseInt(fourDigit, 10);
			if (n >= 1600 && n <= 8800) speedNum = n;
		} else if (twoDigit) {
			const n = Number.parseInt(twoDigit, 10) * 100;
			if (n >= 2100 && n <= 8800) speedNum = n;
		}
	}
	if (speedNum && speedNum >= 1600 && speedNum <= 8800) pushNum(attrs, 'ram_speed_mhz', speedNum);

	// kit_modules (e.g. 2x16GB, 2x8, (2x16 GB))
	const kit = text.match(/\b([124])\s*[x×]\s*(\d{1,2})\s*(?:GB)?\b/i);
	if (kit?.[1] && kit?.[2]) {
		pushText(attrs, 'kit_modules', `${kit[1]}x${kit[2]}GB`);
	} else if (cap?.[1]) {
		pushText(attrs, 'kit_modules', `1x${cap[1]}GB`);
	}

	return attrs;
}

function extractSsdAttrs(text: string): NormalizedAttributeValue[] {
	const attrs: NormalizedAttributeValue[] = [];

	// capacity_gb (convert TB -> GB)
	const tb = text.match(/\b(\d+(?:[.,]\d)?)\s*TB\b/i);
	if (tb?.[1]) {
		const val = Number.parseFloat(tb[1].replace(',', '.'));
		if (val >= 0.5 && val <= 16) pushNum(attrs, 'capacity_gb', Math.round(val * 1000));
	} else {
		const gb = text.match(/\b(120|128|240|250|256|480|500|512|960|1000|1024|2000|2048|4000|4096|8000)\s*GB\b/i);
		if (gb?.[1]) pushNum(attrs, 'capacity_gb', Number.parseInt(gb[1], 10));
	}

	// interface_type
	if (/\b(?:PCIe\s*5\.0|Gen\s*5|Gen5)\b/i.test(text)) pushText(attrs, 'interface_type', 'NVMe PCIe 5.0');
	else if (/\b(?:PCIe\s*4\.0|Gen\s*4|Gen4|NVMe.*4\.0)\b/i.test(text)) pushText(attrs, 'interface_type', 'NVMe PCIe 4.0');
	else if (/\b(?:PCIe\s*3\.0|Gen\s*3|Gen3|NVMe)\b/i.test(text)) pushText(attrs, 'interface_type', 'NVMe PCIe 3.0');
	else if (/\bSATA(?:\s*3(?:\.0)?|\s*III|\s*6)?\b/i.test(text)) pushText(attrs, 'interface_type', 'SATA III');

	// form_factor
	if (/\bM\.?2(?:\s*2280|\s*2230|\s*2242)?\b/i.test(text)) {
		const m2 = text.match(/\bM\.?2\s*(2280|2230|2242|2260)\b/i);
		pushText(attrs, 'form_factor', m2?.[1] ? `M.2 ${m2[1]}` : 'M.2 2280');
	} else if (/\b2\.5\s*(?:"|''|inch)?\b/i.test(text)) {
		pushText(attrs, 'form_factor', '2.5"');
	}

	return attrs;
}

function extractMotherboardAttrs(text: string): NormalizedAttributeValue[] {
	const attrs: NormalizedAttributeValue[] = [];

	// chipset
	const chip = text.match(/\b(X870E|X870|X670E|X670|B850|B840|B650E|B650|A620|X570|B550|A520|B450|Z890|B860|H810|Z790|B760|H770|H610|Z690|B660|Z590|B560|H510)\b/i);
	if (chip?.[1]) pushText(attrs, 'chipset', chip[1].toUpperCase());

	// socket
	if (/\b(?:AM5|sAM5)\b/i.test(text)) pushText(attrs, 'socket', 'AM5');
	else if (/\b(?:AM4|sAM4)\b/i.test(text)) pushText(attrs, 'socket', 'AM4');
	else if (/\bLGA\s*1851\b/i.test(text)) pushText(attrs, 'socket', 'LGA1851');
	else if (/\bLGA\s*1700\b/i.test(text)) pushText(attrs, 'socket', 'LGA1700');
	else if (/\bLGA\s*1200\b/i.test(text)) pushText(attrs, 'socket', 'LGA1200');
	else if (chip?.[1]) {
		const c = chip[1].toUpperCase();
		if (/^(X870|B850|B840|X670|B650|A620)/.test(c)) pushText(attrs, 'socket', 'AM5');
		else if (/^(X570|B550|A520|B450)/.test(c)) pushText(attrs, 'socket', 'AM4');
		else if (/^(Z890|B860|H810)/.test(c)) pushText(attrs, 'socket', 'LGA1851');
		else if (/^(Z790|B760|H770|H610|Z690|B660)/.test(c)) pushText(attrs, 'socket', 'LGA1700');
	}

	// form_factor
	if (/\b(?:Mini[- ]?ITX|mITX)\b/i.test(text)) pushText(attrs, 'form_factor', 'Mini-ITX');
	else if (/\b(?:Micro[- ]?ATX|mATX|uATX)\b/i.test(text)) pushText(attrs, 'form_factor', 'Micro-ATX');
	else if (/\bE-?ATX\b/i.test(text)) pushText(attrs, 'form_factor', 'E-ATX');
	else if (/\bATX\b/i.test(text)) pushText(attrs, 'form_factor', 'ATX');

	// ram_type (infer deterministic DDR generation for AM5 / AM4 / LGA1851)
	const rt = text.match(/\b(DDR5|DDR4)\b/i);
	if (rt?.[1]) {
		pushText(attrs, 'ram_type', rt[1].toUpperCase());
	} else {
		const sock = attrs.find((a) => a.key === 'socket')?.valueText;
		if (sock === 'AM5' || sock === 'LGA1851') pushText(attrs, 'ram_type', 'DDR5');
		else if (sock === 'AM4' || sock === 'LGA1200') pushText(attrs, 'ram_type', 'DDR4');
	}

	return attrs;
}

const STOPWORDS = new Set([
	'the', 'and', 'for', 'with', 'new', 'box', 'oem', 'bulk', 'retail', 'black', 'white',
	'silver', 'grey', 'gray', 'melna', 'balta', 'sudraba', 'monitors', 'monitor', 'datora',
	'spelu', 'gaming', 'graphics', 'card', 'grafiska', 'karte', 'videokarte', 'procesors',
	'processor', 'cpu', 'gpu', 'ssd', 'ram', 'memory', 'operativa', 'atmina', 'matesplate',
	'motherboard', 'disk', 'drive', 'dysk', 'pc', 'desktop', 'internal', 'ieksejais', 'gb',
	'tb', 'mb', 'mhz', 'ghz', 'hz', 'ms', 'bit', 'collu', 'inch'
]);

function buildModelSignature(
	category: CategorySlug,
	brand: string,
	rawTitle: string,
	attrs: NormalizedAttributeValue[]
): string {
	const cleaned = rawTitle
		.toLowerCase()
		.replace(/\([^)]*\)/g, ' ')
		.replace(/[^a-z0-9.+/\- ]+/g, ' ');
	const brandLower = brand.toLowerCase();
	const tokens = cleaned
		.split(/\s+/)
		.map((t) => t.replace(/^[-./]+|[-./]+$/g, ''))
		.filter((t) => t.length >= 2 && t !== brandLower && !STOPWORDS.has(t));

	const keyAttrParts: string[] = [];
	for (const k of ['capacity_gb', 'vram_gb', 'gpu_chipset', 'screen_size_in', 'ram_type', 'socket']) {
		const hit = attrs.find((a) => a.key === k);
		if (hit) {
			keyAttrParts.push(`${k}:${String(hit.valueText ?? hit.valueNumber ?? '').toLowerCase()}`);
		}
	}

	const uniqueTokens = [...new Set(tokens)].slice(0, 8);
	return `${category}|${brandLower}|${uniqueTokens.join(' ')}|${keyAttrParts.join('|')}`;
}

export function isRelevantCategoryOffer(offer: OfferInput): boolean {
	const t = `${offer.rawTitle} ${offer.mpnHint ?? ''}`.toLowerCase();

	// Global junk / refurbished / used / outlet / non-PC-part exclusions
	if (/\[atjaunots\]|\batjaunots\b|\brefurb|\b-rfb\b|\[mazlietots\]|\bmazlietot|\bused\b|\boutlet\b/.test(t)) return false;
	if (/šļūtene|skrūvgriezis|šampūns|styling\s+care|kokosriekst|rotaļu|konstruktors|baterijas|battery|\blr6\b|apgaismojums|lampiņ/.test(t)) {
		return false;
	}

	switch (offer.categorySlug) {
		case 'monitors':
			if (offer.priceCents < 4500) return false;
			if (/stiprin[aā]jum|kron[sš]tein|stat[iī]v|mount|cable|kabelis|adapteris|aizsargpl[eē]ve|universālais ekrāns|8,8 collu|headset|austi[ņn]|voyager/.test(t)) {
				return false;
			}
			return true;
		case 'gpus':
			if (offer.priceCents < 2500) return false;
			return /rtx|gtx|\bgt\s*\d{3,4}\b|geforce|radeon|\brx\s*\d{3,4}\b|\barc\s*[ab]\d{3}\b|quadro|pro\s*w\d{4}|instinct|videokart|graphics/.test(t);
		case 'cpus':
			if (offer.priceCents < 2500) return false;
			if (/kron[sš]tein|bracket|\bportu\b|gigabitu|tīkla\s+kart|cooler|dzesētājs|fan\b|ventilator/.test(t)) {
				return false;
			}
			return /ryzen|intel|core|xeon|pentium|celeron|threadripper|epyc|athlon|ultra|procesor|\bcpu\b/.test(t);
		case 'ram':
			if (offer.priceCents < 1500) return false;
			return /ddr[345]|dimm|so-?dimm|udimm|atmiņ|memory|\bram\b/.test(t);
		case 'ssds':
			if (offer.priceCents < 1800) return false;
			if (/housing|enclosure|korpuss|adapteris|adapter|cable|kabelis|heatsink|radiators|pgy\s*proshot|pssd\s*module/.test(t)) {
				return false;
			}
			return true;
		case 'motherboards':
			if (offer.priceCents < 3000) return false;
			if (/backplate|shield|bracket|kron[sš]tein|adapter|cable/.test(t)) return false;
			return true;
	}
}

export function extractNormalizedSpec(offer: OfferInput): NormalizedSpec {
	const combined = cleanText([offer.rawTitle, ...(offer.specLines ?? [])].join(' '));
	const brand = normalizeBrand(offer.brandHint, offer.rawTitle);
	const mpn = extractMpn(offer);

	let attributes: NormalizedAttributeValue[] = [];
	switch (offer.categorySlug) {
		case 'monitors':
			attributes = extractMonitorAttrs(offer.rawTitle, combined);
			break;
		case 'gpus':
			attributes = extractGpuAttrs(combined);
			break;
		case 'cpus':
			attributes = extractCpuAttrs(combined);
			break;
		case 'ram':
			attributes = extractRamAttrs(combined, mpn);
			break;
		case 'ssds':
			attributes = extractSsdAttrs(combined);
			break;
		case 'motherboards':
			attributes = extractMotherboardAttrs(combined);
			break;
	}

	const rawCleaned = cleanText(offer.rawTitle)
		.replace(/\s+-\s+(?:Monitor|Monitors|SSD|Graphics\s+Card)$/i, '')
		.replace(/\b([A-Za-z0-9.]+)\s+\1\b/gi, '$1')
		.replace(/\s+\([^)]{0,4}\s+\(/g, ' (')
		.replace(/\s{2,}/g, ' ')
		.trim();
	const stripped = stripCategoryNouns(rawCleaned);
	const cleanTitle = (stripped.length >= 4 ? stripped : rawCleaned).slice(0, 140);

	const modelCode = extractModelCode(offer, brand);

	return {
		brand,
		mpn,
		modelCode,
		modelSignature: buildModelSignature(offer.categorySlug, brand, offer.rawTitle, attributes),
		cleanTitle,
		attributes
	};
}
