#!/usr/bin/env node
// Fails the build if an API key made it into the client bundle.
//
// The original vite.config.ts inlined GEMINI_API_KEY via `define`, publishing it
// to every visitor. This guard makes that class of regression impossible to
// merge unnoticed rather than relying on anyone remembering to check.

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';

const PATTERNS = [
  { name: 'Google API key', regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'Google OAuth client secret', regex: /GOCSPX-[0-9A-Za-z_-]{20,}/g },
  { name: 'Private key block', regex: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g },
];

function walk(dir) {
  return readdirSync(dir).flatMap(entry => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

if (!existsSync(DIST)) {
  console.error(`[check:secrets] No ${DIST}/ directory. Run "npm run build" first.`);
  process.exit(1);
}

const findings = [];
for (const file of walk(DIST)) {
  if (!/\.(js|mjs|cjs|css|html|map|json)$/.test(file)) continue;
  const contents = readFileSync(file, 'utf8');
  for (const { name, regex } of PATTERNS) {
    const matches = contents.match(regex);
    if (matches) findings.push({ file, name, count: matches.length });
  }
}

if (findings.length > 0) {
  console.error('\n[check:secrets] FAILED — credentials found in the client bundle:\n');
  for (const { file, name, count } of findings) {
    console.error(`  ${file}: ${name} (${count} occurrence${count === 1 ? '' : 's'})`);
  }
  console.error(
    '\nAnything in dist/ is downloadable by every visitor. Move the call that\n' +
    'needs this credential behind a server-side endpoint.\n'
  );
  process.exit(1);
}

console.log('[check:secrets] OK — no credentials found in the client bundle.');
