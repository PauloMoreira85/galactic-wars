// Limite temporário do override de encerramento, retirado por abrir-beta2.sh.
export const BETA1_FINAL_TICK = 1525;

// O início exato identifica a rodada. Não altera o calendário de outros rounds.
export const BETA2_OPEN = Date.parse("2026-12-15T14:00:00-03:00");
export const BETA2_CLOSE = Date.parse("2026-12-22T14:00:00-03:00");
export const BETA2_START = Date.parse("2026-12-22T22:00:00-03:00");

export function registrationError(start: Date | null, now = Date.now()) {
  if (start?.getTime() !== BETA2_START) return null;
  if (now < BETA2_OPEN) return "Inscrições a partir de 15/12 às 14h de Brasília.";
  if (now >= BETA2_CLOSE) return "As inscrições para o Round Beta 2 terminaram.";
  return null;
}
