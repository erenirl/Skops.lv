# Skops.lv — Agent & Engineering Guide

## 1. Project Identity & Vision

**Skops.lv** is an independent, **pan-Baltic price comparison engine** inspired by **Akakçe** (Turkey), **Geizhals** (DACH), and **Idealo** (Europe), built with calm Nordic precision for Latvian shoppers first — and architected from day one to scale across the Baltics.

- **Launch Market (Phase 1)**: **Latvia (`LV`)** — PC components (`monitors`, `gpus`, `cpus`, `ram`, `ssds`, `motherboards`) across robots-compliant Latvian e-commerce retailers.
- **Expansion Markets (Staged in DB)**: **Lithuania (`LT`)** and **Estonia (`EE`)** — already represented in the `countries` table (`is_active = false`), with full UI translation catalogs (`lt`, `et`) shipped from day one.
- **Default Language**: Latvian (`lv`), with instant 1-click switching across `lv`, `en`, `lt`, `et`, and `ru`.
- **Core Product Value**:
  - Deduplicated **canonical products** matched across competing stores via EAN/GTIN, MPN, and normalized model signatures.
  - **Transparent total prices** (item price + shipping cost calculation).
  - **6-month / 1-year price history** with strict transparency separating live scraped measurements (`is_synthetic = false`) from clearly labeled estimated backfill points (`is_synthetic = true`).
  - Calm discovery sections: *Last Spotted Discounts*, *Prices That Make a Difference*, *Lowest in 6 Months*, and *Popular Products*.

---

## 2. Design System — Calm Baltic Editorial

| Token | Hex | Role |
|---|---|---|
| **Calm Baltic Amber** | `#B86B1B` | Primary accent, discount badges, key price callouts, active tabs, CTAs |
| **Deep Baltic Pine** | `#2D5A4C` | Trust signals, stock/lowest-6m badges, primary positive highlights, chart stroke |
| **Coastal Linen** | `#F6F5F1` | Page canvas background (warm off-white, zero harsh glare) |
| **Elevated Surface** | `#FFFFFF` | Cards, merchant tables, filter rail, modals |
| **Hairline Border** | `#E6E3DC` | Subtle 1px dividers and card borders |
| **Ink** | `#1C211E` | Primary typography, product titles, prices |
| **Muted** | `#5C645E` | Secondary metadata, store labels, specs, timestamps |

### Typography & UI Rules
- Use **tabular numerals** (`font-variant-numeric: tabular-nums`) on **all** prices, percentages, offer counts, spec values, and chart axes so columns align effortlessly.
- Prefer **clean inline SVG charts** (sparklines, price histograms, historical line/area charts) over heavy charting libraries — zero runtime bloat, instant SSR, crisp retina rendering.
- Keep borders crisp and shadows ultra-subtle; prioritize scan speed over promotional clutter.
- Always format currency via `formatPrice(cents, locale)` (e.g., `349,90 €` in `lv-LV`).

---

## 3. Chosen Tech Stack & Rationale

| Layer | Technology | Rationale |
|---|---|---|
| **Framework** | **SvelteKit 2 + Svelte 5** (runes) | Minimal JS bundle, fast SSR for SEO-critical product/category pages, clean `+page.server.ts` data loading, first-class API routes. |
| **Build & Style** | **Vite 6 + Tailwind CSS v4** (`@tailwindcss/vite`) | Instant HMR, zero-runtime CSS tokens, clean `@theme` palette configuration. |
| **Icons** | **`@lucide/svelte`** (v1.94+) | Svelte 5 native, tree-shakeable, consistent stroke weight (replaces deprecated `lucide-svelte`). |
| **Database** | **SQLite via `@libsql/client` + `drizzle-orm/libsql`** | Zero native C++ compilation on Windows/Node 24 (`file:./data/skops.db`), WAL mode, full **FTS5** full-text search, PostgreSQL-portable schema. |
| **Scraping** | **`cheerio` + `tsx`** | Fast HTML/DOM parsing with native `fetch`, zero headless browser bloat for server-rendered catalogs. |
| **Adapter** | **`@sveltejs/adapter-node`** | Portable standalone Node.js server suitable for VPS, Docker, Fly.io, or Railway. |

