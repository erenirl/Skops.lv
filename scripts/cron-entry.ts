/**
 * Production cron entry source bundled to `build/scripts/cron-scrape.mjs` by `scripts/build-cron.mjs`.
 * Runs inside Hostinger's `hbuilds/current/nodejs` without `src/`, `scripts/`, or `tsx`.
 *
 * Flags:
 *   --dry-run   Verify .env loading, lockfile handling, and idempotent `db:seed` without scraping.
 *   (any other flags are forwarded to `runScrape()` via `process.argv`)
 */
import './cron-env-bootstrap';
import {
	closeSync,
	mkdirSync,
	openSync,
	statSync,
	unlinkSync,
	writeSync
} from 'node:fs';
import { dirname } from 'node:path';
import { client, getResolvedDbPath } from '../src/lib/db/index';
import { seedMetadata } from '../src/lib/db/seed-meta';
import { runScrape } from './scrape';

const STALE_LOCK_MS = 45 * 60 * 1000; // 45 minutes

function acquireLock(lockPath: string): boolean {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			const fd = openSync(lockPath, 'wx');
			writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`);
			closeSync(fd);
			return true;
		} catch (err: unknown) {
			const code = err && typeof err === 'object' && 'code' in err ? err.code : null;
			if (code === 'EEXIST') {
				let ageMs = 0;
				try {
					ageMs = Date.now() - statSync(lockPath).mtimeMs;
				} catch {
					continue;
				}
				if (ageMs < STALE_LOCK_MS) {
					console.log(
						`[cron-scrape] Skipping run: active lock (${(ageMs / 60000).toFixed(1)}m old) at ${lockPath}`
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

async function main() {
	const dryRun = process.argv.includes('--dry-run');
	const dbPath = getResolvedDbPath();
	const lockPath = `${dbPath}.scrape.lock`;

	if (dbPath !== ':memory:') {
		mkdirSync(dirname(dbPath), { recursive: true });
	}

	console.log(`[cron-scrape] Starting (dryRun=${dryRun}, db=${dbPath})`);

	if (!acquireLock(lockPath)) {
		try {
			client.close();
		} catch {
			// ignore
		}
		return;
	}

	try {
		if (dryRun) {
			console.log('[cron-scrape] Running idempotent seedMetadata()...');
			await seedMetadata();
			console.log('[cron-scrape] Dry-run complete (skipped live scrape).');
		} else {
			await runScrape();
			console.log('[cron-scrape] Completed successfully.');
		}
	} finally {
		try {
			unlinkSync(lockPath);
		} catch {
			// ignore if already removed
		}
		try {
			client.close();
		} catch {
			// ignore
		}
	}
}

main().catch((err) => {
	console.error('[cron-scrape] Fatal error:', err);
	process.exitCode = 1;
});
