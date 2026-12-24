import { useEffect, useRef, useState } from "react";
import { api, type AssociadoView, type PrivateView } from "../api";
import { CoordLink } from "../components/CoordLink";
import { PlanetGLB } from "../components/PlanetGLB";
import { PlanetScene } from "../components/PlanetScene";
import { MemberCrest, MemberLevels } from "../components/MemberCrest";
import "./associados.css";

// Associados: status premium (grátis no início). Benefícios: trocar nome 3x,
// escolher aparência do planeta (cosmética neutra), escudo, sistema privado.
// A escolha é local até o jogador aplicar a aparência.
export function Associados({ onChanged, started }: { onChanged: () => void; started: boolean }) {
  const [view, setView] = useState<AssociadoView | null>(null);
  const [name, setName] = useState("");
  const [planetName, setPlanetName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const [large, setLarge] = useState(false);
  const [spin, setSpin] = useState(true);
  const [ultra, setUltra] = useState(true);
  const viewer = useRef<HTMLDialogElement>(null);

  async function load() {
    setError("");
    try { setView(await api.associado()); } catch (e: any) { setError(e.message ?? "Falha"); }
  }
  useEffect(() => { load(); }, []);

  async function act(fn: () => Promise<AssociadoView>) {
    setBusy(true); setError("");
    try { setView(await fn()); onChanged(); } catch (e: any) { setError(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }

  if (!view) return error ? <p role="alert">{error} <button onClick={load}>Tentar novamente</button></p> : <p>Carregando…</p>;
  const skins = view.skins ?? [];
  const selected = skins.find(s => s.key === (preview || view.skin)) ?? skins[0];
  const current = skins.find(s => s.key === view.skin);
  const shield = view.shield;
  const applied = selected?.key === view.skin;

  return <div className="member-hub">
    <header>
      <div><strong>{view.planetName}</strong> · {view.username}<MemberCrest rounds={view.memberRounds}/></div>
      <span>{view.associado ? "Associado" : "Conta comum"}</span>
    </header>
    {!view.associado && <section>
      <strong>Benefícios de associado</strong>
      <p>Personalize o planeta e altere o nome dele ou do comandante até {view.maxNameChanges} vezes.</p>
      <button className="member-primary" disabled={busy} onClick={() => act(() => api.associadoJoin())}>Tornar-se associado grátis</button>
    </section>}
    <MemberLevels key={view.memberRounds} rounds={view.memberRounds}/>
    {view.associado && selected && <section className="member-atlas">
      <div className="member-catalog">
        <strong>Aparência do planeta</strong>
        <p>Escolha entre {skins.length} aparências. A mudança é visual e não revela sua raça.</p>
        <div className="member-options" role="group" aria-label="Aparências do planeta">
          {skins.map(s => <button key={s.key} disabled={busy} aria-pressed={selected.key === s.key}
            aria-label={s.name + (view.skin === s.key ? " · em uso" : "")} onClick={() => setPreview(s.key)}>
            <img src={`/art/planets3d/thumbs/${s.key}.webp`} alt="" decoding="async"
              onError={e => { if (!e.currentTarget.src.endsWith(".jpg")) e.currentTarget.src = `/art/planets/${s.key}.jpg`; }}/>
            <span>{s.name}</span>
            {view.skin === s.key && <b title="Em uso">✓</b>}
          </button>)}
        </div>
        {current && <p>Em uso · <b>{current.name}</b></p>}
      </div>
      <div className="member-view">
        <header aria-live="polite"><strong>{selected.name}</strong><span>{applied ? "Em uso" : "Prévia"}</span></header>
        <div className="member-orbit">
          {!large && <PlanetGLB skin={selected.key} size={540} interactive spin={spin} alt={selected.name}/>}
        </div>
        <div className="world-actions">
          <button onClick={() => { viewer.current?.showModal(); setLarge(true); }}>Ampliar<span className="member-3d"> 3D</span></button>
          <button className="member-3d" onClick={() => setSpin(!spin)}>{spin ? "Pausar" : "Girar"}</button>
          {!applied && <button className="member-primary" disabled={busy} onClick={() => act(() => api.associadoSkin(selected.key))}>Aplicar aparência</button>}
        </div>
        <dialog className="world-large" aria-label="Visualizador de planetas 3D" ref={viewer} onClose={() => setLarge(false)}>
          {large && <PlanetGLB skin={selected.key} size={3840} interactive wide ultra={ultra} spin={spin} alt={selected.name}/>}
          <div className="world-actions">
            <select aria-label="Aparência em prévia" disabled={busy} value={selected.key} onChange={e => setPreview(e.target.value)}>
              {skins.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}
            </select>
            <button className="member-3d" aria-pressed={ultra} onClick={() => setUltra(!ultra)}>{ultra ? "Modo leve" : "Ativar 4K"}</button>
            <button className="member-3d" onClick={() => setSpin(!spin)}>{spin ? "Pausar" : "Girar"}</button>
            <button onClick={() => viewer.current?.close()}>Fechar</button>
          </div>
        </dialog>
      </div>
    </section>}
    {error && <p role="alert">{error}</p>}
    {view.associado && selected && <details>
      <summary>Atlas planetário · {selected.name}</summary>
      <PlanetScene key={selected.key} skin={selected.key}/>
    </details>}
    {view.associado && <details>
      <summary>Trocar nomes · {view.nameChangesLeft} de {view.maxNameChanges} disponíveis</summary>
      {view.nameChangesLeft > 0 ? <>
        <p>Cada alteração usa uma troca. O limite é compartilhado entre comandante e planeta.</p>
        {(["comandante", "planeta"] as const).map(kind => {
          const commander = kind === "comandante";
          const original = commander ? view.username : view.planetName;
          const value = commander ? name : planetName;
          const update = commander ? setName : setPlanetName;
          return <div key={kind} className="member-form">
            <label>Novo nome do {kind}<input placeholder={original} disabled={busy} maxLength={30} value={value} onChange={e => update(e.target.value)}/></label>
            <button disabled={busy || !value.trim() || value.trim() === original} onClick={() => {
              if (!window.confirm("Alterar " + original + " para " + value.trim() + "? Isso usa uma troca de nome.")) return;
              act(async () => {
                const result = await (commander ? api.associadoRename(value.trim()) : api.associadoRenamePlanet(value.trim()));
                update("");
                return result;
              });
            }}>Trocar</button>
          </div>;
        })}
      </> : <p>Você já usou todas as trocas de nome.</p>}
    </details>}
    {shield && <details>
      <summary>Escudo de proteção · {shield.startsIn > 0 ? "Agendado · começa em " + shield.startsIn + " ticks" : shield.active ? shield.ticksLeft + " ticks restantes" : shield.used ? "Já utilizado" : "Disponível"}</summary>
      <p>O escudo protege seu planeta contra ataques por {shield.ticks} ticks. Só pode ser usado uma vez por round e começa após a proteção de novato.</p>
      {shield.active ? <button disabled={busy} onClick={() => {
        if (window.confirm("Desativar o escudo agora? Você voltará a poder atacar e receber ataques. O escudo não poderá ser usado novamente neste round.")) act(() => api.associadoShieldOff());
      }}>Desativar proteção</button> : !shield.used && <button disabled={busy} onClick={() => {
        if (window.confirm("Usar o único escudo de proteção por " + shield.ticks + " ticks?")) act(() => api.associadoShield());
      }}>Ativar proteção</button>}
    </details>}
    <GalaxiaPrivada onChanged={onChanged} started={started}/>
  </div>;
}

function GalaxiaPrivada({ onChanged, started }: { onChanged: () => void; started: boolean }) {
  const [pv, setPv] = useState<PrivateView | null>(null);
  const [name, setName] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    api.privateView().then(value => {
      if (!cancelled) { setPv(value); setError(""); }
    }).catch(() => { if (!cancelled) setError("Não foi possível carregar o sistema privado."); });
    return () => { cancelled = true; };
  }, [started, retry]);
  async function act(fn: () => Promise<PrivateView>) {
    setBusy(true); setError("");
    try { setPv(await fn()); onChanged(); } catch (e: any) { setError(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }

  if (!pv) return error ? <p role="alert">{error} <button onClick={() => setRetry(v=>v+1)}>Tentar novamente</button></p> : <p>Carregando sistema privado…</p>;

  return (
    <details>
      <summary>Sistema privado{pv.owned && " · " + pv.owned.name}{pv.invites.length > 0 && " · Convites (" + pv.invites.length + ")"}</summary>
      <p style={{ marginBottom: 10 }}>{pv.capacity != null
        ? "Cada sistema privado tem 5 vagas para jogadores, incluindo o criador. A entrada é por convite, sem bots. O sorteio prioriza as vagas dos setores 6 e 7."
        : "Crie um sistema fechado e convide quem pode entrar."} O auto-exílio nunca cai num sistema privado.</p>
      {pv.creationLocked && (!pv.owned || pv.canRecreate) && <p role="status">Criação de sistema privado disponível a partir do tick 1.</p>}

      {!pv.owned ? (
        <div className="inline" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
          <input disabled={busy || pv.creationLocked} value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do sistema" placeholder="Nome do sistema" maxLength={40} style={{ maxWidth: 220 }} />
          <button disabled={busy || pv.creationLocked} onClick={() => act(() => api.privateCreate(name.trim()))}>{busy ? "..." : "Criar sistema privado"}</button>
        </div>
      ) : (
        <>
          <div className="item"><div style={{ flex: 1 }}>Seu sistema</div><b>{pv.owned.name} (ID {pv.owned.galaxy})</b></div>
          {pv.canRecreate && (
            <div role="alert">
              <div style={{ marginBottom: 6 }}>
                Seu sistema privado é de uma versão antiga do jogo. Você pode <b>recriá-lo no universo novo</b> — <b>só você</b> muda de lugar (sorteado); os membros atuais continuam onde estão.
              </div>
              <button disabled={busy || pv.creationLocked} onClick={() => {
                if (!window.confirm("Recriar seu sistema privado no universo novo? Só VOCÊ será movido (sorteado); os outros membros ficam onde estão.")) return;
                act(() => api.privateRecreate());
              }}>{busy ? "..." : "🔄 Recriar no universo novo"}</button>
            </div>
          )}
          <div className="inline" style={{ justifyContent: "flex-start", flexWrap: "wrap", margin: "12px 0" }}>
            <input value={invite} onChange={(e) => setInvite(e.target.value)} aria-label="Nome do líder" placeholder="Nome do líder" style={{ maxWidth: 220 }} />
            <button disabled={busy || !invite.trim()} onClick={() => act(() => api.privateInvite(invite.trim()))}>{busy ? "..." : "Convidar"}</button>
          </div>
          {!!pv.legacyBots && <p className="smallnote">Vagas ocupadas por bots anteriores à mudança · {pv.legacyBots}</p>}
          <p className="smallnote">Membros · {pv.owned.members.length}{pv.capacity != null && " de "+pv.capacity}</p>
          <div className="tablewrap">
            <table><tbody>
              {pv.owned.members.map((m) => (
                <tr key={m.coords}><td><b>{m.name}</b></td><td>{m.commander}</td><td><CoordLink c={m.coords} /></td></tr>
              ))}
            </tbody></table>
          </div>
        </>
      )}

      {pv.invites.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <p className="smallnote">Convites recebidos:</p>
          {pv.invites.map((i) => (
            <div className="item" key={i.galaxy}>
              <div style={{ flex: 1 }}>{i.name} <span className="smallnote">(ID {i.galaxy})</span></div>
              <div className="inline">
                <button disabled={busy} onClick={() => act(() => api.privateJoin(i.galaxy))}>Entrar</button>
                <button className="member-danger" disabled={busy} onClick={() => act(() => api.privateDecline(i.galaxy))}>Recusar</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <div role="alert">{error}</div>}
    </details>
  );
}
