import { useLayoutMode } from "../pages/DisplaySettings";
import "../components/planet-rules.css";
import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Guide, type GuideActions } from "./MissionGuide";
import { CoordLink } from "../components/CoordLink";
import { IntelReport } from "../components/IntelReport";
import { OperationsBar, Target, useOperations, valid, type Coords } from "./Operations";

function fmt(n: number) { return n.toLocaleString("pt-BR"); }

// Emoji de fallback por tipo de agente (usado se a arte dedicada não carregar).
const AGENT_EMOJI: Record<string, string> = {
  P: "🔍", // Padrão (recon)
  M: "🎖️", // Militar (naves)
  T: "📡", // Transmissão (notícias)
  D: "🕵️", // Duplo (frotas)
  AE: "🗡️", // Espionagem ofensiva
  CE: "🛡️", // Contra-Espionagem
};
// Artes dos agentes (game asset). Cada raça tem a sua; cascata de fallback:
// arte da raça -> arte genérica -> emoji. Só o dono vê (não vaza raça).
const AGENT_ART = new Set(["P", "M", "T", "D", "AE", "CE"]);
const AGENT_RACES = new Set(["humanos", "daharan", "rakshasa", "mech", "insecta"]);
// onZoom: se passado, clicar na ARTE amplia no lightbox (igual às naves no Hangar).
function AgentIcon({ k, race, size = 30, onZoom }: { k: string; race?: string; size?: number; onZoom?: (src: string, alt: string) => void }) {
  // Candidatos de imagem em ordem de preferência.
  const sources: string[] = [];
  if (AGENT_ART.has(k)) {
    if (race && AGENT_RACES.has(race)) sources.push(`/art/agents/${race}/${k}.jpg`);
    sources.push(`/art/agents/${k}.jpg`);
  }
  const [idx, setIdx] = useState(0);
  if (useLayoutMode()!=="modern") return <b>{k}</b>;
  const hasImg = idx < sources.length;
  const src = hasImg ? sources[idx] : "";
  // Clique amplia (lightbox). O handler fica no CONTAINER (não só na img) e a img
  // não captura o clique (pointerEvents none) — assim o toque funciona melhor no
  // celular e a área clicável é a moldura inteira. Só amplia se houver arte real.
  const clickable = !!onZoom && hasImg;
  const box = {
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: size, height: size, borderRadius: 7, border: "1px solid var(--border)",
    background: "var(--inset-strong)", overflow: "hidden", flex: "0 0 auto",
    cursor: clickable ? "zoom-in" : undefined,
    ...(hasImg ? {} : { fontSize: size * 0.56 }),
  } as const;
  return (
    <span
      style={box}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-label={clickable ? "Ampliar agente "+k : undefined}
      onKeyDown={clickable ? e=>{
        if(e.key==="Enter" || e.key===" "){e.preventDefault();onZoom!(src,k);}
      } : undefined}
      title={clickable ? "Clique para ampliar" : undefined}
      onClick={clickable ? (e) => { e.stopPropagation(); onZoom!(src, k); } : undefined}
    >
      {hasImg ? (
        <img src={src} alt={k} width={size} height={size}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", pointerEvents: "none" }}
          onError={() => setIdx((i) => i + 1)} />
      ) : (AGENT_EMOJI[k] ?? "🕵️")}
    </span>
  );
}

type AgentCat = Awaited<ReturnType<typeof api.agents>>["catalog"][number];

type Report = Awaited<ReturnType<typeof api.spyReports>>["reports"][number];
type Agent = "P"|"M"|"T"|"D";
const roles = {P:"Padrão",M:"Militar",T:"Transmissão",D:"Duplo"};

