import { useEffect, useState } from "react";
import { api, setToken, type RaceInfo } from "../api";
import { AuthShell, AccessButton, PasswordField } from "./AuthShell";

type Screen = "login" | "account" | "planet" | "forgot";
const titles = { login:"Entrar", account:"Criar conta", planet:"Seu planeta", forgot:"Recuperar senha" };

export function Auth({ onAuthed }: { onAuthed: (registered: boolean) => void }) {
  const [screen, setScreen] = useState<Screen>(() =>
    new URLSearchParams(location.search).get("tab")==="cadastro" ? "account" : "login");
  const [login, setLogin] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [planetName, setPlanetName] = useState("");
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [preposition, setPreposition] = useState("de");
  const [password, setPassword] = useState("");
  const [races, setRaces] = useState<RaceInfo[]>([]);
  const [race, setRace] = useState("");
  const [raceFailure, setRaceFailure] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const registering = screen==="account" || screen==="planet";
  const selected = races.find(r=>r.key===race);

  function show(next: Screen) {
    if (busy) return;
    if (!registering || next==="login") setPassword("");
    setScreen(next);
    setError("");
    setSent(false);
    const url = new URL(location.href);
    url.searchParams.set("tab", next==="account" || next==="planet" ? "cadastro" : "entrar");
    history.replaceState(null,"",url);
    window.scrollTo(0,0);
  }

  async function loadRaces() {
    setRaceFailure(false);
    try {
      const result = await api.races();
      if (!result.races.length) { setRaceFailure(true); return; }
      setRaces(result.races);
      setRace(result.races[0].key);
    } catch { setRaceFailure(true); }
  }
  useEffect(()=>{ if (registering && !races.length) void loadRaces(); },[registering]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || sent) return;
    setError("");
    if (screen==="account") {
      if (fullName.trim().length<2) return setError("Informe seu nome completo.");
      if ((whatsapp.match(/\d/g)?.length ?? 0)<8) return setError("Informe um telefone válido com DDD.");
      show("planet");
      return;
    }
    if (!registering && !login.trim()) return setError("Informe seu e-mail ou usuário.");
    if (screen==="planet" && !selected) return;
    setBusy(true);
    try {
      if (screen==="forgot") {
        await api.forgotPassword(login.trim());
        setSent(true);
        return;
      }
      const res = screen==="login" ? await api.login({ login:login.trim(), password })
        : await api.register({ email, username, password, planetName, preposition, race, whatsapp, fullName });
      if (screen==="planet") {
        try { (window as any).fbq?.("track", "CompleteRegistration"); } catch { /* pixel opcional */ }
      }
      setToken(res.token);
      onAuthed(screen === "planet");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível continuar. Tente novamente.");
    } finally { setBusy(false); }
  }

  return <AuthShell title={titles[screen]} wide={screen==="planet"}>
    {registering && <div className="access-progress">
      <span aria-current={screen==="account"?"step":undefined}>1 · Conta</span>
      <span aria-current={screen==="planet"?"step":undefined}>2 · Planeta</span>
    </div>}
    <form key={screen} onSubmit={submit}>
      {screen==="forgot" && <p role="status">{sent
        ? "Se a conta existir, você receberá um link no e-mail cadastrado."
        : "Informe seu e-mail ou usuário para receber o link de recuperação."}</p>}
      {!registering && !sent && <label>E-mail ou usuário
        <input required autoComplete="username" autoCapitalize="none" spellCheck={false}
          value={login} onChange={e=>setLogin(e.target.value)}/>
      </label>}
      {screen==="account" && <>
        <label>Nome completo<input required autoComplete="name" minLength={2} maxLength={60}
          value={fullName} onChange={e=>setFullName(e.target.value)}/></label>
        <label>E-mail<input required type="email" autoComplete="email"
          value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>Telefone ou WhatsApp com DDD<input required type="tel" autoComplete="tel" maxLength={30}
          value={whatsapp} onChange={e=>setWhatsapp(e.target.value)}/></label>
        <small>Seus dados de contato são usados para avisos e premiações do jogo.</small>
      </>}
      {(screen==="login" || screen==="account") &&
        <PasswordField value={password} onChange={setPassword} create={registering}/>}
      {screen==="login" && <button className="access-forgot" type="button" onClick={()=>show("forgot")}>Esqueci a senha</button>}
      {screen==="planet" && <>
        <div className="access-names">
          <label>Nome do líder<input required minLength={3} maxLength={20} placeholder="Ex. Orion"
            value={username} onChange={e=>setUsername(e.target.value)}/></label>
          <select aria-label="Preposição" value={preposition} onChange={e=>setPreposition(e.target.value)}>
            <option>de</option><option>da</option><option>do</option>
          </select>
          <label>Planeta<input required maxLength={30} placeholder="Ex. Vega"
            value={planetName} onChange={e=>setPlanetName(e.target.value)}/></label>
        </div>
        <small>Seu nome no jogo · <b>{username||"Líder"} {preposition} {planetName||"Planeta"}</b></small>
        <div role="group" aria-label="Raça">
          <strong>Raça</strong> <span>· Escolha permanente</span>
          {raceFailure ? <p role="alert">Falha ao carregar as raças. <button type="button" onClick={loadRaces}>Tentar novamente</button></p>
            : !selected ? <p role="status">Carregando raças…</p> : <>
              <div className="access-races">
                {races.map(r=><button type="button" key={r.key} aria-pressed={race===r.key} onClick={()=>setRace(r.key)}>
                  <img src={`/art/ui/orbital/race-portraits/${r.key}.webp`} alt=""/>
                  {r.name}
                </button>)}
              </div>
              <div className="access-trait" aria-live="polite">
                <img src={`/art/races/${race}.png`} alt=""/>
                <div><b>{selected.name}</b> · {selected.tagline}
                  <details key={race}><summary>Saiba mais</summary><p>{selected.lore}</p></details>
                </div>
              </div>
            </>}
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
      {!sent && <AccessButton disabled={busy || (screen==="planet" && !selected)}>
        {busy?"Aguarde…":screen==="account"?"Continuar":screen==="planet"?"Fundar planeta":screen==="forgot"?"Enviar link":"Entrar"}
      </AccessButton>}
    </form>
    <div className="access-switch">
      {screen==="login" ? <>Primeira vez aqui? <button onClick={()=>show("account")}>Criar conta</button></>
        : screen==="planet" ? <button onClick={()=>show("account")}>← Voltar aos dados da conta</button>
        : <>{registering && "Já tem conta? "}<button onClick={()=>show("login")}>{registering?"Entrar":"Voltar ao login"}</button></>}
    </div>
  </AuthShell>;
}