> **Why `@libsql/client` instead of `better-sqlite3`?** On Windows with Node v24.12.0 and no Visual Studio C++ build tools, `better-sqlite3@11` fails `node-gyp` compilation. `@libsql/client` ships prebuilt binaries, supports SQLite files directly (`file:./data/skops.db`), includes FTS5, and provides an async API that mirrors PostgreSQL migration patterns cleanly.

---

## 4. Directory Map

```text
skops.lv/
├── Agents.md                  # This engineering & agent guide
├── Plan.md                    # Layer-by-layer roadmap, benchmarks & scaling path
├── docs/
│   └── DATA_ARCHITECTURE.md   # ER diagram, matching pipeline, EAV examples & i18n
├── drizzle.config.ts          # Drizzle Kit config (dialect: sqlite)
├── package.json               # Scripts & dependencies
├── svelte.config.js           # SvelteKit 2 + adapter-node + $lib alias
├── tsconfig.json              # Strict TS extending .svelte-kit/tsconfig.json
├── vite.config.ts             # Vite + Tailwind v4 + SvelteKit (external: @libsql/client)
├── data/
│   └── skops.db               # Local SQLite/libSQL database (gitignored)
├── scripts/
│   └── scrape.ts              # CLI ingestion pipeline (`npm run scrape`)
└── src/
    ├── app.html               # HTML shell (frontend-owned)
    ├── app.css                # Tailwind v4 + Calm Baltic tokens (frontend-owned)
    ├── hooks.server.ts        # Locale & session cookie handling (frontend-owned)
    ├── lib/
    │   ├── db/
    │   │   ├── schema.ts      # 15 normalized, PostgreSQL-portable Drizzle tables
    │   │   ├── index.ts       # libSQL client, idempotent DDL, FTS5 & aggregate helpers
    │   │   ├── seed-meta.ts   # Idempotent countries, categories, attrs & 5-locale translations
    │   │   └── queries.ts     # Typed async query API for pages & REST endpoints
    │   ├── i18n/
    │   │   ├── locales.ts     # SUPPORTED_LOCALES ('lv','en','lt','et','ru') & metadata
    │   │   ├── index.ts       # t(), formatPrice(), formatRelativeTime(), formatDate()
    │   │   └── messages/      # lv.json, en.json, lt.json, et.json, ru.json
    │   ├── scraper/           # Ethical adapters, robots.txt, spec extractor, matcher, backfill
    │   └── components/        # Reusable Svelte 5 UI components (frontend-owned)
    └── routes/                # SvelteKit pages & API endpoints (frontend-owned)
```

---

## 5. Strict Coding Conventions

1. **Zero hardcoded UI strings**: Every user-visible string (nav links, section titles, badges, filter labels, sort options, tooltips, empty states, error messages, disclaimers) **must** go through `t(locale, key, params?)` from `$lib/i18n`. Add new keys to **all five** JSON catalogs (`lv`, `en`, `lt`, `et`, `ru`).
2. **Generalized schema rule**: Never add product-type-specific columns (like `refresh_rate_hz` or `vram_gb`) to `canonical_products`. Always register reusable attributes in `attribute_definitions`, link them via `category_attributes`, translate them in `attribute_translations`, and store values in `product_attribute_values`.
3. **Async DB contract**: Because `@libsql/client` is asynchronous, always `await` database calls and query helpers from `$lib/db/queries`.
4. **Integer cents for money**: Store every monetary value as integer cents (`price_cents`, `shipping_cents`, `total_price_cents`, `min_price_cents`, `target_price_cents`). Never store floating-point Euros in the database.
5. **Parameterized SQL only**: Never interpolate user input directly into SQL strings. Always use bound `args: [...]` placeholders or Drizzle query builders.
6. **Transparent data provenance**: Every offer stores `data_source` (`live_scrape` | `xml_feed` | `api`) and `last_scraped_at`. Every `price_history` row stores `is_synthetic` (`0` = real scraped observation, `1` = estimated historical backfill). Never disguise synthetic backfill as live measurements.
7. **Store slug & URL hygiene**: All scraped product image URLs and outbound offer URLs must be normalized to absolute `https://` URLs.
8. **Canonical separation & matching invariant**: Raw store listings (`offers`) must always stay separate from deduplicated `canonical_products`. Cross-store matching runs through the 4-tier pipeline (`gtin_ean` → `brand + normalized mpn` → `brand + modelCode` → guarded signature similarity with hard discriminator and `0.45x–2.2x` price-ratio guards, never merging two listings from the same store). Never revert to a flat store-offer table.
9. **Feed-agnostic ingestion contract (`OfferInput`) — hard requirement**: All ingestion adapters — HTML scrapers today and **Salidzini.lv / Kurpirkt.lv XML + CSV merchant feeds** in Phase 2/3 — **must** normalize into the shared `OfferInput` contract (`src/lib/scraper/types.ts`, `dataSource?: 'live_scrape' | 'xml_feed' | 'csv_feed' | 'api'`). Swapping from scraping to official feeds must never require modifying canonical matching, aggregation, DB schema, or UI code.
10. **Category-agnostic search & facet normalization**: Every user query and indexed document must flow through `src/lib/search/normalize.ts` (dual spaced/compact tokens, Baltic diacritic folding, synonym expansion, canonical attribute value grouping, and natural sorting). Never hardcode model-specific lists or rely on truncated `LIMIT 20` facets.
11. **Language-agnostic spec values rule**: Keep numeric specs, units, brand names, and model numbers language-agnostic; only translate UI copy, category names, and attribute labels (`attribute_translations`).
12. **File ownership & safety**: Keep commits minimal, run checks before declaring work complete, and never commit `data/*.db` or `.env`.

