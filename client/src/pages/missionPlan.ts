import type { api, PlanetView, QueueItem, Resource, UnitItem } from "../api";

export type Mission = Awaited<ReturnType<typeof api.missions>>["missions"][number];
export const destinations = {
  tecnologia: "Tecnologia", recursos: "Recursos", ferramentas: "Ferramentas ↗",
  naves: "Naves", frotas: "Frotas", galaxia: "Galáxia", intel: "Inteligência",
  sabotagem: "Sabotagem", mensagens: "Mensagens", noticias: "Notícias",
  votacao: "Votação", aliancas: "Alianças",
};
type Destination = keyof typeof destinations;
export type OpenMission = (key: Destination, target?: string) => void;

const chapters = [
  { name: "Primeiros passos", keys: ["m_fundicao", "m_desloc", "m_news", "m_galaxia", "m_roids5", "m_calc"] },
  { name: "Economia do planeta", keys: ["m_carbonum_pesq", "m_carbonum_build", "m_plutonium", "m_roids15", "m_mina_profunda"] },
  { name: "Naves e frotas", keys: ["m_fabrica", "m_nave1", "m_frota", "m_envio", "m_combate"] },
  { name: "Inteligência e sabotagem", keys: ["m_intel", "m_agente", "m_ce", "m_espionar", "m_sabotar"] },
  { name: "Comunidade e governo", keys: ["m_msg", "m_voto", "m_alianca"] },
];

const titles: Record<string,string> = {
  m_fundicao: "Construa a Fundição de Metalium", m_desloc: "Pesquise Propulsores de alta velocidade", m_voto: "Vote no seu sistema",
  m_roids5: "Chegue a 11 roids", m_roids15: "Chegue a 15 roids",
  m_fabrica: "Construa as Indústrias de Naves", m_nave1: "Construa sua primeira nave",
  m_calc: "Conheça as Ferramentas", m_galaxia: "Explore a galáxia",
};

const guide: Record<string, [Destination, string, string] | undefined> = {
  m_fundicao: ["tecnologia", "centroMineracao", "Na trilha Mineração, construa a Fundição para aumentar a produção de Metalium. Você pode pesquisar enquanto ela fica pronta."],
  m_roids5: ["recursos", "roids", "Minere asteroides até ter 11 roids. Cada um produz recursos a cada tick."],
  m_carbonum_pesq: ["tecnologia", "extracaoCristal", "Na trilha Mineração, pesquise Desenvolvimento de Carbonum."],
  m_carbonum_build: ["tecnologia", "minaCristal", "Construa a Extração de Carbonum para aumentar a produção por tick."],
  m_plutonium: ["tecnologia", "labEonio", "Construa o Reator de geração rápida para produzir combustível para as frotas."],
  m_roids15: ["recursos", "roids15", "Continue minerando até alcançar 15 roids no total."],
  m_mina_profunda: ["tecnologia", "recursosProfundidade", "Pesquise Ruptura nuclear de baixo custo para liberar as minas profundas."],
  m_calc: ["ferramentas", "tools", "Abra Ferramentas em outra aba. Aproveite para conhecer a tabela de unidades e a calculadora de combate."],
  m_fabrica: ["tecnologia", "fundicaoCacas", "Na trilha Naves, construa as Indústrias de Naves."],
  m_nave1: ["naves", "ship", "Produza uma nave no hangar. A roider inicial da sua raça também conta."],
  m_frota: ["frotas", "fleet", "Crie sua primeira frota. A transferência de naves pode ficar para depois."],
  m_desloc: ["tecnologia", "mecanicaQuantica", "Na trilha Deslocamento, pesquise Propulsores de alta velocidade. A pesquisa usa uma fila separada da construção."],
  m_galaxia: ["galaxia", "galaxy", "Abra o mapa da galáxia. Aproveite para conhecer os planetas do seu sistema."],
  m_envio: ["frotas", "dispatch", "Escolha uma frota, informe o destino e envie para defesa ou ataque."],
  m_combate: ["frotas", "battle", "Participe de um combate atacando ou defendendo um aliado. Veja o resultado em Combates."],
  m_intel: ["tecnologia", "centralInteligencia", "Construa a Central de Inteligência para liberar o treinamento de agentes."],
  m_agente: ["intel", "train", "Treine um agente. Um CE pronto também cumpre a missão de contraespionagem."],
  m_ce: ["intel", "defense", "Treine um agente de contraespionagem para proteger o planeta."],
  m_espionar: ["intel", "spy", "Gere um relatório com um agente Padrão, Militar, de Transmissão ou Duplo."],
  m_sabotar: ["sabotagem", "sabotage", "Escolha a operação e o alvo. Confira o custo em Plutonium, a furtividade e o tempo de preparação antes de enviar."],
  m_msg: ["mensagens", "message", "Inicie uma conversa pelas coordenadas de outro comandante e envie uma mensagem."],
  m_news: ["noticias", "news", "Abra Notícias para acompanhar o que acontece no seu planeta."],
  m_voto: ["votacao", "vote", "Vote para escolher o Comandante Geral (CG) do seu sistema."],
  m_alianca: ["aliancas", "alliance", "Crie uma aliança ou entre em uma existente. Se manteve sua aliança após o reset, abra Alianças novamente."],
};

