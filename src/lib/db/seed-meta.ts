import { pathToFileURL } from 'node:url';
import { client, ensureDbInitialized } from './index';
import type { AttributeDataType } from './schema';
import type { Locale } from '$lib/i18n/locales';

type LocalizedPair = Record<Locale, { name: string; description: string }>;
type LocalizedLabel = Record<Locale, { label: string; unitLabel?: string | null }>;

export interface CountrySeed {
	code: string;
	currency: string;
	vatRate: number;
	defaultLocale: Locale;
	isActive: boolean;
}

export interface CategorySeed {
	slug: string;
	parentSlug: string | null;
	icon: string;
	displayOrder: number;
	translations: LocalizedPair;
}

export interface AttributeSeed {
	key: string;
	dataType: AttributeDataType;
	unit: string | null;
	isFilterable: boolean;
	isQuickChip: boolean;
	displayOrder: number;
	translations: LocalizedLabel;
}

export const COUNTRY_SEEDS: CountrySeed[] = [
	{ code: 'LV', currency: 'EUR', vatRate: 0.21, defaultLocale: 'lv', isActive: true },
	{ code: 'LT', currency: 'EUR', vatRate: 0.21, defaultLocale: 'lt', isActive: false },
	{ code: 'EE', currency: 'EUR', vatRate: 0.22, defaultLocale: 'et', isActive: false }
];

