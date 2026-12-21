#!/usr/bin/env node
/**
 * Bundles `scripts/cron-entry.ts` into `build/scripts/cron-scrape.mjs` so Hostinger's
 * deployed `hbuilds/current/nodejs` folder contains a runnable cron script with zero
 * dependency on `src/`, `scripts/`, or devDependency `tsx`.
 */
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const outfile = resolve(process.cwd(), 'build/scripts/cron-scrape.mjs');

await build({
	entryPoints: [resolve(process.cwd(), 'scripts/cron-entry.ts')],
	outfile,
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node20',
	sourcemap: false,
	alias: {
		$lib: resolve(process.cwd(), 'src/lib')
	},
	define: {
		__IS_CRON_BUNDLE__: 'true'
	},
	external: ['@libsql/client', '@libsql/*', 'cheerio', 'drizzle-orm', 'drizzle-orm/*'],
	logLevel: 'info'
});

const bytes = statSync(outfile).size;
console.log(`[build-cron] Bundled ${outfile} (${(bytes / 1024).toFixed(1)} KB)`);
