import type { PlanetView, UnitItem } from "../api";
import type { Standings } from "../components/AttackRange";
import { canPay } from "./missionPlan";

export type RurPage="naves"|"tecnologia"|"recursos"|"frotas"|"combates"|"preferencias"|"galaxia"|"intel"|"missoes";
export type RurStep={
  title:string; hint:string; action:string; page:RurPage;
  focus?:"ship"|"fg-criar"|"fg-transferir"|"fg-enviar";
};

export function starterShip(view:PlanetView) {
  const price=(u:UnitItem)=>u.cost.metalium+u.cost.carbonum+u.cost.plutonium;
  const options=view.units.filter(u=>u.unlocked && !u.captured && !u.roider)
    .sort((a,b)=>price(a)-price(b));
  return options.find(u=>canPay(view,u)) ?? options[0];
}

// Só o ranking do próprio jogador conhece os bloqueios. A lista usa a
// resposta do servidor e não muda a ordem original do ranking ou do tráfego.
export function reachable(data:Standings|undefined,home:string){
  const [sector,parallel]=home.split(":");
  return data?.ranking.filter(r=>{
    const [s,p]=r.coords.split(":");
    return r.inRange===true && !r.you && !r.ally && !r.sameGalaxy && !r.attackBlock && (s!==sector || p!==parallel);
  });
}

export function operationStep(view:PlanetView,available:number|undefined):RurStep {
  const {planet,game,rur}=view;
  if(!rur) return {title:"Preparando sua operação",hint:"Confira a situação do planeta.",action:"Ver missões",page:"missoes"};
  if(rur.firstAttackTick!==null) return {
    title:"Primeiro ataque confirmado",hint:`Você entrou em combate no tick #${rur.firstAttackTick}. Confira as perdas e os roids capturados no relatório.`,
    action:"Ver combates",page:"combates",
  };
  if(planet.onVacation) return {title:"Planeta em férias",hint:"Para retomar a operação, confira o modo férias em Preferências.",action:"Ver planeta",page:"preferencias"};
  if(rur.arrivalTick!==null) return {
    title:"Frota em viagem",hint:`Chegada prevista no tick #${rur.arrivalTick}. O ataque conta quando sair o primeiro relatório.`,
    action:"Acompanhar frota",page:"frotas",
  };
  if(rur.launchTick!==null) return {
    title:"Partida agendada",hint:`A frota ainda está na base. A partida está programada para o tick #${rur.launchTick}.`,
    action:"Ver agendamento",page:"frotas",
  };
  if(!view.units.some(u=>u.total>0)){
    const delivery=view.queue.filter(q=>q.kind==="ship").sort((a,b)=>a.ticksRemaining-b.ticksRemaining)[0];
    if(view.sabotageEffects.some(e=>e.kind==="prodfreeze")) return {
      title:"Estaleiro paralisado",hint:"Aguarde o fim da sabotagem. O progresso da fila está preservado.",action:"Ver fila",page:"naves",
    };
    if(delivery) return {
      title:"Naves em produção",hint:`Primeira entrega prevista no tick #${game.tickNumber+delivery.ticksRemaining}. ${planet.fleetSlots?"Confira a fila no estaleiro.":"Já dá para preparar uma frota."}`,
      ...(planet.fleetSlots?{action:"Ver fila",page:"naves"}:{action:"Preparar frota",page:"frotas",focus:"fg-criar"}),
    };
    const ship=starterShip(view);
    if(!ship) return {title:"Libere os caças",hint:"Confira os requisitos das Indústrias de Naves na árvore de Naves.",action:"Ver tecnologias",page:"tecnologia"};
    if(!canPay(view,ship)) return {title:"Reúna recursos",hint:`Confira a produção do seu planeta para construir ${ship.name}.`,action:"Ver recursos",page:"recursos"};
    return {title:"Construa suas primeiras naves",hint:`Comece com ${ship.name} (${ship.classeLabel}). Escolha a quantidade e confirme em Construir. Para capturar roids, leve também uma roider.`,
      action:`Localizar ${ship.name}`,page:"naves",focus:"ship"};
  }
  if(!planet.fleetSlots){
    const price=planet.nextFleetSlotCost;
    if(price && (price.metalium>planet.resources.metalium || price.carbonum>planet.resources.carbonum))
      return {title:"Reserve recursos para a frota",hint:"Ainda falta Metalium ou Carbonum para a primeira vaga.",page:"recursos",action:"Ver produção"};
    return {title:"Crie a primeira frota",hint:"Suas naves estão na base. Abra uma vaga e confira o custo antes de confirmar.",action:"Criar frota",page:"frotas",focus:"fg-criar"};
  }
  if(!rur.docked) return {title:"Frotas ocupadas",hint:"Aguarde uma frota voltar à base ou crie outra. Defesas e fintas não contam como ataque.",page:"frotas",action:"Ver frotas"};
  if(!rur.loaded && !view.units.some(u=>u.count>0))
    return {title:"Base sem naves",hint:"Aguarde o retorno das suas naves ou prepare um novo lote.",action:"Abrir estaleiro",page:"naves"};
  if(!rur.loaded) return {title:"Transfira as naves",hint:"Escolha Base como origem e a frota como destino. Confira a quantidade e confirme a transferência.",action:"Transferir naves",page:"frotas",focus:"fg-transferir"};
  if(planet.protection.active) return {
    title:"Frota pronta sob proteção",hint:`A proteção termina no tick #${game.tickNumber+planet.protection.ticksLeft}. Enquanto isso, conheça os outros sistemas.`,
    action:"Explorar sistemas",page:"galaxia",
  };
  const lock=view.sabotageEffects.find(e=>e.kind==="fleetlock");
  if(lock) return {title:"Frotas bloqueadas",hint:`O isolamento militar dura mais ${lock.ticksRemaining} ticks. Aguarde para enviar.`,page:"frotas",action:"Ver frotas"};
  if(available===0) return {title:"Nenhum alvo no alcance",hint:"Confira as restrições no mapa. A lista de destinos é atualizada durante a partida.",action:"Ver sistemas",page:"galaxia"};
  return {title:"Escolha o destino do ataque",hint:available===undefined?
    "Aguardando a atualização do alcance. Confira o destino e o custo antes de enviar.":
    "Escolha um planeta no alcance e uma frota carregada. Confira combustível e chegada antes de enviar. Fintas não contam.",
    page:"frotas",action:"Ver destinos",focus:"fg-enviar"};
}
