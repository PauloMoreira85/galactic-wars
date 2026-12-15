// Regras puras compartilhadas pelo formulário e pela API do universo principal.
export const nameHint = "Informe seu nome e sobrenome.";
export const mobileHint = "Informe um celular com DDD, por exemplo (11) 91234-5678. Para outro país, use + e o código internacional.";

// Apenas para comparação. O cadastro conserva a grafia original.
export function fullNameKey(name: string | null) {
  return name?.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .trim().replace(/\s+/gu, " ").replace(/’/g, "'") || null;
}

export function fullNameOf(value: string): string | null {
  const name = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  const parts = name.split(" ");
  if (name.length > 60 || parts.length < 2) return null;
  if (parts.some(part => !/^\p{L}[\p{L}\p{M}]*(?:['’‐-]\p{L}[\p{L}\p{M}]*)*\.?$/u.test(part))) return null;
  return name;
}

// Guarda o número com código de país. Validação de formato, sem confirmar a posse.
export function mobileOf(value: string): string | null {
  const raw = value.trim();
  if (!/^\+?[\d(). -]+$/.test(raw) || raw.length > 30) return null;
  const digits = raw.replace(/\D/g,"");
  if (raw.startsWith("+") && !digits.startsWith("55")) {
    return /^[1-9]\d{7,14}$/.test(digits) && !/^(\d)\1+$/.test(digits) ? "+" + digits : null;
  }
  if (raw.startsWith("+") && digits.length !== 13) return null;
  const br = digits.length === 13 && digits.startsWith("55") ? digits.slice(2) : digits;
  if (!/^[1-9]\d9\d{8}$/.test(br) || /^(\d)\1+$/.test(br)) return null;
  return "+55" + br;
}
