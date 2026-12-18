// Limite temporário do override de encerramento, retirado por abrir-beta2.sh.
export const BETA1_FINAL_TICK = 1525;

// O início exato identifica a rodada. Não altera o calendário de outros rounds.
export const BETA2_OPEN = Date.parse("2026-12-15T14:00:00-03:00");
export const BETA2_START = Date.parse("2026-12-22T22:00:00-03:00");

// O cadastro já grava lastTickAt igual à abertura, mas o tick 1 ainda não foi processado.
export function pendingBeta2Start(state:{roundStartAt:Date|null; tickNumber:number}) {
  return state.tickNumber===0 && state.roundStartAt?.getTime()===BETA2_START;
}

const brasilia = new Intl.DateTimeFormat("pt-BR", {
  day:"2-digit", month:"2-digit", hour:"2-digit", hourCycle:"h23", timeZone:"America/Sao_Paulo",
});
function when(ms:number) {
  const parts = brasilia.formatToParts(ms);
  const part = (type:string) => parts.find(p=>p.type===type)?.value;
  return `${part("day")}/${part("month")} às ${part("hour")}h`;
}

export type BetaRegistration = {
  phase:"scheduled"|"preparing"|"open"|"live"|"full"|"closed";
  canRegister:boolean;
  opensAt:number;
  closesAt:null;
  startsAt:number;
  title:string;
  detail:string;
};

// A abertura manual libera o cadastro até o término efetivo do round.
// A hora de início muda a mensagem, sem interromper as inscrições.
export function beta2Registration(state:{tickNumber:number; roundStartAt:Date|null}|null, limit:number, now=Date.now()): BetaRegistration|null {
  if (!state) return null;
  const beta2 = state.roundStartAt?.getTime()===BETA2_START;
  const ready = beta2 && limit!==BETA1_FINAL_TICK;
  const frozen = limit===BETA1_FINAL_TICK && state.tickNumber>=limit;
  if (!beta2 && !frozen) return null;
  const dates = {opensAt:BETA2_OPEN, closesAt:null, startsAt:BETA2_START};
  const start = `O round começa em ${when(BETA2_START)} de Brasília.`;
  if (!ready) {
    if (now<BETA2_OPEN) return {...dates,phase:"scheduled",canRegister:false,title:`Inscrições em ${when(BETA2_OPEN)}`,detail:start};
    return {...dates,phase:"preparing",canRegister:false,title:"Abertura em preparação",detail:"Aguarde a liberação das inscrições pelo servidor."};
  }
  if (state.tickNumber>=limit) {
    return {...dates,phase:"closed",canRegister:false,title:"Round encerrado",detail:"Aguarde a abertura do próximo round."};
  }
  if (state.tickNumber>0 || now>=BETA2_START) {
    return {...dates,phase:"live",canRegister:true,title:"Round em andamento",detail:"Inscrições abertas. Crie seu planeta e comece a jogar agora."};
  }
  return {...dates,phase:"open",canRegister:true,title:"Inscrições abertas",detail:start+" Você também pode entrar depois do início."};
}

// A lotação é temporária, inclusive com a partida em andamento.
export function withPublicSlots(info: BetaRegistration|null, hasSlot: boolean): BetaRegistration|null {
  if (!info?.canRegister || hasSlot) return info;
  return {
    ...info, phase:"full", canRegister:false, title:"Sem vagas no momento",
    detail:"Todas as vagas públicas estão ocupadas. Você poderá se inscrever assim que surgir uma vaga.",
  };
}
