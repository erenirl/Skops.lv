# Skops.lv — Product & Engineering Roadmap

A layer-by-layer plan for building **Skops.lv** from a working Latvian PC-component MVP into a profitable, multi-category, pan-Baltic price comparison platform.

---

## Layer-by-Layer Roadmap

### Layer 1 — PC Components MVP in Latvia (`LV`) *(Current Milestone)*
**Goal**: Deliver a fast, trustworthy, Akakçe-inspired web application backed by **real, live, ethically scraped Latvian retailer data** across 6 core hardware categories.

- **Categories**: `monitors`, `gpus`, `cpus`, `ram`, `ssds`, `motherboards` (nested under root `pc-parts`).
- **Core Features**:
  - Homepage discovery rails: *Last Spotted Discounts*, *Prices That Make a Difference*, *Lowest in 6 Months*, *Popular Products*.
  - Category browser with price distribution histogram, brand facets, dynamic polymorphic attribute facets, quick chips, top-3 store previews, mini sparklines, sorting & pagination.
  - Product detail page with full localized specifications, merchant table sorted by item price **and** total price incl. shipping, interactive SVG price history chart (`1W` / `1M` / `6M` / `1Y`) transparently marking live vs. estimated points, and related products.
  - Instant 1-click language switcher (`lv`, `en`, `lt`, `et`, `ru`) with cookie persistence and Baltic country selector (`LV` active, `LT`/`EE` previewed).
  - Full-text search powered by SQLite **FTS5** (with safe `LIKE` fallback).
  - Session-backed **Favorites** and **Price Alerts** CRUD.
- **Data Sources (Robots-Compliant, Verified Live)**: 5 accessible Latvian IT retailers — **`M79.lv`**, **`Tet.lv`**, **`4shop.lv`**, **`OReol.lv`** (`oreol.eu`), and **`Euronics.lv`** — totaling **1,758 filtered offers**, **1,637 canonical products** (**1,629 / 99.5%** with verified HTTPS images; 0 broken `/pic_500x500/` URLs), **116 multi-store matched** products (≥2 stores, including **5** matched across 3 stores).
  - *Category breakdown*: `monitors`: 462 · `gpus`: 228 · `cpus`: 199 · `ram`: 204 · `ssds`: 256 · `motherboards`: 288.

#### MVP Definition of Done
- [x] **Single-command local run**: `npm run dev` serves the full SSR + SQLite/libSQL app locally with zero Docker or external service dependency.
- [x] **Real multi-store catalog**: ≥30 multi-store matched products target **exceeded at 116** across 5 real, robots-compliant Latvian stores (`1,637` canonical products, `1,758` filtered offers).
- [x] **Faceted category browser**: Price distribution histogram, brand counts, dynamic polymorphic attribute filters, quick chips, horizontal comparison rows with Top-3 stores & inline SVG sparklines.
- [x] **Product detail page**: Competing merchant table with dynamic *Include shipping* toggle (`total_price_cents` vs `price_cents`), interactive inline SVG price history chart (`1W`/`1M`/`6M`/`1Y`) separating live vs. estimated points, localized spec table, favorites & price alerts.
- [x] **Instant 1-click 5-locale switcher**: `LV | EN | LT | ET | RU` switches all UI chrome, categories, and spec labels in place with zero hardcoded strings.

---

### Layer 2 — Scheduled Scraping, Fuzzy Entity Matching & Alert Delivery
**Goal**: Transition from one-off ingestion to reliable daily price tracking, higher cross-store match accuracy, and real user retention loops.

- **Automated Ingestion Scheduler**:
  - Daily off-peak incremental crawl per active store (cron / BullMQ worker queue).
  - Change-detection caching (`ETag`, `Last-Modified`, conditional `GET`) to cut bandwidth by 60–80%.
  - Dead-link / out-of-stock pruner that keeps historical data while graying out stale offers (`last_scraped_at > 72h`).
- **Upgraded Entity Matching Pipeline**:
  - Deterministic tier: normalized GTIN/EAN-13 barcode & check-digit validation.
  - Manufacturer tier: Brand alias table + normalized MPN stripping regional packaging suffixes.
  - Probabilistic tier: TF-IDF + trigram similarity with hard conflict guards (never merge `27"` vs `32"`, `8GB` vs `16GB`, `DDR4` vs `DDR5`, `1TB` vs `2TB`, `Wi-Fi` vs non-Wi-Fi motherboards).
  - Lightweight internal review queue for borderline matches (`0.78 <= score < 0.90`).