export const CATEGORY_SEEDS: CategorySeed[] = [
	{
		slug: 'pc-parts',
		parentSlug: null,
		icon: 'cpu',
		displayOrder: 0,
		translations: {
			lv: {
				name: 'Datoru komponentes',
				description: 'Salīdzini datoru komponenšu un monitoru cenas Latvijas internetveikalos.'
			},
			en: {
				name: 'PC Components',
				description: 'Compare PC hardware and monitor prices across Latvian online stores.'
			},
			lt: {
				name: 'Kompiuterių komponentai',
				description: 'Palyginkite kompiuterių dalių ir monitorių kainas internetinėse parduotuvėse.'
			},
			et: {
				name: 'Arvutikomponendid',
				description: 'Võrdle arvutikomponentide ja monitoride hindu e-poodides.'
			},
			ru: {
				name: 'Комплектующие ПК',
				description: 'Сравнивайте цены на комплектующие для ПК и мониторы в интернет-магазинах.'
			}
		}
	},
	{
		slug: 'monitors',
		parentSlug: 'pc-parts',
		icon: 'monitor',
		displayOrder: 1,
		translations: {
			lv: {
				name: 'Monitori',
				description: 'IPS, OLED un VA monitori spēlēm, darbam un grafikai.'
			},
			en: {
				name: 'Monitors',
				description: 'IPS, OLED and VA displays for gaming, productivity and creative work.'
			},
			lt: {
				name: 'Monitoriai',
				description: 'IPS, OLED ir VA monitoriai žaidimams, darbui ir grafikai.'
			},
			et: {
				name: 'Monitorid',
				description: 'IPS, OLED ja VA monitorid mängimiseks, tööks ja loometööks.'
			},
			ru: {
				name: 'Мониторы',
				description: 'Мониторы IPS, OLED и VA для игр, работы и графики.'
			}
		}
	},
	{
		slug: 'gpus',
		parentSlug: 'pc-parts',
		icon: 'gpu',
		displayOrder: 2,
		translations: {
			lv: {
				name: 'Videokartes',
				description: 'NVIDIA GeForce RTX, AMD Radeon RX un Intel Arc videokartes.'
			},
			en: {
				name: 'Graphics Cards',
				description: 'NVIDIA GeForce RTX, AMD Radeon RX and Intel Arc GPUs.'
			},
			lt: {
				name: 'Vaizdo plokštės',
				description: 'NVIDIA GeForce RTX, AMD Radeon RX ir Intel Arc vaizdo plokštės.'
			},
			et: {
				name: 'Videokaardid',
				description: 'NVIDIA GeForce RTX, AMD Radeon RX ja Intel Arc graafikakaardid.'
			},
			ru: {
				name: 'Видеокарты',
				description: 'Видеокарты NVIDIA GeForce RTX, AMD Radeon RX и Intel Arc.'
			}
		}
	},
	{
		slug: 'cpus',
		parentSlug: 'pc-parts',
		icon: 'cpu',
		displayOrder: 3,
		translations: {
			lv: {
				name: 'Procesori',
				description: 'AMD Ryzen un Intel Core galddatoru procesori.'
			},
			en: {
				name: 'Processors',
				description: 'AMD Ryzen and Intel Core desktop processors.'
			},
			lt: {
				name: 'Procesoriai',
				description: 'AMD Ryzen ir Intel Core staliniai procesoriai.'
			},
			et: {
				name: 'Protsessorid',
				description: 'AMD Ryzen ja Intel Core lauaarvutite protsessorid.'
			},
			ru: {
				name: 'Процессоры',
				description: 'Настольные процессоры AMD Ryzen и Intel Core.'
			}
		}
	},
	{
		slug: 'ram',
		parentSlug: 'pc-parts',
		icon: 'memory-stick',
		displayOrder: 4,
		translations: {
			lv: {
				name: 'Operatīvā atmiņa',
				description: 'DDR4 un DDR5 operatīvās atmiņas moduļi un komplekti.'
			},
			en: {
				name: 'Memory (RAM)',
				description: 'DDR4 and DDR5 desktop memory kits and single modules.'
			},
			lt: {
				name: 'Operatyvioji atmintis',
				description: 'DDR4 ir DDR5 atminties rinkiniai bei moduliai.'
			},
			et: {
				name: 'Mälu (RAM)',
				description: 'DDR4 ja DDR5 töölauamälu komplektid ja moodulid.'
			},
			ru: {
				name: 'Оперативная память',
				description: 'Комплекты и модули памяти DDR4 и DDR5.'
			}
		}
	},
	{
		slug: 'ssds',
		parentSlug: 'pc-parts',
		icon: 'hard-drive',
		displayOrder: 5,
		translations: {
			lv: {
				name: 'SSD diski',
				description: 'NVMe M.2 un SATA SSD cietvielu diski.'
			},
			en: {
				name: 'SSD Drives',
				description: 'NVMe M.2 and SATA solid-state drives.'
			},
			lt: {
				name: 'SSD diskai',
				description: 'NVMe M.2 ir SATA SSD kaupikliai.'
			},
			et: {
				name: 'SSD kettad',
				description: 'NVMe M.2 ja SATA pooljuhtkettad.'
			},
			ru: {
				name: 'SSD диски',
				description: 'Твердотельные накопители NVMe M.2 и SATA.'
			}
		}
	},
	{
		slug: 'motherboards',
		parentSlug: 'pc-parts',
		icon: 'circuit-board',
		displayOrder: 6,
		translations: {
			lv: {
				name: 'Pamatplates',
				description: 'ATX, micro-ATX un Mini-ITX pamatplates AM5, AM4 un LGA1700/1851.'
			},
			en: {
				name: 'Motherboards',
				description: 'ATX, micro-ATX and Mini-ITX motherboards for AM5, AM4 and Intel sockets.'
			},
			lt: {
				name: 'Pagrindinės plokštės',
				description: 'ATX, micro-ATX ir Mini-ITX pagrindinės plokštės.'
			},
			et: {
				name: 'Emaplaadid',
				description: 'ATX, micro-ATX ja Mini-ITX emaplaadid AM5, AM4 ja Intel pesadele.'
			},
			ru: {
				name: 'Материнские платы',
				description: 'Материнские платы ATX, micro-ATX и Mini-ITX для AM5, AM4 и Intel.'
			}
		}
	}
];

