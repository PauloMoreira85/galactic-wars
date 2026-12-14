import type { PlanetView } from "../api";
import "./mission-guide.css";

export const tutorialTargets: Readonly<Record<string, string | undefined>> = {
  m_fundicao: "centroMineracao",
  m_roids5: "roids",
  m_carbonum_pesq: "extracaoCristal",
  m_carbonum_build: "minaCristal",
};

export type GuideActions = {
  onBack: () => void;
  onDismiss: () => void;
};

function Guide({title, hint, onBack, onDismiss, restore}: GuideActions & {
  title: string; hint: string; restore?: () => void;
}) {
  return <aside className="mission-guide" aria-label="Guia da missão">
    <div aria-live="polite">
      <small>Missão guiada</small>
      <strong>{title}</strong>
      <p>{hint}</p>
    </div>
    <div>
      {restore && <button onClick={restore}>Mostrar etapa</button>}
      <button onClick={onBack}>Voltar às missões</button>
      <button onClick={onDismiss}>Encerrar guia</button>
    </div>
  </aside>;
}

export function MiningGuide({total, canMine, ...actions}: GuideActions & {total:number; canMine:boolean}) {
  const left = 11 - total;
  return <Guide {...actions} title={left > 0 ? "Minere até chegar a 11 roids" : "Meta de 11 roids atingida"}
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
