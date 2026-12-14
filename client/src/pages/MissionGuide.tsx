import { useLayoutEffect, useRef, useState } from "react";
import type { PlanetView, UnitItem } from "../api";
import "./mission-guide.css";

export const tutorialTargets: Readonly<Record<string, string | undefined>> = {
  m_fundicao: "centroMineracao",
  m_roids5: "roids",
  m_carbonum_pesq: "extracaoCristal",
  m_carbonum_build: "minaCristal",
  m_plutonium: "labEonio",
  m_roids15: "roids15",
  m_mina_profunda: "recursosProfundidade",
  m_desloc: "mecanicaQuantica",
  m_intel: "centralInteligencia",
  m_fabrica: "fundicaoCacas",
  m_nave1: "ship",
  m_frota: "fleet",
  m_galaxia: "galaxy",
  m_calc: "tools",
  m_envio: "dispatch",
  m_combate: "battle",
  m_agente: "train",
  m_ce: "defense",
  m_espionar: "spy",
  m_sabotar: "sabotage",
  m_msg: "message",
  m_news: "news",
  m_voto: "vote",
  m_alianca: "alliance",
};

export type GuideActions = {
  onBack: () => void;
  onDismiss: () => void;
};

// Procura apenas dentro da página da missão. Alguns painéis têm versões distintas
// para celular e computador, por isso ignoramos os controles ocultos.
function findStep(guide:HTMLElement|null) {
  const content=guide?.closest("main");
  if (!content) return;
  const markers=content.querySelectorAll<HTMLElement>('[data-guide-action=true],[data-guided=true],[data-guide-ship=true]');
  for (const panel of Array.from(markers)) {
    if (!panel.getClientRects().length) continue;
    const control=panel.querySelector<HTMLElement>('[data-guide-focus]:not(:disabled)');
    if (control?.getClientRects().length) return control;
    if (!panel.matches(":disabled")) return panel;
  }
}

export function Guide({title, hint, onBack, onDismiss, restore, action = "Mostrar etapa"}: GuideActions & {
  title: string; hint: string; restore?: () => void; action?: string;
}) {
  const ref=useRef<HTMLElement>(null);
  const [label,setLabel]=useState("");
  useLayoutEffect(()=>{
    if (restore) return;
    const sync=()=>{
      const target=findStep(ref.current);
      setLabel(target ? target.dataset.guideFocus || "Localizar etapa" : "");
    };
    sync();
    window.addEventListener("resize",sync);
    return ()=>window.removeEventListener("resize",sync);
  });
  function locate() {
    const target=findStep(ref.current);
    if (!target) return;
    if (!target.matches("button,input,textarea,select,[tabindex]")) {
      target.tabIndex=-1;
      target.addEventListener("blur",()=>target.removeAttribute("tabindex"),{once:true});
    }
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center",inline:"nearest"});
  }
  return <aside className="mission-guide" ref={ref} aria-label="Guia da missão">
    <div aria-live="polite">
      <small>Missão guiada</small>
      <strong>{title}</strong>
      <p>{hint}</p>
    </div>
    <div>
      {restore ? <button onClick={restore}>{action}</button> :
        label && <button type="button" onClick={locate}>{label}</button>}
      <button onClick={onBack}>Voltar às missões</button>
      <button onClick={onDismiss}>Encerrar guia</button>
    </div>
  </aside>;
}

const ores = ["metalium", "carbonum", "plutonium"] as const;
function canPay(view: PlanetView, unit: UnitItem, quantity = 1) {
  return ores.every(k => view.planet.resources[k] >= unit.cost[k] * quantity);
}

export function firstShip(view: PlanetView) {
  if (view.units.some(u => u.total > 0) || view.queue.some(q => q.kind === "ship")) return;
  const cost = (u: UnitItem) => ores.reduce((sum,k) => sum + u.cost[k], 0);
  const options = view.units.filter(u => u.unlocked && !u.captured).sort((a,b) => cost(a) - cost(b));
  return options.find(u => canPay(view,u)) ?? options[0];
}

