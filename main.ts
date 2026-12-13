// EMBERGRID hand-in: copy game/ and screenshots/ to the output directory and
// write dossier.json with the kit's buildDossier, byte for byte as the scorer
// rebuilds it. Runs on Node 22 with the standard library only.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function clearOutputContents(dir: string): void {
  // Clear only the contents: the output directory itself is a mount point in
  // the grader and removing it would fail.
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyEntryTree(): void {
  cpSync(join(repoRoot, "game"), join(outputDir, "game"), { recursive: true });
  cpSync(join(repoRoot, "screenshots"), join(outputDir, "screenshots"), { recursive: true });
}

function writeDossier(): void {
  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outputDir, "dossier.json"), dossier);
}

clearOutputContents(outputDir);
copyEntryTree();
writeDossier();
console.log("EMBERGRID dossier written to " + outputDir);
