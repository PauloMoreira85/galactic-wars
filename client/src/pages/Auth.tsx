import { useEffect, useState } from "react";
import { api, setToken, IS_RUR, MAIN_URL, RUR_URL, DISCORD_URL, type RaceInfo } from "../api";
import { AdBanner } from "../components/AdBanner";

// /jogar enxuta: a apresentação (o que é o jogo, como jogar, raças) agora vive na
// landing (/landing). Aqui é só o card de login/cadastro no topo, com um resumo
// curto e a dica de instalar o app. Abas por URL: ?tab=entrar / ?tab=cadastro.

function tabFromUrl(): "login" | "register" {
  try {
    const t = new URLSearchParams(window.location.search).get("tab");
    return t === "cadastro" ? "register" : "login";
  } catch { return "login"; }
}

export function Auth({ onAuthed }: { onAuthed: () => void }) {
  const [mode, setMode] = useState<"login" | "register">(tabFromUrl);
  const [login, setLogin] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [planetName, setPlanetName] = useState("");
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [preposition, setPreposition] = useState("de");
  const [password, setPassword] = useState("");
  const [races, setRaces] = useState<RaceInfo[]>([]);
  const [race, setRace] = useState<string>("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [forgotMsg, setForgotMsg] = useState("");

  // Troca de aba também reflete na URL (?tab=entrar / ?tab=cadastro), sem recarregar.
  function switchMode(m: "login" | "register") {
    setMode(m);
    setError("");
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", m === "register" ? "cadastro" : "entrar");
      window.history.replaceState(null, "", url.toString());
    } catch { /* ignore */ }
  }

  async function doForgot() {
    setForgotMsg(""); setError("");
    try {
      await api.forgotPassword(login);
      setForgotMsg("Se a conta existir, enviamos um link de recuperação pro e-mail cadastrado.");
    } catch (e: any) { setError(e.message ?? "Falha"); }
  }

  useEffect(() => {
    api.races().then((r) => {
      setRaces(r.races);
      setRace((prev) => prev || r.races[0]?.key || "");
    }).catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "register") {
      if (fullName.trim().length < 2) { setError("Informe seu nome completo."); return; }
      if ((whatsapp.match(/\d/g)?.length ?? 0) < 8) { setError("Informe um telefone válido (com DDD)."); return; }
    }
    setBusy(true);
    try {
      const res =
        mode === "login"
          ? await api.login({ login, password })
          : await api.register({ email, username, password, planetName, preposition, race, whatsapp, fullName });
      if (mode === "register") {
        try { (window as any).fbq?.("track", "CompleteRegistration"); } catch { /* pixel off */ }
      }
      setToken(res.token);
      onAuthed();
    } catch (err: any) {
      setError(err.message ?? "Falha");
    } finally {
      setBusy(false);
    }
  }

  const wide = mode === "register";

  return (
    <div className="landing gw-auth-orbital">
      {/* Logo compacto no topo */}
      <div className="landing-hero" style={{ marginBottom: 14 }}>
        <video
          className="landing-hero-media"
          autoPlay loop muted playsInline preload="auto"
          poster="/art/logo/logo.jpg"
          src="/art/logo/logo.mp4"
          style={{ maxWidth: 220 }}
          onError={(e) => { const v = e.currentTarget; const img = document.createElement("img"); img.src = "/art/logo/logo.jpg"; img.className = "landing-hero-media"; img.alt = "Galactic War"; v.replaceWith(img); }}
        />
        <div className="landing-tagline">
          {IS_RUR && "RUR — Round Ultra-Rápido. O universo em 100 minutos. "}
          <span style={{ padding: "2px 8px", borderRadius: 999, background: "#ffb020", color: "#1a1205", fontSize: "0.7em", fontWeight: 800, verticalAlign: "middle", letterSpacing: 1 }}>BETA</span>
        </div>
      </div>

      {/* Card de login / cadastro — no TOPO */}
      <div className={`panel ${wide ? "auth-wide" : "auth-wrap"}`} style={wide ? { maxWidth: 760, margin: "0 auto" } : { margin: "0 auto" }}>
        <div className="auth-tabs">
          <button className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")}>
            Entrar
          </button>
          <button className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")}>
            Criar conta
          </button>
        </div>

        <form onSubmit={submit}>
          {mode === "login" ? (
            <input
              placeholder="Email ou usuário"
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              autoFocus
            />
          ) : (
            <>
              <input placeholder="Seu nome completo" value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
              <input placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <input placeholder="Telefone / WhatsApp (com DDD)" type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
              <div className="cost" style={{ fontSize: 11, marginTop: -4, marginBottom: 6, opacity: 0.8 }}>Nome, e-mail e telefone são usados só pra contato do jogo (avisos, premiação) — nunca compartilhados.</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <input placeholder="Nome do líder" value={username} onChange={(e) => setUsername(e.target.value)} style={{ flex: 1, minWidth: 140, margin: 0 }} />
                <select value={preposition} onChange={(e) => setPreposition(e.target.value)}
                  style={{ background: "var(--inset-strong)", color: "var(--text)", border: "1px solid var(--border)", borderRadius: 6, padding: "8px" }}>
                  <option value="de">de</option>
                  <option value="da">da</option>
                  <option value="do">do</option>
                </select>
                <input placeholder="Nome do planeta" value={planetName} onChange={(e) => setPlanetName(e.target.value)} style={{ flex: 1, minWidth: 140, margin: 0 }} />
              </div>
              <div className="sub" style={{ margin: "2px 0 6px" }}>
                Como vai aparecer: <b style={{ color: "var(--accent)" }}>{(username || "Líder")} {preposition} {(planetName || "Planeta")}</b>
              </div>

              <div className="race-pick-label">Escolha sua raça (permanente)</div>
              <div className="race-grid">
                {races.map((r) => (
                  <button
                    type="button"
                    key={r.key}
                    className={`race-card ${race === r.key ? "selected" : ""}`}
                    onClick={() => setRace(r.key)}
                  >
                    <div className="race-portrait">
                      <img
                        className="race-portrait-img"
                        src={`/art/ui/orbital/race-portraits/${r.key}.webp`}
                        alt=""
                        loading="lazy"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                      />
                      {/* brasão oficial sobreposto (preservado, nunca substituído pelo retrato) */}
                      <img
                        className="race-emblem"
                        src={`/art/races/${r.key}.png`}
                        alt=""
                        loading="lazy"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                      />
                    </div>
                    <div className="race-name">{r.name}</div>
                    <div className="race-tagline">{r.tagline}</div>
                    <div className="race-lore">{r.lore}</div>
                  </button>
                ))}
              </div>
            </>
          )}
          <input
            placeholder="Senha"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="error">{error}</div>
          <button type="submit" disabled={busy} style={{ width: "100%" }}>
            {busy ? "..." : mode === "login" ? "Entrar no comando" : "Fundar planeta"}
          </button>
          {mode === "login" && (
            <div style={{ marginTop: 8, textAlign: "center" }}>
              {!forgot ? (
                <button type="button" className="link" onClick={() => { setForgot(true); setForgotMsg(""); }}>Esqueci a senha</button>
              ) : (
                <div className="roid-count">
                  Digite seu <b>e-mail ou usuário</b> no campo "Usuário" acima e clique:
                  <div style={{ marginTop: 6 }}>
                    <button type="button" disabled={!login.trim()} onClick={doForgot}>enviar link de recuperação</button>{" "}
                    <button type="button" className="link" onClick={() => setForgot(false)}>cancelar</button>
                  </div>
                  {forgotMsg && <div style={{ marginTop: 6, color: "var(--carbonum)" }}>{forgotMsg}</div>}
                </div>
              )}
            </div>
          )}
        </form>
      </div>

      {/* Linha BETA + atalho pro RUR (ou pro principal, se já está no RUR) */}
      <p className="beta-line" style={{ textAlign: "center", margin: "16px auto 0", color: "var(--muted)", fontSize: 13 }}>
        🧪 BETA — round de testes ·{" "}
        {IS_RUR
          ? <a className="link" href={MAIN_URL} target="_blank" rel="noopener noreferrer">🌍 Jogo principal ↗</a>
          : <a className="link" href={RUR_URL} target="_blank" rel="noopener noreferrer">⚡ Jogar o RUR ↗</a>}
      </p>

      {/* Dica de instalar como app (PWA) — compacta, dentro de um <details> */}
      {!IS_RUR && (
        <details className="install-app" style={{ maxWidth: 520, margin: "18px auto 0", fontSize: 13 }}>
          <summary style={{ cursor: "pointer", color: "var(--muted)" }}>📱 Jogue como um app no celular</summary>
          <div style={{ marginTop: 10, color: "var(--muted)", lineHeight: 1.6 }}>
            <b>Android (Chrome):</b> abra <b>galacticwar.com.br</b> → menu <b>⋮</b> → <b>Instalar app</b> / <b>Adicionar à tela inicial</b>.<br />
            <b>iPhone (Safari):</b> abra <b>galacticwar.com.br</b> → <b>Compartilhar</b> ⬆️ → <b>Adicionar à Tela de Início</b>.
          </div>
        </details>
      )}

      <div className="landing-foot" style={{ marginTop: 22 }}>
        {!IS_RUR && <><a className="link" href="/">← Voltar para a página inicial</a> · </>}
        Galactic War · {new Date().getFullYear()}
        {DISCORD_URL && <> · <a href={DISCORD_URL} target="_blank" rel="noopener noreferrer" className="link">Discord</a></>}
      </div>

      <AdBanner variant="partners" placement="cadastro" />
    </div>
  );
}
