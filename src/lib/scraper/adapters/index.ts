import type { StoreAdapter } from '../types';
import { fourShopAdapter } from './4shop';
import { euronicsAdapter } from './euronics';
import { m79Adapter } from './m79';
import { oreolAdapter } from './oreol';
import { tetAdapter } from './tet';

export const STORE_ADAPTERS: StoreAdapter[] = [
	m79Adapter,
	fourShopAdapter,
	euronicsAdapter,
	tetAdapter,
	oreolAdapter
];

/**
 * Stores intentionally skipped during live scraping because they return
 * Cloudflare challenges / HTTP 403 / anti-bot gates. Documented for Phase 2/3
 * official XML/CSV/affiliate feed partnerships.
 */
export const SKIPPED_STORES = [
	{ domain: '1a.lv', reason: 'Cloudflare / anti-bot protection (Phase 2 XML feed partner)' },
	{ domain: 'rdveikals.lv', reason: 'HTTP 403 / anti-bot protection (Phase 2 XML feed partner)' },
	{ domain: 'aio.lv', reason: 'Cloudflare / anti-bot protection (Phase 2 XML feed partner)' },
	{ domain: '220.lv', reason: 'Anti-bot protection; xnet.lv redirects here (Phase 2 XML feed partner)' },
	{ domain: 'ksenukai.lv', reason: 'Cloudflare / anti-bot protection (Phase 2 XML feed partner)' },
	{ domain: 'capital.lv', reason: 'Anti-bot protection (Phase 2 XML feed partner)' },
	{ domain: 'dateks.lv', reason: 'robots.txt allows /, but catalog returns HTTP 403 cf-mitigated: challenge' },
	{ domain: 'semicom.lv', reason: 'HTTP 403 cf-mitigated: challenge (Cloudflare)' },
	{ domain: 'balticdata.lv', reason: 'HTTP 403 Forbidden' }
];
