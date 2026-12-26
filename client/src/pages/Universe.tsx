import { useCallback, useEffect, useRef, useState } from "react";
import { api, type PlanetView, type UniverseFeed, type UniverseNotice, type UniversePost } from "../api";
import { MemberCrest } from "../components/MemberCrest";
import "./universe.css";

const board = "https://forum.galacticwar.com.br/";
const explanation = { reply:"Resposta ao seu tópico", mention:"Menção ao seu perfil", quote:"Citação da sua mensagem" };

export function useUniverse(owner:string|undefined, active:boolean) {
  const [result, setResult] = useState<{owner:string; feed:UniverseFeed}>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(()=>setRevision(n=>n+1), []);
  const feed = result?.owner === owner ? result?.feed : undefined;
  const notices = feed?.notices ?? [];
  useEffect(()=>{
    if (!owner) return;
    let current = true, pending = false, last = 0;
    async function load() {
      if (document.hidden || pending || Date.now()-last < 1500) return;
      pending = true;
      last = Date.now();
      try {
        const data = await api.universeForum(!active);
        if (current) {
          setResult({owner:owner!,feed:data});
          setError("");
        }
      } catch {
        if (current) setError("Não foi possível atualizar o fórum agora.");
      } finally { pending=false; }
    }
    void load();
    const timer = window.setInterval(load, 90000);
    window.addEventListener("focus",load);
    document.addEventListener("visibilitychange",load);
    return ()=>{
      current=false;
      window.clearInterval(timer);
      window.removeEventListener("focus",load);
      document.removeEventListener("visibilitychange",load);
    };
  },[owner,active,revision]);
  async function markRead() {
    if (!notices.length) return;
    try {
      await api.universeRead(Math.max(...notices.map(n=>n.post)));
      refresh();
    } catch { setError("Não foi possível marcar os avisos como lidos."); }
  }
  return { feed, notices, count:notices.length, error, refresh, markRead };
}

export function Universe({state,view}:{state:ReturnType<typeof useUniverse>;view:PlanetView}) {
  const { feed, notices, refresh } = state;
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const reload = () => { setError(""); refresh(); };
  const confirm = useRef<HTMLDialogElement>(null);
  async function enter(intent:"open"|"link"|"register",post=0) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const {ticket} = await api.universeTicket(intent,post);
      // A autorização é descartável e não fica na URL nem no histórico de pesquisa.
      const form = document.createElement("form");
      form.action = board+"gw.php";
      form.method = "post";
      form.target = navigator.userActivation?.isActive ? "_blank" : "_self";
      form.rel = "noopener";
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "ticket";
      input.value = ticket;
      form.append(input);
      document.body.append(form);
      form.submit();
      form.remove();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tente novamente.");
    } finally { setBusy(false); }
  }
  async function unlink() {
    setBusy(true);
    setError("");
    try { await api.universeUnlink(); refresh(); }
    catch { setError("Não foi possível desfazer o vínculo."); }
    finally { setBusy(false); confirm.current?.close(); }
  }
  const linked = feed?.linked && !!feed.profile;
  function item(post: UniversePost | UniverseNotice) {
    const body = <>
      <span>{'reason' in post && <small>{explanation[post.reason]}</small>}
        <strong>{post.title}</strong><span>{post.author} · {new Date(post.at*1000).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</span>
      </span><span aria-hidden="true">↗</span>
    </>;
    return linked ?
      <button type="button" className="universe-topic" key={post.post} disabled={busy} onClick={()=>enter("open",post.post)}>{body}</button> :
      <a className="universe-topic" key={post.post} href={board+"viewtopic.php?p="+post.post+"#p"+post.post} target="_blank" rel="noopener noreferrer">{body}</a>;
  }
  return <section className="universe" aria-label="Fórum do Universo">
    <div className="universe-head">
      <div><small>Comunidade · Clássico</small><h2>Fórum do Universo</h2></div>
      {linked ? <button disabled={busy} onClick={()=>enter("open")}>Entrar pelo GW ↗</button> :
        <a href={board} target="_blank" rel="noopener noreferrer">Visitar o fórum ↗</a>}
    </div>
    {(error || state.error) && <p role="alert">{error || state.error} <button onClick={reload}>Atualizar</button></p>}
    {!feed && !state.error && <p role="status">Carregando discussões…</p>}
    {feed?.enabled && <div className="universe-account">
      {feed.linked ? <details>
        <summary>{feed.profile ? <><b>{feed.profile}</b> · {view.commander} <MemberCrest rounds={view.memberRounds}/> · Perfil vinculado</> : "Perfil indisponível. Confira o vínculo."}</summary>
        <p>O fórum exibe o comandante e o brasão de associado. Administradores e moderadores também precisam entrar pelo phpBB.</p>
        <button type="button" disabled={busy} onClick={()=>confirm.current?.showModal()}>Desvincular perfil</button>
      </details> : <>
        <h3>Entre com sua conta do jogo</h3>
        <p>Já participa? Entre no fórum uma vez e confirme o vínculo. Só o nome do comandante e o brasão de associado aparecerão no seu perfil e nas mensagens.</p>
        <div className="universe-actions">
          <button disabled={busy} onClick={()=>enter("link")}>Vincular conta existente</button>
          <button disabled={busy} onClick={()=>enter("register")}>Criar perfil no fórum</button>
        </div>
        <p>Ao criar um perfil, aceite as regras do fórum, confirme seu nome e conclua o cadastro. Entre no fórum e confirme o vínculo em até 10 minutos. Se o prazo passar, use “Vincular conta existente”.</p>
      </>}
    </div>}
    {!!notices.length && <div className="universe-list">
      <div className="universe-head"><h3>Avisos do fórum ({notices.length})</h3>
        <button type="button" onClick={state.markRead}>Marcar como lidos</button></div>
      {notices.map(item)}
    </div>}
    {feed?.topics && <div className="universe-list">
      <div className="universe-head"><h3>Discussões recentes</h3><button onClick={reload}>Atualizar</button></div>
      {feed.topics.length ? feed.topics.map(item) : <p>Nenhum tópico público disponível.</p>}
      {linked && <p>Você recebe avisos de respostas aos seus tópicos, citações e menções com @{feed.profile} em áreas públicas após o vínculo.</p>}
    </div>}
    {feed?.enabled === false && <p>O acesso integrado ainda não está ativo. Use “Visitar o fórum”.</p>}
    <dialog ref={confirm} aria-labelledby="universe-confirm">
      <h3 id="universe-confirm">Desvincular o perfil do fórum?</h3>
      <p>O login pelo jogo, os avisos e a identificação do comandante serão desativados. A conta, as mensagens e as sessões já abertas no fórum serão mantidas.</p>
      <div className="universe-actions">
        <button onClick={()=>confirm.current?.close()}>Cancelar</button>
        <button disabled={busy} onClick={unlink}>Desvincular</button>
      </div>
    </dialog>
  </section>;
}
