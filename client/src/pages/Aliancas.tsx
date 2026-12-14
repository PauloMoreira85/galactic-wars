import { useEffect, useRef, useState } from "react";
import { IntelReport } from "../components/IntelReport";
import "./aliancas.css";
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

export function Aliancas({guide}: {guide?: GuideActions}) {
  const [a, setA] = useState<AllianceView | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [invite, setInvite] = useState("");
  const [tab,setTab]=useState("members");
  const [search,setSearch]=useState("");
  const [loadError,setLoadError]=useState(false);

  async function load() { try { setA(await api.alliance()); setLoadError(false); } catch { setLoadError(true); } }
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, []);
  async function act(fn: () => Promise<AllianceView>) {
    setError("");
    try { setA(await fn()); } catch (e: any) { setError(e.message ?? "Falha"); }
  }

  const warning=loadError && <p role="alert">Falha ao atualizar a aliança. <button onClick={load}>Tentar novamente</button></p>;
  if (!a) return <div className="panel">{warning || <div role="status">Carregando aliança…</div>}</div>;

  if (!a.inAlliance) {
    return (
      <section className="alliance-hub">
        {guide && <Guide {...guide} title="Entre em uma aliança" hint={a.myRequests?.length ?
          "Seu pedido está pendente. A missão conta quando a aliança aceitar sua entrada." :
          "Peça entrada usando a tag ou o nome da aliança. Você também pode criar a sua. A missão exige fazer parte de uma aliança."}/>}
        {warning}
        <div className="panel" data-guide-action={!!guide && !a.myRequests?.length}>
          <h2>Entrar em uma aliança</h2>
          <div className="cost">Digite a <b>tag</b> (ou o nome) da aliança. Os líderes recebem seu pedido e aceitam ou recusam.</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <input placeholder="tag da aliança (ex: OS)" value={invite} onChange={(e) => setInvite(e.target.value)} style={{ width: 200, margin: 0, padding: "6px 8px" }} />
            <button disabled={!invite.trim()} onClick={() => act(async () => { const r = await api.allianceRequest(invite.trim()); setInvite(""); return r; })}>pedir pra entrar</button>
          </div>
          {(a.myRequests?.length ?? 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <div className="cost">Seus pedidos pendentes:</div>
              {a.myRequests!.map((i) => (
                <div className="roid-row" key={i.allianceId}>
                  <div><b>{i.name}</b> <span className="roid-count">[{i.tag}]</span> <span className="roid-count">· aguardando aprovação</span></div>
                  <button className="link" onClick={() => act(() => api.allianceRequestCancel())}>cancelar</button>
                </div>
              ))}
            </div>
          )}
          {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
        </div>
        <div className="panel">
          <h2>Criar sua própria aliança</h2>
          <div className="cost">Você vira o TL (Tag Leader) e passa a receber pedidos de entrada.</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
            <input placeholder="Nome da aliança" value={name} onChange={(e) => setName(e.target.value)} style={{ width: 220, margin: 0, padding: "6px 8px" }} />
            <input placeholder="Tag" value={tag} onChange={(e) => setTag(e.target.value)} style={{ width: 100, margin: 0, padding: "6px 8px" }} />
            <button disabled={!name.trim() || !tag.trim()} onClick={() => act(() => api.allianceCreate(name.trim(), tag.trim()))}>criar</button>
          </div>
        </div>
      </section>
    );
  }

  const command=["dc","ac","lider","alto_comando"].includes(a.myRole??"");
  const tabs=[["members","Membros"],["intel","Inteligência"],["board","Ataque"]];
  if(command) tabs.push(["movement","Movimentação"]);
  if(a.canInvite) tabs.push(["requests","Pedidos ("+(a.pending?.length??0)+")"]);
  const current=tabs.some(([key])=>key===tab)?tab:"members";
  const normalize=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const members=(a.members??[]).filter(m=>normalize([m.commander,m.name,m.coords,ROLE_LABEL[m.role],m.role].join(" ")).includes(normalize(search.trim())));
  return (
    <section className="alliance-hub" key={a.id}>
      {guide && <Guide {...guide} title="Você já faz parte de uma aliança" hint="Volte às missões para conferir seu progresso."/>}
      {warning}
      <div className="panel alliance-heading">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {a.name} <span className="roid-count">[{a.tag}]</span>
            {a.isLeader && (
              <button title="mudar o nome e/ou a tag da aliança" style={{ fontSize: 12, padding: "2px 8px", marginLeft: 4 }}
                onClick={() => {
                  const novoNome = window.prompt("Nome da aliança:", a.name);
                  if (novoNome == null) return;
                  const n = novoNome.trim();
                  if (!n) return;
                  const novaTag = window.prompt("Tag (sigla) da aliança — 2 a 5 letras/números:", a.tag);
                  if (novaTag == null) return; // cancelou a 2ª pergunta: aborta tudo
                  const t = novaTag.trim().toUpperCase();
                  if (n === a.name && t === a.tag) return; // nada mudou
                  act(() => api.allianceRename(n, t));
                }}>✏ renomear</button>
            )}
          </h2>
          <button className="link" onClick={() => {if(window.confirm("Sair da aliança "+a.name+"?")) act(() => api.allianceLeave());}}>Sair da aliança</button>
        </div>
        <div className="cost">Seu cargo: <span>{ROLE_LABEL[a.myRole!] ?? a.myRole}</span> · {a.members!.length}/{a.maxMembers ?? 18} membros</div>
        {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
      </div>

      <div className="alliance-nav" role="group" aria-label="Seções da aliança">
        {tabs.map(([key,label])=><button key={key} aria-pressed={current===key} onClick={()=>setTab(key)}>{label}</button>)}
      </div>
      <div hidden={current!=="members"}><MuralOrdens a={a} act={act} /></div>

      <div hidden={current!=="board"}><QuadroAtaque active={current==="board"}/></div>

      <div hidden={current!=="intel"}><IntelDaTag active={current==="intel"}/></div>

      {current==="requests" && a.canInvite && (
        <div className="panel" style={(a.pending?.length ?? 0) > 0 ? { borderColor: "var(--accent)" } : undefined}>
          <h2>📥 Pedidos de entrada {(a.pending?.length ?? 0) > 0 && <span className="roid-count">({a.pending!.length})</span>}</h2>
          {(a.pending?.length ?? 0) === 0 ? (
            <div className="roid-count">Nenhum pedido no momento. Quem quiser entrar pede pela tag <b>[{a.tag}]</b>.</div>
          ) : (
            a.pending!.map((p) => (
              <div className="roid-row" key={p.planetId}>
                <div><b>{p.commander}</b> <span className="roid-count">· planeta {p.name}</span></div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => act(() => api.allianceRequestAccept(p.planetId))}>aceitar</button>
                  <button className="link" style={{ color: "var(--danger)" }} onClick={() => act(() => api.allianceRequestReject(p.planetId))}>recusar</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {current==="movement" && command && <PainelMovimentacao />}

      {current==="members" && <div className="panel alliance-members">
        <header><h2>Membros · {members.length}</h2>
          <input type="search" aria-label="Buscar membros" placeholder="Comandante, planeta, cargo ou coordenada" value={search} onChange={e=>setSearch(e.target.value)}/>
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
                      <select aria-label={"Cargo de "+m.commander} value={m.role} onChange={(e) => act(() => api.allianceRole(m.planetId, e.target.value))}
                        style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "2px 6px" }}>
                        {assignable.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </select>
                    ) : <b>{ROLE_LABEL[m.role] ?? m.role}</b>}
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
        <h2>Ordens da aliança</h2>
        {a.canManage && !editing && <button className="link" onClick={() => { setText(a.orders ?? ""); setEditing(true); }}>editar</button>}
      </div>
      {editing ? (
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
          <div style={{ whiteSpace: "pre-wrap", margin: "6px 0", fontSize: 15 }}>{a.orders}</div>
          {when && <div className="roid-count" style={{ fontSize: 11 }}>— {a.ordersBy ?? "?"} · {when}</div>}
        </>
      ) : (
        <div className="roid-count">Sem ordens no momento.{a.canManage && " Clique em editar pra definir."}</div>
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
  async function load() { try { setB(await api.attackBoard()); setErr(""); } catch (e: any) { setErr(e.message ?? "Falha"); } }
  useEffect(() => { if(!active)return; load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, [active]);
  async function act(fn: () => Promise<AttackBoardView>) { setErr(""); try { setB(await fn()); } catch (e: any) { setErr(e.message ?? "Falha"); } }
  if (!b) return err ? <p role="alert">{err} <button onClick={load}>Tentar novamente</button></p> : <p role="status">Carregando quadro…</p>;

  return (
    <div className="panel" style={{ borderColor: "var(--danger)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <h2>⚔️ Quadro de Ataque {b.locked ? <span className="roid-count" style={{ fontSize: 13 }}>🔒 travado</span> : <span style={{ color: "var(--carbonum)", fontSize: 13 }}>🔓 liberado — pegue os alvos!</span>}</h2>
        {b.canManage && (
          <button onClick={() => act(() => api.attackLock(!b.locked))} style={{ padding: "4px 12px" }}>
            {b.locked ? "🔓 liberar quadro" : "🔒 travar quadro"}
          </button>
        )}
      </div>
      <div className="cost" style={{ marginBottom: 8 }}>
        {b.canManage ? "Coloque os alvos e trave/libere a sala. " : ""}
        Quem pega o alvo primeiro é o <b>dono</b> e decide se divide (MASS) ou mantém pra si.
      </div>

      {b.canManage && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          <input placeholder="coord (g:s:slot)" value={coord} onChange={(e) => setCoord(e.target.value)} style={{ width: 130, margin: 0, padding: "6px 8px" }} />
          <input placeholder="nota (ex: wave 2, 20h, leva tudo)" value={note} onChange={(e) => setNote(e.target.value)} style={{ width: 240, margin: 0, padding: "6px 8px" }} />
          <button disabled={!coord.trim()} onClick={() => act(async () => { const r = await api.attackAdd(coord.trim(), note.trim()); setCoord(""); setNote(""); return r; })}>+ alvo</button>
        </div>
      )}

      {err && <div className="error" style={{ marginBottom: 8 }}>{err}</div>}

      {b.targets.length === 0 ? (
        <div className="roid-count">Nenhum alvo no quadro ainda.</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Alvo</th><th>Nota</th><th>Quem vai</th><th></th></tr></thead>
            <tbody>
              {b.targets.map((t) => (
                <tr key={t.id}>
                  <td>
                    <CoordLink c={t.coord} />{t.targetName && <span className="roid-count"> · {t.targetName}</span>}
                    {t.shared && <span style={{ color: "var(--carbonum)", fontSize: 11 }}> · MASS aberto</span>}
                    {t.intelHash && <ScanActions key={t.intelHash} hash={t.intelHash}/>}
                  </td>
                  <td className="roid-count">{t.note ?? "—"}</td>
                  <td>
                    {t.claimers.length === 0 ? <span className="roid-count">—</span> : t.claimers.map((c, i) => (
                      <span key={c.planetId}>
                        {i > 0 && ", "}
                        <b style={{ color: c.isOwner ? "var(--accent)" : undefined }}>{c.name}</b>{c.isOwner && " 👑"}
                      </span>
                    ))}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {/* Ação direta: abre a aba Frotas com a coord do alvo já no envio */}
                    <button className="link" style={{ marginRight: 8 }} title="Abrir a aba Frotas com este alvo já preenchido pra enviar sua frota" onClick={() => atacarAlvo(t.coord)}>⚔️ atacar</button>
                    {/* Pegar / largar */}
                    {t.mineClaimed ? (
                      <button className="link" onClick={() => act(() => api.attackUnclaim(t.id))}>largar</button>
                    ) : (
                      <button disabled={b.locked || (!!t.ownerPlanetId && !t.shared)} onClick={() => act(() => api.attackClaim(t.id))}
                        title={b.locked ? "quadro travado" : (!!t.ownerPlanetId && !t.shared ? "alvo fechado pelo dono" : "pegar este alvo")}>
                        pegar
                      </button>
                    )}
                    {/* Dono abre/fecha MASS */}
                    {t.iAmOwner && (
                      <button className="link" style={{ marginLeft: 8 }} onClick={() => act(() => api.attackShare(t.id, !t.shared))}>
                        {t.shared ? "fechar" : "abrir p/ MASS"}
                      </button>
                    )}
                    {/* Comando remove o alvo */}
                    {b.canManage && <button className="link" style={{ marginLeft: 8, color: "var(--danger)" }} onClick={() => act(() => api.attackRemove(t.id))}>remover</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// Intel da Tag — espionagens compartilhadas (qualquer membro compartilha e vê).
function IntelDaTag({active}:{active:boolean}) {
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
    try { setIntel((await api.allianceIntelShare(h.trim().toUpperCase())).intel); setHash(""); setPick(""); } catch (e: any) { setErr(e.message ?? "Falha"); }
  }
  async function share() { await shareHash(hash); }
  async function remove(id: string) {
    if(!window.confirm("Remover esta espionagem da aliança?")) return;
    try { setIntel((await api.allianceIntelUnshare(id)).intel); setErr(""); }
    catch { setErr("Não foi possível remover esta espionagem."); }
  }
  const when = (s: string) => new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const AGENT: Record<string, string> = { P: "Padrão", M: "Militar", T: "Transmissão", D: "Duplo" };

  return (
    <div className="panel" style={{ borderColor: "var(--accent)" }}>
      <h2>Espionagens compartilhadas</h2>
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
          <button disabled={!pick} onClick={() => shareHash(pick)}>📡 compartilhar selecionada</button>
        </div>
      )}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10, alignItems: "center" }}>
        <input aria-label="Código da espionagem" placeholder="Código da espionagem" value={hash} onChange={(e) => setHash(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === "Enter") share(); }} maxLength={16} style={{ width: 240, margin: 0, padding: "6px 8px" }} />
        <button disabled={!hash.trim()} onClick={share}>compartilhar</button>
      </div>
      {err && <div className="error" style={{ marginBottom: 8 }}>{err}</div>}
      {intel.length === 0 ? (
        <div className="roid-count">Nenhuma espionagem compartilhada ainda.</div>
      ) : (
        <div className="alliance-scans">
              {intel.map((r) => (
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
function PainelMovimentacao() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.allianceFleets>> | null>(null);
  const [err, setErr] = useState("");
  async function load() { try { setData(await api.allianceFleets()); setErr(""); } catch (e: any) { setErr(e.message ?? "Sem acesso"); } }
  useEffect(() => { load(); const t = setInterval(load, REFRESH_MS); return () => clearInterval(t); }, []);

  const isAC = data?.role === "ac";
  if(!data) return err ? <p role="alert">{err} <button onClick={load}>Tentar novamente</button></p> : <p role="status">Consultando movimentação…</p>;
  // DC foca em defesa; AC foca em ataque. Ambos veem tudo, só muda a ordem/ênfase.
  return (
    <div className="panel" style={{ borderColor: "var(--accent)" }}>
      <h2>🎯 Painel de Comando {isAC ? "— Ataque (AC)" : "— Defesa (DC)"}</h2>
      <div className="cost" style={{ marginBottom: 10 }}>
        Movimentação da aliança — visível ao comando (<b>DC</b>, <b>AC</b>, <b>HC</b> e <b>TL</b>). Organize {isAC ? "as waves de ataque" : "a defesa dos aliados"} e reporte-se ao Alto Comando.
      </div>
      {err && <div className="error">{err}</div>}

      {/* Tráfego da aliança — MESMO formato da tela de Tráfego da galáxia: um bloco por
          slot (x:x:x) do aliado, com ATAQUES (−, vermelho) em cima e DEFESAS (+, verde)
          embaixo, cada frota numa linha, ordenadas por TEC. */}
      {(data?.traffic?.length ?? 0) > 0 && (() => {
        const byTarget = new Map<string, { coord: string; name: string | null; fleets: NonNullable<typeof data>["traffic"] }>();
        for (const f of data!.traffic) {
          if (!byTarget.has(f.target)) byTarget.set(f.target, { coord: f.target, name: f.targetName, fleets: [] });
          byTarget.get(f.target)!.fleets.push(f);
        }
        const blocos = [...byTarget.values()].sort((a, b) => a.coord.localeCompare(b.coord,"pt-BR",{numeric:true}));
        const linha = (f: NonNullable<typeof data>["traffic"][number],i:number) => (
          <tr key={JSON.stringify([f.origin,f.fleetName,f.attack,i])} style={{ color: f.attack ? "var(--danger)" : "var(--carbonum)" }}>
            <td><span style={{ fontFamily: "var(--mono)" }}>{f.attack ? "− " : "+ "}</span>{f.owner}{f.originName ? <span style={{ opacity: 0.85 }}> de {f.originName}</span> : null} (<CoordLink c={f.origin} />)</td>
            <td>{f.fleetName}</td>
            <td>{f.ships.toLocaleString("pt-BR")}</td>
            <td>{f.status === "engaged" ? "em combate" : f.status === "garrison" ? "✓ no local" : `${f.ticks}t`}</td>
          </tr>
        );
        return (
          <div style={{ marginBottom: 14 }}>
            <div className="combat-ini" style={{ fontSize: 14, marginBottom: 6 }}>📡 Tráfego dos aliados ({blocos.length} slot{blocos.length > 1 ? "s" : ""})</div>
            {blocos.map((b) => {
              const ataques = b.fleets.filter((f) => f.attack).sort((a, c) => a.ticks - c.ticks);
              const defesas = b.fleets.filter((f) => !f.attack).sort((a, c) => a.ticks - c.ticks);
              return (
                <div key={b.coord} style={{ marginBottom: 12, border: ataques.length > 0 ? "1px solid var(--danger)" : "1px solid var(--border)", borderRadius: 8, padding: "8px 10px", background: ataques.length > 0 ? "rgba(255,80,80,0.06)" : undefined }}>
                  <div className="combat-ini" style={{ marginBottom: 4 }}>🪐 {b.name ? <b>{b.name}</b> : null} <span className="roid-count">(<CoordLink c={b.coord} />)</span></div>
                  <div style={{ overflowX: "auto" }}>
                    <table>
                      <thead><tr><th>Origem</th><th>Frota</th><th>Naves</th><th>TEC</th></tr></thead>
                      <tbody>{ataques.map(linha)}{defesas.map(linha)}</tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Ataques inimigos a caminho dos aliados (prioridade do DC). */}
      <div style={{ marginBottom: 14 }}>
        <div className="combat-ini" style={{ fontSize: 14, marginBottom: 6 }}>🚨 Ataques inimigos a caminho de aliados ({data?.attacks.length ?? 0})</div>
        {(data?.attacks.length ?? 0) === 0 ? <div className="roid-count">Nenhum ataque detectado a caminho dos aliados. 👍</div> : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Atacante</th><th>De</th><th>Alvo (aliado)</th><th>Naves</th><th>Situação</th><th>Chega</th></tr></thead>
              <tbody>
                {data!.attacks.map((x, i) => (
                  <tr key={i}>
                    <td style={{ color: "var(--danger)" }}><b>{x.attacker}</b></td>
                    <td><CoordLink c={x.attackerCoords} /></td>
                    <td><CoordLink c={x.target} /></td>
                    <td><b>{x.ships > 0 ? x.ships.toLocaleString("pt-BR") : "—"}</b></td>
                    <td className="roid-count">{x.status}</td>
                    <td><b>{x.ticksLeft === 0 ? "agora" : `${x.ticksLeft}t`}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Frotas dos membros em movimento. */}
      <div>
        <div className="combat-ini" style={{ fontSize: 14, marginBottom: 6 }}>🚀 Frotas da aliança em movimento ({data?.memberFleets.length ?? 0})</div>
        {(data?.memberFleets.length ?? 0) === 0 ? <div className="roid-count">Nenhuma frota da aliança em movimento.</div> : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr><th>Membro</th><th>De</th><th>Frota</th><th>Missão</th><th>Alvo</th><th>Naves</th><th>Situação</th><th>Chega</th></tr></thead>
              <tbody>
                {data!.memberFleets.map((f, i) => (
                  <tr key={i}>
                    <td><b>{f.owner}</b></td>
                    <td><CoordLink c={f.ownerCoords} /></td>
                    <td className="roid-count">{f.name}</td>
                    <td style={{ color: f.mission === "attack" ? "var(--danger)" : "var(--carbonum)" }}>{f.mission === "attack" ? "⚔️ ataque" : "🛡️ defesa"}</td>
                    <td><CoordLink c={f.target} /></td>
                    <td>{f.ships.toLocaleString("pt-BR")}</td>
                    <td className="roid-count">{f.status}</td>
                    <td><b>{f.ticksLeft === 0 ? "—" : `${f.ticksLeft}t`}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