export function ShipGuide({view, unit, quantity, locate, factory, ...actions}: GuideActions & {
  view: PlanetView; unit?: UnitItem; quantity: number; locate: () => void; factory: () => void;
}) {
  const order = view.queue.find(q => q.kind === "ship");
  const frozen = view.sabotageEffects?.some(s => s.kind === "prodfreeze");
  const building = view.queue.find(q => q.kind === "tech" && q.key === "fundicaoCacas");
  const title = "Sua primeira nave";
  if (view.units.some(u => u.total > 0)) return <Guide {...actions} title={title}
    hint="Você já tem uma nave. Volte às missões para conferir seu progresso."/>;
  if (order || frozen) return <Guide {...actions} title={title}
    hint={frozen ? "A produção está paralisada. Aguarde o fim da sabotagem." :
      "Nave em produção. A missão termina quando a primeira unidade ficar pronta. Acompanhe a fila abaixo."}/>;
  if (!unit) return <Guide {...actions} title={title} action="Abrir Tecnologia" restore={factory}
    hint={building ? "Indústrias de Naves em construção. Aguarde a conclusão para liberar os caças." :
      "Construa as Indústrias de Naves para liberar os primeiros modelos."}/>;
  return <Guide {...actions} title={title + " · " + unit.name} action="Localizar nave" restore={locate}
    hint={!canPay(view,unit) ? "Ainda faltam recursos para uma unidade. Confira o custo no hangar." :
      quantity > 1 ? "Uma unidade já basta. Confira a quantidade e o custo antes de construir." :
      "Localize o modelo sugerido, confira o custo de uma unidade e clique em Construir. Você também pode escolher outra nave."}/>;
}

export function FleetGuide({view, ...actions}: GuideActions & {view:PlanetView}) {
  const {fleetSlots, nextFleetSlotCost:cost, resources} = view.planet;
  const enough = cost && resources.metalium >= cost.metalium && resources.carbonum >= cost.carbonum;
  return <Guide {...actions} title="Sua primeira frota" hint={fleetSlots > 0 ?
    "Frota criada. Se quiser, use Transferir para mover naves da base para ela." :
    enough ? "Clique em Criar frota para ver o custo. Confira os valores e confirme a criação no painel." :
    "Consulte o custo em Criar frota. Aguarde até ter Metalium e Carbonum suficientes."}/>;
}

export function GalaxyGuide({mode, ...actions}: GuideActions & {mode:string}) {
  return <Guide {...actions} title="Explore a galáxia" hint={"Para esta missão, basta abrir o mapa. " +
    (mode === "universe" ? "Cada braço representa um setor. Abra Sistema para ver a lista de planetas." :
     mode === "3d" ? "Em Sistema 3D, selecione um planeta para ver os detalhes." :
     "Leia as coordenadas na ordem setor, paralelo e slot. Experimente também Sistema 3D.")}/>;
}

export function MiningGuide({total, goal, canMine, ...actions}: GuideActions & {total:number; goal:number; canMine:boolean}) {
  const left = goal - total;
  return <Guide {...actions} title={left > 0 ? "Minere até chegar a " + goal + " roids" : "Meta de " + goal + " roids atingida"}
    hint={left <= 0 ? "Volte às missões para conferir a recompensa e o próximo objetivo." :
      !canMine ? "O estoque ainda não cobre o próximo roid. Confira quanto falta em cada recurso e aguarde a produção." :
      (left === 1 ? "Falta 1 roid." : "Faltam " + left + " roids.") +
      " Escolha o recurso, ajuste a quantidade e confira o custo antes de clicar em Minerar."}/>;
}

export function TechGuide({view, target, selected, restore, ...actions}: GuideActions & {
  view:PlanetView; target:string; selected:boolean; restore:()=>void;
}) {
  const tech = view.tech.find(t => t.key === target);
  if (!tech) return <Guide {...actions} title="Etapa indisponível" hint="Consulte a lista de missões para verificar o próximo objetivo."/>;
  const order = view.queue.find(q => q.kind === "tech" && q.key === target);
  const building = tech.kind === "building";
  const occupied = view.queue.some(q => q.kind === "tech" && q.techKind === tech.kind);
  let hint: string;
  if (tech.level > 0) hint = "Etapa concluída. Volte às missões para conferir a recompensa e o próximo objetivo.";
  else if (order) hint = "Em andamento. " + (order.ticksRemaining === 1 ? "Falta 1 tick." : "Faltam " + order.ticksRemaining + " ticks.") + " Você pode continuar jogando enquanto espera.";
  else if (!selected) hint = "Use Mostrar etapa para voltar à tecnologia desta missão.";
  else if (!tech.reqsMet) hint = "Conclua os requisitos indicados na ficha antes de continuar.";
  else if (occupied) hint = building ? "Aguarde a construção atual terminar." : "Aguarde a pesquisa atual terminar.";
  else if (!tech.affordable) hint = "Confira na ficha quanto falta de cada recurso. Seu estoque aumenta a cada tick.";
  else if (!tech.canStart) hint = "Esta etapa ainda não está disponível.";
  else hint = building
    ? "Confira o custo e clique em Construir na ficha destacada. A missão termina quando a construção ficar pronta."
    : "Confira o custo e clique em Pesquisar na ficha destacada. A missão termina quando a pesquisa ficar pronta.";
  return <Guide {...actions} title={tech.name} hint={hint} restore={selected ? undefined : restore}/>;
}
