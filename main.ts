// main.ts — hand the Sealed Hammer Arena entry in (Node 22).
//
// Copies game/ (the static app) and screenshots/ (4 real renders) to
// the output directory and writes dossier.json with buildDossier from
// the vendored make.fun game library, unchanged. Output defaults to
// /output; MAKEFUN_OUTPUT_DIR overrides it for local verification.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

// Only text_max_bytes shapes the dossier bytes; the gate's other caps
// refuse rather than shape, so they are deliberately not passed here.
const dossier = buildDossier(outputDir, { text_max_bytes: 163840 });
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log('game/ + screenshots/ copied, dossier.json written (' +
  dossier.length + ' bytes) to ' + outputDir);
