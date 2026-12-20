# Skops.lv — Data & Internationalization Architecture

This document explains how **Skops.lv** models products, competing offers, polymorphic technical specifications, historical prices, multi-language translations (`lv`, `en`, `lt`, `et`, `ru`), and pan-Baltic markets (`LV`, `LT`, `EE`) — **without needing database migrations when launching new product categories or countries**.

---

## 1. Entity-Relationship Diagram

The schema in [`src/lib/db/schema.ts`](../src/lib/db/schema.ts) uses 15 normalized, PostgreSQL-portable tables managed with Drizzle ORM + `@libsql/client`.

```mermaid
erDiagram
    countries ||--o{ stores : hosts
    countries ||--o{ offers : scopes
    countries ||--o{ price_history : scopes

    categories ||--o{ categories : parent_of
    categories ||--o{ category_translations : translates
    categories ||--o{ category_attributes : binds
    categories ||--o{ canonical_products : classifies

    attribute_definitions ||--o{ category_attributes : assigned_to
    attribute_definitions ||--o{ attribute_translations : translates
    attribute_definitions ||--o{ product_attribute_values : typed_by

    brands ||--o{ canonical_products : manufactures

    canonical_products ||--o{ product_translations : translates
    canonical_products ||--o{ product_attribute_values : describes
    canonical_products ||--o{ offers : compares
    canonical_products ||--o{ price_history : tracks
    canonical_products ||--o{ price_alerts : alerts
    canonical_products ||--o{ favorites : saved_in

    stores ||--o{ offers : lists

    countries {
        text code PK "LV, LT, EE"
        text currency "EUR"
        real vat_rate "0.21, 0.22"
        text default_locale "lv, lt, et"
        int is_active "1=active, 0=staged"
    }

    categories {
        int id PK
        int parent_id FK "nullable root"
        text slug UK
        text icon
        int display_order
    }

    category_translations {
        int category_id PK, FK
        text locale PK "lv,en,lt,et,ru"
        text name
        text description
    }

    attribute_definitions {
        int id PK
        text key UK "e.g. refresh_rate_hz"
        text data_type "number|text|boolean|enum"
        text unit "nullable"
        int is_filterable
        int is_quick_chip
        int display_order
    }

    category_attributes {
        int category_id PK, FK
        int attribute_id PK, FK
        int display_order
    }

    attribute_translations {
        int attribute_id PK, FK
        text locale PK
        text label
        text unit_label
    }

    brands {
        int id PK
        text slug UK
        text name
        text logo_text
    }

    canonical_products {
        int id PK
        text slug UK
        int brand_id FK
        int category_id FK
        text gtin_ean
        text mpn
        text canonical_name
        text image_url
        text gallery_json
        int min_price_cents "denormalized"
        int max_price_cents "denormalized"
        int offer_count "denormalized"
        real price_drop_pct "denormalized"
        int price_spread_cents "denormalized"
        int lowest_6m_cents "denormalized"
        real popularity_score "denormalized"
        real rating
        int review_count
        text last_drop_at
        text updated_at
    }

    product_translations {
        int product_id PK, FK
        text locale PK
        text title
        text summary
    }

    product_attribute_values {
        int id PK
        int product_id FK
        int attribute_id FK
        text value_text
        real value_number
        int value_bool
    }

    stores {
        int id PK
        text slug UK
        text name
        text country_code FK
        text domain
        real rating
        int shipping_base_cents
        int free_shipping_threshold_cents
        text adapter_type "html_scrape|xml_feed|json_api"
        int is_active
    }

    offers {
        int id PK
        int product_id FK
        int store_id FK
        text country_code FK
        text external_id
        text raw_title
        text url
        int price_cents
        int shipping_cents
        int total_price_cents
        text currency
        int in_stock
        text stock_label
        text condition "new|used|refurbished"
        text data_source "live_scrape|xml_feed|api"
        text last_scraped_at
    }

    price_history {
        int id PK
        int product_id FK
        text country_code FK
        text recorded_at "YYYY-MM-DD"
        int min_price_cents
        int avg_price_cents
        int offer_count
        int is_synthetic "0=live, 1=estimate"
    }

    price_alerts {
        int id PK
        text session_id
        int product_id FK
        int target_price_cents
        text email
        text created_at
        int is_active
    }

    favorites {
        int id PK
        text session_id
        int product_id FK
        text created_at
    }
```

In addition to the 15 relational tables above, [`src/lib/db/index.ts`](../src/lib/db/index.ts) initializes a **SQLite FTS5 virtual table** (`products_fts`) with `unicode61 remove_diacritics 2` tokenization so Latvian/Lithuanian/Estonian diacritics (e.g., `ā, ē, ī, ū, š, ž, ķ, ļ, ņ`) match effortlessly with or without accents.