---

## 6. Ethical Scraping Policy

Skops.lv operates strictly as a polite, transparent price indexer:

- **Respect `robots.txt`**: Check and cache `robots.txt` for every domain before fetching any catalog page. Disallowed paths are skipped unconditionally.
- **Honest `User-Agent`**: Identify requests transparently:
  `SkopsLvBot/0.1 (+https://skops.lv; price-comparison-cv-project)`
- **Polite throttling**: Enforce a minimum **500 ms delay** between consecutive requests to the same domain (prefer higher backoff if a server responds slowly or with HTTP `429`/`503`).
- **Hard stop on access controls**: **NEVER** bypass Cloudflare challenges, HTTP `403` blocks, WAFs, anti-bot scripts, or CAPTCHAs. Do not use stealth browsers, residential proxies, or challenge solvers.
- **Skipped/blocked leaders**: Major retailers gated behind Cloudflare/403 (such as `dateks.lv` — verified HTTP `403 cf-mitigated: challenge` under Node `fetch` with honest `SkopsLvBot/0.1` UA, `semicom.lv`, `balticdata.lv`, `1a.lv`, `rdveikals.lv`, `aio.lv`, `220.lv`, `ksenukai.lv`, and `capital.lv`) are **excluded from scraping** and documented in `Plan.md` as **Phase 2/3 official XML/CSV/affiliate feed partners**.
- **Active robots-compliant MVP stores**: `M79.lv`, `Tet.lv`, `4shop.lv`, `OReol.lv` (`oreol.eu`), and `Euronics.lv` (**1,758 filtered offers**, **1,637 canonical products**, **1,629 / 99.5% with verified HTTPS image**, **116 multi-store matched** ≥2 stores, **5** ≥3 stores; categories: `monitors` 462, `gpus` 228, `cpus` 199, `ram` 204, `ssds` 256, `motherboards` 288).
- **Attribution & outbound links**: Every offer links directly back to the merchant's product page so stores receive qualified referral traffic.

---

## 7. Verification Commands

Run from `c:\Workspace\AGY\skops.lv` (Windows PowerShell 5.1 — chain with `;`, not `&&`):

```powershell
# Seed countries, categories, attributes & 5-locale translations (idempotent)
npm run db:seed

# Run ethical live scraper + matching + history backfill + FTS5 rebuild
npm run scrape

# Type-check SvelteKit routes & TypeScript modules
npm run check

# Production build check
npm run build

# Start local dev server
npm run dev

# Preview production build
npm run preview
```

> **Quick DB health check**: `npm run db:seed` prints seeded country/category/attribute counts. After `npm run scrape`, inspect `getHomepageData('lv', 'LV').stats` or run a quick `tsx` snippet to verify `productCount`, `offerCount`, `storeCount`, and `multiStoreCount`.
