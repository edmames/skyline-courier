import { copyFileSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectoryPlain(srcDir: string, destDir: string): void {
  mkdirSync(destDir, { recursive: true });
  const entries = readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = join(srcDir, entry.name);
    const destPath = join(destDir, entry.name);
    const st = lstatSync(srcPath);
    if (st.isDirectory()) {
      copyDirectoryPlain(srcPath, destPath);
    } else if (st.isFile()) {
      copyFileSync(srcPath, destPath);
    }
  }
}

function main(): void {
  const repoRoot = import.meta.dirname;
  const outDir = process.argv[2] || process.env.OUTPUT_DIR || '/output';
  const resolvedRoot = resolve(repoRoot);
  const resolvedOut = resolve(outDir);

  mkdirSync(resolvedOut, { recursive: true });

  if (resolvedOut !== resolvedRoot) {
    for (const folder of ['game', 'screenshots']) {
      const target = join(resolvedOut, folder);
      rmSync(target, { recursive: true, force: true });
      copyDirectoryPlain(join(resolvedRoot, folder), target);
    }
  }

  const dossierBytes = buildDossier(resolvedOut, DOSSIER_CAPS);
  writeFileSync(join(resolvedOut, 'dossier.json'), dossierBytes);
}

main();
