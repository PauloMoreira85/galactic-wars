import { useEffect, useState } from "react";
import { api, type PlanetView, type RaceInfo } from "../api";
import { enablePush, disablePush, pushSupported, pushPermission, pushUnsupportedReason } from "../push";

// Redimensiona uma imagem (File) para um data URL pequeno (máx ~160px, JPEG).
function fileToAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 160;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas indisponível"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
    reader.readAsDataURL(file);
  });
}

// Formata tempo online acumulado: "3d 14h 22m" (brincadeira do Lythorf — ver as
// horas no jogo). Mostra minutos até <1h, aí horas, aí dias.
function fmtOnline(ms: number): string {
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 1) return "menos de 1 min";
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0 || parts.length === 0) parts.push(`${m}m`);
  return parts.join(" ");
}

// Minha Conta: avatar, e-mail, contato p/ premiação, senha + auto-exílio.
export function Preferencias({ view, onChanged }: { view: PlanetView; onChanged: () => void }) {
  const [error, setError] = useState("");
  // Excluir planeta: modal com 1 checkbox de confirmação.
  const [delOpen, setDelOpen] = useState(false);
  const [delChecked, setDelChecked] = useState(false);

  // ===== Notificações push =====
  const [pushOn, setPushOn] = useState(pushPermission() === "granted");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg2] = useState("");
  // Preferências por TIPO de notificação (liga/desliga cada um).
  const [notif, setNotif] = useState<Record<string, boolean> | null>(null);
  useEffect(() => { api.notifPrefs().then((r) => setNotif(r.on)).catch(() => {}); }, []);
  async function toggleNotif(tag: string) {
    if (!notif) return;
    const next = { ...notif, [tag]: !notif[tag] };
    setNotif(next);
    try { await api.saveNotifPrefs(next); } catch {}
  }
  async function togglePush() {
    setPushBusy(true); setPushMsg2("");
    try {
      if (pushOn) { await disablePush(); setPushOn(false); setPushMsg2("Notificações desativadas."); }
      else { await enablePush(); setPushOn(true); setPushMsg2("✅ Pronto! Você será avisado de ataques e mensagens, mesmo com o jogo fechado."); }
    } catch (e: any) { setPushMsg2(e.message ?? "Falha ao configurar notificações."); }
    finally { setPushBusy(false); }
  }

  // ===== Senha =====
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  // ===== Conta (e-mail, whatsapp, pix, avatar) =====
  const [email, setEmail] = useState("");
  const [emailPw, setEmailPw] = useState("");
  const [emailMsg, setEmailMsg] = useState("");
  const [emailErr, setEmailErr] = useState("");

  const [whatsapp, setWhatsapp] = useState("");
  const [pixKey, setPixKey] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [profMsg, setProfMsg] = useState("");
  const [profErr, setProfErr] = useState("");

  // ===== Raça (trocável durante a proteção de novato) =====
  const [races, setRaces] = useState<RaceInfo[]>([]);
  const [raceMsg, setRaceMsg] = useState("");
  const [raceErr, setRaceErr] = useState("");
  const [raceBusy, setRaceBusy] = useState(false);
  const canChangeRace = view.planet.protection.active;

  useEffect(() => {
    api.account().then((a) => {
      setEmail(a.email);
      setWhatsapp(a.whatsapp ?? "");
      setPixKey(a.pixKey ?? "");
      setAvatar(a.avatar ?? null);
    }).catch(() => {});
    api.races().then((r) => setRaces(r.races)).catch(() => {});
  }, []);

  async function pickRace(key: string) {
    if (key === view.race.key) return;
    const name = races.find((r) => r.key === key)?.name ?? key;
    if (!window.confirm(`Trocar para ${name}? Seu planeta RECOMEÇA do zero (naves, tecnologias, roids e agentes são zerados) com a nova raça.`)) return;
    setRaceMsg(""); setRaceErr(""); setRaceBusy(true);
    try {
      await api.changeRace(key);
      setRaceMsg(`Raça alterada para ${name}! Planeta recomeçado.`);
      onChanged();
    } catch (e: any) { setRaceErr(e.message ?? "Falha ao trocar de raça"); }
    finally { setRaceBusy(false); }
  }

  async function changePassword() {
    setPwMsg(""); setPwErr("");
    if (nw.length < 6) { setPwErr("A nova senha precisa de pelo menos 6 caracteres."); return; }
    if (nw !== confirm) { setPwErr("A confirmação não bate com a nova senha."); return; }
    try {
      await api.changePassword(cur, nw);
      setPwMsg("Senha alterada com sucesso!");
      setCur(""); setNw(""); setConfirm("");
    } catch (e: any) { setPwErr(e.message ?? "Falha ao alterar a senha"); }
  }

  async function changeEmail() {
    setEmailMsg(""); setEmailErr("");
    try {
      const r = await api.changeEmail(emailPw, email);
      setEmail(r.email); setEmailPw("");
      setEmailMsg("E-mail atualizado!");
    } catch (e: any) { setEmailErr(e.message ?? "Falha ao trocar e-mail"); }
  }

  async function saveProfile() {
    setProfMsg(""); setProfErr("");
    try {
      const r = await api.updateProfile({ whatsapp, pixKey, avatar: avatar ?? "" });
      setWhatsapp(r.whatsapp ?? ""); setPixKey(r.pixKey ?? ""); setAvatar(r.avatar ?? null);
      setProfMsg("Dados salvos!");
      onChanged(); // atualiza o avatar no cabeçalho
    } catch (e: any) { setProfErr(e.message ?? "Falha ao salvar"); }
  }

  async function pickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfErr("");
    try {
      const dataUrl = await fileToAvatar(file);
      if (dataUrl.length > 80000) { setProfErr("Imagem ainda muito grande — escolha uma menor."); return; }
      setAvatar(dataUrl);
    } catch (err: any) { setProfErr(err.message ?? "Falha ao processar imagem"); }
    finally { e.target.value = ""; }
  }

  async function doAutoExile() {
    if (!window.confirm(`Auto-exílio: seu planeta vai cair numa galáxia aleatória (não-privada). Restam ${view.planet.autoExiles}. Confirmar?`)) return;
    setError("");
    try { await api.autoExile(); onChanged(); }
    catch (e: any) { setError(e.message ?? "Falha"); }
  }

  async function doVacation(on: boolean) {
    if (on && !window.confirm("Entrar em MODO FÉRIAS? Seu planeta fica CONGELADO: não produz recursos, não minera, não evolui tecnologias e não pode atacar, ser atacado, espionar nem sabotar. Fica assim até você tirar das férias.")) return;
    setError("");
    try { await api.vacation(on); onChanged(); }
    catch (e: any) { setError(e.message ?? "Falha"); }
  }

  // Excluir o planeta DE VEZ (irreversível). Confirma marcando 1 checkbox no modal.
  async function doDeletePlanet() {
    setError("");
    try {
      await api.deleteAccount("true");
      // Conta apagada: desloga e volta pra tela inicial.
      try { localStorage.removeItem("gw_token"); } catch {}
      window.location.href = "/";
    } catch (e: any) { setError(e.message ?? "Falha ao excluir"); setDelOpen(false); }
  }

  const inp = { margin: 0, padding: "6px 10px" } as const;

  return (
    <>
      <nav className="preference-index" aria-label="Seções de preferências">
        {["Notificações","Raça","Meu perfil","E-mail","Alterar senha","Auto-exílio","Modo férias"].map((name,i)=>
          <button key={name} onClick={()=>document.getElementById("pref-"+i)?.scrollIntoView({block:"start"})}>{name}</button>)}
      </nav>
      <div id="pref-0" className="panel">
        <h2>Notificações</h2>
        <div className="cost" style={{ marginBottom: 10 }}>
          Receba um aviso no celular/computador quando <b>chegar um ataque</b> ou uma <b>mensagem</b> — mesmo com o jogo fechado. Ative abaixo e <b>escolha quais tipos</b> quer receber. Pra funcionar melhor no celular, <b>instale o app</b> na tela inicial antes (veja a página inicial).
        </div>
        {!pushSupported() ? (
          pushUnsupportedReason() === "ios-precisa-instalar" ? (
            <div className="roid-count" style={{ lineHeight: 1.5 }}>
              📱 No <b>iPhone/iPad</b>, as notificações só funcionam com o jogo <b>instalado na tela inicial</b>:
              <div style={{ marginTop: 6 }}>
                1. No Safari, toque em <b>Compartilhar</b> (ícone de caixa com seta) → <b>Adicionar à Tela de Início</b>.<br />
                2. Abra o Galactic War pelo <b>ícone</b> que apareceu na tela inicial.<br />
                3. Volte aqui em Preferências e toque em <b>Ativar notificações</b>.
              </div>
              <div style={{ marginTop: 6, opacity: 0.8 }}>Requer iOS 16.4 ou mais novo.</div>
            </div>
          ) : (
            <div className="roid-count">Seu navegador não suporta notificações push.</div>
          )
        ) : (
          <>
            <button disabled={pushBusy} onClick={togglePush}>
              {pushBusy ? "..." : pushOn ? "🔕 Desativar notificações" : "🔔 Ativar notificações"}
            </button>
            {pushMsg && <div className="roid-count" style={{ marginTop: 8, color: pushOn ? "var(--carbonum)" : "var(--muted)" }}>{pushMsg}</div>}

            {/* Personalizar quais tipos receber */}
            {notif && (
              <div style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <div className="roid-count" style={{ marginBottom: 10 }}>Escolha o que quer receber:</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 4, maxWidth: 420 }}>
                  {([
                    ["ataque", "⚔️", "Ataque chegando"],
                    ["defesa", "🛡️", "Defesa a caminho"],
                    ["build", "🔬", "Tecnologia / construção pronta"],
                    ["noticia", "📰", "Notícias (sabotagem sofrida, etc.)"],
                    ["pm", "📩", "Mensagem privada"],
                    ["alianca", "🤝", "Chat da aliança / Sala de ataque"],
                    ["chatuniverso", "🌌", "Chat do Universo (pode ser barulhento)"],
                  ] as const).map(([tag, icon, label]) => (
                    <label key={tag} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", padding: "7px 10px", borderRadius: 8, background: "rgba(255,255,255,0.03)" }}>
                      <input type="checkbox" checked={!!notif[tag]} onChange={() => toggleNotif(tag)} style={{ width: 18, height: 18, flexShrink: 0, margin: 0, cursor: "pointer" }} />
                      <span style={{ fontSize: 17, width: 22, textAlign: "center", flexShrink: 0 }}>{icon}</span>
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ===== Raça do round (trocável só na proteção de novato) ===== */}
      <div id="pref-1" className="panel">
        <h2>Raça</h2>
        <div className="cost" style={{ marginBottom: 8 }}>
          Sua raça atual é <b>{view.race.name}</b>.{" "}
          {canChangeRace
            ? <>Você está sob <b>proteção de novato</b> ({view.planet.protection.ticksLeft} ticks restantes) — dá pra trocar de raça. Trocar <b>recomeça seu planeta do zero</b>.</>
            : <>A troca de raça só é liberada durante a <b>proteção de novato</b> (início do round).</>}
        </div>
        {canChangeRace && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {races.map((r) => (
              <button
                key={r.key}
                disabled={raceBusy || r.key === view.race.key}
                onClick={() => pickRace(r.key)}
                title={r.tagline}
                className={r.key === view.race.key ? "section-active" : ""}
              >
                {r.key === view.race.key ? "✓ " : ""}{r.name}
              </button>
            ))}
          </div>
        )}
        {raceMsg && <div className="cost" style={{ marginTop: 10, color: "var(--carbonum)" }}>{raceMsg}</div>}
        {raceErr && <div className="error" style={{ marginTop: 10 }}>{raceErr}</div>}
      </div>

      {/* ===== Perfil: avatar + contato ===== */}
      <div id="pref-2" className="panel">
        <h2>Meu perfil</h2>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ width: 96, height: 96, borderRadius: "50%", overflow: "hidden", border: "1px solid var(--border)", background: "var(--inset-strong)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {avatar ? <img src={avatar} alt="avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 40 }}>🪐</span>}
            </div>
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              <label className="link" style={{ cursor: "pointer" }}>
                trocar foto
                <input type="file" accept="image/*" onChange={pickAvatar} style={{ display: "none" }} />
              </label>
              {avatar && <button type="button" className="link" onClick={() => setAvatar(null)}>remover</button>}
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 240, display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="cost" style={{ marginBottom: 2 }}>
              <b>Contato para premiação</b> (privado — usado só se você ficar no top-3 do round).
            </div>
            <input placeholder="WhatsApp (ex: 19 99999-9999)" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} style={inp} />
            <input placeholder="Chave PIX (premiação)" value={pixKey} onChange={(e) => setPixKey(e.target.value)} style={inp} />
            <button onClick={saveProfile} style={{ alignSelf: "flex-start" }}>Salvar perfil</button>
            {profMsg && <div className="cost" style={{ color: "var(--carbonum)" }}>{profMsg}</div>}
            {profErr && <div className="error">{profErr}</div>}
            <div style={{ borderTop: "1px solid var(--border)", marginTop: 6, paddingTop: 8 }}>
              <span className="roid-count">⏱️ Tempo no GW:</span> <b style={{ color: "var(--accent)" }}>{fmtOnline(view.onlineMs)}</b>
              <div className="roid-count" style={{ fontSize: 11, opacity: 0.75 }}>tempo total que você passou com o jogo aberto 👀</div>
            </div>
          </div>
        </div>
      </div>

      {/* ===== E-mail ===== */}
      <div id="pref-3" className="panel">
        <h2>E-mail</h2>
        <div className="cost" style={{ marginBottom: 8 }}>Usado para recuperar a senha. Confirme com a senha atual para trocar.</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 320 }}>
          <input type="email" placeholder="seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} style={inp} />
          <input type="password" placeholder="senha atual (confirmar)" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} style={inp} />
          <button disabled={!email || !emailPw} onClick={changeEmail} style={{ alignSelf: "flex-start" }}>Salvar e-mail</button>
        </div>
        {emailMsg && <div className="cost" style={{ marginTop: 10, color: "var(--carbonum)" }}>{emailMsg}</div>}
        {emailErr && <div className="error" style={{ marginTop: 10 }}>{emailErr}</div>}
      </div>

      {/* ===== Senha ===== */}
      <div id="pref-4" className="panel">
        <h2>Alterar senha</h2>
        <div className="cost" style={{ marginBottom: 8 }}>Troque sua senha de acesso ao jogo.</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 320 }}>
          <input type="password" placeholder="senha atual" value={cur} onChange={(e) => setCur(e.target.value)} style={inp} />
          <input type="password" placeholder="nova senha (mín. 6)" value={nw} onChange={(e) => setNw(e.target.value)} style={inp} />
          <input type="password" placeholder="confirmar nova senha" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={inp} />
          <button disabled={!cur || !nw || !confirm} onClick={changePassword} style={{ alignSelf: "flex-start" }}>Alterar senha</button>
        </div>
        {pwMsg && <div className="cost" style={{ marginTop: 10, color: "var(--carbonum)" }}>{pwMsg}</div>}
        {pwErr && <div className="error" style={{ marginTop: 10 }}>{pwErr}</div>}
      </div>

      {/* ===== Auto-exílio ===== */}
      <div id="pref-5" className="panel">
        <h2>Auto-exílio</h2>
        <div className="cost">
          Faz o seu planeta cair numa <b>galáxia aleatória</b> (não-privada). Útil pra fugir de uma vizinhança ruim. Você perde os cargos de governo da galáxia atual.
        </div>
        <div className="roid-row">
          <div className="roid-label"><div>
            <div><b>Exilar planeta</b></div>
            <div className="roid-count">restam {view.planet.autoExiles} de 3 auto-exílios</div>
          </div></div>
          <button disabled={view.planet.autoExiles <= 0} onClick={doAutoExile}>
            {view.planet.autoExiles > 0 ? "🪂 auto-exílio" : "sem exílios"}
          </button>
        </div>
        {error && <div className="error" style={{ marginTop: 10 }}>{error}</div>}
      </div>

      {/* ===== Modo férias ===== */}
      <div id="pref-6" className="panel">
        <h2>Modo férias</h2>
        <div className="cost">
          Congela o planeta: <b>não produz recursos, não minera, não evolui tecnologias</b> e <b>não pode atacar, ser atacado, espionar nem sabotar</b>. Fica assim até você tirar das férias. Pra entrar, não pode haver ataque contra você nem frotas suas fora da base.
        </div>
        <div style={{ marginTop: 10 }}>
          {view.planet.onVacation ? (
            <>
              <div style={{ color: "var(--accent)", fontWeight: 700, marginBottom: 8 }}>🏖️ Seu planeta está DE FÉRIAS (congelado).</div>
              <button onClick={() => doVacation(false)}>▶️ Tirar das férias</button>
            </>
          ) : (
            <button onClick={() => doVacation(true)}>🏖️ Entrar em modo férias</button>
          )}
        </div>
      </div>

      {/* ===== Zona de perigo: excluir planeta ===== */}
      <div className="panel" style={{ borderColor: "var(--danger)" }}>
        <h2 style={{ color: "var(--danger)" }}>☠️ Excluir planeta</h2>
        <div className="cost">
          Apaga o seu planeta <b>para sempre</b> neste round — naves, roids, recursos, pontuação e cargos somem e <b>você sai do jogo</b>. <b style={{ color: "var(--danger)" }}>Não dá pra desfazer.</b> Pra voltar, teria que criar uma conta nova.
        </div>
        <div style={{ marginTop: 10 }}>
          <button className="btn-danger" onClick={() => { setDelChecked(false); setDelOpen(true); }}>☠️ excluir meu planeta de vez</button>
        </div>
      </div>

      {/* Modal de confirmação: 1 checkbox + confirmar */}
      {delOpen && (
        <div
          onClick={() => setDelOpen(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="panel"
            style={{ borderColor: "var(--danger)", maxWidth: 420, width: "100%" }}
          >
            <h2 style={{ color: "var(--danger)", marginTop: 0 }}>☠️ Excluir planeta</h2>
            <div className="cost">
              Isso apaga o seu planeta <b>para sempre</b> neste round — naves, roids, recursos, pontuação e cargos somem e <b>você sai do jogo</b>. <b style={{ color: "var(--danger)" }}>Não dá pra desfazer.</b>
            </div>
            <label style={{ display: "flex", gap: 8, alignItems: "center", margin: "14px 0", cursor: "pointer" }}>
              <input type="checkbox" checked={delChecked} onChange={(e) => setDelChecked(e.target.checked)} />
              <span>Tenho certeza que quero excluir meu planeta.</span>
            </label>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button onClick={() => setDelOpen(false)}>Cancelar</button>
              <button className="btn-danger" disabled={!delChecked} onClick={doDeletePlanet}>Excluir planeta</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
