#!/usr/bin/env node
/**
 * Zero-SSH production cron entrypoint for Skops.lv (Hostinger Business Node.js Cron Jobs).
 * Runs directly with `node scripts/cron-scrape.mjs` — zero external dependencies.
 *
 * Flags:
 *   --dry-run   Verify .env loading, lockfile handling, and idempotent `db:seed` without scraping.
 *   (any other flags are forwarded directly to `scripts/scrape.ts`)
 */
import { spawnSync } from 'node:child_process';
import {
	closeSync,
	existsSync,
	mkdirSync,
	openSync,
	readFileSync,
	statSync,
	unlinkSync,
	writeSync
} from 'node:fs';
import { dirname, resolve } from 'node:path';

const STALE_LOCK_MS = 45 * 60 * 1000; // 45 minutes
const cwd = process.cwd();

function loadEnvFile(filePath) {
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

function acquireLock(lockPath) {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			const fd = openSync(lockPath, 'wx');
			writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
			closeSync(fd);
			return true;
		} catch (err) {
			if (err && err.code === 'EEXIST') {
				let ageMs = 0;
				try {
					ageMs = Date.now() - statSync(lockPath).mtimeMs;
				} catch {
					// Lock disappeared between open and stat; retry once
					continue;
				}
				if (ageMs < STALE_LOCK_MS) {
					const ageMin = (ageMs / 60000).toFixed(1);
					console.log(
						`[cron-scrape] Skipping run: active lock (${ageMin}m old) at ${lockPath}`
					);
					return false;
				}
				console.warn(
					`[cron-scrape] Removing stale lock (${(ageMs / 60000).toFixed(1)}m old) at ${lockPath}`
				);
				try {
					unlinkSync(lockPath);
				} catch {
					// ignore race condition
				}
				continue;
			}
			throw err;
		}
	}
	console.log(`[cron-scrape] Could not acquire lock at ${lockPath}; skipping.`);
	return false;
}

function runTsxScript(scriptRelPath, extraArgs = []) {
	const scriptPath = resolve(cwd, scriptRelPath);
	const tsxCli = resolve(cwd, 'node_modules/tsx/dist/cli.mjs');

	if (existsSync(tsxCli)) {
		const res = spawnSync(process.execPath, [tsxCli, scriptPath, ...extraArgs], {
			stdio: 'inherit',
			env: process.env,
			cwd
		});
		if (res.error) throw res.error;
		return res.status ?? 1;
	}

	const binFallback = resolve(
		cwd,
		process.platform === 'win32' ? 'node_modules/.bin/tsx.cmd' : 'node_modules/.bin/tsx'
	);
	const res = spawnSync(binFallback, [scriptPath, ...extraArgs], {
		stdio: 'inherit',
		env: process.env,
		cwd,
		shell: process.platform === 'win32'
	});
	if (res.error) throw res.error;
	return res.status ?? 1;
}

const rawArgs = process.argv.slice(2);
const dryRun = rawArgs.includes('--dry-run');
const forwardArgs = rawArgs.filter((a) => a !== '--dry-run');

// 1. Auto-load .env if DATABASE_PATH isn't already provided by the host
if (!process.env.DATABASE_PATH) {
	loadEnvFile(resolve(cwd, '../../config/.env'));
	loadEnvFile(resolve(cwd, '.env'));
}

// 2. Ensure DB parent directory exists & acquire stale-safe atomic lockfile
const dbPath = resolve(cwd, process.env.DATABASE_PATH || 'data/skops.db');
mkdirSync(dirname(dbPath), { recursive: true });
const lockPath = `${dbPath}.scrape.lock`;

if (!acquireLock(lockPath)) {
	process.exit(0);
}

let exitCode = 0;
try {
	console.log(
		`[cron-scrape] ${new Date().toISOString()} | db=${dbPath} | mode=${dryRun ? 'dry-run' : 'live'}`
	);

	// 3. Idempotent metadata seed
	const seedCode = runTsxScript('src/lib/db/seed-meta.ts');
	if (seedCode !== 0) {
		console.error(`[cron-scrape] db:seed failed with exit code ${seedCode}`);
		exitCode = seedCode;
	} else if (dryRun) {
		console.log('[cron-scrape] Dry run complete — skipping live scrape.');
	} else {
		// 4. Live scrape + matching + market-wide price history + FTS5 rebuild
		const scrapeCode = runTsxScript('scripts/scrape.ts', forwardArgs);
		if (scrapeCode !== 0) {
			console.error(`[cron-scrape] scrape failed with exit code ${scrapeCode}`);
			exitCode = scrapeCode;
		} else {
			console.log(`[cron-scrape] ${new Date().toISOString()} | Completed cleanly.`);
		}
	}
} finally {
	try {
		unlinkSync(lockPath);
	} catch {
		// ignore if already removed
	}
}

process.exit(exitCode);
