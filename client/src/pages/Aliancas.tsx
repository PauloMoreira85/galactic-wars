import { useEffect, useRef, useState } from "react";
import { IntelReport } from "../components/IntelReport";
import "./aliancas.css";
import { AllianceOpenings, Recruitment } from "./Recruitment";
import { Guide, type GuideActions } from "./MissionGuide";
import { api, REFRESH_MS, type AllianceView, type AttackBoardView, type AllianceIntelItem, ROLE_LABEL, ALLIANCE_ROLES } from "../api";
import { CoordLink } from "../components/CoordLink";

function abrirCalcComHash(hash: string) {
  window.open("/ferramentas?tool=calculadora#scan="+encodeURIComponent(hash), "_blank", "noopener,noreferrer");
}

function ScanActions({hash}:{hash:string}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [report,setReport]=useState<Awaited<ReturnType<typeof api.spyLookup>>>();
  const [error,setError]=useState(false);
  const request=useRef(0);
  async function view(){
    const id=++request.current;
    setReport(undefined);
    setError(false);
    if(!dialog.current?.open) dialog.current?.showModal();
    try {
      const result=await api.spyLookup(hash);
      if(!result.intel) throw new Error();
      if(request.current===id) setReport(result);
    } catch { if(request.current===id) setError(true); }
  }
  return <div className="alliance-scan">
    <button onClick={view}>Ver</button>
    <button onClick={()=>abrirCalcComHash(hash)}>Calculadora</button>
    <dialog className="alliance-report" ref={dialog} aria-label="Espionagem compartilhada"
      onClose={()=>{request.current++;setReport(undefined);}}>
      <header>
        <b>{report ? report.targetName+" · "+report.targetCoords+" · Tick #"+report.tick : "Espionagem compartilhada"}</b>
        <button onClick={()=>dialog.current?.close()} autoFocus>Fechar</button>
      </header>
      {report ? <IntelReport intel={report.intel}/> : error
        ? <p role="alert">Não foi possível abrir a espionagem. <button onClick={view}>Tentar novamente</button></p>
        : <p role="status">Carregando espionagem…</p>}
    </dialog>
  </div>;
}

// Abre a aba Frotas (mesma página) já com a coord do alvo nos campos de envio e
// a ação em "ataque". Guarda o alvo num preset lido pela Frotas ao montar.
function atacarAlvo(coord: string) {
  try { localStorage.setItem("gw_fleet_target", JSON.stringify({ coord, at: Date.now() })); } catch {}
  window.dispatchEvent(new CustomEvent("gw:goto-frota"));
}

const commandRoles = ["lider", "alto_comando", "ac", "dc"];
const roleNames: Record<string,string> = {
  ...ROLE_LABEL, lider: "Líder (TL)", ac: "Comando de ataque (AC)", dc: "Comando de defesa (DC)",
};

