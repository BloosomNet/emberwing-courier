// main.ts — hands Emberwing Courier in: copies game/ and screenshots/
// from this repository to the output directory and writes dossier.json
// with the kit's buildDossier. Node 22, standard library only, no
// network, and both grader runs write the same bytes.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

for (const part of ['game', 'screenshots']) {
  const from = join(repoRoot, part);
  if (!existsSync(from)) throw new Error(`missing ${part}/ in the repository`);
  const to = join(outputDir, part);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json written (${dossier.length} bytes)`);