---

## 2. Canonical Matching, Ingestion & Aggregation Pipeline

```mermaid
flowchart TD
    A["Store Adapters<br/>(m79.lv, tet.lv, 4shop.lv, oreol.eu,<br/>euronics.lv, future XML/JSON feeds)"] --> B["Polite Fetch Layer<br/>robots.txt cache + >=650ms delay<br/>honest User-Agent; skip 403/CF"]
    B --> C["HTML / JSON-LD Parser<br/>Title, EUR price, stock,<br/>absolute image URL, raw SKU"]
    C --> D["Spec & Identity Extractor<br/>Brand, EAN/GTIN, MPN,<br/>normalized attributes"]
    D --> E{"Canonical Product Matcher"}
    E -->|"Tier 1: Exact GTIN/EAN"| F["Link to Existing<br/>canonical_products Row"]
    E -->|"Tier 2: Brand + Norm MPN"| F
    E -->|"Tier 3: Safe Token Signature"| F
    E -->|"No safe match"| G["Create New<br/>canonical_products Row"]
    F --> H["Upsert offers<br/>(store_id, external_id)<br/>price_cents + shipping_cents"]
    G --> H
    H --> I["Write product_attribute_values<br/>& product_translations"]
    I --> J["Price History Writer<br/>Today: is_synthetic = 0 (live)<br/>Backfill: is_synthetic = 1 (estimate)"]
    J --> K["recalculateProductAggregates()<br/>min/max, spread, lowest_6m,<br/>price_drop_pct, popularity_score"]
    K --> L["rebuildSearchIndex()<br/>Sync SQLite FTS5 products_fts"]
    L --> M["SvelteKit SSR + Query API<br/>(src/lib/db/queries.ts)"]
```

### Feed-Agnostic Ingestion Boundary (`OfferInput`)
All store adapters — whether today's polite HTML scrapers (`m79.lv`, `tet.lv`, `4shop.lv`, `oreol.eu`, `euronics.lv`) or Phase 2/3 official XML/CSV/JSON merchant feeds — must emit the shared **`OfferInput`** interface defined in [`src/lib/scraper/types.ts`](../src/lib/scraper/types.ts) (an alias of `ScrapedOffer` with optional `dataSource?: 'live_scrape' | 'xml_feed' | 'api'`). Because everything downstream (spec normalization, 4-tier matching, history tracking, aggregate recalculation, FTS5 indexing, and UI queries) consumes only `OfferInput`, replacing HTML scraping with official partner feeds requires **zero core-logic or schema changes**.

### Matching Guardrails (4-Tier Pipeline)
1. Exact `gtin_ean` match.
2. `brand` + normalized `mpn`.
3. `brand` + short `modelCode` (e.g., `U2725QE`, `SNV3S/2000G`).
4. High-precision signature token similarity guarded by hard variant discriminators (capacity, VRAM, screen size, DDR generation, chipset suffix), a `0.45x–2.2x` price-ratio sanity window, and a strict no-same-store-merge invariant.

### Why Denormalized Aggregates Matter
Computing `MIN(price_cents)`, `MAX(price_cents)`, `price_spread_cents`, `lowest_6m_cents`, and `price_drop_pct` across thousands of offers on every page render would slow down discovery rails and category sorts. `recalculateProductAggregates()` precomputes and indexes these columns on `canonical_products` after every scrape/feed run, making homepage and category sorting pure single-table index scans.

### Layer 2 Evolution: Per-Offer `offer_price_snapshots`
Today, `price_history` stores compact **product-level** daily aggregates (`min_price_cents`, `avg_price_cents`, `offer_count`, `is_synthetic`), keeping `1W`/`1M`/`6M`/`1Y` SVG chart queries tiny and instant. In Layer 2, an append-only **`offer_price_snapshots`** table (`offer_id`, `price_cents`, `shipping_cents`, `in_stock`, `scraped_at`) will complement `price_history` — enabling store-level anomaly auditing, fake-discount detection, and stockout tracking without slowing down public product pages.

---

## 3. Polymorphic Attribute Design (Zero-Migration Extensibility)

Instead of adding sparse category columns like `vram_gb`, `bar_pressure`, or `folded_weight_kg` onto `canonical_products`, Skops.lv uses a **typed EAV (Entity-Attribute-Value) + Category Template** pattern:

1. `attribute_definitions` defines a reusable attribute once (`key`, `data_type`, `unit`, `is_filterable`, `is_quick_chip`).
2. `category_attributes` assigns a subset of attributes to each category (and controls display order).
3. `attribute_translations` translates the label & unit into all 5 locales.
4. `product_attribute_values` stores the typed value in `value_text`, `value_number` (for range/numeric facets), or `value_bool`.

