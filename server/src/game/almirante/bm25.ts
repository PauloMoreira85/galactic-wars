// BM25 (Okapi) simples sobre os trechos da base de conhecimento.
import { tokenize } from "./text.js";
import { extraKeywords, type KBChunk } from "./knowledge.js";

export interface BM25Result {
  doc: KBChunk;
  score: number;
  matched: string[];
}

interface Indexed {
  doc: KBChunk;
  tf: Map<string, number>;
  len: number;
}

export class BM25 {
  k1: number;
  b: number;
  docs: Indexed[];
  N: number;
  avgLen: number;
  df = new Map<string, number>();

  constructor(docs: KBChunk[], { k1 = 1.4, b = 0.75 } = {}) {
    this.k1 = k1;
    this.b = b;
    this.docs = docs.map((d) => {
      // título e palavras-chave extras pesam dobrado; docTitle (arquivo) entra uma vez
      const extra = extraKeywords(d.title);
      const tokens = tokenize(`${d.title} ${d.title} ${d.docTitle} ${extra} ${extra} ${d.text}`);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
      return { doc: d, tf, len: tokens.length };
    });
    this.N = this.docs.length;
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / (this.N || 1);
    for (const d of this.docs) for (const t of d.tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
  }

  idf(t: string): number {
    const df = this.df.get(t) || 0;
    return Math.log(1 + (this.N - df + 0.5) / (df + 0.5));
  }

  search(query: string, k = 4): BM25Result[] {
    const q = [...new Set(tokenize(query))];
    const scored = this.docs.map((d) => {
      let score = 0;
      const matched: string[] = [];
      for (const t of q) {
        const tf = d.tf.get(t);
        if (!tf) continue;
        matched.push(t);
        const denom = tf + this.k1 * (1 - this.b + (this.b * d.len) / (this.avgLen || 1));
        score += this.idf(t) * ((tf * (this.k1 + 1)) / denom);
      }
      return { doc: d.doc, score, matched };
    });
    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, k);
  }
}
