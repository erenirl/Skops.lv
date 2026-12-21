/**
 * Runs before any DB module import so Hostinger's `hbuilds/config/.env` (or local `.env`)
 * is loaded before `src/lib/db/index.ts` reads `process.env.DATABASE_PATH`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadEnvFile(filePath: string): boolean {
	if (!existsSync(filePath)) return false;
	const raw = readFileSync(filePath, 'utf8');
	let loaded = 0;
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith('#')) continue;
		const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
		const eqIdx = withoutExport.indexOf('=');
		if (eqIdx <= 0) continue;
		const key = withoutExport.slice(0, eqIdx).trim();
		if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
		let val = withoutExport.slice(eqIdx + 1).trim();
		if (
			(val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
			(val.startsWith("'") && val.endsWith("'") && val.length >= 2)
		) {
			val = val.slice(1, -1);
		}
		process.env[key] = val;
		loaded++;
	}
	console.log(`[cron-scrape] Loaded ${loaded} env var(s) from ${filePath}`);
	return true;
}

if (!process.env.DATABASE_PATH) {
	const cwd = process.cwd();
	loadEnvFile(resolve(cwd, '../../config/.env'));
	loadEnvFile(resolve(cwd, '.env'));
}
