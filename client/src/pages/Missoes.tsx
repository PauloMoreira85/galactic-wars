import { useState } from "react";
import { api } from "../api";
import { useCommandFeed } from "./useCommandFeed";
import { tutorialTargets } from "./MissionGuide";

type Mission = Awaited<ReturnType<typeof api.missions>>["missions"][number];
const destinations = {
  tecnologia: "Tecnologia", recursos: "Recursos", ferramentas: "Ferramentas ↗",
  naves: "Naves", frotas: "Frotas", galaxia: "Galáxia", intel: "Inteligência",
  sabotagem: "Sabotagem", mensagens: "Mensagens", noticias: "Notícias",
  votacao: "Votação", aliancas: "Alianças",
};
type Destination = keyof typeof destinations;

const guide: Record<string, [Destination, string] | undefined> = {
  m_fundicao: ["tecnologia", "Na trilha Mineração, construa a Fundição de Metalium."],
  m_roids5: ["recursos", "Minere asteroides até ter 11 roids. Cada um produz recursos a cada tick."],
  m_carbonum_pesq: ["tecnologia", "Na trilha Mineração, pesquise Desenvolvimento de Carbonum."],
  m_carbonum_build: ["tecnologia", "Construa a Extração de Carbonum para começar a produzir esse recurso."],
  m_plutonium: ["tecnologia", "Construa o Reator de geração rápida para produzir combustível para as frotas."],
  m_roids15: ["recursos", "Continue minerando até alcançar 15 roids no total."],
  m_mina_profunda: ["tecnologia", "Pesquise Ruptura nuclear de baixo custo para liberar as minas profundas."],
  m_calc: ["ferramentas", "Abra a calculadora para simular o custo de uma pesquisa ou construção."],
  m_fabrica: ["tecnologia", "Na trilha Naves, construa as Indústrias de Naves."],
  m_nave1: ["naves", "Escolha um modelo no hangar e construa sua primeira nave."],
  m_frota: ["frotas", "Selecione Criar frota. Depois, transfira naves da base para ela."],
  m_desloc: ["tecnologia", "Em Deslocamento, pesquise Propulsores de alta velocidade."],
  m_galaxia: ["galaxia", "Abra a galáxia e encontre os planetas vizinhos pelas coordenadas."],
  m_envio: ["frotas", "Escolha uma frota, informe o destino e envie para defesa ou ataque."],
  m_combate: ["frotas", "Participe de um combate atacando ou defendendo um aliado. Veja o resultado em Combates."],
  m_intel: ["tecnologia", "Construa a Central de Inteligência para liberar o treinamento de agentes."],
  m_agente: ["intel", "Escolha um tipo de agente e inicie o treinamento."],
  m_ce: ["intel", "Treine um agente de contraespionagem para proteger o planeta."],
  m_espionar: ["intel", "Informe as coordenadas do alvo e envie um agente de reconhecimento."],
  m_sabotar: ["sabotagem", "Escolha o alvo e o tipo de operação e envie um agente."],
  m_msg: ["mensagens", "Inicie uma conversa pelas coordenadas de outro comandante e envie uma mensagem."],
  m_news: ["noticias", "Confira os últimos eventos do seu planeta."],
  m_voto: ["votacao", "Vote para escolher o Comandante Geral (CG) do seu sistema."],
  m_alianca: ["aliancas", "Crie uma aliança ou entre em uma existente para jogar com outros comandantes."],
};

function rewardLabel(r: Mission["reward"]) {
  const labels = { m:"Metalium", c:"Carbonum", p:"Plutonium", roidM:"roid M", roidC:"roid C", roidP:"roid P" };
  return (Object.keys(labels) as (keyof typeof labels)[]).filter(key => r[key])
    .map(key => r[key]!.toLocaleString("pt-BR") + " " + labels[key]).join(" · ");
}

export function Missoes({ groupUrl, onOpen }: { groupUrl: string; onOpen: (key: Destination, target?: string) => void }) {
  const { data, failed, retry } = useCommandFeed(api.missions);
  const [pending, setPending] = useState(false);
  const missions = data?.missions ?? [];
  const remaining = missions.filter(m => !m.done);
  const done = missions.length - remaining.length;
  const next = remaining[0];

  function task(m: Mission) {
    const step = guide[m.key];
    const target = tutorialTargets[m.key];
    return <article key={m.key} data-next={m === next} data-done={m.done}>
      <div>
        {m === next && <small>Próxima missão</small>}
        <strong>{m.key === "m_voto" ? "Vote no seu sistema" : m.key === "m_fundicao" ? "Fundição de Metalium" : m.title}</strong>
        {!m.done && <p>{step?.[1] ?? m.desc}</p>}
        <span>{m.done ? "Recebido" : "Recompensa"} · {rewardLabel(m.reward)}</span>
      </div>
      {m.done ? <small>✓ Concluída</small> : step && <button onClick={() => onOpen(step[0], target)}>
        {target ? "Guia · " : ""}{destinations[step[0]]}
      </button>}
    </article>;
  }

  return <section className="command-feed">
    <div className="gw-invite">
      <div><strong>Grupo do GW no WhatsApp</strong>
        <p>Tire dúvidas sobre as missões e encontre aliados para jogar.</p></div>
      <a href={groupUrl} target="_blank" rel="noopener noreferrer">Entrar no grupo ↗</a>
    </div>
    {failed && <p role="alert">Falha ao atualizar as missões. <button onClick={retry}>Tentar novamente</button></p>}
    {!data ? !failed && <p role="status">Carregando missões…</p> : !missions.length ? <p>Nenhuma missão disponível.</p> : <>
      <div className="feed-tools">
        <strong>{done} de {missions.length} concluídas</strong>
        <progress aria-label="Missões concluídas" max={missions.length} value={done}/>
        <button aria-pressed={pending} onClick={() => setPending(!pending)}>Só pendentes · {remaining.length}</button>
      </div>
      {next ? task(next) : <p role="status">Você concluiu todas as missões!</p>}
      {next && <p>As recompensas entram automaticamente quando você conclui cada missão.</p>}
      {(pending ? remaining : missions).filter(m => m !== next).map(task)}
    </>}
  </section>;
}