export interface Task extends Mission {
  status: "ready" | "running" | "waiting" | "done" | "preview";
  hint: string;
  action?: { destination:Destination; target:string };
  detail?: string;
  prerequisite?: string;
}

const resources:Resource[]=["metalium","carbonum","plutonium"];
const ticks=(n:number)=>n+(n===1?" tick":" ticks");
const quantity=(n:number)=>n.toLocaleString("pt-BR");
const scouts=["P","M","T","D"];

export function canPay(view: PlanetView, unit: UnitItem) {
  return resources.every(k=>view.planet.resources[k]>=unit.cost[k]);
}

export function firstShip(view: PlanetView) {
  if (view.units.some(u=>u.total>0) || view.queue.some(q=>q.kind==="ship")) return;
  const cost=(u:UnitItem)=>resources.reduce((sum,k)=>sum+u.cost[k],0);
  const options=view.units.filter(u=>u.unlocked && !u.captured).sort((a,b)=>cost(a)-cost(b));
  return options.find(u=>canPay(view,u)) ?? options[0];
}

function costLine(cost:Record<Resource,number>,stock?:Record<Resource,number>) {
  return resources.map(key=>{
    const value=cost[key]-(stock?.[key] ?? 0);
    return value>0 ? quantity(value)+" "+key[0].toUpperCase()+key.slice(1) : "";
  }).filter(Boolean).join(" · ");
}

