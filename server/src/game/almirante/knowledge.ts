// Carrega a base de conhecimento (arquivos .md) e quebra em trechos por título.
import fs from "node:fs";
import path from "node:path";

export interface KBChunk {
  id: string;
  file: string;
  title: string;
  docTitle: string;
  text: string;
}

// Palavras-chave extras por trecho (melhoram a busca sem mudar o texto que vai pro prompt).
// Chave = título do trecho (sem diferenciar maiúsculas).
const EXTRA_KEYWORDS: Record<string, string> = {
  "roubo de roids (roidcap)": "roider roiders roubar roubo saquear saque capturar captura roids asteroides",
  "naves: tabela de unidades oficial": "nave naves unidade unidades tabela custo custa preco stats atributos",
  "aliança": "alianca aliancas tag entrar criar pedido",
  "proteção de novato": "novato protecao protegido escudo",
};

export function extraKeywords(title: string): string {
  return EXTRA_KEYWORDS[title.trim().toLowerCase()] ?? "";
}

export function loadKnowledge(dir: string): KBChunk[] {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  const chunks: KBChunk[] = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    let docTitle = file;
    let heading = "";
    let buf: string[] = [];
    const flush = () => {
      const body = buf.join("\n").trim();
      if (body) {
        chunks.push({ id: `${file}#${chunks.length}`, file, title: heading || docTitle, docTitle, text: body });
      }
      buf = [];
    };
    for (const line of text.split(/\r?\n/)) {
      const m = /^(#{1,3})\s+(.*)$/.exec(line);
      if (m) {
        flush();
        if (m[1].length === 1) docTitle = m[2].trim();
        heading = m[2].trim();
        continue;
      }
      buf.push(line);
    }
    flush();
  }
  return chunks;
}

// Linhas com TODO são lacunas que a equipe ainda vai preencher: saem do contexto do prompt.
export function cleanForPrompt(text: string): string {
  return text
    .split("\n")
    .filter((l) => !/\bTODO\b/.test(l))
    .join("\n")
    .trim();
}