- **Real Price Alert Delivery**:
  - Replace session-only alert storage with email confirmation (double opt-in) via Resend / Postmark / SES.
  - Automated trigger check after each scrape cycle: notify only on **verified live drops** (`is_synthetic = false`) with cooldown throttling.
  - Optional Telegram bot / Web Push notifications for hardware deal hunters.
- **Per-Offer `offer_price_snapshots` (Complement to `price_history`)**:
  - Keep product-level daily `price_history` aggregates for ultra-fast `1W`/`1M`/`6M`/`1Y` charts.
  - Add append-only **`offer_price_snapshots`** (`offer_id`, `price_cents`, `shipping_cents`, `in_stock`, `scraped_at`) to power store-level anomaly detection, fake-discount auditing (detecting pre-sale price spikes at a single retailer), and stockout duration tracking.
- **SEO URL-Prefixed Localization (`hreflang`)**:
  - Upgrade from the instant 1-click cookie/query switcher to canonical URL prefixes (`/lv/...`, `/en/...`, `/lt/...`, `/et/...`, `/ru/...`) with `<link rel="alternate" hreflang="...">` tags and localized XML sitemaps so every language ranks independently in search engines while keeping instant 1-click switching.
- **Observability**:
  - Per-adapter health dashboard (HTTP status ratios, parse yield, average latency, price anomalies >40% drop flagged before publish).

---

### Layer 3 — Official Merchant XML/CSV/JSON Feeds & Affiliate Partnerships
**Goal**: Achieve near-complete Latvian market coverage and monetize via CPC/CPA referrals while replacing fragile HTML scraping wherever possible.

Most top Baltic retailers publish structured product feeds in **Salidzini / Kurpirkt / Google Merchant XML** or **CSV/JSON** formats for partners and affiliate networks.

**Priority Phase 2/3 Official Feed & Affiliate Partners** *(explicitly NOT scraped because they are Cloudflare/403/anti-bot protected)*:

| Store | Domain | Status in MVP | Target Integration (Phase 2/3) |
|---|---|---|---|
| **Dateks** | `dateks.lv` | Skipped (Node `fetch` HTTP `403 cf-mitigated: challenge` w/ `SkopsLvBot/0.1`) | Official XML / merchant feed partner |
| **Semicom** | `semicom.lv` | Skipped (Cloudflare / 403 challenge) | Official XML / CSV feed partner |
| **Baltic Data** | `balticdata.lv` | Skipped (HTTP 403 Forbidden) | Official XML / affiliate feed partner |
| **1a.lv** | `1a.lv` | Skipped (Cloudflare / 403) | Official XML / affiliate network feed |
| **RD Electronics** | `rdveikals.lv` | Skipped (Cloudflare / 403) | Official XML / merchant feed agreement |
| **AIO.lv** | `aio.lv` | Skipped (Cloudflare / 403) | Official XML / API feed partner |
| **220.lv** | `220.lv` | Skipped (Cloudflare / 403; `xnet.lv` redirects here) | PHG Group official marketplace feed |
| **K Senukai** | `ksenukai.lv` | Skipped (Cloudflare / 403) | Kesko Senukai affiliate XML feed |
| **Capital** | `capital.lv` | Skipped (Cloudflare / 403) | Official merchant XML / CSV feed |

> *Note: `ekoshop.lv` redirects to `m79.lv` (same storefront) and is therefore deduplicated under `M79.lv`.*