function planTask(m:Mission, view:PlanetView, preview:boolean):Task {
  const {planet,queue,tech,units}=view;
  const step=guide[m.key];
  const task:Task={...m,title:titles[m.key] ?? m.title,hint:step?.[2] ?? m.desc,
    status:m.done ? "done" : preview ? "preview" : "ready"};
  if(m.done || preview || !step) return task;

  const [destination,target]=step;
  const waiting=(reason:string):Task=>({...task,status:"waiting",hint:reason});
  const running=(order:QueueItem, label:string):Task=>({
    ...task,status:"running",hint:label+" · "+ticks(order.ticksRemaining)+" para concluir.",
  });
  const ready=(detail?:string):Task=>({...task,action:{destination,target},detail});
  const paid=(cost:Record<Resource,number>,duration?:number|null)=>{
    const missing=costLine(cost,planet.resources);
    return missing ? waiting("Recursos em falta · "+missing)
      : ready([costLine(cost),duration && ticks(duration)].filter(Boolean).join(" · "));
  };

  if(planet.onVacation && ["tecnologia","recursos","naves","intel","sabotagem","frotas"].includes(destination))
    return waiting("Retome o jogo após as férias para continuar.");
  if(planet.protection.active && ["m_envio","m_combate","m_espionar","m_sabotar"].includes(m.key))
    return waiting("Aguarde o fim da proteção do planeta · "+ticks(planet.protection.ticksLeft)+".");

  // O catálogo informa o requisito anterior na trilha. Leve o jogador à
  // primeira etapa que falta, mesmo quando ela não tem uma missão própria.
  function technology(goal:string):Task {
    const goalTech=tech.find(row=>row.key===goal);
    if(!goalTech) return waiting("Consulte os requisitos em Tecnologia.");
    if(goalTech.maxed) return waiting("Etapa concluída. Aguardando confirmação da missão.");
    const t=goalTech.reqsMet ? goalTech : tech.find(row=>row.category===goalTech.category && row.reqsMet && !row.maxed);
    if(!t) return waiting("Confira os requisitos em Tecnologia.");
    const order=queue.find(q=>q.kind==="tech" && q.key===t.key);
    if(order) return t.key===target ? running(order,t.kind==="building"?"Construção":"Pesquisa")
      : waiting("Aguarde "+t.name+" · "+ticks(order.ticksRemaining)+".");
    if(t.key!==target && Object.values(guide).some(step=>step?.[1]===t.key))
      return waiting("Conclua a missão de "+t.name+" primeiro.");
    const busy=queue.find(q=>q.kind==="tech" && q.techKind===t.kind);
    if(busy) return waiting((t.kind==="building"?"Construção":"Pesquisa")+" ocupada por mais "+ticks(busy.ticksRemaining)+".");
    if(!t.cost) return waiting("Etapa indisponível.");
    const result=paid(t.cost,t.ticks);
    const verb=t.kind==="building"?"Construa":"Pesquise";
    const prerequisite=t.key!==target ? verb+" "+t.name : undefined;
    if(!result.action) return prerequisite ? waiting(prerequisite+" primeiro. "+result.hint) : result;
    if(!t.canStart) return waiting("Etapa indisponível.");
    const hint=prerequisite ? prerequisite+" primeiro." : task.hint;
    return {...result,action:{destination:"tecnologia",target:t.key},prerequisite,hint};
  }

  if(destination==="tecnologia") return technology(target);
  if(destination==="recursos"){
    const goal=m.key==="m_roids5"?11:15;
    const remaining=goal-planet.roids.total;
    if(remaining<=0) return waiting("Meta alcançada. Aguardando confirmação da missão.");
    if(!resources.some(k=>planet.resources[k]>=planet.nextRoidCost[k]))
      return waiting("Aguarde a produção para minerar o próximo roid.");
    return ready(planet.roids.total+" de "+goal+" roids");
  }
  if(m.key==="m_nave1"){
    const order=queue.find(q=>q.kind==="ship");
    if(order) return running(order,order.label);
    if(view.sabotageEffects.some(effect=>effect.kind==="prodfreeze")) return waiting("Produção temporariamente paralisada.");
    if(units.some(u=>u.total>0)) return waiting("Nave pronta. Aguardando confirmação da missão.");
    const ship=firstShip(view);
    if(!ship) return waiting("Nenhum modelo liberado no hangar.");
    const result=paid(ship.cost,ship.ticks);
    return result.action ? {...result,detail:ship.name+" · "+result.detail} : result;
  }
  if(m.key==="m_frota" && planet.nextFleetSlotCost) return paid(planet.nextFleetSlotCost);
  if(m.key==="m_envio" || m.key==="m_combate"){
    if(!planet.fleetSlots || !units.some(u=>u.total>0)) return waiting("Crie uma frota e prepare pelo menos uma nave.");
  }
  if(m.key==="m_agente" || m.key==="m_ce"){
    const order=queue.find(q=>q.kind==="agent" && (m.key==="m_agente" || q.shipClass==="CE"));
    if(order) return running(order,order.label);
    if(view.effects.espionage<1) return waiting("Conclua a Central de Inteligência para treinar agentes.");
  }
  if(m.key==="m_espionar"){
    if(view.effects.espionage<2) return technology("servicoSecreto");
    if(!view.agents.counts.AE){
      const co=queue.find(q=>q.kind==="agent" && q.shipClass==="AE");
      if(co) return waiting("Coordenador de Operação em treinamento · "+ticks(co.ticksRemaining)+".");
      return {...task,action:{destination:"intel",target:"spy-training"},prerequisite:"Treine um Coordenador de Operação",
        hint:"Treine um CO primeiro. Sem ele, a espionagem falha e você perde o agente enviado."};
    }
    if(!scouts.some(k=>view.agents.counts[k]>0)){
      const order=queue.find(q=>q.kind==="agent" && scouts.includes(q.shipClass ?? ""));
      if(order) return waiting("Aguarde o treinamento · "+ticks(order.ticksRemaining)+".");
      return {...task,action:{destination:"intel",target:"spy-training"},prerequisite:"Treine um agente de espionagem",
        hint:"Treine um agente Padrão, Militar, de Transmissão ou Duplo antes de espionar."};
    }
  }
  if(m.key==="m_sabotar" && !tech.some(t=>t.key==="sabSistemasMineracao" && t.level>0))
    return technology("sabSistemasMineracao");
  return ready();
}

export function missionPlan(missions:Mission[], view:PlanetView, preview:boolean) {
  // Um objetivo já alcançado sai das sugestões, mesmo com o prêmio pendente.
  const tasks=missions.map(m=>planTask(m.rewardPending ? {...m,done:true} : m,view,preview));
  const byKey=new Map(tasks.map(m=>[m.key,m]));
  const groups=chapters.map(({name,keys})=>({
    name,tasks:keys.map(key=>byKey.get(key)).filter((m):m is Task=>!!m),
  }));
  const extra=tasks.filter(m=>!chapters.some(c=>c.keys.includes(m.key)));
  if(extra.length) groups.push({name:"Outras missões",tasks:extra});
  const remaining=groups.flatMap(group=>group.tasks).filter(m=>!m.done);
  const next=remaining.find(m=>m.action);
  const focus=next ?? remaining.find(m=>m.status==="running") ?? remaining[0];
  return {groups,remaining,done:missions.length-remaining.length,next,focus,byKey};
}
