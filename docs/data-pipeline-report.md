# Skops.lv — Data Pipeline, Search, Faceting & Hybrid LLM Normalization Report (Track B)

> **Status**: Research & architecture report only — **zero code or database changes applied**.
> **Audit date**: 2026-12-20
> **Audited snapshot**: `data/skops.db` (read-only `SELECT` audit; **1,645 canonical products**, **1,760 live offers**, **5 active LV stores**).
> **Scope**: Track B.1 (Search Normalization & Indexing), Track B.2 (Dynamic Facets & Sub-Category Derivation), Track B.3 (Pre-XML vs. Post-XML Normalization & Fast LLM Evaluation).

---

## 1. Executive Summary & Live DB Audit Findings

All three user-reported UX issues trace directly to **three compounding root causes** in the deterministic text pipeline, FTS5 indexing, and category facet query — **plus** several silent data-quality bugs uncovered during the read-only audit of `data/skops.db`:

| User Screenshot / Symptom | Exact Root Cause in Code | Live DB Impact |
|---|---|---|
| Search **`"RTX 3060"`** returns **4** cards (`#3250, #3335, #4084, #4363`) | `buildFtsQuery()` ([queries.ts:1064](file:///c:/Workspace/AGY/skops.lv/src/lib/db/queries.ts#L1064)) splits strictly on whitespace; `products_fts` ([index.ts:212](file:///c:/Workspace/AGY/skops.lv/src/lib/db/index.ts#L212)) uses `unicode61`, which keeps `RTX3060` as a single token and `RTX` / `3060` as two tokens. | **100% divergence** (`0` overlap across `6` total 3060-family products). Searching `"RTX 3060"` misses both `RTX3060` cards (`#3239` Palit, `#3395` ASUS truncated `"RTX 306"`). |
| Search **`"RTX3060"`** returns **2 different** cards (`#3239, #3395`) | Compact query `"RTX3060"*` cannot match spaced `"RTX 3060"` tokens. | Same 100% split affects **`2TB` vs `2 TB` (100%)**, **`4TB` vs `4 TB` (100%)**, **`240Hz` vs `240 Hz` (100%)**, **`7800X3D` vs `7800 X3D` (100%)**, **`RTX 5060 Ti` vs `RTX5060Ti` (96%)**, **`RTX 5090` vs `RTX5090` (90%)**. |
| GPU sidebar shows duplicate **`GT 1030` (3)** + **`GT1030` (3)**, **`RTX5060Ti` (4)**, and **missing `RTX 3060 Ti`** | 1) `extractGpuAttrs()` ([spec-extractor.ts:305](file:///c:/Workspace/AGY/skops.lv/src/lib/scraper/spec-extractor.ts#L305)) collapses whitespace without inserting an alpha↔digit space (`RTX3060` stays `RTX3060`). 2) `getCategoryPageData()` ([queries.ts:720](file:///c:/Workspace/AGY/skops.lv/src/lib/db/queries.ts#L720)) hardcodes **`LIMIT 20`** on facet values ordered by count. | **10 duplicate variant groups** in `gpus.gpu_chipset` fragment **121 / 201 GPUs (60.2%)** (`45` raw values → `34` canonical). `LIMIT 20` silently drops **25 GPU chipsets (31 GPUs, 15.4%)**, including **`RTX 3060 Ti` (rank #36)** and **`RTX3060` (rank #24)**. |

### Key Recommendation at a Glance

**Adopt a Hybrid Deterministic + Content-Hash-Cached Fast LLM Fallback architecture** — *not* pure rule-based regex patching and *not* LLM-first:
1. **Immediate (deterministic, zero LLM cost)**: Fix Track B.1 (dual-form alpha↔digit search normalization + unit/synonym tokens + `gtin_ean`/`raw_title` indexing), Track B.2 (canonical value normalizers + remove `LIMIT 20` silent truncation + automated model-family facets), and the 4 high-impact bugs found below (`m79` `screen_size_in` rounding that blocked **14 exact-MPN monitor merges**, brand cleanup, `RTX` spacing, and embedded RAM-speed extraction).
2. **Pre-XML / Long-Tail Layer (Hybrid Fast LLM Fallback)**: Route **only** low-confidence / missing-core-spec / truncated / ambiguous-match offers (currently ~25–35% of scraped offers, shrinking to **<5–10%** once XML/CSV merchant feeds arrive) through a strict JSON-schema fast LLM with **SQLite/PostgreSQL content-hash caching** and **deterministic post-validation guardrails**.
   - **Cost**: **~€0.07–€0.14/month** (MVP, 1,760 offers) and **~€1.66–€4.97/month** (Pan-Baltic 50,000 offers at 85–95% cache hit rate on a budget fast model).

---

### 1.1 Live Catalog Snapshot (`data/skops.db`)

| Metric | Value | Notes |
|---|---:|---|
| Active canonical products (`offer_count > 0`) | **1,645** | Same count in `products_fts` (`1,645`) |
| Total offers (`data_source = 'live_scrape'`) | **1,760** | 0 XML/API feeds yet |
| Single-store / 2-store / 3-store products | **1,535 / 105 / 5** | 110 multi-store matched (`6.7%` of catalog) |
| Products with HTTPS image | **1,637** (`99.5%`) | 8 missing |
| Products with `gtin_ean` | **1** (`0.06%`) | Critical gap prior to XML/CSV feeds |
| Products with `mpn` | **1,442** (`87.7%`) | Store variance is huge (see below) |
| `price_history` rows (`is_synthetic = 0` / `1`) | **1,645 / 62,510** | Live snapshot `2026-12-20`; backfill `2026-06-23`–`2026-12-19` |

**Per-Category Breakdown:**

| Category | Products | Offers | ≥2 Stores | ≥3 Stores | `gtin_ean` % | `mpn` % |
|---|---:|---:|---:|---:|---:|---:|
| `monitors` | 471 | 527 | 55 | 1 | 0.0% | 99.6% |
| `gpus` | 228 | 235 | 7 | 0 | 0.4% | 87.7% |
| `cpus` | 199 | 211 | 11 | 1 | 0.0% | 85.9% |
| `ram` | 204 | 208 | 4 | 0 | 0.0% | 83.8% |
| `ssds` | 256 | 264 | 6 | 2 | 0.0% | 82.0% |
| `motherboards` | 287 | 315 | 27 | 1 | 0.0% | 77.0% |

**Per-Store Identifier Coverage (explaining match asymmetry):**

| Store | Offers | Linked Products Missing `mpn` | Missing `mpn` % | Missing `gtin_ean` % |
|---|---:|---:|---:|---:|
| `m79` | 1,070 | 5 | 0.5% | 99.9% |
| `tet` | 234 | 0 | 0.0% | 100.0% |
| `4shop` | 204 | **132** | **64.7%** | 99.5% |
| `oreol` | 171 | **66** | **38.6%** | 100.0% |
| `euronics` | 81 | 0 | 0.0% | 100.0% |

> **Key insight**: `4shop` (64.7% missing MPN) and `oreol` (38.6% missing MPN) account for **97.5%** of all missing-MPN offers (`198 / 203`). Because `gtin_ean` is absent on **99.94%** of offers, cross-store matching currently lives or dies on scraped MPNs and messy title parsing.

**Language & Script Mix (`offers.raw_title`):**
- **261 / 1,760** (`14.8%`) contain Latvian diacritics (`āčēģīķļņšūž`).
- **326 / 1,760** (`18.5%`) contain Latvian hardware keywords (`videokarte`, `grafikas karte`, `monitors`, `procesors`, `atmiņa`, `mātesplate`, etc.).
- **0 / 1,760** contain Cyrillic today — but Russian/Lithuanian/Estonian titles **will** appear as additional merchants and LT/EE stores onboard.

---

### 1.2 Search Tokenization Audit (`products_fts` via current `buildFtsQuery()`)

Measured directly against `products_fts` using the exact query builder from [queries.ts:1064-1073](file:///c:/Workspace/AGY/skops.lv/src/lib/db/queries.ts#L1064-L1073):

| Query A | Hits A | Query B | Hits B | Overlap | Only A | Only B | Union | Divergence % |
|---|---:|---|---:|---:|---:|---:|---:|---:|
| **`RTX 3060`** | 4 | **`RTX3060`** | 2 | **0** | 4 | 2 | 6 | **100%** |
| **`RTX 3060 Ti`** | 1 | **`RTX3060Ti`** | 0 | **0** | 1 | 0 | 1 | **100%** |
| **`RTX 5060 Ti`** | 24 | **`RTX5060Ti`** | 4 | 1 | 23 | 3 | 27 | **96%** |
| **`RTX 5090`** | 19 | **`RTX5090`** | 4 | 2 | 17 | 2 | 21 | **90%** |
| **`RTX 5070 Ti`** | 10 | **`RTX5070Ti`** | 0 | **0** | 10 | 0 | 10 | **100%** |
| **`RTX 5080`** | 15 | **`RTX5080`** | 0 | **0** | 15 | 0 | 15 | **100%** |
| **`GT 1030`** | 5 | **`GT1030`** | 3 | 2 | 3 | 1 | 6 | **67%** |
| **`RX 9070`** | 26 | **`RX9070`** | 9 | 8 | 18 | 1 | 27 | **70%** |
| **`RX 7600`** | 5 | **`RX7600`** | 2 | 2 | 3 | 0 | 5 | **60%** |
| **`DDR5`** | 255 | **`DDR 5`** | 35 | 34 | 221 | 1 | 256 | **87%** |
| **`DDR4`** | 152 | **`DDR 4`** | 36 | 12 | 140 | 24 | 176 | **93%** |
| **`2TB`** | 16 | **`2 TB`** | 73 | **0** | 16 | 73 | 89 | **100%** |
| **`1TB`** | 15 | **`1 TB`** | 40 | 2 | 13 | 38 | 53 | **96%** |
| **`4TB`** | 2 | **`4 TB`** | 32 | **0** | 2 | 32 | 34 | **100%** |
| **`32GB`** | 27 | **`32 GB`** | 111 | 27 | 0 | 84 | 111 | **76%** |
| **`16GB`** | 75 | **`16 GB`** | 164 | 75 | 0 | 89 | 164 | **54%** |
| **`12GB`** | 14 | **`12 GB`** | 73 | 14 | 0 | 59 | 73 | **81%** |
| **`27"`** | 197 | **`27 inch`** | 0 | **0** | 197 | 0 | 197 | **100%** |
| **`M.2`** | 665 | **`M2`** | 3 | 3 | 662 | 0 | 665 | **100%** |
| **`PCIe 4.0`** | 52 | **`PCIe4.0`** | 0 | **0** | 52 | 0 | 52 | **100%** |
| **`PCIe 5.0`** | 53 | **`PCIe5.0`** | 0 | **0** | 53 | 0 | 53 | **100%** |
| **`AM5`** | 152 | **`AM 5`** | 49 | 14 | 138 | 35 | 187 | **93%** |
| **`LGA1700`** | 102 | **`LGA 1700`** | 10 | 10 | 92 | 0 | 102 | **90%** |
| **`LGA1851`** | 59 | **`LGA 1851`** | 9 | 9 | 50 | 0 | 59 | **85%** |
| **`7800X3D`** | 3 | **`7800 X3D`** | 0 | **0** | 3 | 0 | 3 | **100%** |
| **`9800X3D`** | 3 | **`9800 X3D`** | 0 | **0** | 3 | 0 | 3 | **100%** |
| **`6000MHz`** | 4 | **`6000 MHz`** | 10 | 4 | 0 | 6 | 10 | **60%** |
| **`144Hz`** | 3 | **`144 Hz`** | 36 | 3 | 0 | 33 | 36 | **92%** |
| **`240Hz`** | 0 | **`240 Hz`** | 17 | **0** | 0 | 17 | 17 | **100%** |
| **`4K`** | 57 | **`UHD`** | 22 | 22 | 35 | 0 | 57 | **61%** |
| **`QHD`** | 63 | **`1440p`** | 0 | **0** | 63 | 0 | 63 | **100%** |
| **`FHD`** | 69 | **`1080p`** | 0 | **0** | 69 | 0 | 69 | **100%** |
| **`videokarte`** | 7 | **`grafiskā karte`** | 0 | **0** | 7 | 0 | 7 | **100%** |
| `atmiņa` | 95 | `atmina` | 95 | 95 | 0 | 0 | 95 | 0% (works via `remove_diacritics 2`) |
| `b650` | 29 | `B650` | 29 | 29 | 0 | 0 | 29 | 0% (case-insensitive works) |
| `NVMe` | 135 | `NVME` | 135 | 135 | 0 | 0 | 135 | 0% (case-insensitive works) |

**Exact RTX 3060 / 3060 Ti records causing the screenshot split:**

| `id` | Store | `canonical_name` | `mpn` | `gpu_chipset` | Price | FTS `"RTX 3060"` | FTS `"RTX3060"` |
|---:|---|---|---|---|---:|:---:|:---:|
| `3250` | `m79` | `MSI VENTUS GeForce RTX 3060 2X 12G OC NVIDIA 12 (V397-022R)` | `V397-022R` | `RTX 3060` | €636.00 | ✓ | — |
| `3335` | `m79` | `BIOSTAR GeForce RTX 3060 Ti 8GB grafikas karte (VN3606TM82)` | `VN3606TM82` | `RTX 3060 Ti` | €487.00 | ✓ | — |
| `4084` | `4shop` | `ASUS graphics card GeForce Dual RTX 3060 12GB V2 OC - 12 GB GDDR6 OC` | `null` | `RTX 3060` | €547.59 | ✓ | — |
| `4363` | `m79` | `GIGABYTE GAMING GeForce RTX 3060 OC 12G (rev. 2 (GV-N3060GAMING OC-12GD)` | `GV-N3060GAMING OC-12GD` | `RTX 3060` | €551.00 | ✓ | — |
| `3239` | `m79` | `Palit RTX3060 Infinity 2 OC 12GB GDDR6 HDMI 3xD (NE63060U19K9-PG190L)` | `NE63060U19K9-PG190L` | `RTX3060` | €495.00 | — | ✓ |
| `3395` | `m79` | `ASUS Dual-RTX3060-12G-V2 NVIDIA GeForce RTX 306` *(truncated!)* | `DUAL-RTX3060-12G-V2` | `RTX3060` | €505.00 | — | ✓ |

Also verified in [index.ts:243-292](file:///c:/Workspace/AGY/skops.lv/src/lib/db/index.ts#L243-L292): **`products_fts` does NOT index `gtin_ean` OR competing stores' `offers.raw_title`**. When a multi-store product chooses an English canonical title (e.g. `#2804 Kingston Technology 2000G NV3 M.2 2280 NVMe SSD`), tokens appearing only in competing store listings (like `4shop`'s `"Cietais disks Kingston NV3 2TB"` or `euronics`'s `"PCIe 4.0"`) are lost from search!

---

### 1.3 Facet Fragmentation, `LIMIT 20` Truncation & Attribute Coverage

#### A. All 10 Normalized Text-Attribute Collisions (100% in `gpus.gpu_chipset`)

| Normalized Key | Fragmented Variants in `product_attribute_values` | Combined Products |
|---|---|---:|
| `rtx5060ti` | `"RTX 5060 Ti"` (23) \| `"RTX5060Ti"` (4) | 27 |
| `rtx5090` | `"RTX 5090"` (18) \| `"RTX5090"` (3) | 21 |
| `rx9070xt` | `"RX 9070 XT"` (16) \| `"RX9070XT"` (1) \| `"RX 9070XT"` (1) | 18 |
| `rtx5070` | `"RTX 5070"` (16) \| `"RTX5070"` (2) | 18 |
| `rtx5060` | `"RTX 5060"` (9) \| `"RTX5060"` (2) | 11 |
| `rtx3050` | `"RTX 3050"` (6) \| `"RTX3050"` (1) | 7 |
| `gt1030` | `"GT1030"` (3) \| `"GT 1030"` (3) | 6 |
| `rx7600` | `"RX 7600"` (4) \| `"RX7600"` (1) | 5 |
| `rtx3060` | `"RTX 3060"` (3) \| `"RTX3060"` (2) | 5 |
| `gt710` | `"GT 710"` (2) \| `"GT710"` (1) | 3 |
| **Total** | **45 raw → 34 canonical** (`11` duplicate rows eliminated) | **121 / 201 (60.2%)** |

#### B. Attributes Silently Truncated by Hardcoded `LIMIT 20` ([queries.ts:720](file:///c:/Workspace/AGY/skops.lv/src/lib/db/queries.ts#L720))

| Category.Attribute | Distinct Values | Top 20 Covers | Dropped Values | Dropped Products | Examples Silently Dropped |
|---|---:|---:|---:|---:|---|
| **`gpus.gpu_chipset`** | **45** | 170 | **25** | **31 (15.4%)** | **`RTX 3060 Ti` (1, rank #36)**, `RTX3060` (2, #24), `RTX5060` (2), `RTX5070` (2), `Arc A380` (2), `GT 240` (2), `GT 710` (2), `GTX 1650` (1), `RTX 2060` (1), `RTX 2060 SUPER` (1), `Arc B580` (1), `Arc B570` (1), `RTX 5050` (1) |
| **`monitors.screen_size_in`** | **35** | 402 | **15** | **22 (5.2%)** | `37"` (2), `43"` (2), `44"` (2), `44.5"` (2), `45"` (2), `48"` (2), `48.8"` (2), `28"` (1), `29"` (1), `57"` (1) |
| **`cpus.base_clock_ghz`** | **33** | 90 | **13** | **17 (15.9%)** | `4.1` (2), `4.9` (2), `5.3` (2), `5.4` (2), `3.3` (1), `4.4` (1), `4.5` (1), `5.5` (1), `5.6` (1) |

*(Note: `gpus.gpu_chipset` normalization alone shrinks `45 → 34` distinct values — still above 20, proving normalization AND removing `LIMIT 20` are both mandatory.)*

#### C. Attribute Extraction Coverage % Per Category

| Category | Attribute | Type | Populated / Total | Coverage % | Distinct Values | Key Missing-Spec Cause |
|---|---|---|---:|---:|---:|---|
| `monitors` | `screen_size_in` | number | 424 / 471 | 90.0% | 35 | M79 rounds `.5`/`.6`/`.8` → integers (see §1.4!) |
| `monitors` | `resolution` | enum | 218 / 471 | **46.3%** | 5 | Model-code specs absent from listing card (`2K`, `5K` unhandled) |
| `monitors` | `response_time_ms` | number | 161 / 471 | **34.2%** | 13 | Card text omits ms |
| `monitors` | `panel_type` | enum | 140 / 471 | **29.7%** | 6 | Only in product detail page / manufacturer sheet |
| `monitors` | `refresh_rate_hz` | number | 85 / 471 | **18.0%** | 12 | Missing on most Tet/M79/Euronics card titles |
| `gpus` | `memory_type` | enum | 203 / 228 | 89.0% | 5 | Workstation/old cards |
| `gpus` | `gpu_chipset` | enum | 201 / 228 | 88.2% | 45 | Missing: 8 AMD Pro/Instinct, 6 NVIDIA RTX PRO, 4 RX 3-digit (`RX 550`/`580`), 9 `R5`/`R7` |
| `gpus` | `vram_gb` | number | 192 / 228 | 84.2% | 11 | Regex allows max `\d{1,2}` + whitelist `[2..48]`, misses `64GB`/`96GB` workstation GPUs |
| `cpus` | `socket` | enum | 110 / 199 | **55.3%** | 5 | Server/older CPUs & missing titles |
| `cpus` | `base_clock_ghz` | number | 107 / 199 | **53.8%** | 33 | Title omits clock |
| `cpus` | `core_count` | number | 18 / 199 | **9.0%** | 8 | Almost never printed on retailer card titles (`Ryzen 7 9800X3D`, `i5-14400F` omit core count!) |
| `ram` | `capacity_gb` | number | 204 / 204 | 100.0% | 9 | Good |
| `ram` | `kit_modules` | enum | 204 / 204 | 100.0% | 16 | Good |
| `ram` | `ram_type` | enum | 199 / 204 | 97.5% | 3 | Minor |
| `ram` | `ram_speed_mhz` | number | 101 / 204 | **49.5%** | 14 | **60 of the 103 missing RAM products have speed embedded directly in their MPN!** (e.g. `F4-3200C16S-8GIS`, `GR3200S464L22/16G`, `IR-X3200D464L16SA/8G`) |
| `ssds` | `form_factor` | enum | 227 / 256 | 88.7% | 4 | SAS/SFF enterprise drives |
| `ssds` | `capacity_gb` | number | 223 / 256 | 87.1% | 15 | Truncated titles |
| `ssds` | `interface_type` | enum | 166 / 256 | **64.8%** | 4 | SAS drives & bare titles |
| `motherboards` | `socket` | enum | 269 / 287 | 93.7% | 4 | Strong (chipset inference works) |
| `motherboards` | `chipset` | enum | 259 / 287 | 90.2% | 16 | Strong |
| `motherboards` | `form_factor` | enum | 235 / 287 | 81.9% | 4 | Card truncation |
| `motherboards` | `ram_type` | enum | 223 / 287 | 77.7% | 2 | LGA1700 DDR4/DDR5 ambiguity |

---

### 1.4 Cross-Store Matching Gaps & Bonus Data-Quality Defects Discovered

#### A. 14 Exact-MPN Monitor Pairs Blocked by Rigid `screen_size_in` Discriminator
In [matcher.ts:59](file:///c:/Workspace/AGY/skops.lv/src/lib/scraper/matcher.ts#L59), `hasCompatibleDiscriminators()` runs **even on Tier 2 exact MPN matches** and demands **exact string equality** on `screen_size_in`. Meanwhile, two separate store-formatting differences break it:
1. **M79 truncated/integer `.card_details` overrides decimal title size** in [spec-extractor.ts:253](file:///c:/Workspace/AGY/skops.lv/src/lib/scraper/spec-extractor.ts#L253) (`diagSpec?.[1] ?? sizeQuote?.[1]`):
   - `222V8LA/00`: `m79` `21` vs `tet` `22` (€92 vs €117)
   - `325E1C/00`: `m79` `31` vs `tet` `31.5` (€215 vs €234)
   - `32B1U3900/00`: `m79` `31` vs `tet` `31.5` (€325 vs €342)
   - `32E1N1800LA/00`: `m79` `31` vs `tet` `31.5` (€206.49 vs €225)
   - `49B2U5900CH/00`: `m79` `48` vs `tet` `49` (€889 vs €990)
   - `49B2U6900CH/00`: `m79` `48` vs `tet` `48.8` (€996 vs €1,053)
   - `63EDMAT2EU`: `m79` `23` vs `tet` `23.8` (€140 vs €144)
   - `90LM0381B01370`: `m79` `15` vs `tet` `15.6` (€165 vs €243)
   - `9H.LJMLB.QBE`: `m79` `24` vs `tet` `24.5` (€281 vs €315)
2. **Marketing class vs. true OLED/IPS panel diagonal**:
   - `67E5RAC2EU` (Lenovo Yoga Pro 27UD-10): `euronics` `27"` vs `tet` `26.5"` (€899.99 vs €990)
   - `68CEGACBEU` (Lenovo Legion Pro 27UD-10): `euronics` `27"` vs `tet` `26.5"` (€799.99 vs €666)
   - `68CFGACBEU` (Lenovo Legion Pro 27Q-10): `euronics` `27"` vs `tet` `26.5"` (€499.99 vs €423)
   - `68F1GACBEU` (Lenovo LOQ 24-10): `euronics` `24"` vs `tet` `23.8"` (€99.99 vs €99)
   - `32B1N3800/00`: `m79` `32"` vs `tet` `31.5"` (€299 vs €315)

Fixing this alone increases multi-store monitors from **55 → 69 (+25.5%)** and total multi-store products from **110 → 124 (+12.7%)** with near-zero false-positive risk!

#### B. Additional Real Unmerged Cross-Store Pairs (No MPN on `4shop`/`oreol` or Fragmented Spec)
From our cross-store similarity audit (found **20** high-confidence candidate pairs with `sim >= 0.58`, price ratio `<= 1.35`):
- **GPU**: `[m79 #3395 €505 mpn=DUAL-RTX3060-12G-V2]` `"ASUS Dual-RTX3060-12G-V2 NVIDIA GeForce RTX 306"` vs. `[4shop #4084 €548 mpn=-]` `"ASUS graphics card GeForce Dual RTX 3060 12GB V2 OC - 12 GB GDDR6 OC"` — *blocked by truncated `"306"` + `gpu_chipset` mismatch (`'RTX3060'` vs `'RTX 3060'`)*.
- **GPU**: `[m79 #3265 €446 mpn=DUAL-RTX3050-O8G-V2]` vs. `[4shop #4082 €498 mpn=-]` `"Videokarte Asus Dual NVIDIA GeForce RTX 3050 8GB"` — *missing MPN + `RTX3050` vs `RTX 3050`*.
- **GPU**: `[m79 #3300 €1,394]` `"Sapphire NITRO+ Radeon RX 9070 XT"` vs. `[4shop #4092 €1,660 mpn=-]` `"SAPPHIRE NITRO+ AMD RADEON RX 9070 XT GAMING OC 16GB PHANTOMLINK"`.
- **GPU**: `[m79 #3370 €9,733]` `"GIGABYTE AORUS GeForce RTX 5090 XTREME WATERFOR"` vs. `[4shop #4097 €10,400 mpn=-]` `"GIGABYTE AORUS GeForce RTX 5090 XTREME WATERFORCE WB 32G Graphics Card"`.
- **SSD**: `[4shop #4183 €337 mpn=-]` `"Verbatim M.2 SSD Vi560 2TB / 49365 Black"` vs. `[m79 #4323 €308 mpn=49365]` `"Vi560 S3 2TB 49365"` — *`4shop` MPN regex missed `/ 49365`*.
- **SSD**: `[m79 #3892 €32]` `"CX400 Gen2 128GB 2.5" SATA III SSDPR-CX400-128-G2"` vs. `[4shop #4168 €37 mpn=-]` `"Goodram SSD DISC 128GB CX400 G.2,5 SATA III"`.
- **Motherboard**: `[4shop #4216 €142 mpn=-]` `"GIGABYTE B550 X GAMING Motherboard"` vs. `[m79 #4342 €137]` `"B550 Gaming X V2"`.
- **Motherboard**: `[oreol #4298 €112 mpn=-]` `"AMD A520 Gigabyte A520I AC"` vs. `[m79 #4324 €109]` `"A520I AC"`.
- **Motherboard**: `[oreol #3597 €125]` `"AMD A620 Asus TUF GAMING A620M-PLUS WIFI"` vs. `[4shop #4213 €134 mpn=-]` `"ASUS Mainboard TUF Gaming A620M-Plus WiFi - Socket AM5 - AMD A620"`.
- **Monitor**: `[euronics #2739 €170 mpn=9S6-3CAA1M-003]` vs. `[tet #2835 €162 mpn=MAG 275QF E20]` — *both have valid identifiers (Euronics SKU vs MSI model name), neither linked*.

> **Important negative example (why hard discriminators + variant checks matter)**: Our audit also surfaced **near-identical wrong pairs** that MUST **NOT** merge: `ROG STRIX Z890-F` (€357) vs `Z890-A` (€303), `X870E-E` (€485) vs `X870-F` (€370) vs `X870-A` (€393), `RTX 5090 GAMING TRIO` (€8,838) vs `VENTUS 3X` (€9,058), `Apple Studio Display` new (€2,029) vs `[Mazlietots]` outlet (€1,700), and `H610M H V3 DDR4` vs `H610M H V2`. **Naïve lower Jaccard thresholds would corrupt the catalog.**

#### C. Dirty / Truncated Titles & Brand Bugs
- **Brand typo in `KNOWN_BRANDS`** ([spec-extractor.ts:68](file:///c:/Workspace/AGY/skops.lv/src/lib/scraper/spec-extractor.ts#L68)): **`'Verbatims'`** (should be `'Verbatim'`) — affects **11 SSD products**.
- **9 garbage brands extracted from first word of title** (all `oreol` listings missing `brandHint`): `'-DRV'` (2), `'1.92TB'` (1), `'3.84TB'` (1), `'512GB'` (1), `'960GB'` (1), `'8GB'` (1), `'64GB'` (1), `'24B2G530100'` (1), `'Aegis'` (1).
- **13 products with unbalanced parentheses** from M79's 48-char title truncation (where [m79.ts:109](file:///c:/Workspace/AGY/skops.lv/src/lib/scraper/adapters/m79.ts#L109) also strips trailing `...`, masking truncation in simple checks!).
- **Stray misclassified / mismatched items**:
  - `#4358` (in `monitors`): `_6981546 HP Poly Voyager Legend Headset (black, (90LM0AC0-B01970)` — a headset paired with an ASUS monitor MPN!
  - `#4359` (in `monitors`): `LG Electronics 65QNED7EB3C.AEUD (139 cm (55 col (27GX704A-B.AEU)` — mismatched TV title + 27" monitor MPN from store feed.
  - `#2961` (`tet`): `Apple Studio Display ... [Mazlietots]` — used/outlet item slipped past `[atjaunots]` / `refurb` filter.
- **4 products hitting the 140-char `cleanTitle` slice cap** (e.g. `#4350`, `#4351`, `#4355`), cutting off trailing MPN/EAN tokens.

---

## 2. Track B.1 — Generalizable Search Normalization & Indexing Architecture

Everything in Track B.1 must work **identically across all future verticals** (smartphones, laptops, appliances, power tools, TVs, audio) — **zero GPU-specific hacks**.

### 2.1 Shared Category-Agnostic Text Normalizer (`normalizeSearchText`)

Build a single pure module (e.g. `src/lib/search/normalize.ts`) used by **both** indexing (`rebuildSearchIndex`) and query parsing (`searchProducts`):

1. **Unicode & Diacritic Folding**:
   - NFKC normalization → lowercase → preserve original tokens AND emit ASCII-folded equivalents (`ā→a, č→c, ē→e, ģ→g, ī→i, ķ→k, ļ→l, ņ→n, š→s, ū→u, ž→z`, plus Lithuanian/Estonian `ąęėįųū`, `äöõü`, and Cyrillic transliteration table later for RU).
2. **Alpha ↔ Digit Boundary Splitting (the core fix)**:
   - Split any mixed letter/digit token on **all** transitions using Unicode property regexes:
     - `(\p{L})(\p{N})` → `$1 $2`
     - `(\p{N})(\p{L})` → `$1 $2`
   - Generalizable examples across verticals:
     - `RTX3060Ti` → `rtx 3060 ti`
     - `iPhone16Pro` → `iphone 16 pro`
     - `M18FPD3` → `m 18 fpd 3` *(Milwaukee drill)*
     - `S24Ultra` → `s 24 ultra`
     - `2TB` → `2 tb` | `18V` → `18 v` | `240Hz` → `240 hz` | `6000MHz` → `6000 mhz` | `7800X3D` → `7800 x 3 d`
3. **Separator Folding & Dual Representation (Spaced + Compact)**:
   - For every normalized token group (and punctuation-joined codes like `M.2`, `PCIe 4.0`, `i5-14600K`, `GV-N3060GAMING`, `SNV3S/2000G`, `USB-C`), emit **both**:
     - **Spaced form**: `rtx 3060 ti`, `m 2`, `pcie 4 0`, `2 tb`, `ddr 5`, `gv n 3060 gaming`
     - **Compact form** (separators stripped): `rtx3060ti`, `m2`, `pcie40`, `2tb`, `ddr5`, `gvn3060gaming`
   - Why both? Users search `RTX 3060`, `RTX3060`, `DDR5`, `DDR 5`, `SNV3S2000G`, `SNV3S/2000G`, `M.2`, and `M2` interchangeably. Storing both guarantees **100% recall** without fragile wildcard explosions.
4. **Compact Unit & Cross-Language Synonym Map (Small, Declarative, Vertical-Tagged)**:
   - **Generic units**: `"` / `″` / `collu` / `collas` / `inch` / `inches` → `in`; `gb` / `g` (when numeric-suffix) → `gb`; `tb` → `tb`; `hz` → `hz`; `w` / `watt` → `w`.
   - **Category-scoped bidirectional synonyms** (stored in DB table or config map):
     - Display: `4k ↔ uhd ↔ 2160p`, `qhd ↔ wqhd ↔ 1440p`, `fhd ↔ fullhd ↔ 1080p`
     - Category nouns (LV/EN/LT/ET/RU): `videokarte ↔ grafikas karte ↔ grafiska karte ↔ gpu ↔ graphics card`, `monitors ↔ monitor ↔ displejs ↔ ekranas`, `procesors ↔ cpu ↔ processor`, `atmina ↔ ram ↔ memory`, `matesplate ↔ pamatplate ↔ motherboard`.
   - **Normalization of decimals**: `31,5` ↔ `31.5`, `4,0` ↔ `4.0`.

### 2.2 Dual-Representation `products_fts` Schema

Replace the single raw-text FTS5 index with **weighted, dual-representation columns** + complete provenance coverage:

```sql
CREATE VIRTUAL TABLE products_fts USING fts5(
  product_id UNINDEXED,
  canonical_name,       -- original clean title (bm25 weight: 10.0)
  brand_name,           -- brand (weight: 6.0)
  mpn_compact,          -- stripped MPN + GTIN/EAN + modelCode (weight: 12.0)
  normalized_spaced,    -- alpha<->digit split + unit/synonym expanded (weight: 5.0)
  normalized_compact,   -- adjacent model/unit bigrams joined, e.g. rtx3060 rtx3060ti 2tb ddr5 (weight: 5.0)
  alt_offer_titles,     -- deduplicated extra tokens from ALL linked offers.raw_title (weight: 2.0)
  category_terms,       -- category slug + localized names across lv/en/lt/et/ru (weight: 3.0)
  attrs_text,           -- canonical normalized EAV attributes (weight: 4.0)
  tokenize = 'unicode61 remove_diacritics 2'
);
```

- **Exact MPN/EAN lookup fix**: Indexing `gtin_ean` + stripped `mpn` in `mpn_compact` lets shoppers paste `GV-N3060GAMING OC-12GD`, `GVN3060GAMINGOC12GD`, or a barcode and hit rank #1 instantly.
- **Query rewriting (`buildFtsQuery`)**:
  - Split query using the exact same `normalizeSearchText()`.
  - For adjacent alpha/digit pairs in the query (e.g. `["rtx", "3060"]` or `["rtx3060"]`), emit **grouped `OR` clauses** across spaced & compact forms:
    - `("rtx" AND "3060"*) OR "rtx3060"*`
    - *Result*: `"RTX 3060"` and `"RTX3060"` produce **identical hit sets** (all 6 products, ranked by `bm25()` with exact spaced/compact title matches first and `RTX 3060 Ti` still visible).
  - For exact phrase / multi-token queries where `AND` returns 0 hits, gracefully retry a **relaxed quorum / prefix query** (or fuzzy fallback) *before* falling back to `LIKE`.
- **Bonus fix for truncated titles like `#3395`**: Because `mpn_compact` holds `DUALRTX306012GV2` AND `normalized_spaced` holds `dual rtx 3060 12 g v 2`, even though M79 truncated the visible title to `"RTX 306"`, `#3395` is **still found accurately** by `"RTX 3060"`!

### 2.3 Typo / Fuzzy Fallback (MVP → Scale Seam)

| Stage | Mechanism | Latency | Complexity | When to Use |
|---|---|---|---|---|
| **MVP (≤25k products)** | **Layer 1**: Dual-rep FTS5 (`bm25` weighted). **Layer 2** *(only when Layer 1 returns `<3` hits)*: SQLite **FTS5 trigram** virtual table (`products_fts_trigram`, `tokenize='trigram'`) **OR** in-memory bounded **Damerau-Levenshtein** (edit distance ≤1 for length 4–6, ≤2 for ≥7) over unique normalized vocabulary tokens (~8k–15k distinct tokens fits in <2 MB RAM). | 1–5 ms | Low (zero extra infra, pure SQLite/Node) | Now (1,645 → ~25,000 SKUs) |
| **Scale (>25k–50k+ Pan-Baltic)** | Extract search behind a clean `SearchProvider` interface (`searchProducts`, `suggest`, `facetCounts`) → swap SQLite FTS5 for **Typesense** or **Meilisearch** (built-in typo tolerance, multilingual synonyms, instant facet counts, geo/country filtering `LV|LT|EE`, ~10–20 ms p99). | <15 ms | Medium (1 Docker container / managed ~$25–50/mo) | Phase 3 (LV+LT+EE multi-vertical catalog) |

---

## 3. Track B.2 — Automatic Dynamic Facet & Sub-Category Derivation

**Core rule**: Zero hardcoded filter value lists (e.g., never maintain a manual array of `['RTX 3060', 'RTX 3060 Ti', ...]` or `['iPhone 15', 'iPhone 16', ...]`).

### 3.1 Canonical Value Normalizers (Rule-Driven by `data_type` & Normalization Policy)

Add a `normalization_mode` / `facet_group_rule` metadata field on `attribute_definitions` (declarative, generic across categories):

| Rule Type | Behavior | Transfers Across Verticals |
|---|---|---|
| **`model_code`** | Insert space on alpha↔digit transitions for known series prefixes (`RTX3060` → `RTX 3060`), normalize modifier suffixes (`Ti`, `XT`, `XTX`, `SUPER`, `GRE`, `Pro`, `Max`, `Ultra`, `Plus`), collapse multi-spaces, strip brand prefix (`GeForce`, `Radeon`, `Intel`). Store **canonical display value** + lowercase alphanumeric **`value_key`** (`rtx5060ti`) for grouping & URL params. | GPUs (`RTX 5060 Ti`), CPUs (`i5-14600K`), Phones (`Galaxy S24 Ultra`), Tools (`M18 FPD3`), Vacuum (`V15 Detect`) |
| **`numeric_unit`** | Convert to a single canonical SI/display unit (`TB → GB`, `MHz ↔ GHz`), round only via explicit tolerance (`21.5`, `23.8`, `26.5`, `31.5`), never clobber decimal with truncated integer (`spec-extractor.ts:253` fix!). Optionally bucket continuous numeric facets into **smart range bins** (e.g. `base_clock_ghz`: `<3.0`, `3.0–3.9`, `4.0–4.9`, `5.0+` GHz; `screen_size_in`: `≤24"`, `24–27"`, `28–32"`, `34"+` ultrawide). | Monitor inches, TV inches, SSD GB, RAM MHz, Battery mAh, Drill voltage V |
| **`enum_canonical`** | Case-insensitive lookup against synonym dictionary (`WOLED`/`W-OLED` → `WOLED`, `mATX`/`Micro ATX` → `Micro-ATX`, `DDR 5` → `DDR5`). Unknown values pass through Title-Cased & flagged for review rather than dropped. | Panel types, sockets, energy classes, colors |
| **`boolean`** | Localized `Yes`/`No` via `$lib/i18n` (currently hardcoded `'Yes'`/`'No'` in [queries.ts:254](file:///c:/Workspace/AGY/skops.lv/src/lib/db/queries.ts#L254)!). | Modular PSU, WiFi, OLED, 5G |

**DB-level invariant**: Store a `value_norm` column (or `GROUP BY value_norm` in facet queries) with a single canonical `display_value` chosen deterministically (most frequent well-formatted spelling). That **mathematically prevents** duplicate facet checkboxes like `GT 1030` + `GT1030` from ever appearing again.

### 3.2 Fixing `LIMIT 20` Silent Truncation (Frequency-Tiered UX)

Replace `LIMIT 20` in [queries.ts:720](file:///c:/Workspace/AGY/skops.lv/src/lib/db/queries.ts#L720) with **two-stage facet loading**:
1. **Query returns ALL distinct normalized values** (or a generous safety cap like `LIMIT 250` — GPUs have only `34` canonical chipsets, so payload overhead is <1 KB!).
2. **Always keep currently selected filter values pinned** at the top of the facet list (even if count drops to 1 or 0 with other filters active).
3. **UI renders frequency-tiered progressive disclosure**:
   - **Initial view**: Top **8–10** values by count (clean Calm Baltic sidebar, low scroll fatigue).
   - **`"Show all (34)"` toggle** (using `$lib/i18n`): expands the full list cleanly.
   - **In-facet quick search input** (auto-shown whenever `values.length > 12`): instant client-side normalized filter (reusing alpha↔digit normalization so typing `3060` surfaces **both** `RTX 3060 (5)` **and** `RTX 3060 Ti (1)` immediately!).
   - **Dynamic facet counts** (Akakçe/Geizhals best practice, Phase 2): compute facet counts with all *other* active filters applied (disjunctive faceting), so shoppers see valid combinations before clicking.

### 3.3 Automated Sub-Category & Model-Family Derivation (Zero Hardcoded Trees)

Instead of manually curating hundreds of subcategories, derive **virtual drill-down chips / SEO landing pages** automatically from normalized attributes & frequent token n-grams:

1. **Rule 1 — Attribute Family Extraction (`parent_family` prefix)** *(works on any structured `model_code` attribute)*:
   - Pattern: `<FAMILY_PREFIX> <SERIES_DIGIT>` (e.g. from canonical `value_text`, take letters + leading generation digit(s)):
     - `RTX 5060 Ti`, `RTX 5070`, `RTX 5080`, `RTX 5090` → **Family `RTX 50`** (`87` GPUs)
     - `RTX 3050`, `RTX 3060`, `RTX 3060 Ti` → **Family `RTX 30`** (`13` GPUs)
     - `RX 9060 XT`, `RX 9070`, `RX 9070 XT`, `RX 9070 GRE` → **Family `RX 90`** (`41` GPUs)
     - `Arc A310`, `Arc A380`, `Arc A750` → **Family `Arc A`** (`5` GPUs)
   - Transfers directly to future verticals: `iPhone 16` / `iPhone 15`, `Galaxy S25` / `Galaxy S24`, `Ryzen 7` / `Ryzen 5`, `Core i5` / `Core Ultra 7`, `B650` / `X870` / `Z890`.
2. **Rule 2 — High-Signal Attribute Pairs (Auto-Discovered Quick Navigation)**:
   - Rank pairs of `(is_quick_chip attribute, value)` where product count ≥ `max(5, 3% of category)` and mutual selectivity is high:
     - `monitors`: `27" Monitors` (`~197`), `32" Monitors`, `4K Monitors` (`~57`), `QHD Monitors` (`~63`), `OLED / QD-OLED Monitors`
     - `ssds`: `1 TB NVMe`, `2 TB NVMe`, `PCIe 4.0`, `SATA III 2.5"`
     - `motherboards`: `AM5`, `LGA1700`, `B650`, `ATX`, `Micro-ATX`
     - `ram`: `DDR5 32 GB`, `DDR4 16 GB`, `DDR5 6000 MHz`
3. **Rule 3 — Unstructured Fallback via Significant Token N-Grams** *(for future categories before attributes are defined)*:
   - Compute TF-IDF / document-frequency bigrams across `canonical_name` (excluding stopwords & brand names) appearing in **3%–40%** of a category → surface candidate virtual sub-facets in an admin review view (or auto-promote when backed by `>= 8` products across `>= 2` stores).
4. **Bonus — `spec-extractor.ts` Quick Deterministic Fixes Needed Alongside Track B.2**:
   - Extract `ram_speed_mhz` from MPN patterns (`F[45]-(\d{4})`, `GR(\d{4})`, `IR-X(\d{4})`, `KF[45](\d{2})` × 100) → recovers **~60 / 103 missing RAM speeds** (`49.5% → ~79%`!).
   - Extend `extractGpuAttrs()` for `Radeon PRO W\d{4}`, `Instinct MI\d{3}`, `RTX PRO \d{4}`, `RX \d{3}`, `R5/R7 \d{3}` and allow `64`/`96` GB VRAM → raises `gpu_chipset` coverage **`88.2% → ~99%`**!
   - Fix `extractMonitorAttrs()` so **decimal diagonals from title/MPN beat truncated integer `.card_details`** (`21.5` never overwritten by `21`, `31.5` never overwritten by `31`).
   - Fix `BRAND` bug: `'Verbatims' → 'Verbatim'`, reject unit/size/numeric tokens (`960GB`, `8GB`, `3.84TB`, `-DRV`, `24B2G530100`) as brand names.
   - Add `[mazlietots]`, `\bused\b`, `\boutlet\b` to `isRelevantCategoryOffer()` condition/exclusion check.

---

## 4. Track B.3 — Pre-XML vs. Post-XML Backend Normalization & Fast LLM Evaluation

### 4.1 Recommended Hybrid Architecture

```mermaid
flowchart TD
    A["Raw Source\n(HTML Scraper OR Official XML/CSV/JSON Feed)"] --> B["OfferInput Contract\n(data_source: live_scrape | xml_feed | api)"]
    B --> C["Deterministic Parser & Normalizer\n(Brand, MPN, EAN, Alpha-Digit Split, Regex/Feed Specs)"]
    C --> D["4-Tier Deterministic Matcher\n(1. GTIN/EAN → 2. Brand+MPN → 3. ModelCode → 4. Guarded Sim)"]
    D --> E{"Confidence Gate\n(All core specs? Clean title?\nValid brand? Unambiguous match?)"}
    E -- "HIGH CONFIDENCE\n(XML feeds ~90-95% | Scraped ~65-75%)" --> H["Deterministic Validator & Guardrails\n(Allowed enums, numeric bounds, price ratio,\nno same-store merge, discriminator check)"]
    E -- "LOW CONFIDENCE / AMBIGUOUS\n(Missing core spec, truncated title,\nunknown brand, borderline match)" --> F{"Content-Hash Cache\nSHA-256(store+category+title+specLines+mpn+ean+schemaVer)"}
    F -- "CACHE HIT (85-95%)" --> H
    F -- "CACHE MISS (5-15%)" --> G["Fast LLM Fallback\n(Strict JSON Schema Output\ne.g. Flash-Lite / GPT-4.1-nano class)"]
    G --> I["Write to Cache Table\n(with model, prompt_ver, token_cost, timestamp)"]
    I --> H
    H -- "PASS" --> J["Canonical Catalog\n(canonical_products, PAVs, products_fts)\n+ Provenance Tag"]
    H -- "FAIL / LOW-CONF / REJECT" --> K["Fallback to Deterministic Output\n+ Audit Queue Flag"]
```

**Design principle**: The LLM **never** writes directly to `canonical_products` or `offers`, **never** invents prices/GTINs/URLs, and **never** runs on unchanged listings or already-structured XML fields.

### 4.2 Rigorous Strategy Comparison Matrix

| Dimension | **A. Pure Rule-Based** | **B. Hybrid: Deterministic + Cached Fast LLM Fallback** ⭐ | **C. LLM-First (Every Offer)** |
|---|---|---|---|
| **Extraction Accuracy** *(messy LV/RU/EN/LT/ET titles, truncated M79 strings)* | **75–85%** today (e.g. `core_count` 9%, `ram_speed` 49.5%, `refresh_rate` 18%, 9 garbage brands, `Verbatims` typo). Degrades sharply per new vertical/language. | **93–97%** on messy titles while keeping **100% determinism** on clean MPN/EAN/XML records. Handles Latvian/Russian/Lithuanian/Estonian prose, junk detection (`HP Poly Headset` in monitors!), and `[Mazlietots]` outlet tags effortlessly. | **94–97%** on messy titles, *but* slightly worse consistency on boring structured codes (risk of minor formatting drift across runs unless heavily validated). |
| **Variant Discrimination** *(`RTX 3060` vs `Ti`, `Z890-F` vs `Z890-A`, `8GB` vs `16GB`, `DDR4` vs `DDR5`)* | High when regex hits; fails silently when titles omit/glue specs (`RTX3060` vs `RTX 3060` blocked merge). | **Highest**: Deterministic hard discriminators + price-ratio guard (0.45–2.2×) wrap LLM output; optional Tier 4.5 LLM tie-breaker resolves borderline pairs (`sim 0.50–0.72`). | Medium-high, *only* if paired with the exact same deterministic post-validator — otherwise occasional false merges. |
| **Monthly Cost — MVP (1,760 offers, daily scrape)** | **€0.00 / mo** *(but high dev time!)* | **€0.07–€0.14 / mo** *(budget)*<br>**€0.34–€0.68 / mo** *(stronger)* | **€0.23–€0.47 / mo** *(budget, 90–95% cached)*<br>**€1.14–€2.28 / mo** *(stronger)* |
| **Monthly Cost — Pan-Baltic 50K offers (daily scrape, 85–95% cache hit)** | **€0.00 / mo** | **€1.66–€4.97 / mo** *(budget)*<br>**€8.11–€24.32 / mo** *(stronger)*<br>*(Drops to **<€1–€2/mo** once XML feeds cover 80%!)* | **€6.62–€19.87 / mo** *(budget)*<br>**€32.43–€97.29 / mo** *(stronger)*<br>*(Uncached anti-pattern: €132–€649/mo!)* |
| **Ingestion Latency** | **<1 sec** for 1,760 offers (~20–30 s for 50K). | **~8–25 sec** cold MVP (batched concurrency=10), **<2 sec** warm incremental scrape. 50K cold initial: ~3–8 min via batch API; daily delta: ~1–3 min. | **~30–90 sec** cold MVP; 50K cold: ~15–40 min (subject to rate limits & retry backoff); daily delta: ~4–10 min. |
| **Determinism & Hallucination Risk** | **100% deterministic**, zero hallucinations. | **High safety**: content-hash cache guarantees identical output for identical inputs; strict JSON schema + whitelist/bounds validator rejects any invented MPN/GTIN/enum not backed by source text. | Higher blast radius if prompt changes or provider updates model version; requires strict versioned caching + full regression suite. |
| **Long-Term Maintainability (New Verticals: Phones, Appliances, Tools)** | **Poor scaling**: every new vertical demands hundreds of lines of brittle regexes × 5 languages. | **Best ROI**: write ~20 lines of EAV definitions + simple generic numeric/unit rules; LLM automatically bridges messy retailer titles until XML feeds arrive. | Good for adding verticals fast, *but* couples core ingestion availability/cost directly to external LLM APIs. |

---

### 4.3 Transparent Cost Math (Assumptions & Recomputable Formula)

> **Unit rate assumptions** *(approximate published API list tiers, converted at `1 USD ≈ €0.92`; excludes additional prompt-caching discounts which cut input cost another ~50–75%)*:
> - **Budget fast tier** *(Gemini 2.5 Flash-Lite / GPT-4.1-nano class)*: `$0.10` / 1M input (`€0.092`), `$0.40` / 1M output (`€0.368`).
> - **Stronger fast tier** *(Gemini 2.5 Flash / GPT-4.1-mini class)*: `$0.30` / 1M input (`€0.276`), `$2.50` / 1M output (`€2.300`).
> - **Per-offer payload**: ~`400` input tokens (compact schema prompt + title + specLines + brand/price/category) + ~`140` output tokens (strict JSON).
>   - **Budget unit cost**: `400 × €0.092/1M + 140 × €0.368/1M` = **`€0.0000883 / offer`** (`€0.088` per 1,000 offers).
>   - **Stronger unit cost**: `400 × €0.276/1M + 140 × €2.300/1M` = **`€0.0004324 / offer`** (`€0.432` per 1,000 offers).

| Scenario | Offers Processed / Period | Budget Fast Tier | Stronger Fast Tier |
|---|---:|---:|---:|
| **MVP one-time cold backfill** — LLM-First (100%) | 1,760 | €0.16 | €0.76 |
| **MVP one-time cold backfill** — Hybrid (32% low-conf ≈ 560) | 560 | **€0.05** | **€0.24** |
| **MVP daily × 30d** — Uncached LLM-First *(anti-pattern)* | 52,800 | €4.66 | €22.83 |
| **MVP daily × 30d** — LLM-First @ **90% cache hit** | 5,280 | €0.47 | €2.28 |
| **MVP daily × 30d** — LLM-First @ **95% cache hit** | 2,640 | €0.23 | €1.14 |
| **MVP daily × 30d** — **Hybrid @ 90% hit (30% fallback)** | 1,584 | **€0.14** | **€0.68** |
| **MVP daily × 30d** — **Hybrid @ 95% hit (30% fallback)** | 792 | **€0.07** | **€0.34** |
| **50K Pan-Baltic one-time cold** — LLM-First (100%) | 50,000 | €4.42 | €21.62 |
| **50K Pan-Baltic one-time cold** — Hybrid (25% fallback) | 12,500 | **€1.10** | **€5.41** |
| **50K daily × 30d** — Uncached LLM-First *(anti-pattern)* | 1,500,000 | €132.48 | €648.60 |
| **50K daily × 30d** — LLM-First @ **85% cache hit** | 225,000 | €19.87 | €97.29 |
| **50K daily × 30d** — LLM-First @ **95% cache hit** | 75,000 | €6.62 | €32.43 |
| **50K daily × 30d** — **Hybrid @ 85% hit (25% fallback)** | 56,250 | **€4.97** | **€24.32** |
| **50K daily × 30d** — **Hybrid @ 95% hit (25% fallback)** | 18,750 | **€1.66** | **€8.11** |

*Note on content-hash keying*: Price and stock fluctuate daily — **do NOT include `price_cents`, `in_stock`, or `last_scraped_at` in the hash key!** Hash only immutable catalog text:
```text
content_hash = SHA-256(store_slug | category_slug | raw_title | specLines_sorted | brandHint | mpnHint | gtinEan | schema_version)
```
That keeps cache hit rates realistically at **85–95%+** during daily price refreshes (only genuinely new listings, edited titles, or schema bumps trigger a call).

### 4.4 Mandatory Guardrails for Any LLM Fallback

1. **Source-Grounding Rule**: LLM may **never** invent `gtin_ean` or `mpn` — extracted `mpn` must appear (after alphanumeric normalization) as a substring of `raw_title`, `url`, `specLines`, or `mpnHint`.
2. **Closed-Schema Validation**: Structured JSON output validated with Zod (type, min/max numeric range per attribute, enum canonicalization, title length 8–160 chars, no hallucinated currency/price fields).
3. **Never Override Official Feed Data**: When `data_source IN ('xml_feed', 'api')` supplies a non-null field (`gtin_ean`, `mpn`, `brand`, structured spec), deterministic feed values **always** win (`llm_allowed_fields` = missing fields only).
4. **Hard Matching Guards Stay Active**: LLM-extracted attributes and optional Tier 4.5 match verdicts still pass through `hasSameStore()`, `hasCompatibleDiscriminators()`, and `isPricePlausibleMatch(0.45x–2.2x)`.
5. **Provenance & Observability**: Track `extraction_source` (`feed` | `deterministic` | `llm_cached` | `llm_live`) + `llm_model` + `prompt_version` on cache rows so any extraction regression can be audited and rolled back deterministically.
6. **Zero-Downtime Fallback**: If LLM API times out, returns HTTP `429`, or exceeds a monthly budget cap, ingestion **still succeeds** using deterministic output — never blocks daily price updates.

### 4.5 Pre-XML vs. Post-XML Transition Blueprint

Because all ingestion already normalizes into `OfferInput` ([types.ts:44](file:///c:/Workspace/AGY/skops.lv/src/lib/scraper/types.ts#L44)), onboarding official merchant XML/CSV/JSON feeds (`dateks.lv`, `1a.lv`, `rdveikals.lv`, `aio.lv`, `220.lv`, `ksenukai.lv`, LT/EE stores) seamlessly **shrinks** LLM usage without changing downstream code:

| Field / Pipeline Stage | Pre-XML (HTML Scraping Today) | Post-XML (Official Merchant Feeds) |
|---|---|---|
| `gtin_ean` | 0.06% present (`1 / 1,645`) → almost useless | Typically **70–95%** present → Tier 1 exact merge handles majority of cross-store matching with **zero LLM**. |
| `mpn` & `brand` | Missing on 64.7% (`4shop`), 38.6% (`oreol`); regex errors (`Verbatims`, `960GB`) | Structured XML fields → bypass regex & LLM directly; `gtin_ean` + `mpn` become authoritative. |
| `raw_title` & Condition | Truncated at 48 chars on `m79`; `[Mazlietots]` leaks through | Full untruncated titles + explicit `condition` (`new`/`used`/`refurb`) → clean canonical names. |
| **Core Specs** (`refresh_rate_hz`, `core_count`, `panel_type`, `ram_speed_mhz`) | Often missing from category cards (**9%–50%** coverage) | Structured `<param>` / `<attribute>` tags in feeds → mapped deterministically via per-store key dictionary. |
| **Role of Fast LLM Fallback** | High value (~25–35% of scraped offers: messy titles, missing specs, junk filter, non-LV titles) | **Shrinks to <5–10%**: handles only unmapped `<param>` keys, long-tail shops without clean XML, multilingual translation/normalization, and occasional cross-store ambiguity. |
| **Search & Faceting (Track B.1 & B.2)** | **100% needed now** (independent of data source) | **100% reused unchanged** — XML feeds still write `RTX3060` vs `RTX 3060` inconsistently! |

> **Key architectural takeaway**: Official XML feeds fix **missing `gtin_ean`, truncation, and sparse attributes** — they do **NOT** fix search tokenization (`RTX3060` vs `RTX 3060`), facet duplication, or `LIMIT 20` truncation. Implementing Track B.1 + B.2 now pays off permanently.

---

## 5. Proposed Implementation Plan *(Pending User Approval — Not Yet Executed)*

### Phase 1 — High-Impact Deterministic Fixes (Zero External Dependencies, ~1 Day)
1. **New shared normalizer**: `src/lib/search/normalize.ts`
   - Unicode/diacritic fold, alpha↔digit boundary split, spaced+compact token emitter, unit & bidirectional synonym table (display/category nouns across LV/EN/LT/ET/RU), canonical `model_code` formatter.
2. **Search index & query upgrade**:
   - `src/lib/db/index.ts`: upgrade `products_fts` schema to include `mpn_compact`, `normalized_spaced`, `normalized_compact`, `alt_offer_titles`, `category_terms`, weighted `bm25()`; update `rebuildSearchIndex()` to aggregate `gtin_ean`, stripped `mpn`, and deduplicated `offers.raw_title` tokens.
   - `src/lib/db/queries.ts`: rewrite `buildFtsQuery()` to emit grouped spaced/compact `OR` clauses, plus optional bounded Levenshtein / FTS5 trigram fallback when `<3` hits.
3. **Spec extractor & matcher accuracy fixes**:
   - `src/lib/scraper/spec-extractor.ts`:
     - Normalize `gpu_chipset` spacing (`RTX3060` → `RTX 3060`, `RTX5060Ti` → `RTX 5060 Ti`, `RX9070XT` → `RX 9070 XT`, `GT1030` → `GT 1030`).
     - Prefer decimal monitor diagonal from title over M79 truncated integer `.card_details`.
     - Extract `ram_speed_mhz` from RAM MPNs (recovers ~60/103 missing RAM speeds).
     - Add workstation/older GPU patterns (`Radeon PRO W*`, `Instinct MI*`, `RTX PRO *`, `RX 5xx`, `64/96 GB` VRAM).
     - Fix `'Verbatims' → 'Verbatim'`, block size/unit tokens as brands, add `[mazlietots]` / `outlet` filter.
   - `src/lib/scraper/matcher.ts`:
     - Apply numeric tolerance (`±1.0"`) for `screen_size_in` on Tier 2 exact-MPN matches (unlocks the **14 blocked monitor matches** immediately!).
     - Normalize discriminators with the shared canonical normalizer before comparison (`rtx3060` === `rtx 3060`).
4. **Dynamic faceting & truncation fix**:
   - `src/lib/db/queries.ts`: remove `LIMIT 20` on facet query (`LIMIT 250`), group by canonical normalized key, pin selected values, localize boolean `'Yes'`/`'No'` via `$lib/i18n`, add derived `modelFamily` chips (`RTX 50`, `RTX 30`, `RX 90`, etc.).
   - Category sidebar UI component (coordinate with frontend owner): initial top 8–10 values, `"Show all (N)"` toggle, and in-facet quick search input when `values.length > 12` (using all 5 i18n JSON catalogs).
5. **Re-run & Backfill**:
   - Re-run normalization + `matchOffersToCanonical()` + `recalculateProductAggregates()` + `rebuildSearchIndex()` (or fresh `npm run scrape`).

### Phase 2 — Optional Hybrid Fast LLM Fallback Layer (~1–2 Days, Feature-Flagged)
1. **New schema table** in `src/lib/db/schema.ts` & `index.ts`:
   - `llm_extraction_cache` (`content_hash PK`, `schema_version`, `model`, `payload_json`, `input_tokens`, `output_tokens`, `created_at`).
2. **New module**: `src/lib/scraper/llm-fallback.ts`
   - Strictly gated by `ENABLE_LLM_FALLBACK=true` env flag + monthly token budget cap.
   - Confidence Gate (triggers only for missing core attributes, unknown/suspicious brands, unbalanced/truncated titles, or missing MPN on unmerged listings).
   - Strict JSON schema + source-grounding validator (never invents MPN/GTIN/price).
   - Optional Tier 4.5 pairwise ambiguity resolver for borderline cross-store pairs (`sim 0.50–0.72` with compatible discriminators & prices).
3. **Observability**: print deterministic vs. cache-hit vs. live-LLM vs. validator-rejected counts at end of `scripts/scrape.ts`.

### Phase 3 — Scale & Official XML/CSV Feed Readiness
1. Define `SearchProvider` interface seam so SQLite FTS5 can swap cleanly to **Typesense / Meilisearch** at >25K–50K pan-Baltic SKUs.
2. Add generic XML/CSV/JSON feed adapters (`dataSource: 'xml_feed' | 'api'`) mapping partner `<ean>`, `<mpn>`, `<brand>`, `<param>` directly into `OfferInput`, bypassing LLM for populated fields.
3. Add automated regression tests in `tests/` (or `scripts/verify-search-facets.ts`):
   - **Search parity assertions**: `"RTX 3060" === "RTX3060"` (6 hits each), `"2TB" === "2 TB"`, `"DDR5" === "DDR 5"`, `"144Hz" === "144 Hz"`, `"7800X3D" === "7800 X3D"`, `"M.2" === "M2"`, `"QHD"` includes `"1440p"` query.
   - **Facet invariants**: `0` normalized collisions across all categories/attributes; `RTX 3060 Ti` present in `gpus.gpu_chipset`; `0` garbage/numeric brands; `'Verbatim'` spelled cleanly.
   - **Matcher invariants**: `0` unmerged exact-MPN monitor pairs differing only by `±1.0"`; `0` same-store merges; `0` false merges on `Z890-F` vs `Z890-A`, `X870E-E` vs `X870-F`, `8GB` vs `16GB`.
   - Standard checks: `npm run check; npm run build`.