**Additional Layer 3 Deliverables**:
- **Hard Requirement — Feed-Ready Architecture (`OfferInput`)**: Official **Salidzini.lv / Kurpirkt.lv XML and CSV merchant feed adapters** (`adapter_type = 'xml_feed' | 'csv_feed' | 'json_api'`, `dataSource = 'xml_feed' | 'csv_feed' | 'api'`) **must** normalize strictly into the shared `OfferInput` contract (`src/lib/scraper/types.ts`). Swapping away from HTML scraping requires **zero changes** to canonical matching, spec normalization, aggregate computation, DB tables, FTS5 indexing, or SvelteKit UI code.
- Standardized `FeedAdapter` parsing Salidzini.lv XML, Kurpirkt.lv XML, Google Shopping XML, and generic merchant CSV feeds directly into `OfferInput[]` and the existing `offers` table.
- Click-out redirector (`/go/[offerId]`) for anonymous CPC/affiliate attribution, merchant analytics, and SLA reporting (never altering the target price).
- Merchant self-service portal: store logo, verified shipping rules, pickup locations across Latvia (Rīga, Daugavpils, Liepāja, Jelgava, Valmiera), and live feed diagnostics.
- Trust signals: verified shopper reviews, warranty duration flags, and return policy badges.

---

### Layer 4 — Multi-Category Expansion & Pan-Baltic Rollout (`LV` → `LT`, `EE`)
**Goal**: Leverage the already-generalized database schema and 5-locale i18n architecture to expand horizontally across categories and geographically across the Baltics.

- **New Verticals (Zero Schema Migrations Required)**:
  - **Consumer Electronics**: smartphones, laptops, tablets, headphones, smartwatches, TVs.
  - **Home & Kitchen Appliances**: espresso machines, robot vacuums, dishwashers, washing machines, air fryers.
  - **Baby & Family Gear**: strollers, car seats, baby monitors, diapers (unit-price comparison per piece).
  - **Tools & Garden**: cordless drills, lawnmowers, pressure washers, batteries.
  - *All new verticals simply insert rows into `categories`, `attribute_definitions`, `category_attributes`, and their translation tables.*
- **Geographic Rollout**:
  - **Lithuania (`LT`)**: Flip `countries.is_active = true` for `LT` (default locale `lt`, VAT `21%`, currency `EUR`). Onboard LT feeds & affiliate partners (e.g., `varle.lt`, `skytech.lt`, `pigu.lt`, `senukai.lt`).
  - **Estonia (`EE`)**: Flip `countries.is_active = true` for `EE` (default locale `et`, VAT `22%`, currency `EUR`). Onboard EE feeds & partners (e.g., `arvutitark.ee`, `euronics.ee`, `frog.ee`, `kaup24.ee`).
- **Cross-Border Price Comparison**:
  - Toggle *"Include cross-Baltic shipping"* on product pages so Latvian buyers can see when an Estonian or Lithuanian store is cheaper even with Baltic parcel-locker delivery (Omniva / DPD / Venipak).
- **PC Builder Compatibility Layer**:
  - Leverage shared attributes (`socket`, `ram_type`, `form_factor`) already normalized in `product_attribute_values` to verify CPU ↔ Motherboard ↔ RAM compatibility automatically.

---

## Competitor & Tech Stack Benchmark Matrix

| Platform | Region | Strengths | Weaknesses / Gaps Skops.lv Targets | Known / Typical Stack Profile |
|---|---|---|---|---|
| **Akakçe** | Turkey | Exceptional discount discovery rails (*Last Drops*, *Price Spread*, *Lowest in 6M*), dense price-history UX, aggressive cross-store matching. | Visually dense/ad-heavy; Turkey-only. | High-scale web tier, CDN-cached SSR pages, dedicated search cluster, feed-first ingestion. |
| **Cimri** | Turkey | Clean mobile-first comparison flows, strong brand/campaign landing pages. | Heavy marketing banners; less enthusiast spec depth. | Microservices, SPA/SSR hybrid frontend, search engine cluster, XML/API merchant feeds. |
| **Idealo** | DE / EU | Industry-leading trust, merchant shipping transparency, mature price alert engine, huge catalog. | Slow/heavy feel; limited Baltic store presence. | JVM/React/SSR ecosystem, Elasticsearch/OpenSearch, event-driven pricing pipeline, enterprise CDN. |
| **Geizhals** | DACH / AT / DE | Gold-standard technical spec filters, histogram sliders, enthusiast loyalty, ultra-fast table UX. | Dated aesthetic for mainstream buyers; German-centric. | Lean server-rendered HTML/Perl/Go heritage, highly indexed relational spec queries, direct merchant feeds. |
| **Salidzini.lv** | Latvia | Deep historical LV store coverage & merchant familiarity. | Older 2000s visual design, limited canonical product deduplication (duplicate rows per store), minimal price-history UX, no modern multi-language switcher. | Traditional PHP/SQL monolith, merchant XML feeds, keyword search. |
| **Skops.lv** | **Baltics (LV → LT, EE)** | **Calm Baltic design**, Akakçe discovery rails, Geizhals-grade dynamic spec filtering, canonical MPN/EAN matching, transparent 6M charts, instant 5-locale UI. | MVP starts with 6 PC categories & accessible stores; needs Phase 2/3 XML feeds for Cloudflare-gated leaders. | **SvelteKit 2 + Svelte 5 + Tailwind v4 + Drizzle ORM + libSQL/SQLite (FTS5) → PostgreSQL.** |