### Side-by-Side Example: Today vs. Tomorrow (Same Exact Tables)

#### Today — **Gaming Monitor** (`category: monitors`) & **Graphics Card** (`category: gpus`)

| `product` | `attribute_definitions.key` | `data_type` | Stored Column | Value | `unit` |
|---|---|---|---|---|---|
| LG UltraGear 27GS85Q | `screen_size_in` | `number` | `value_number` | `27` | `"` |
| LG UltraGear 27GS85Q | `refresh_rate_hz` | `number` | `value_number` | `180` | `Hz` |
| LG UltraGear 27GS85Q | `panel_type` | `enum` | `value_text` | `IPS` | `null` |
| LG UltraGear 27GS85Q | `resolution` | `enum` | `value_text` | `2560x1440` | `null` |
| LG UltraGear 27GS85Q | `response_time_ms` | `number` | `value_number` | `1` | `ms` |
| Gigabyte RTX 4070 Windforce OC | `gpu_chipset` | `enum` | `value_text` | `RTX 4070` | `null` |
| Gigabyte RTX 4070 Windforce OC | `vram_gb` | `number` | `value_number` | `12` | `GB` |
| Gigabyte RTX 4070 Windforce OC | `memory_type` | `enum` | `value_text` | `GDDR6X` | `null` |

#### Shared Attributes Already Reused Across Hardware Categories
- `capacity_gb` → shared by **`ram`** (`32 GB`) and **`ssds`** (`2000 GB`)
- `socket` → shared by **`cpus`** (`AM5`) and **`motherboards`** (`AM5`)
- `ram_type` → shared by **`ram`** (`DDR5`) and **`motherboards`** (`DDR5`)
- `form_factor` → shared by **`ssds`** (`M.2 2280`) and **`motherboards`** (`ATX`)

#### Tomorrow — **Espresso Machine** (`category: coffee-machines`) & **Baby Stroller** (`category: baby-strollers`)

Adding completely different verticals requires **zero `ALTER TABLE` statements** — only metadata inserts:

| `product` | `attribute_definitions.key` | `data_type` | Stored Column | Value | `unit` |
|---|---|---|---|---|---|
| De'Longhi Magnifica Evo | `pump_pressure_bar` | `number` | `value_number` | `15` | `bar` |
| De'Longhi Magnifica Evo | `built_in_grinder` | `boolean` | `value_bool` | `1` (`true`) | `null` |
| De'Longhi Magnifica Evo | `water_tank_l` | `number` | `value_number` | `1.8` | `L` |
| De'Longhi Magnifica Evo | `machine_type` | `enum` | `value_text` | `Bean-to-Cup` | `null` |
| Cybex Balios S Lux | `max_child_weight_kg` | `number` | `value_number` | `22` | `kg` |
| Cybex Balios S Lux | `stroller_weight_kg` | `number` | `value_number` | `11.7` | `kg` |
| Cybex Balios S Lux | `one_hand_fold` | `boolean` | `value_bool` | `1` (`true`) | `null` |
| Cybex Balios S Lux | `wheel_type` | `enum` | `value_text` | `All-Terrain` | `null` |

Because `getCategoryPageData()` dynamically queries `category_attributes` joined with `product_attribute_values`, sidebar filter facets, quick chips, and localized spec tables **automatically render** for Coffee Machines and Baby Strollers with zero frontend code changes.

> **Why Normalized Indexed EAV Beats Opaque JSONB**: Storing specs in typed, indexed relational columns (`idx_pav_attr_text` on `(attribute_id, value_text)` and `idx_pav_attr_num` on `(attribute_id, value_number)`) gives predictable B-tree index scans for faceted counts, range filters, and cross-category compatibility joins (`socket`, `ram_type`, `form_factor`) identically on both **SQLite/libSQL** today and **PostgreSQL** tomorrow — with strict type separation and zero schema migrations. Opaque JSONB blobs push faceting complexity into expression/GIN indexes and weaken cross-store spec normalization.

---

## 4. 1-Click Multi-Language i18n Architecture

Skops.lv supports 5 locales instantaneously without separate URL subpaths or page reloads:

| Locale Code | Native Label | `intlLocale` | Primary Role |
|---|---|---|---|
| `lv` *(default)* | Latviešu | `lv-LV` | Latvia default (`349,90 €`) |
| `en` | English | `en-GB` | International shoppers & expats (`€349.90`) |
| `lt` | Lietuvių | `lt-LT` | Lithuanian expansion & diaspora (`349,90 €`) |
| `et` | Eesti | `et-EE` | Estonian expansion & diaspora (`349,90 €`) |
| `ru` | Русский | `ru-LV` | Russian-speaking Baltic shoppers (`349,90 €`) |

