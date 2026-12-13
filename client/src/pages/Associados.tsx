import { useEffect, useRef, useState } from "react";
import { api, type AssociadoView, type PrivateView } from "../api";
import { CoordLink } from "../components/CoordLink";
import { PlanetGLB } from "../components/PlanetGLB";
import { PlanetScene } from "../components/PlanetScene";
import { OrbitalScope, Panel, PageHead, OrbitalButton, Tag, Notice, Icon } from "../components/orbital";

// Associados: status premium (grátis no início). Benefícios: trocar nome 3x,
// escolher aparência do planeta (cosmética neutra), escudo, galáxia privada.
// A escolha é local até o jogador aplicar a aparência.
export function Associados({ onChanged }: { onChanged: () => void }) {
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
    try { setView(await api.associado()); } catch (e: any) { setError(e.message ?? "Falha"); }
  }
  useEffect(() => { load(); }, []);

  async function act(fn: () => Promise<AssociadoView>) {
    setBusy(true); setError("");
    try { setView(await fn()); onChanged(); } catch (e: any) { setError(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }

  if (!view) return (
    <OrbitalScope>
      <Panel><div className="smallnote">Carregando...</div></Panel>
    </OrbitalScope>
  );

  // Skin atualmente selecionada (pro preview 3D grande da direita).
  const selected = view.skins?.find((s) => s.key === (preview || view.skin)) ?? view.skins?.[0];

  return (
    <OrbitalScope>
      <PageHead eyebrow="Interface / Premium" title="Associados" desc="Benefícios e personalização visual." />

      {/* ---- Status do associado ---- */}
      <Panel title="Associados" icon="premium" headExtra={<Tag tone={view.associado ? "cyan" : undefined}>{view.associado ? "⭐ Associado" : "comum"}</Tag>}>
        <p style={{ marginBottom: 12 }}>
          No início do jogo qualquer comandante pode se tornar Associado (grátis). Benefícios: <b>escolher a aparência do seu planeta</b>, trocar de nome até 3×, criar galáxia privada e escolher quem participa.
        </p>
        <div className="item"><div style={{ flex: 1 }}>Comandante</div><b>{view.username}</b></div>
        {view.associado && <div className="item"><div style={{ flex: 1 }}>Trocas de nome</div><b>{view.nameChanges}/{view.maxNameChanges} usadas</b></div>}
        {!view.associado && (
          <div className="actions">
            <OrbitalButton variant="primary" icon="premium" disabled={busy} onClick={() => act(() => api.associadoJoin())}>
              {busy ? "..." : "Tornar-se Associado (grátis)"}
            </OrbitalButton>
          </div>
        )}
        {error && <Notice>{error}</Notice>}
      </Panel>

      {/* ---- Trocar nomes ---- */}
      {view.associado && (
        <Panel title="Trocar nomes" icon="settings" className="sectiongap">
          <p>Restam <b>{view.nameChangesLeft}</b> de {view.maxNameChanges} trocas. Cada troca (comandante <b>ou</b> planeta) usa 1.</p>
          {view.nameChangesLeft > 0 ? (
            <>
              <div className="field" style={{ marginTop: 14 }}>
                <label>Nome do comandante <span className="smallnote">(atual: {view.username})</span></label>
                <div className="inline">
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder="novo nome do comandante..." maxLength={30} />
                  <OrbitalButton disabled={busy || !name.trim()} onClick={() => act(async () => { const v = await api.associadoRename(name.trim()); setName(""); return v; })}>{busy ? "..." : "Trocar"}</OrbitalButton>
                </div>
              </div>
              <div className="field">
                <label>Nome do planeta <span className="smallnote">(atual: {view.planetName})</span></label>
                <div className="inline">
                  <input value={planetName} onChange={(e) => setPlanetName(e.target.value)} placeholder="novo nome do planeta..." maxLength={30} />
                  <OrbitalButton disabled={busy || !planetName.trim()} onClick={() => act(async () => { const v = await api.associadoRenamePlanet(planetName.trim()); setPlanetName(""); return v; })}>{busy ? "..." : "Trocar"}</OrbitalButton>
                </div>
              </div>
            </>
          ) : <p className="smallnote" style={{ marginTop: 8 }}>Você já usou todas as trocas de nome.</p>}
        </Panel>
      )}

      {/* ---- Aparência do planeta: grid 2D (esq) + 1 preview 3D grande (dir) ---- */}
      {view.associado && view.skins && selected && (
        <div className="layout split sectiongap">
          <Panel title="Aparência do planeta" icon="planet" headExtra={<Tag>{view.skins.length} aparências</Tag>}>
            <p style={{ marginBottom: 12 }}>
              Escolha como seu planeta aparece no mapa da galáxia. A aparência é só visual e <b>não revela sua raça</b> — todos veem a mesma, mas ninguém descobre quem você é por ela.
            </p>
            <div className="planetgrid">
              {view.skins.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  className={`planetcard ${selected.key === s.key ? "active" : ""}`}
                  disabled={busy}
                  onClick={() => setPreview(s.key)}
                  title={s.name}
                  aria-pressed={selected.key === s.key}
                >
                  {/* grid = thumbnails 2D (sem 11 canvas 3D, por performance mobile) */}
                  <img src={`/art/planets3d/thumbs/${s.key}.webp`} alt="" loading="lazy"
                    onError={e => {
                      if (!e.currentTarget.src.endsWith(".jpg")) e.currentTarget.src = `/art/planets/${s.key}.jpg`;
                    }} />
                  <span>{s.name}</span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title={selected.name} icon="planet" variant="selected" headExtra={<Tag tone="amber">{view.skin === selected.key ? "Em uso" : "Prévia"}</Tag>}>
            {/* 1 ÚNICO PlanetGLB grande, só da skin selecionada (fallback JPG embutido) */}
            <div className="planetpreview">
              {!large && <PlanetGLB skin={selected.key} size={540} interactive spin={spin} alt={selected.name} />}
            </div>
            <div className="world-actions">
              <button onClick={() => { setLarge(true); viewer.current?.showModal(); }}>Ampliar 3D</button>
              <button onClick={() => setSpin(!spin)}>{spin ? "Pausar" : "Girar"}</button>
              {view.skin !== selected.key && <button disabled={busy} onClick={() => act(() => api.associadoSkin(selected.key))}>Aplicar aparência</button>}
            </div>
            <dialog className="world-large" aria-label="Visualizador de planetas 3D" ref={viewer} onClose={() => setLarge(false)}>
              {large && <PlanetGLB skin={selected.key} size={3840} interactive wide ultra={ultra} spin={spin} alt={selected.name} />}
              <div className="world-actions">
                <select aria-label="Aparência em prévia" value={selected.key} onChange={e => setPreview(e.target.value)}>
                  {view.skins.map(s => <option key={s.key} value={s.key}>{s.name}</option>)}
                </select>
                <button aria-pressed={ultra} onClick={() => setUltra(!ultra)}>{ultra ? "Modo leve" : "Ativar 4K"}</button>
                <button onClick={() => setSpin(!spin)}>{spin ? "Pausar" : "Girar"}</button>
                <button onClick={() => viewer.current?.close()}>Fechar</button>
              </div>
            </dialog>
            <PlanetScene skin={selected.key} />
            <Notice>A aparência não altera recursos, atributos ou mecânicas.</Notice>
          </Panel>
        </div>
      )}

      {/* ---- Escudo ---- */}
      {view.shield && (
        <Panel title="Escudo de proteção" icon="shield" className="sectiongap">
          <p style={{ marginBottom: 10 }}>
            Ativa uma proteção de <b>{view.shield.ticks} ticks</b> — ninguém pode te atacar enquanto durar.
            É um recurso de <b>uso único</b>: só dá pra usar <b>1 vez</b>. Se você ainda estiver sob proteção de novato, o escudo começa a contar quando ela acabar.
          </p>
          {view.shield.active ? (
            <>
              <div className="item"><div style={{ flex: 1 }}>Escudo</div><b style={{ color: "var(--gw-plasma)" }}>🛡️ ativo — {view.shield.ticksLeft} tick(s) restantes</b></div>
              <div className="actions">
                <OrbitalButton variant="danger" disabled={busy} onClick={() => {
                  if (!window.confirm("Desativar o escudo AGORA?\n\nVocê poderá atacar/interagir, mas também ficará vulnerável a ataques. O escudo é de uso único — desligar NÃO devolve o recurso.")) return;
                  act(() => api.associadoShieldOff());
                }}>{busy ? "..." : "🔓 Desativar proteção agora"}</OrbitalButton>
              </div>
            </>
          ) : view.shield.used ? (
            <div className="item"><div style={{ flex: 1 }}>Escudo</div><b className="muted">já utilizado (acabou)</b></div>
          ) : (
            <div className="actions">
              <OrbitalButton variant="primary" icon="shield" disabled={busy} onClick={() => {
                if (!window.confirm(`Ativar o escudo de proteção por ${view.shield!.ticks} ticks? É 1 vez só — não dá pra usar de novo depois.`)) return;
                act(() => api.associadoShield());
              }}>{busy ? "..." : `Ativar proteção (${view.shield.ticks} ticks) — 1 uso`}</OrbitalButton>
            </div>
          )}
        </Panel>
      )}

      {/* Galáxia privada liberada pra TODOS (não só Associados). */}
      <GalaxiaPrivada onChanged={onChanged} />
    </OrbitalScope>
  );
}

function GalaxiaPrivada({ onChanged }: { onChanged: () => void }) {
  const [pv, setPv] = useState<PrivateView | null>(null);
  const [name, setName] = useState("");
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() { try { setPv(await api.privateView()); } catch {} }
  useEffect(() => { load(); }, []);
  async function act(fn: () => Promise<PrivateView>) {
    setBusy(true); setError("");
    try { setPv(await fn()); onChanged(); } catch (e: any) { setError(e.message ?? "Falha"); }
    finally { setBusy(false); }
  }

  if (!pv) return null;

  return (
    <Panel title="Galáxia privada" icon="lock" className="sectiongap">
      <p style={{ marginBottom: 10 }}>Crie uma galáxia fechada e convide quem pode entrar. O auto-exílio nunca cai numa galáxia privada.</p>

      {!pv.owned ? (
        <div className="inline" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="nome da galáxia..." maxLength={40} style={{ maxWidth: 220 }} />
          <OrbitalButton disabled={busy} onClick={() => act(() => api.privateCreate(name.trim()))}>{busy ? "..." : "Criar galáxia privada"}</OrbitalButton>
        </div>
      ) : (
        <>
          <div className="item"><div style={{ flex: 1 }}>Sua galáxia</div><b>{pv.owned.name} (galáxia {pv.owned.galaxy})</b></div>
          {pv.canRecreate && (
            <Notice>
              <div style={{ marginBottom: 6 }}>
                Sua galáxia privada é de uma versão antiga do jogo. Você pode <b>recriá-la no universo novo</b> — <b>só você</b> muda de lugar (sorteado); os membros atuais continuam onde estão.
              </div>
              <OrbitalButton disabled={busy} onClick={() => {
                if (!window.confirm("Recriar sua galáxia privada no universo novo? Só VOCÊ será movido (sorteado); os outros membros ficam onde estão.")) return;
                act(() => api.privateRecreate());
              }}>{busy ? "..." : "🔄 Recriar no universo novo"}</OrbitalButton>
            </Notice>
          )}
          <div className="inline" style={{ justifyContent: "flex-start", flexWrap: "wrap", margin: "12px 0" }}>
            <input value={invite} onChange={(e) => setInvite(e.target.value)} placeholder="convidar (nome do líder)..." style={{ maxWidth: 220 }} />
            <OrbitalButton disabled={busy || !invite.trim()} onClick={() => act(() => api.privateInvite(invite.trim()))}>{busy ? "..." : "Convidar"}</OrbitalButton>
          </div>
          <p className="smallnote">Membros ({pv.owned.members.length}):</p>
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
              <div style={{ flex: 1 }}><Icon name="lock" size={14} /> {i.name} <span className="smallnote">(galáxia {i.galaxy})</span></div>
              <div className="inline">
                <OrbitalButton disabled={busy} onClick={() => act(() => api.privateJoin(i.galaxy))}>Entrar</OrbitalButton>
                <OrbitalButton variant="danger" disabled={busy} onClick={() => act(() => api.privateDecline(i.galaxy))}>Recusar</OrbitalButton>
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <Notice>{error}</Notice>}
    </Panel>
  );
}