export function Inteligencia({onChanged,guide}:{onChanged:()=>void; guide?:GuideActions & {target:string}}) {
  const {data,refresh,warning}=useOperations(api.agents);
  const trainingMission = guide?.target === "train" || guide?.target === "defense";
  const spyMission = guide?.target === "spy" || guide?.target === "spy-training";
  const [tab,setTab]=useState(trainingMission || guide?.target==="spy-training" ? 1 : 0);
  const [coords,setCoords]=useState<Coords>(["","",""]);
  const [agent,setAgent]=useState<Agent>();
  const [qty,setQty]=useState<Record<string,number>>({});
  const [report,setReport]=useState<Pick<Report,"intel"|"hash">>();
  const [query,setQuery]=useState("");
  const [history,setHistory]=useState<Report[]>();
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [error,setError]=useState("");
  const [zoom,setZoom]=useState<{src:string;alt:string}>();
  const room=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const selector=feedback || error ? ".op-message" : report ? ".op-report" : "";
    if(selector) room.current?.querySelector(selector)?.scrollIntoView({block:"start"});
  },[feedback,error,report]);
  useEffect(()=>{
    if(!zoom)return;
    const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setZoom(undefined);};
    window.addEventListener("keydown",close);
    return ()=>window.removeEventListener("keydown",close);
  },[zoom]);

  async function act(fn:()=>Promise<void>,update=true) {
    if(busy)return;
    setBusy(true);setError("");setFeedback("");
    try {
      await fn();
      if(update){onChanged();await refresh();}
    } catch(e){setError(e instanceof Error?e.message:"Falha na operação.");}
    finally{setBusy(false);}
  }
  function select(i:number){
    setTab(i);setFeedback("");setError("");setReport(undefined);
    if(i===2)void act(async()=>setHistory((await api.spyReports()).reports),false);
  }
  if(!data)return <div className="op-room">{warning}</div>;
  const count=(k:string)=>data.catalog.find(a=>a.key===k)?.count??0;
  const defense = guide?.target === "defense";
  const needsCO = !count("AE");
  const matchesMission = (key:string) => spyMission ? (needsCO ? key==="AE" : key in roles) : !defense || key==="CE";
  const trained = data.catalog.some(a => matchesMission(a.key) && a.count > 0);
  const queued = data.training.find(t => matchesMission(t.key));
  const candidate = data.catalog.find(a => matchesMission(a.key) && a.unlocked);
  const canSpy = !needsCO && Object.keys(roles).some(k => count(k) > 0);
  const showTab = trainingMission || !canSpy ? 1 : 0;
  const trainingHint = trained ? "Agente em estoque. Volte às missões para conferir seu progresso." :
    queued ? "Treinamento em andamento. A missão exige um agente pronto em estoque." :
    !candidate ? "Confira os requisitos do agente em Treinamento e libere a tecnologia necessária." :
    "Informe a quantidade e clique em Treinar. " + (defense ? "Escolha Contraespionagem (CE)." : "Qualquer tipo de agente conta.");
  const spyHint = report ? "Relatório gerado. Confira o resultado e volte às missões." :
    !canSpy && queued ? "Treinamento em andamento. Aguarde a conclusão antes de espionar." :
    needsCO ? "Treine um Coordenador de Operação (CO). Sem ele, a tentativa falha e consome o agente enviado." :
    !canSpy ? "Treine um agente P, M, T ou D antes de tentar o reconhecimento." :
    "Confira o destino e escolha um agente. Cada tentativa consome um agente. A missão exige gerar um relatório.";
  const portrait=(key:string,size:number)=><AgentIcon key={data.race+key} k={key} race={data.race} size={size} onZoom={(src,alt)=>setZoom({src,alt})}/>;
  const reports=history?.filter(r=>[r.targetName,r.targetCoords,r.agent,"#"+r.tick].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const notice=<>{error && <div role="alert" className="op-message">{error}</div>}
    {feedback && <div role="status" className="op-message">{feedback}</div>}</>;
  const result=report && <section className="op-block op-report">
    <header><h2>{report.intel.name} · <CoordLink c={report.intel.coords}/></h2>
      {report.hash && <button disabled={busy} onClick={()=>act(async()=>{
        await api.allianceIntelShare(report.hash);setFeedback("Relatório compartilhado com a aliança.");
      },false)}>Compartilhar com a aliança</button>}
      <button onClick={()=>{setReport(undefined);setFeedback("");}} disabled={busy}>Fechar relatório</button>
    </header>
    <IntelReport intel={report.intel}/>
  </section>;

  return <>
    <div className="op-room" ref={room}>
      {guide && <Guide {...guide} title={defense ? "Contraespionagem" : trainingMission ? "Treine um agente" : "Gere um relatório de espionagem"}
        hint={trainingMission ? trainingHint : spyHint}
        restore={tab !== showTab && !busy && !report ? () => select(showTab) : undefined}
        action={showTab ? "Abrir treinamento" : "Abrir reconhecimento"}/>}
      <OperationsBar stats={[["Espionagem · CO",count("AE")],["Defesa · CE",data.protection?.ce??count("CE")],["Em treino",data.training.reduce((n,t)=>n+t.quantity,0)]]}
        tabs={["Espionar","Treinamento","Relatórios"]} active={tab} select={select} disabled={busy}/>
      <details className="gw-rules">
        <summary>Como funciona a espionagem?</summary>
        <p>Com {fmt(data.protection.roids)} roids, sua referência é <b>{fmt(Math.ceil(data.protection.roids/2))} CO</b> e <b>{fmt(data.protection.needed)} CE</b>. A referência acompanha o tamanho do planeta e não garante sucesso.</p>
        <p>Os Coordenadores de Operação (antigos AE) são sua força ofensiva. Cada lado divide seus agentes pelos próprios roids. Rakshasa recebe +30% na contraespionagem. Dobrar os roids mantendo os agentes reduz a cobertura pela metade.</p>
        <p>Com coberturas efetivas iguais e positivas, a chance é 50%. Com o dobro da cobertura do alvo, chega a 89%. O limite é 95%. Sem CO, a chance é zero.</p>
        <p>CO e CE permanecem no planeta. A tentativa consome um agente da missão mesmo se falhar. Padrão (AP) revela moral e prontidão, Militar (AM) detalha naves, Transmissão (AT) mostra notícias e Duplo (AD) mostra frotas.</p>
      </details>
      {warning}
      {tab===0 && <>
        <section className="op-block" data-guide-action={spyMission && canSpy && !report}>
          <header><h2>Reconhecimento</h2><span>Custo por tentativa · 1 agente</span></header>
          <Target coords={coords} disabled={busy} change={next=>{setCoords(next);setReport(undefined);setFeedback("");setError("");}}/>
          <div className="op-agents" data-guide-focus={valid(coords) && (!agent || !count(agent))?"Escolher agente":undefined}>
            {(["P","M","T","D"] as const).map(k=><button key={k} disabled={busy || !count(k)}
              aria-pressed={agent===k} onClick={()=>{setAgent(k);setReport(undefined);setError("");setFeedback("");}}>
              <AgentIcon k={k} race={data.race} size={54}/>
              <span><b>{roles[k]}</b><small>A{k} · {fmt(count(k))} em estoque</small></span>
            </button>)}
          </div>
          <div className="op-submit"><span>{agent ? data.catalog.find(a=>a.key===agent)?.desc : "Selecione o tipo de agente para a missão."}</span>
            <button className="op-primary" data-guide-focus="Localizar envio" disabled={busy || !valid(coords) || !agent || !count(agent)} onClick={()=>{
              if(!agent)return;
              void act(async()=>{
                setReport(undefined);
                const [g,s,slot]=coords.map(Number);
                const r=await api.spy(g,s,slot,agent);
                if(r.failed || !r.intel)setError(r.error??"Espionagem falhou.");
                else setReport({intel:r.intel,hash:r.hash??""});
              });
            }}>{busy?"Aguarde…":"Espionar"+(valid(coords)?" "+coords.join(":"):"")}</button>
          </div>
          {!count("AE") && <p>Treine Coordenadores de Operação (CO) para ter chance de sucesso.</p>}
        </section>
        {notice}{result}
        <details className="op-block"><summary>Como funciona a contra-espionagem?</summary>
          <p>Treine CE para defender seus dados e CO para melhorar seus scans. A sabotagem tem defesa própria.</p>
          <p>Com forças iguais, a referência de sucesso do atacante é de 50% para espionagem e 33% para sabotagem. Com metade da sua força, cai para cerca de 11% e 6%, respectivamente.</p>
        </details>
      </>}
      {tab===1 && <>
        {data.training.length>0 && <section className="op-block">
          <h2>Fila de treinamento</h2>
          {data.training.map(t=><div className="op-row" key={t.id}>
            {portrait(t.key,40)}<b>{fmt(t.quantity)} × {t.key}</b><span>{t.ticksRemaining} ticks restantes</span>
            <button className="op-stop" title="Reembolso proporcional ao tempo restante" disabled={busy} onClick={()=>act(async()=>{
              await api.cancelOrder(t.id);setFeedback("Treino cancelado com reembolso proporcional.");
            })}>Cancelar</button>
          </div>)}
        </section>}
        {notice}
        <div className="op-grid">
          {data.catalog.map(a=>{
            const n=qty[a.key]||0;
            const cost=[a.cost.metalium,a.cost.carbonum,a.cost.plutonium];
            const enough=(Object.keys(a.cost) as (keyof AgentCat["cost"])[]).every(k=>a.cost[k]*n<=data.resources[k]);
            return <article key={a.key} className="op-block" data-guide-action={(trainingMission || spyMission) && !trained && !queued && a === candidate}>
              <header>{portrait(a.key,72)}<div><small>{a.key==="AE"?"CO":a.key} · {fmt(a.count)} em estoque</small><h3>{a.name}</h3></div></header>
              <p>{a.desc}</p>
              <div className="op-metrics"><span>Metalium / Carbonum / Plutonium</span><b>{cost.map(fmt).join(" / ")} · {a.ticks}t</b></div>
              {a.unlocked ? <>
                {n>0 && <small>Total · {cost.map(c=>fmt(c*n)).join(" / ")}{!enough && " · Recursos insuficientes"}</small>}
                <div className="op-train">
                  <input data-guide-focus={!n || !enough ? "Ajustar quantidade" : undefined}
                    type="number" min={0} step={1} inputMode="numeric" aria-label={"Quantidade de "+a.name} placeholder="0" disabled={busy}
                    value={n || ""} onChange={e=>setQty({...qty,[a.key]:Math.max(0,Math.floor(Number(e.target.value)))})}/>
                  <button className="op-primary" data-guide-focus="Localizar treino" disabled={!n || !enough || busy} onClick={()=>act(async()=>{
                    await api.buildAgent(a.key,n);setQty({...qty,[a.key]:0});setFeedback("Treino iniciado · "+fmt(n)+" × "+a.key);
                  })}>Treinar</button>
                </div>
              </> : <small>Requer pesquisa de nível {a.level}</small>}
            </article>;
          })}
        </div>
      </>}
      {tab===2 && <>
        {notice}
        {result || <section className="op-block">
          <header><h2>Relatórios de espionagem</h2><input type="search" aria-label="Filtrar relatórios" placeholder="Planeta, coordenada, agente ou tick" value={query} onChange={e=>setQuery(e.target.value)}/></header>
          {busy && <p>Consultando relatórios…</p>}
          {reports?.length===0 && <p>Nenhum relatório encontrado.</p>}
          {reports?.map(r=><div className="op-row" key={r.id}>
            <b>{r.targetName}</b><CoordLink c={r.targetCoords}/><span>{r.agent} · Tick #{r.tick}</span>
            <button disabled={!r.intel || busy} onClick={()=>{setReport(r);setFeedback("");}}>Abrir</button>
          </div>)}
        </section>}
      </>}
    </div>
    {zoom && <div className="lightbox" onClick={()=>setZoom(undefined)}>
      <button className="lightbox-close" onClick={()=>setZoom(undefined)} aria-label="Fechar">✕</button>
      <img src={zoom.src} alt={zoom.alt} onClick={e=>e.stopPropagation()}/>
      <div className="lightbox-cap">{zoom.alt}</div>
    </div>}
  </>;
}