export function Aliancas({guide, myPlanetId, onChat, onMessage,recruitment}: {
  recruitment?:boolean;
  guide?: GuideActions;
  myPlanetId?: string;
  onChat?: () => void;
  onMessage?: (coords:string) => void;
}) {
  const [roleFilter, setRoleFilter] = useState("");
  const [order, setOrder] = useState("");
  const [options, setOptions] = useState(false);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const [leaving,setLeaving] = useState(false);
  const [a, setA] = useState<AllianceView | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [invite, setInvite] = useState("");
  const [tab,setTab]=useState("members");
  const [search,setSearch]=useState("");
  const [loadError,setLoadError]=useState(false);

  const refreshId = useRef(0);
  const displayedId = useRef(0);
  function update(view: AllianceView, id = ++refreshId.current) {
    // Uma leitura anterior à ação não deve sobrescrever a lista já atualizada.
    if (id < displayedId.current) return;
    displayedId.current = id;
    setA(view);
    setLoadError(false);
  }
  async function load() {
    const id = ++refreshId.current;
    try { update(await api.alliance(), id); }
    catch { if (id === refreshId.current) setLoadError(true); }
  }
  useEffect(() => { if (a?.inAlliance) void api.markSeen("alliance"); }, [a?.inAlliance]);
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, []);
  async function act(fn: () => Promise<AllianceView>) {
    setError("");
    try { update(await fn()); } catch (e: any) { setError(e.message ?? "Falha"); }
  }

  const warning=loadError && <p role="alert">Falha ao atualizar a aliança. <button onClick={load}>Tentar novamente</button></p>;
  if (!a) return <div className="panel">{warning || <div role="status">Carregando aliança…</div>}</div>;

  if (!a.inAlliance) {
    const directory = recruitment && a.openings != null;
    return (
      <section className="alliance-hub">
        {guide && <Guide {...guide} title="Entre em uma aliança" hint={a.myRequests?.length ?
          "Seu pedido está pendente. A missão conta quando a aliança aceitar sua entrada." :
          directory ? "Escolha uma aliança com vaga e envie um pedido ou crie a sua." :
          "Peça entrada usando a tag ou o nome da aliança. Você também pode criar a sua."}/>}
        {warning}
        {directory ? <AllianceOpenings alliance={a} update={update}/> :
        <div className="panel" data-guide-action={!!guide && !a.myRequests?.length}>
          <h2>Entrar em uma aliança</h2>
          <div className="cost">Digite a <b>tag</b> (ou o nome) da aliança. Os líderes recebem seu pedido e aceitam ou recusam.</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <input placeholder="tag da aliança (ex: OS)" value={invite} onChange={(e) => setInvite(e.target.value)} style={{ width: 200, margin: 0, padding: "6px 8px" }} />
            <button disabled={!invite.trim()} onClick={() => act(async () => { const r = await api.allianceRequest(invite.trim()); setInvite(""); return r; })}>pedir pra entrar</button>
          </div>
        </div>}
        {(a.myRequests?.length ?? 0) > 0 && (
            <div className="panel">
              <h2>Seus pedidos pendentes</h2>
              {a.myRequests!.map((i) => (
                <div className="application-row" key={i.requestId}>
                  <div><b>[{i.tag}] {i.name}</b> <span className="roid-count">· aguardando aprovação</span>
                    {i.message && <p>{i.message}</p>}
                  </div>
                  <button className="link" aria-label={`Cancelar pedido para ${i.tag}`}
                    onClick={() => act(() => api.allianceRequestCancel(i.requestId))}>cancelar</button>
                </div>
              ))}
            </div>
          )}
        {error && <div className="error" role="alert">{error}</div>}
        <div className="panel">
          <h2>Criar sua própria aliança</h2>
          <div className="cost">Você assume a liderança e recebe os pedidos de entrada.
            {a.maxMembers != null && <> A aliança comporta até {a.maxMembers} planetas, incluindo o seu.</>}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <input placeholder="Nome da aliança" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 220, margin: 0, padding: "6px 8px" }} />
            <input placeholder="Tag" value={tag} onChange={(e) => setTag(e.target.value)} style={{ width: 100, margin: 0, padding: "6px 8px" }} />
            <button disabled={!name.trim() || !tag.trim()} onClick={() => act(() => api.allianceCreate(name.trim(), tag.trim()))}>criar</button>
          </div>
        </div>
      </section>
    );
  }

  const command=commandRoles.includes(a.myRole??"");
  const tabs=[["members","Membros"],["intel","Scans"],["board","Ataque"]];
  if(command) tabs.push(["movement","Movimentação"]);
  if(a.canInvite) tabs.push(["requests",(recruitment?"Recrutamento e pedidos":"Pedidos")+" ("+(a.pending?.length??0)+")"]);
  const current=tabs.some(([key])=>key===tab)?tab:"members";
  const roster = a.members ?? [];
  const full = a.maxMembers != null && roster.length >= a.maxMembers;
  const transferFirst = a.isLeader && roster.length>1;
  const query = normalize(search.trim());
  const members = roster.filter(m => (!roleFilter || roleFilter === m.role) &&
    normalize([m.commander, m.name, m.coords, roleNames[m.role], ROLE_LABEL[m.role], m.role].join(" ")).includes(query));
  if (order === "name") members.sort((x,y) => x.commander.localeCompare(y.commander,"pt-BR"));
  if (order === "coords") members.sort((x,y) => x.coords.localeCompare(y.coords,"pt-BR",{numeric:true}));
  const hue = Array.from(a.tag ?? "").reduce((n,c) => (n*31+c.charCodeAt(0))%360, 0);
  return (
    <section className="alliance-hub" key={a.id}>
      {guide && <Guide {...guide} title="Você já faz parte de uma aliança" hint="Volte às missões para conferir seu progresso."/>}
      {warning}
      <div className="panel alliance-heading">
        <div className="tag-mast">
          <svg viewBox="0 0 88 96" aria-hidden="true" style={{color:"hsl("+hue+" 76% 74%)"}}>
            <path d="M44 3 83 17V57L73 73 44 93 15 73 5 57V17Z" stroke="currentColor" strokeWidth="2" fill="#08101c"/>
            <path d="M12 33V22L44 10 76 22V33M12 58L44 81 76 58" fill="none" stroke="currentColor" opacity=".6"/>
            <path d="M44 15l4 9 12 3-12 3-4 9-4-9-12-3 12-3zM30 63l14 6 14-6-14 12z" fill="currentColor"/>
            <text x="44" y="56" fill="white" textAnchor="middle" fontSize={a.tag?.length===5?17:20} fontWeight="700" fontFamily="monospace">{a.tag}</text>
          </svg>
          <div>
            <h2>{a.name}</h2>
            <span>{roleNames[a.myRole!] ?? a.myRole} · {roster.length}{a.maxMembers != null && `/${a.maxMembers}`} membros</span>
          </div>
          <div className="tag-actions">
            {onChat && <button onClick={onChat}>Chat da aliança</button>}
            {a.isLeader && <button aria-expanded={options} onClick={()=>setOptions(!options)}>Opções</button>}
            <button className="btn-danger leave-alliance" disabled={leaving} onClick={()=>leaveDialog.current?.showModal()}>Sair da aliança</button>
          </div>
        </div>
        <dialog ref={leaveDialog} className="leave-confirm" aria-labelledby="leave-title">
          <h2 id="leave-title">Sair de [{a.tag}] {a.name}?</h2>
          <p>{transferFirst ? "Antes de sair, transfira a liderança para outro jogador na aba Membros." :
            roster.length===1 ? "Você é o último membro. Se sair, a aliança será dissolvida." :
            "Você perderá o acesso ao chat, aos planos e aos relatórios da aliança."}</p>
          <div className="tag-actions">
            <button autoFocus onClick={()=>leaveDialog.current?.close()}>Cancelar</button>
            {transferFirst ? <button onClick={()=>{
              leaveDialog.current?.close();setSearch("");setRoleFilter("");setTab("members");
            }}>Ver membros</button> :
            <button className="btn-danger leave-alliance" disabled={leaving} onClick={async()=>{
              leaveDialog.current?.close();
              setLeaving(true);
              await act(()=>api.allianceLeave(a.id!,roster.length===1));
              setLeaving(false);
            }}>{roster.length===1?"Dissolver e sair":"Confirmar saída"}</button>}
          </div>
        </dialog>
        {options && a.isLeader && <div className="tag-options">
          <form key={a.name+"-"+a.tag} onSubmit={e=>{
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const n = String(data.get("name")).trim();
            const t = String(data.get("tag")).trim().toUpperCase();
            if (n !== a.name || t !== a.tag) act(()=>api.allianceRename(n,t));
          }}>
            <label>Nome da aliança<input name="name" required minLength={3} maxLength={40} defaultValue={a.name}/></label>
            <label>Tag<input name="tag" required pattern="[a-zA-Z0-9]{2,5}" title="2 a 5 letras ou números" maxLength={5} defaultValue={a.tag}/></label>
            <button type="submit">Salvar</button>
          </form>
        </div>}
        {error && <div className="error" role="alert">{error}</div>}
        <div className="alliance-nav" role="group" aria-label="Seções da aliança">
          {tabs.map(([key,label])=><button key={key} aria-pressed={current===key} onClick={()=>{
            setTab(key);
            if(key==="requests") void load();
          }}>{label}</button>)}
        </div>
      </div>
      {command && !loadError && <PainelMovimentacao expanded={current==="movement"} onOpen={()=>setTab("movement")}/>}
      <div hidden={current!=="members"} className="alliance-brief">
      <MuralOrdens a={a} act={act} />
      <details className="panel tag-command">
        <summary>Equipe de comando</summary>
        <div>{commandRoles.map(role=><section key={role}>
          <strong>{roleNames[role]}</strong>
          {roster.filter(m=>m.role===role).map(m=>
            onMessage && m.planetId!==myPlanetId
              ? <button className="link" key={m.planetId} aria-label={"Mensagem para "+m.commander} onClick={()=>onMessage(m.coords)}>{m.commander} ↗</button>
              : <span key={m.planetId}>{m.commander}{myPlanetId===m.planetId && " (você)"}</span>)}
          {!roster.some(m=>m.role===role) && <span>Vago</span>}
        </section>)}</div>
      </details>
      </div>

      <div hidden={current!=="board"}><QuadroAtaque active={current==="board"}/></div>

      <div hidden={current!=="intel"}><IntelDaTag active={current==="intel"}/></div>

      {current==="requests" && a.canInvite && (
        <div className="panel" style={(a.pending?.length ?? 0) > 0 ? { borderColor: "var(--accent)" } : undefined}>
          <h2>Pedidos de entrada</h2>
          {full && <p className="cost">Aliança sem vagas. Para aceitar um pedido, a aliança precisa ter menos de {a.maxMembers} planetas.</p>}
          {(a.pending?.length ?? 0) === 0 ? (
            <div className="roid-count">Nenhum pedido pendente para <b>[{a.tag}]</b>. Se o jogador cancelar ou entrar em outra aliança, o pedido sai da lista.</div>
          ) : (
            a.pending!.map((p) => (
              <div className="application-row" key={p.requestId}>
                <div><b>{p.commander}</b> <span className="roid-count">· planeta {p.name}</span>
                  {p.message && <p>{p.message}</p>}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button disabled={full} onClick={() => act(() => api.allianceRequestAccept(p.planetId,p.requestId))}>aceitar</button>
                  <button className="link" style={{ color: "var(--danger)" }} onClick={() => act(() => api.allianceRequestReject(p.planetId,p.requestId))}>recusar</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
      {recruitment && current==="requests" && a.canInvite && <Recruitment key={a.id} alliance={a} update={update}/>}

      {current==="members" && <div className="panel alliance-members">
        <header><h2>Membros · {members.length}/{roster.length}</h2>
          <input type="search" aria-label="Buscar membros" placeholder="Nome, planeta ou coordenada" value={search} onChange={e=>setSearch(e.target.value)}/>
          <select aria-label="Filtrar cargo" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}>
            <option value="">Todos os cargos</option>
            {ALLIANCE_ROLES.map(r=><option key={r} value={r}>{roleNames[r]}</option>)}
          </select>
          <select aria-label="Ordenar membros" value={order} onChange={e=>setOrder(e.target.value)}>
            <option value="">Ordem original</option><option value="name">Comandante A–Z</option><option value="coords">Coordenada</option>
          </select>
          {(search || roleFilter) && <button onClick={()=>{setSearch("");setRoleFilter("")}}>Limpar filtros</button>}
        </header>
        {!members.length && <p>Nenhum membro encontrado.</p>}
        <table>
          <thead><tr><th>Comandante</th><th>Planeta</th><th>Coord.</th><th>Cargo</th>{a.canManage && <th>Ações</th>}</tr></thead>
          <tbody>
            {members.map((m) => {
              // Cargos que ESTE usuário pode atribuir a este membro.
              // TL: todos. HC: só os operacionais (não TL/HC) e só em quem não é TL/HC.
              const targetLocked = m.role === "lider" || (!a.isLeader && m.role === "alto_comando");
              const assignable = a.isLeader ? ALLIANCE_ROLES : ALLIANCE_ROLES.filter((r) => r !== "lider" && r !== "alto_comando");
              const canKick = a.canManage && !targetLocked && m.role !== "lider" && (a.isLeader || m.role !== "alto_comando");
              return (
                <tr key={m.planetId}>
                  <td>{m.commander}</td>
                  <td>{m.name}</td>
                  <td><CoordLink c={m.coords} /></td>
                  <td>
                    {a.canManage && !targetLocked ? (
                      <select aria-label={"Cargo de "+m.commander} value={m.role} onChange={e=>{
                        const role=e.target.value;
                        if(role==="lider" && !window.confirm("Transferir a liderança para "+m.commander+"? Você passará ao Alto Comando.")) return;
                        act(()=>api.allianceRole(m.planetId,role));
                      }}
                        style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "2px 6px" }}>
                        {assignable.map(r => <option key={r} value={r}>{r==="ac" ? "Ataque (AC)" : r==="dc" ? "Defesa (DC)" : roleNames[r]}</option>)}
                      </select>
                    ) : <b>{roleNames[m.role] ?? m.role}</b>}
                  </td>
                  {a.canManage && <td>{canKick && <button
                    className="btn-danger"
                    title={`Expulsar ${m.commander} da aliança`}
                    onClick={() => { if (window.confirm(`Expulsar ${m.commander} (${m.name}) da aliança?\n\nEssa ação é imediata e não pode ser desfeita — o jogador precisará ser convidado de novo pra voltar.`)) act(() => api.allianceKick(m.planetId)); }}>
                    ✕ expulsar
                  </button>}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>}
    </section>
  );
}

// Mural de ordens da tag: recado do TL/HC visível a todos; só TL/HC edita.
function MuralOrdens({ a, act }: { a: AllianceView; act: (fn: () => Promise<AllianceView>) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(a.orders ?? "");
  const when = a.ordersAt ? new Date(a.ordersAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : null;
  return (
    <div className="panel" style={{ borderColor: "var(--accent)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Ordens</h2>
        {a.canManage && !editing && <button className="link" onClick={() => { setText(a.orders ?? ""); setEditing(true); }}>editar</button>}
      </div>
      {editing && a.canManage ? (
        <div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={3}
            placeholder="Ex: Alvo da semana: sistema 4:1. Defender 3:2:1 às 20h. Juntar frota pra MASS sexta."
            style={{ width: "100%", margin: "6px 0", resize: "vertical", fontFamily: "inherit" }} />
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => act(async () => { const r = await api.allianceOrders(text); setEditing(false); return r; })}>salvar</button>
            <button className="link" onClick={() => setEditing(false)}>cancelar</button>
          </div>
        </div>
      ) : a.orders ? (
        <>
          <div style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{a.orders}</div>
          {when && <div className="roid-count" style={{ fontSize: 11 }}>— {a.ordersBy ?? "?"} · {when}</div>}
        </>
      ) : (
        <div className="roid-count">Sem ordens no momento.</div>
      )}
    </div>
  );
}

// Quadro de Ataque — sala de alvos (estilo mIRC). Todos veem; comando organiza;
// membro pega quando liberado. 1º a pegar vira dono e decide se abre pra MASS.
function QuadroAtaque({active}:{active:boolean}) {
  const [b, setB] = useState<AttackBoardView | null>(null);
  const [err, setErr] = useState("");
  const [coord, setCoord] = useState("");
  const [note, setNote] = useState("");
  const [filter,setFilter] = useState("all");
  const [search,setSearch] = useState("");
  const [adding,setAdding] = useState(false);
  const [busy,setBusy] = useState(false);
  const [loadError,setLoadError] = useState("");
  const request = useRef(0);
  const saving = useRef(false);

  async function load() {
    if (saving.current) return;
    const id = ++request.current;
    try {
      const board = await api.attackBoard();
      if (id === request.current) { setB(board); setLoadError(""); }
    } catch (e: any) {
      if (id === request.current) setLoadError(e.message || "Falha ao atualizar o quadro.");
    }
  }
  useEffect(() => {
    if (!active) return;
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => { clearInterval(timer); request.current++; };
  }, [active]);
  async function act(fn: () => Promise<AttackBoardView>) {
    if (saving.current) return;
    saving.current = true;
    request.current++;
    setBusy(true);
    setErr("");
    try { setB(await fn()); setLoadError(""); }
    catch (e: any) { setErr(e.message || "Não foi possível concluir a ação."); }
    finally { saving.current = false; setBusy(false); }
  }

  const warning = loadError && <p role="alert">{loadError} <button onClick={load}>Tentar novamente</button></p>;
  if (!b) return warning || <p role="status">Carregando quadro…</p>;

  const groups = [
    {key:"all", label:"Todos", items:b.targets},
    {key:"mine", label:"Meus alvos", items:b.targets.filter(t=>t.mineClaimed)},
    {key:"free", label:"Sem dono", items:b.targets.filter(t=>!t.ownerPlanetId)},
    {key:"mass", label:"MASS aberto", items:b.targets.filter(t=>t.shared)}
  ];
  const query = normalize(search.trim());
  const targets = (groups.find(g=>g.key===filter) ?? groups[0]).items.filter(t=>
    normalize([t.coord,t.targetName,t.note,...t.claimers.map(c=>c.name)].join(" ")).includes(query));
  function resetFilters() { setSearch(""); setFilter("all"); }

  return <section className="panel attack-board">
    <header>
      <h2>Quadro de ataque</h2>
      <strong className={b.locked ? "is-locked" : ""}>{b.locked ? "Travado" : "Liberado"}</strong>
      {b.canManage && <div>
        <button disabled={busy} onClick={()=>act(()=>api.attackLock(!b.locked))}>{b.locked ? "Liberar quadro" : "Travar quadro"}</button>
        <button aria-expanded={adding} onClick={()=>setAdding(!adding)}>{adding ? "Fechar" : "+ Novo alvo"}</button>
      </div>}
    </header>
    <p>{b.locked ? "Aguarde o comando liberar o quadro para pegar alvos ou entrar em um MASS." :
      "Quem pega um alvo primeiro pode abrir um MASS para outros membros participarem."}</p>
    {b.canManage && adding && <form onSubmit={e=>{
      e.preventDefault();
      act(async()=>{
        const result = await api.attackAdd(coord.trim(), note.trim());
        setCoord(""); setNote(""); resetFilters(); setAdding(false);
        return result;
      });
    }}>
      <label>Setor:paralelo:slot<input placeholder="3:1:2" pattern="[0-9]+:[0-9]+:[0-9]+" required
        disabled={busy} value={coord} onChange={e=>setCoord(e.target.value.trim())}/></label>
      <label>Nota opcional<input placeholder="Ex. Segunda onda às 20h" maxLength={120}
        disabled={busy} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <button disabled={busy} type="submit">Adicionar alvo</button>
    </form>}
    {warning}
    {err && <p className="error" role="alert">{err}</p>}
    {b.targets.length > 0 && <div className="attack-tools" role="group" aria-label="Filtrar alvos">
      {groups.map(g=><button key={g.key} aria-pressed={filter===g.key} onClick={()=>setFilter(g.key)}>{g.label} <b>{g.items.length}</b></button>)}
      <input type="search" aria-label="Buscar por coordenada, planeta, nota ou participante" placeholder="Alvo, nota ou participante" value={search} onChange={e=>setSearch(e.target.value)}/>
    </div>}
    {!b.targets.length ? <p>Nenhum alvo no quadro.</p> : !targets.length ?
      <p role="status">Nenhum alvo encontrado. <button onClick={resetFilters}>Limpar filtros</button></p> :
      targets.map(t=>{
        const owner = t.claimers.find(c=>c.isOwner);
        const others = t.claimers.filter(c=>!c.isOwner).map(c=>c.name);
        return <article key={t.id} className={t.mineClaimed ? "is-mine" : ""}>
          <div>
            <strong><CoordLink c={t.coord}/> {t.targetName}</strong>
            <small>{!t.ownerPlanetId ? "Sem dono" : t.shared ? "MASS aberto" : "Reservado"}{t.mineClaimed && " · Meu alvo"}</small>
            {t.intelHash && <ScanActions key={t.intelHash} hash={t.intelHash}/>}
          </div>
          <div>
            {t.note && <div className="attack-note">{t.note}</div>}
            {owner && <div>Dono · <b>{owner.name}</b>{t.iAmOwner && " (você)"}</div>}
            {!!others.length && <small>Com {others.join(", ")}</small>}
          </div>
          <div className="attack-actions">
            {t.mineClaimed ?
              <button disabled={busy} onClick={()=>act(()=>api.attackUnclaim(t.id))}>Largar</button> :
              (!t.ownerPlanetId || t.shared) && <button disabled={busy || b.locked} onClick={()=>act(()=>api.attackClaim(t.id))}>
                {t.ownerPlanetId ? "Entrar no MASS" : "Pegar alvo"}
              </button>}
            {t.iAmOwner && <button disabled={busy} onClick={()=>act(()=>api.attackShare(t.id,!t.shared))}>{t.shared ? "Fechar MASS" : "Abrir MASS"}</button>}
            <button title="Abrir Frotas com o destino preenchido" onClick={()=>atacarAlvo(t.coord)}>Preparar ataque</button>
            {b.canManage && <button className="btn-danger" disabled={busy} onClick={()=>{
              if (window.confirm("Remover o alvo "+t.coord+" do quadro?")) act(()=>api.attackRemove(t.id));
            }}>Remover</button>}
          </div>
        </article>;
      })}
  </section>;
}

// Intel da Tag — espionagens compartilhadas (qualquer membro compartilha e vê).
const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");

function IntelDaTag({active}:{active:boolean}) {
  const [search,setSearch] = useState("");
  const [agent,setAgent] = useState("");
  const [sharing,setSharing] = useState(false);
  const [intel, setIntel] = useState<AllianceIntelItem[]>([]);
  const [hash, setHash] = useState("");
  const [err, setErr] = useState("");
  // Minhas espionagens recentes (pra compartilhar com 1 clique, sem copiar/colar código).
  const [mine, setMine] = useState<Awaited<ReturnType<typeof api.spyReports>>["reports"]>([]);
  const [pick, setPick] = useState(""); // hash selecionada no dropdown
  async function load() { try { setIntel((await api.allianceIntel()).intel); setErr(""); } catch (e: any) { setErr(e.message ?? "Falha"); } }
  async function loadMine() { try { setMine((await api.spyReports()).reports); } catch {} }
  useEffect(() => { if(!active)return; load(); loadMine(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, [active]);
  const AGENT_SHORT: Record<string, string> = { P: "P", M: "M", T: "T", D: "D" };
  // Já compartilhadas não aparecem no dropdown (evita duplicar).
  const sharedHashes = new Set(intel.map((i) => i.spyHash));
  const shareable = mine.filter((r) => !sharedHashes.has(r.hash));
  async function shareHash(h: string) {
    if (!h.trim()) return;
    setErr("");
    try {
      setIntel((await api.allianceIntelShare(h.trim().toUpperCase())).intel);
      setHash(""); setPick(""); setSearch(""); setAgent(""); setSharing(false);
    } catch (e: any) { setErr(e.message ?? "Falha"); }
  }
  async function share() { await shareHash(hash); }
  async function remove(id: string) {
    if(!window.confirm("Remover esta espionagem da aliança?")) return;
    try { setIntel((await api.allianceIntelUnshare(id)).intel); setErr(""); }
    catch { setErr("Não foi possível remover esta espionagem."); }
  }
  const when = (s: string) => new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const AGENT: Record<string, string> = { P: "Padrão", M: "Militar", T: "Transmissão", D: "Duplo" };
  const query = normalize(search.trim());
  const results = intel.filter(r => (!agent || r.agent === agent) &&
    normalize([r.targetName, r.targetCoords, r.sharedBy, "#"+r.tick].join(" ")).includes(query));

  return (
    <div className="panel alliance-intel">
      <header>
        <h2>Scans compartilhados</h2>
        <button aria-expanded={sharing} onClick={()=>setSharing(!sharing)}>{sharing ? "Fechar" : "Compartilhar scan"}</button>
      </header>
      <div hidden={!sharing} className="alliance-share">
      <div className="cost" style={{ marginBottom: 8 }}>
        {shareable.length ? "Escolha uma espionagem sua ou cole o código de um relatório." : "Cole o código de um relatório para compartilhar com a aliança."}
      </div>
      {/* 1 clique: escolhe uma espionagem sua recente e compartilha, sem copiar/colar. */}
      {shareable.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
          <select aria-label="Sua espionagem" value={pick} onChange={(e) => setPick(e.target.value)} style={{ minWidth: 0, maxWidth:"100%", margin: 0, padding: "6px 8px" }}>
            <option value="">— escolha uma espionagem sua —</option>
            {shareable.map((r) => (
              <option key={r.id} value={r.hash}>{r.targetName} ({r.targetCoords}) · {AGENT_SHORT[r.agent] ?? r.agent} · tick #{r.tick}</option>
            ))}
          </select>
          <button disabled={!pick} onClick={() => shareHash(pick)}>Compartilhar seleção</button>
        </div>
      )}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10, alignItems: "center" }}>
        <input aria-label="Código da espionagem" placeholder="Código da espionagem" value={hash} onChange={(e) => setHash(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === "Enter") share(); }} maxLength={16} style={{ width: 240, margin: 0, padding: "6px 8px" }} />
        <button disabled={!hash.trim()} onClick={share}>Compartilhar código</button>
      </div>
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      {intel.length > 0 && <div className="alliance-filters">
        <input type="search" aria-label="Buscar scans" placeholder="Planeta, coordenada, autor ou tick" value={search} onChange={e=>setSearch(e.target.value)}/>
        <select aria-label="Filtrar agente" value={agent} onChange={e=>setAgent(e.target.value)}>
          <option value="">Todos os agentes</option>
          {Object.entries(AGENT).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        {(agent || search) && <button onClick={()=>{setSearch(""); setAgent("")}}>Limpar filtros</button>}
        <span role="status">{results.length} de {intel.length}</span>
      </div>}
      {intel.length === 0 ? (
        <div className="roid-count">Nenhuma espionagem compartilhada ainda.</div>
      ) : !results.length ? <p>Nenhum scan encontrado com esses filtros.</p> : (
        <div className="alliance-scans">
              {results.map((r) => (
                <article key={r.id}>
                  <div><b>{r.targetName}</b> <CoordLink c={r.targetCoords}/>
                    <small>{AGENT[r.agent] ?? r.agent} · Tick #{r.tick}</small></div>
                  <div>{r.sharedBy}<small>{when(r.at)}</small></div>
                  <ScanActions key={r.spyHash} hash={r.spyHash}/>
                  <button className="link" aria-label={"Remover espionagem de "+r.targetName} onClick={()=>remove(r.id)}>Remover</button>
                </article>
              ))}
        </div>
      )}
    </div>
  );
}

// Painel de Comando — movimentação da aliança (DC/AC/TL/HC veem). Atualiza sozinho.
function PainelMovimentacao({expanded,onOpen}: {expanded:boolean; onOpen:()=>void}) {
  const [data,setData] = useState<Awaited<ReturnType<typeof api.allianceFleets>>>();
  const [err,setErr] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const result = await api.allianceFleets();
        if (active) { setData(result); setErr(false); }
      } catch {
        if (active) { setData(undefined); setErr(true); }
      } finally {
        if (active) timer = setTimeout(load, REFRESH_MS);
      }
    }
    load();
    return () => { active = false; clearTimeout(timer); };
  }, [attempt]);

  if (!data) return err ? <p role="alert">Não foi possível atualizar os alertas do comando. <button onClick={()=>{setErr(false);retry(n=>n+1);}}>Tentar novamente</button></p>
    : expanded ? <p role="status">Consultando movimentação…</p> : null;

  const attacks = data.attacks.filter(f => f.ships > 0);
  const targets = new Set(attacks.map(f => f.target)).size;
  const summary = targets === 1 ? "1 planeta sob ataque" : targets + " planetas sob ataque";
  const timing = (f:typeof attacks[number]) => f.status === "em combate" ? "Em combate" :
    f.ticksLeft === 0 ? "Chegando" : f.ticksLeft === 1 ? "Em 1 tick" : "Em " + f.ticksLeft + " ticks";
  if (!expanded) return attacks.length ? <div className="alliance-alert">
    <strong role="status">{summary} · {attacks.length} {attacks.length === 1 ? "frota" : "frotas"}</strong>
    <button onClick={onOpen}>Ver movimentação</button>
  </div> : null;
  return (
    <div className="panel movement-panel">
      <h2>Movimentação da aliança</h2>
      <small>Restrito ao líder, alto comando e comandantes de ataque e defesa.</small>
      {attacks.length ? <details className="alliance-threats">
        <summary><strong>{summary}</strong> · {attacks.length} {attacks.length === 1 ? "frota inimiga" : "frotas inimigas"} · Ver origens</summary>
        {attacks.map((f,i) => <div key={i}>
          <b>Alvo <CoordLink c={f.target}/></b>
          <span>{f.attacker} · <CoordLink c={f.attackerCoords}/></span>
          <span>{f.ships.toLocaleString("pt-BR")} {f.ships === 1 ? "nave" : "naves"}</span>
          <b>{timing(f)}</b>
        </div>)}
      </details> : <p>Nenhum ataque inimigo com naves visíveis no radar.</p>}
      <FleetTraffic traffic={data.traffic ?? []} memberFleets={data.memberFleets}/>
    </div>
  );
}

type FleetData = Awaited<ReturnType<typeof api.allianceFleets>>;
function FleetTraffic({traffic,memberFleets}:Pick<FleetData,"traffic"|"memberFleets">) {
  const [members,setMembers] = useState(false);
  const [filter,setFilter] = useState("all");
  const [search,setSearch] = useState("");
  const query = normalize(search.trim());
  const grouped = new Map<string,FleetData["traffic"]>();
  for (const fleet of traffic) {
    const group = grouped.get(fleet.target);
    if (group) group.push(fleet);
    else grouped.set(fleet.target,[fleet]);
  }
  const slots = [...grouped].sort(([a],[b])=>a.localeCompare(b,"pt-BR",{numeric:true}))
    .map(([coord,fleets])=>{
      const attacks = fleets.filter(f=>f.attack).sort((a,b)=>a.ticks-b.ticks);
      const defenses = fleets.filter(f=>!f.attack).sort((a,b)=>a.ticks-b.ticks);
      return {coord,name:fleets[0].targetName,attacks,defenses};
    });
  const visible = slots.filter(s=>
    (filter==="all" || (s.attacks.length>0 && (filter==="attacked" || !s.defenses.length))) &&
    normalize([s.coord,s.name].join(" ")).includes(query));
  const moving = memberFleets.filter(f=>normalize([f.owner,f.ownerCoords,f.name,f.target].join(" ")).includes(query));
  const total = (fleets:FleetData["traffic"])=>fleets.length
    ? fleets.reduce((sum,f)=>sum+f.ships,0).toLocaleString("pt-BR") : "—";
  function selectView(next:boolean) { setMembers(next); setSearch(""); setFilter("all"); }
  return <>
    <div className="movement-tabs" role="group" aria-label="Visualização de frotas">
      <button aria-pressed={!members} onClick={()=>selectView(false)}>Tráfego · {slots.length} {slots.length===1?"slot":"slots"}</button>
      <button aria-pressed={members} onClick={()=>selectView(true)}>Frotas dos membros · {memberFleets.length}</button>
    </div>
    <div className="movement-tools">
      <input type="search" aria-label="Buscar movimentação" value={search} onChange={e=>setSearch(e.target.value)}
        placeholder={members?"Membro, frota ou coordenada":"Planeta ou coordenada"}/>
      {!members && <select aria-label="Filtrar slots" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="all">Todos os slots</option>
        <option value="attacked">Com ataque</option>
        <option value="open">Ataque sem frota de defesa</option>
      </select>}
      {(search || filter!=="all") && <button onClick={()=>{setSearch("");setFilter("all")}}>Limpar filtros</button>}
    </div>
    {!members && <small>O radar soma naves visíveis no local e a caminho, sem contar a base. O traço indica ausência de frota.</small>}
    {members ? moving.map((f,i)=>
      <div className="movement-line" key={i}>
        <div><b>{f.owner}</b> <CoordLink c={f.ownerCoords}/><small>{f.name}</small></div>
        <div><b className={f.mission==="attack"?"incoming":"support"}>{f.mission==="attack"?"Ataque":"Defesa"}</b> · <CoordLink c={f.target}/></div>
        <span>{f.ships.toLocaleString("pt-BR")} {f.ships===1?"nave":"naves"}</span>
        <span>{f.status}{f.ticksLeft>0 && " · "+f.ticksLeft+"t"}</span>
      </div>
    ) : visible.map(s=>
      <article className="movement-slot" key={s.coord}>
        <header>
          <strong><CoordLink c={s.coord}/> {s.name}</strong>
          <b className="incoming">Ataque · {total(s.attacks)}</b>
          <b className="support">Defesa · {total(s.defenses)}</b>
        </header>
        {[...s.attacks,...s.defenses].map((f,i)=>
          <div className="movement-line" key={i}>
            <div><b>{f.owner}</b> <CoordLink c={f.origin}/><small>{f.originName}</small></div>
            <div><b className={f.attack?"incoming":"support"}>{f.attack?"− Ataque":"+ Defesa"}</b> · {f.fleetName}</div>
            <span>{f.ships===0 ? "0 visíveis" : f.ships.toLocaleString("pt-BR")+(f.ships===1?" nave":" naves")}</span>
            <span>{f.status==="engaged"?"Em combate":f.status==="garrison"?"No local":"TEC · "+f.ticks+"t"}</span>
          </div>)}
      </article>)}
    {!(members?moving:visible).length && <p role="status">{search || filter!=="all" ? "Nenhum resultado para esses filtros." :
      members ? "Nenhuma frota dos membros em movimento." : "Nenhum tráfego nos planetas aliados."}</p>}
  </>;
}