---

## Data Acquisition Strategy (Before Official XML Feeds)

When merchant XML feeds are not yet signed, Skops.lv uses a clean, ethical, 4-stage pipeline:

1. **Compliance & Discovery**:
   - Fetch `/robots.txt` and `/sitemap.xml` first.
   - Prefer server-rendered category HTML and embedded `application/ld+json` (`schema.org/Product` / `Offer`) structured metadata where present.
   - Enforce `>= 500 ms` per-domain delay and skip any `403`, `429`, Cloudflare, or CAPTCHA response immediately.
2. **Attribute & Identifier Extraction**:
   - Parse brand, EAN/GTIN (13-digit checksum verified), and manufacturer part number (MPN) from titles, breadcrumbs, URLs, and product snippets.
   - Extract normalized category attributes matching `attribute_definitions` (`screen_size_in`, `refresh_rate_hz`, `vram_gb`, `socket`, `capacity_gb`, etc.).
3. **Canonical Deduplication**:
   - Tier 1: Exact `gtin_ean` match.
   - Tier 2: `brand` + normalized `mpn` match (stripping whitespace/dashes).
   - Tier 3: High-precision `brand` + model-signature token similarity guarded against variant collisions (capacity, VRAM, size, DDR generation, chipset suffix).
4. **History Initialization & Ongoing Snapshots**:
   - Every scrape writes today's **real** market min/avg price with `is_synthetic = false`.
   - Initial 180-day backfill points are inserted with `is_synthetic = true` and visibly distinguished in the UI so users get immediate chart context with zero deception. As real daily crawls accumulate, synthetic points naturally age out of the `1W` → `1M` → `6M` → `1Y` windows.

---

## Production Scaling Path

The MVP architecture was intentionally designed with **drop-in upgrade seams** so scaling does not require rewriting application code:

| Concern | MVP (`0–5k` products) | Growth (`5k–100k` products) | Scale (`100k–2M+` products, Pan-Baltic) |
|---|---|---|---|
| **Primary Database** | SQLite / libSQL (`file:./data/skops.db`, WAL) | **Managed PostgreSQL** (Drizzle schema translates 1:1 from `sqlite-core` to `pg-core`) | PostgreSQL primary + read replicas; partitioned `price_history` (TimescaleDB or monthly range partitions) |
| **Full-Text Search** | SQLite **FTS5** (`products_fts` + BM25) | **Meilisearch** or **Typesense** (typo tolerance, faceted counts, instant autocomplete) | Distributed Typesense / OpenSearch cluster with per-locale analyzers (`lv`, `lt`, `et`, `ru`, `en`) |
| **Caching Layer** | In-process / HTTP `Cache-Control` headers | **Redis** (homepage rails, category facet counts, rate-limit tokens) | Redis Cluster + stale-while-revalidate edge caching |
| **Ingestion & Jobs** | CLI script (`npm run scrape`) + system cron | **BullMQ** (Redis-backed workers) with per-domain concurrency limiters & retries | Dedicated worker pool (XML feed parsers + polite crawlers + alert dispatcher + ML matcher) |
| **Delivery & Edge** | Single `@sveltejs/adapter-node` container | Docker + **Cloudflare CDN** (cache SSR category/product pages, purge on price delta) | Multi-region edge cache + auto-scaled Node SSR pods + image resizing proxy (AVIF/WebP) |
| **Email & Alerts** | Session DB table (demo CRUD) | **Resend / Postmark** transactional queue | Event-driven notification fan-out (email, Telegram, Web Push) with user preference center |