export const ATTRIBUTE_SEEDS: AttributeSeed[] = [
	// Monitors
	{
		key: 'screen_size_in',
		dataType: 'number',
		unit: '"',
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 10,
		translations: {
			lv: { label: 'Ekrāna izmērs', unitLabel: '"' },
			en: { label: 'Screen size', unitLabel: '"' },
			lt: { label: 'Ekrano dydis', unitLabel: '"' },
			et: { label: 'Ekraani suurus', unitLabel: '"' },
			ru: { label: 'Диагональ', unitLabel: '"' }
		}
	},
	{
		key: 'refresh_rate_hz',
		dataType: 'number',
		unit: 'Hz',
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 11,
		translations: {
			lv: { label: 'Atsvaidzes intensitāte', unitLabel: 'Hz' },
			en: { label: 'Refresh rate', unitLabel: 'Hz' },
			lt: { label: 'Atnaujinimo dažnis', unitLabel: 'Hz' },
			et: { label: 'Värskendussagedus', unitLabel: 'Hz' },
			ru: { label: 'Частота обновления', unitLabel: 'Гц' }
		}
	},
	{
		key: 'panel_type',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 12,
		translations: {
			lv: { label: 'Matricas tips', unitLabel: null },
			en: { label: 'Panel type', unitLabel: null },
			lt: { label: 'Matricos tipas', unitLabel: null },
			et: { label: 'Paneeli tüüp', unitLabel: null },
			ru: { label: 'Тип матрицы', unitLabel: null }
		}
	},
	{
		key: 'resolution',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 13,
		translations: {
			lv: { label: 'Izšķirtspēja', unitLabel: null },
			en: { label: 'Resolution', unitLabel: null },
			lt: { label: 'Raiška', unitLabel: null },
			et: { label: 'Eraldusvõime', unitLabel: null },
			ru: { label: 'Разрешение', unitLabel: null }
		}
	},
	{
		key: 'response_time_ms',
		dataType: 'number',
		unit: 'ms',
		isFilterable: true,
		isQuickChip: false,
		displayOrder: 14,
		translations: {
			lv: { label: 'Reakcijas laiks', unitLabel: 'ms' },
			en: { label: 'Response time', unitLabel: 'ms' },
			lt: { label: 'Reakcijos laikas', unitLabel: 'ms' },
			et: { label: 'Reageerimisaeg', unitLabel: 'ms' },
			ru: { label: 'Время отклика', unitLabel: 'мс' }
		}
	},
	// GPUs
	{
		key: 'gpu_chipset',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 20,
		translations: {
			lv: { label: 'GPU čipsets', unitLabel: null },
			en: { label: 'GPU chipset', unitLabel: null },
			lt: { label: 'GPU lustas', unitLabel: null },
			et: { label: 'GPU kiibistik', unitLabel: null },
			ru: { label: 'Чипсет GPU', unitLabel: null }
		}
	},
	{
		key: 'vram_gb',
		dataType: 'number',
		unit: 'GB',
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 21,
		translations: {
			lv: { label: 'Video atmiņa (VRAM)', unitLabel: 'GB' },
			en: { label: 'Video memory (VRAM)', unitLabel: 'GB' },
			lt: { label: 'Vaizdo atmintis (VRAM)', unitLabel: 'GB' },
			et: { label: 'Videomälu (VRAM)', unitLabel: 'GB' },
			ru: { label: 'Видеопамять (VRAM)', unitLabel: 'ГБ' }
		}
	},
	{
		key: 'memory_type',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: false,
		displayOrder: 22,
		translations: {
			lv: { label: 'Atmiņas tips', unitLabel: null },
			en: { label: 'Memory type', unitLabel: null },
			lt: { label: 'Atminties tipas', unitLabel: null },
			et: { label: 'Mälu tüüp', unitLabel: null },
			ru: { label: 'Тип памяти', unitLabel: null }
		}
	},
	// CPUs & Motherboards shared
	{
		key: 'socket',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 30,
		translations: {
			lv: { label: 'Ligzda (Socket)', unitLabel: null },
			en: { label: 'Socket', unitLabel: null },
			lt: { label: 'Lizdas (Socket)', unitLabel: null },
			et: { label: 'Pesa (Socket)', unitLabel: null },
			ru: { label: 'Сокет', unitLabel: null }
		}
	},
	{
		key: 'core_count',
		dataType: 'number',
		unit: 'cores',
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 31,
		translations: {
			lv: { label: 'Kodolu skaits', unitLabel: 'kod.' },
			en: { label: 'Core count', unitLabel: 'cores' },
			lt: { label: 'Branduolių skaičius', unitLabel: 'br.' },
			et: { label: 'Tuumade arv', unitLabel: 'tuuma' },
			ru: { label: 'Количество ядер', unitLabel: 'ядер' }
		}
	},
	{
		key: 'base_clock_ghz',
		dataType: 'number',
		unit: 'GHz',
		isFilterable: true,
		isQuickChip: false,
		displayOrder: 32,
		translations: {
			lv: { label: 'Bāzes takts frekvence', unitLabel: 'GHz' },
			en: { label: 'Base clock', unitLabel: 'GHz' },
			lt: { label: 'Bazinis dažnis', unitLabel: 'GHz' },
			et: { label: 'Baastakt', unitLabel: 'GHz' },
			ru: { label: 'Базовая частота', unitLabel: 'ГГц' }
		}
	},
	// RAM & Motherboards shared
	{
		key: 'ram_type',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 40,
		translations: {
			lv: { label: 'RAM tips', unitLabel: null },
			en: { label: 'RAM type', unitLabel: null },
			lt: { label: 'RAM tipas', unitLabel: null },
			et: { label: 'RAM tüüp', unitLabel: null },
			ru: { label: 'Тип ОЗУ', unitLabel: null }
		}
	},
	// RAM & SSD shared
	{
		key: 'capacity_gb',
		dataType: 'number',
		unit: 'GB',
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 41,
		translations: {
			lv: { label: 'Ietilpība', unitLabel: 'GB' },
			en: { label: 'Capacity', unitLabel: 'GB' },
			lt: { label: 'Talpa', unitLabel: 'GB' },
			et: { label: 'Maht', unitLabel: 'GB' },
			ru: { label: 'Объём', unitLabel: 'ГБ' }
		}
	},
	{
		key: 'ram_speed_mhz',
		dataType: 'number',
		unit: 'MHz',
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 42,
		translations: {
			lv: { label: 'Atmiņas frekvence', unitLabel: 'MHz' },
			en: { label: 'Memory speed', unitLabel: 'MHz' },
			lt: { label: 'Atminties dažnis', unitLabel: 'MHz' },
			et: { label: 'Mälu kiirus', unitLabel: 'MHz' },
			ru: { label: 'Частота памяти', unitLabel: 'МГц' }
		}
	},
	{
		key: 'kit_modules',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: false,
		displayOrder: 43,
		translations: {
			lv: { label: 'Komplekts', unitLabel: null },
			en: { label: 'Kit modules', unitLabel: null },
			lt: { label: 'Rinkinys', unitLabel: null },
			et: { label: 'Komplekt', unitLabel: null },
			ru: { label: 'Комплект', unitLabel: null }
		}
	},
	// SSD
	{
		key: 'interface_type',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 50,
		translations: {
			lv: { label: 'Interfeiss', unitLabel: null },
			en: { label: 'Interface', unitLabel: null },
			lt: { label: 'Sąsaja', unitLabel: null },
			et: { label: 'Liides', unitLabel: null },
			ru: { label: 'Интерфейс', unitLabel: null }
		}
	},
	// SSD & Motherboards shared
	{
		key: 'form_factor',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 51,
		translations: {
			lv: { label: 'Formas faktors', unitLabel: null },
			en: { label: 'Form factor', unitLabel: null },
			lt: { label: 'Formos faktorius', unitLabel: null },
			et: { label: 'Vormitegur', unitLabel: null },
			ru: { label: 'Форм-фактор', unitLabel: null }
		}
	},
	// Motherboards
	{
		key: 'chipset',
		dataType: 'enum',
		unit: null,
		isFilterable: true,
		isQuickChip: true,
		displayOrder: 60,
		translations: {
			lv: { label: 'Čipsets', unitLabel: null },
			en: { label: 'Chipset', unitLabel: null },
			lt: { label: 'Lustų rinkinys', unitLabel: null },
			et: { label: 'Kiibistik', unitLabel: null },
			ru: { label: 'Чипсет', unitLabel: null }
		}
	}
];

