import { readFileSync, writeFileSync } from "node:fs";

const FICHIER = "package-lock.json";
const PUBLIC = "https://registry.npmjs.org/";
const mode = process.argv[2];
const contenu = readFileSync(FICHIER, "utf8");

if (mode === "nettoyer") {
  const propre = contenu.replace(/https:\/\/[^"\s]+\/registry\.npmjs\.org\//g, PUBLIC);
  writeFileSync(FICHIER, propre);
  console.log(propre === contenu ? "Rien à nettoyer." : "package-lock.json remis sur le registre public.");
} else if (mode === "verifier") {
  const fautifs = [...contenu.matchAll(/"resolved":\s*"([^"]+)"/g)]
    .map((m) => m[1])
    .filter((url) => !url.startsWith(PUBLIC));
  if (fautifs.length) {
    console.error(`${fautifs.length} dépendance(s) hors registre public :\n${fautifs.slice(0, 5).join("\n")}`);
    console.error("Lancer : npm run lock:public");
    process.exit(1);
  }
  console.log("Toutes les dépendances viennent du registre public.");
} else {
  console.error("Usage : node scripts/registre.mjs nettoyer|verifier");
  process.exit(2);
}