### Two-Layer Translation Split

1. **Static UI Chrome** (`src/lib/i18n/messages/{lv,en,lt,et,ru}.json`):
   - Navigation, search bar, hero headlines, homepage rail titles, discount/stock/shipping badges, filter/sort controls, chart tabs, alert modal, favorites drawer, empty states, footer & data disclaimers.
   - Resolved via type-safe `t(locale, key, params?)` with deterministic fallback chain: `requested locale → lv → en → key`.
   - Prices, numbers, dates, and relative times use native `Intl.NumberFormat`, `Intl.DateTimeFormat`, and `Intl.RelativeTimeFormat` bound to `LOCALES[locale].intlLocale`.
2. **Dynamic Domain Metadata** (SQLite translation tables):
   - `category_translations` (category names & SEO descriptions)
   - `attribute_translations` (filter labels & localized units, e.g., `Hz` / `Гц`, `cores` / `kod.` / `ядер`)
   - `product_translations` (localized titles & summaries; falls back gracefully to `lv` or `canonical_products.canonical_name`)

### 1-Click Switching Flow
1. User clicks a language button in the header.
2. Frontend calls the locale endpoint (or sets the `skops_locale` cookie) and refreshes SSR data (`invalidateAll()`).
3. `hooks.server.ts` resolves the cookie via `resolveLocale()` and sets `event.locals.locale`.
4. Every SQL query (`getCategories`, `getHomepageData`, `getCategoryPageData`, `getProductDetailData`, `searchProducts`) and every `t(locale, ...)` call immediately renders in the chosen language — **keeping the exact same URL, active filters, and product page**.

> **Language-Agnostic Spec Values**: Numeric specs, units, brand names, and model numbers stay language-agnostic in `product_attribute_values` and `canonical_products`; only UI copy, category names (`category_translations`), and attribute labels (`attribute_translations`) are translated.

### Layer 2 SEO Upgrade: URL-Prefixed Localization + `hreflang`
While the cookie-based 1-click switcher delivers optimal interactive UX in the MVP, **Layer 2** will layer canonical locale URL prefixes (`/lv/...`, `/en/...`, `/lt/...`, `/et/...`, `/ru/...`) with `<link rel="alternate" hreflang="...">` annotations and per-locale XML sitemaps on top of the exact same `t()` and DB translation tables — giving search engines distinct indexable pages for every Baltic language without changing data storage.

---

## 5. Pan-Baltic Country Architecture (`LV` → `LT`, `EE`)

Country scoping is orthogonal to language: a shopper in Latvia (`LV`) can browse Latvian offers in English (`en`) or Russian (`ru`), and later a Lithuanian shopper (`LT`) can browse Lithuanian offers in Lithuanian (`lt`) or English (`en`).

| Country | Currency | VAT Rate | Default Locale | Initial Status |
|---|---|---|---|---|
| `LV` | `EUR` | `21%` | `lv` | `is_active = true` |
| `LT` | `EUR` | `21%` | `lt` | `is_active = false` *(staged)* |
| `EE` | `EUR` | `22%` | `et` | `is_active = false` *(staged)* |

**Why every `offers` and `price_history` row carries `country_code`**:
- One `canonical_products` record (e.g., *Samsung 990 PRO 2TB*, EAN `8806094670448`) is shared across the entire Baltics.
- Competing offers and price histories are strictly scoped by `country_code` so Latvian, Lithuanian, and Estonian store tables never mix accidentally — while future *Cross-Baltic Delivery* comparisons become a single `country_code IN ('LV', 'LT', 'EE')` query.

---

## 6. Indexing & Performance Notes

Key indexes already defined in [`src/lib/db/schema.ts`](../src/lib/db/schema.ts):
- `idx_products_category`, `idx_products_brand`, `idx_products_gtin`, `idx_products_mpn`
- `idx_products_min_price`, `idx_products_drop`, `idx_products_spread`, `idx_products_popularity`
- `idx_pav_product_attr` (unique), `idx_pav_attr_text`, `idx_pav_attr_num` (fast dynamic faceting)
- `idx_offers_store_ext` (unique upsert key for scrapers & XML feeds), `idx_offers_product`, `idx_offers_country_price`
- `idx_history_product_date` (unique upsert key per product/country/day)
- `idx_favorites_session_product` (unique), `idx_alerts_session`
- `products_fts` (SQLite FTS5 virtual table with `unicode61 remove_diacritics 2`)