export const CATEGORY_ATTRIBUTE_MAP: Record<string, string[]> = {
	monitors: ['screen_size_in', 'refresh_rate_hz', 'panel_type', 'resolution', 'response_time_ms'],
	gpus: ['gpu_chipset', 'vram_gb', 'memory_type'],
	cpus: ['socket', 'core_count', 'base_clock_ghz'],
	ram: ['ram_type', 'capacity_gb', 'ram_speed_mhz', 'kit_modules'],
	ssds: ['capacity_gb', 'interface_type', 'form_factor'],
	motherboards: ['socket', 'chipset', 'form_factor', 'ram_type']
};

export interface SeedMetadataResult {
	countries: number;
	categories: number;
	attributes: number;
	categoryIds: Record<string, number>;
	attributeIds: Record<string, number>;
}

/**
 * Idempotently initializes tables and seeds countries, categories,
 * polymorphic attribute definitions, category-attribute bindings,
 * and translations across all 5 supported locales (lv, en, lt, et, ru).
 */
export async function seedMetadata(): Promise<SeedMetadataResult> {
	await ensureDbInitialized();

	// 1. Countries
	for (const c of COUNTRY_SEEDS) {
		await client.execute({
			sql: `INSERT INTO countries (code, currency, vat_rate, default_locale, is_active)
				  VALUES (?, ?, ?, ?, ?)
				  ON CONFLICT(code) DO UPDATE SET
				    currency = excluded.currency,
				    vat_rate = excluded.vat_rate,
				    default_locale = excluded.default_locale,
				    is_active = excluded.is_active;`,
			args: [c.code, c.currency, c.vatRate, c.defaultLocale, c.isActive ? 1 : 0]
		});
	}

	// 2. Categories + translations
	const categoryIds: Record<string, number> = {};
	for (const cat of CATEGORY_SEEDS) {
		const parentId = cat.parentSlug ? (categoryIds[cat.parentSlug] ?? null) : null;
		await client.execute({
			sql: `INSERT INTO categories (parent_id, slug, icon, display_order)
				  VALUES (?, ?, ?, ?)
				  ON CONFLICT(slug) DO UPDATE SET
				    parent_id = excluded.parent_id,
				    icon = excluded.icon,
				    display_order = excluded.display_order;`,
			args: [parentId, cat.slug, cat.icon, cat.displayOrder]
		});
		const row = await client.execute({
			sql: `SELECT id FROM categories WHERE slug = ? LIMIT 1;`,
			args: [cat.slug]
		});
		const catId = Number(row.rows[0].id);
		categoryIds[cat.slug] = catId;

		for (const [locale, tr] of Object.entries(cat.translations)) {
			await client.execute({
				sql: `INSERT INTO category_translations (category_id, locale, name, description)
					  VALUES (?, ?, ?, ?)
					  ON CONFLICT(category_id, locale) DO UPDATE SET
					    name = excluded.name,
					    description = excluded.description;`,
				args: [catId, locale, tr.name, tr.description]
			});
		}
	}

	// 3. Attribute definitions + translations
	const attributeIds: Record<string, number> = {};
	for (const attr of ATTRIBUTE_SEEDS) {
		await client.execute({
			sql: `INSERT INTO attribute_definitions (key, data_type, unit, is_filterable, is_quick_chip, display_order)
				  VALUES (?, ?, ?, ?, ?, ?)
				  ON CONFLICT(key) DO UPDATE SET
				    data_type = excluded.data_type,
				    unit = excluded.unit,
				    is_filterable = excluded.is_filterable,
				    is_quick_chip = excluded.is_quick_chip,
				    display_order = excluded.display_order;`,
			args: [
				attr.key,
				attr.dataType,
				attr.unit,
				attr.isFilterable ? 1 : 0,
				attr.isQuickChip ? 1 : 0,
				attr.displayOrder
			]
		});
		const row = await client.execute({
			sql: `SELECT id FROM attribute_definitions WHERE key = ? LIMIT 1;`,
			args: [attr.key]
		});
		const attrId = Number(row.rows[0].id);
		attributeIds[attr.key] = attrId;

		for (const [locale, tr] of Object.entries(attr.translations)) {
			await client.execute({
				sql: `INSERT INTO attribute_translations (attribute_id, locale, label, unit_label)
					  VALUES (?, ?, ?, ?)
					  ON CONFLICT(attribute_id, locale) DO UPDATE SET
					    label = excluded.label,
					    unit_label = excluded.unit_label;`,
				args: [attrId, locale, tr.label, tr.unitLabel ?? null]
			});
		}
	}

	// 4. Category -> Attribute bindings
	for (const [catSlug, keys] of Object.entries(CATEGORY_ATTRIBUTE_MAP)) {
		const catId = categoryIds[catSlug];
		if (!catId) continue;
		for (let i = 0; i < keys.length; i++) {
			const attrId = attributeIds[keys[i]];
			if (!attrId) continue;
			await client.execute({
				sql: `INSERT INTO category_attributes (category_id, attribute_id, display_order)
					  VALUES (?, ?, ?)
					  ON CONFLICT(category_id, attribute_id) DO UPDATE SET
					    display_order = excluded.display_order;`,
				args: [catId, attrId, i + 1]
			});
		}
	}

	return {
		countries: COUNTRY_SEEDS.length,
		categories: CATEGORY_SEEDS.length,
		attributes: ATTRIBUTE_SEEDS.length,
		categoryIds,
		attributeIds
	};
}

declare const __IS_CRON_BUNDLE__: boolean | undefined;

// Allow direct execution via `npm run db:seed` / `tsx src/lib/db/seed-meta.ts`
const isDirectRun =
	typeof __IS_CRON_BUNDLE__ === 'undefined' &&
	process.argv[1] !== undefined &&
	import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
	seedMetadata()
		.then((res) => {
			console.log(
				`[seed-meta] Seeded ${res.countries} countries, ${res.categories} categories, ${res.attributes} attributes.`
			);
			process.exit(0);
		})
		.catch((err) => {
			console.error('[seed-meta] Failed:', err);
			process.exit(1);
		});
}
