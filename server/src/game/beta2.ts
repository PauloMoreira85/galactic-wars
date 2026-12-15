// Limite temporário do override de encerramento, retirado por abrir-beta2.sh.
export const BETA1_FINAL_TICK = 1525;

// O início exato identifica a rodada. Não altera o calendário de outros rounds.
export const BETA2_OPEN = Date.parse("2026-12-15T14:00:00-03:00");
export const BETA2_CLOSE = Date.parse("2026-12-22T14:00:00-03:00");
export const BETA2_START = Date.parse("2026-12-22T22:00:00-03:00");

// O cadastro já grava lastTickAt igual à abertura, mas o tick 1 ainda não foi processado.
export function pendingBeta2Start(state:{roundStartAt:Date|null; tickNumber:number}) {
  return state.tickNumber===0 && state.roundStartAt?.getTime()===BETA2_START;
}

export function registrationError(start: Date | null, now = Date.now()) {
  if (start?.getTime() !== BETA2_START) return null;
  if (now < BETA2_OPEN) return "Inscrições a partir de 15/12 às 14h de Brasília.";
  if (now >= BETA2_CLOSE) return "As inscrições para o Round Beta 2 terminaram.";
  return null;
}

const brasilia = new Intl.DateTimeFormat("pt-BR", {
  day:"2-digit", month:"2-digit", hour:"2-digit", hourCycle:"h23", timeZone:"America/Sao_Paulo",
});
function when(ms:number) {
  const parts = brasilia.formatToParts(ms);
  const part = (type:string) => parts.find(p=>p.type===type)?.value;
  return `${part("day")}/${part("month")} às ${part("hour")}h`;
}

// A data sozinha não abre o cadastro. Até o recadastro manual terminar,
// o site continua anunciando a preparação, mesmo depois das 14h.
export function beta2Registration(state:{tickNumber:number; roundStartAt:Date|null}|null, limit:number, now=Date.now()) {
  if (!state) return null;
  const beta2 = state.roundStartAt?.getTime()===BETA2_START;
  const ready = beta2 && limit!==BETA1_FINAL_TICK;
  const frozen = limit===BETA1_FINAL_TICK && state.tickNumber>=limit;
  if (!beta2 && !frozen) return null;
  if (ready && state.tickNumber>=limit) return null;
  const dates = {opensAt:BETA2_OPEN, closesAt:BETA2_CLOSE, startsAt:BETA2_START};
  const start = `O round começa em ${when(BETA2_START)} de Brasília.`;
  if (now<BETA2_OPEN) return {...dates,phase:"scheduled",title:`Inscrições em ${when(BETA2_OPEN)}`,detail:start};
  if (!ready && now<BETA2_CLOSE) return {...dates,phase:"preparing",title:"Abertura em preparação",detail:"Aguarde a liberação das inscrições pelo servidor."};
  if (ready && !registrationError(state.roundStartAt, now)) {
    return {...dates,phase:"open",title:`Inscrições até ${when(BETA2_CLOSE)}`,detail:start};
  }
  if (ready && now>=BETA2_START) return {...dates,phase:"live",title:"Round em andamento",detail:"Inscrições encerradas. Quem se inscreveu já pode jogar."};
  return {...dates,phase:"closed",title:"Inscrições encerradas",detail:ready ? start : "Aguarde o próximo comunicado da equipe."};
}

// A lotação é temporária. Se uma vaga voltar a ficar livre, vale o calendário normal.
export function withPublicSlots(info: ReturnType<typeof beta2Registration>, hasSlot: boolean) {
  if (info?.phase !== "open" || hasSlot) return info;
  return {
    ...info, phase:"full", title:"Sem vagas no momento",
    detail:`Todas as vagas públicas foram preenchidas. Se surgir uma vaga, você poderá se inscrever até ${when(info.closesAt)} de Brasília.`,
  };
}
