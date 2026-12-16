// node scripts/icones-tecnologia-solo.mjs
// A campanha é publicada como site estático independente. Empacota os ícones do
// round em uma folha de estilos para evitar 60 requisições na tela Tecnologia.
import {readFileSync, writeFileSync} from "node:fs";

const root = new URL("../", import.meta.url);
const source = readFileSync(new URL("client/src/techIcons.ts",root), "utf8");
const rules = ["/* Gerado por scripts/icones-tecnologia-solo.mjs com os SVG do round. */"];
for (const [,key,file] of source.matchAll(/"(\w+)"\s*:\s*"(\/art\/ui\/orbital\/tech\/[^"]+\.svg)"/g)) {
  const svg = readFileSync(new URL("client/public"+file,root));
  rules.push(`[data-tech-icon="${key}"]{--symbol:url("data:image/svg+xml;base64,${svg.toString("base64")}")}`);
}
if (rules.length !== 61) throw Error("Mapa incompleto. Confira techIcons.ts.");
writeFileSync(new URL("campanha/css/tecnologias.css",root),rules.join("\n")+"\n");
