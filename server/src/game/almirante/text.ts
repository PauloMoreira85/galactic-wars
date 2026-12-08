// Utilidades de texto.

export function stripAccents(s: unknown): string {
  return String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function norm(s: unknown): string {
  return stripAccents(s).toLowerCase().replace(/\s+/g, " ").trim();
}

const STOP = new Set(
  ("a o os as um uma uns umas de do da dos das em no na nos nas por pra para pelo pela com sem " +
   "e ou que se eu voce vc tu ele ela nos eles elas me te lhe meu minha seu sua isso isto esse essa este esta " +
   "aqui ali la ja nao sim mais menos muito pouco como qual quais quando onde quem porque pq ao aos " +
   "ser estar ter foi era sao eh ta to vai vou the is of to and").split(/\s+/)
);

export function tokenize(s: unknown): string[] {
  return norm(s)
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t.length >= 2 && !STOP.has(t));
}

// Remove emojis e símbolos pictográficos.
export function stripEmoji(s: unknown): string {
  return String(s ?? "")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function hasEmoji(s: unknown): boolean {
  return /\p{Extended_Pictographic}/u.test(String(s ?? ""));
}

// Corta no limite, de preferência no fim de uma frase.
export function truncate(s: unknown, max: number): string {
  const str = String(s ?? "").trim();
  if (str.length <= max) return str;
  const cut = str.slice(0, max - 1);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("\n"));
  if (end > max * 0.5) return cut.slice(0, end + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.5 ? cut.slice(0, sp) : cut).trim() + "...";
}
