import { useEffect, useState } from "react";
import { api, IS_RUR, setToken, type RaceInfo } from "../api";
import { fullNameOf, mobileOf, mobileHint, nameHint } from "../../../server/src/contact";
import { AuthShell, AccessButton, PasswordField } from "./AuthShell";
import { useRegistration } from "../useRegistration";

declare global {
  interface Window {
    gwMarketing?: {
      mount: (el:HTMLDivElement|null)=>void;
      event: (stage:"start"|"profile")=>void;
      payload: ()=>{id:string;channel:string;stage:string;clicked:boolean}|undefined;
    };
  }
}
const showMeasurement=(el:HTMLDivElement|null)=>window.gwMarketing?.mount(el);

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
  const [returning, setReturning] = useState<{login:string; commander:string} | null>(null);
  const registering = screen==="account" || screen==="planet";
  const {info,loading,failed,retry}=useRegistration();
  const blocked = !!info && !(info.canRegister ?? info.phase==="open");
  const selected = races.find(r=>r.key===race);

  function show(next: Screen) {
    if (busy) return;
    if (!registering || next==="login") setPassword("");
    if (next==="login") {
      setReturning(null);
      setEmail(""); setUsername(""); setFullName(""); setWhatsapp("");
    }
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
  const canRegister = !loading && !blocked && !failed;
  useEffect(()=>{ if (registering && canRegister && !races.length) void loadRaces(); },[registering,canRegister]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || sent || (registering && !canRegister)) return;
    setError("");
    if (screen==="account") {
      if (IS_RUR ? fullName.trim().length<2 : !fullNameOf(fullName)) return setError(nameHint);
      if (IS_RUR ? whatsapp.replace(/\D/g,"").length<8 : !mobileOf(whatsapp)) return setError(IS_RUR ? "Informe um telefone válido com DDD." : mobileHint);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Informe um e-mail válido.");
      window.gwMarketing?.event("profile");
      show("planet");
      return;
    }
    if (!registering && !login.trim()) return setError("Informe seu e-mail ou usuário.");
    if (screen==="planet") {
      if (!selected) return;
      const name = username.trim();
      if (name !== returning?.commander && (name.length < 3 || name.length > 20)) {
        return setError("O nome do comandante deve ter entre 3 e 20 caracteres.");
      }
    }
    setBusy(true);
    try {
      if (screen==="forgot") {
        await api.forgotPassword(login.trim());
        setSent(true);
        return;
      }
      if (screen==="login") {
        const res = await api.login({ login:login.trim(), password });
        if (res.enrollmentEmail) {
          setEmail(res.enrollmentEmail);
          setUsername(res.username);
          setReturning({login:res.enrollmentLogin ?? res.username, commander:res.username});
          setScreen("account");
          return;
        }
        setToken(res.token);
      } else {
        const res = await api.register({ email, username:username.trim(), password, planetName, preposition, race, whatsapp, fullName,
          marketing: IS_RUR ? undefined : window.gwMarketing?.payload() });
        try { (window as any).fbq?.("track", "CompleteRegistration"); } catch { /* pixel opcional */ }
        setToken(res.token);
      }
      onAuthed(screen === "planet");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível continuar. Tente novamente.");
    } finally { setBusy(false); }
  }

  if (registering && !canRegister) return <AuthShell title={info ? "Round Beta 2" : "Inscrições"}>
    <div className="access-round" role="status">
      {loading ? "Consultando inscrições…" : failed ? "Não foi possível conferir as inscrições."
        : info && <><b>{info.title}</b><p>{info.detail}</p></>}
    </div>
    <div className="access-wait">
      {!loading && <button type="button" onClick={retry}>Atualizar</button>}
      <button type="button" onClick={()=>show("login")}>Entrar com minha conta</button>
      {info && <a href="/landing/index.html#comunidade">Comunidade e WhatsApp ↗</a>}
    </div>
  </AuthShell>;

  return <AuthShell title={titles[screen]} wide={screen==="planet"}>
    {info && !failed && (screen==="login" || screen==="account") && <div className="access-round">
      <b>Round Beta 2 · {info.title}</b>
      <p>{info.detail}</p>
      {screen==="account" && !returning && <p>Jogou o Beta 1? Faça um novo cadastro. Se tem uma Campanha salva, <button type="button" onClick={()=>show("login")}>entre com a conta anterior</button>.</p>}
    </div>}
    {registering && <div className="access-progress">
      <span aria-current={screen==="account"?"step":undefined}>1 · Conta</span>
      <span aria-current={screen==="planet"?"step":undefined}>2 · Planeta</span>
    </div>}
    <form key={screen} onSubmit={submit} onInput={screen==="account"?()=>window.gwMarketing?.event("start"):undefined}>
      {returning && screen==="account" && <p role="status">Olá, {returning.login}. Complete a inscrição para criar seu novo planeta. O progresso salvo da Campanha será mantido.</p>}
      {screen==="forgot" && <p role="status">{sent
        ? "Se a conta existir, você receberá um link no e-mail cadastrado."
        : "Informe seu e-mail ou usuário para receber o link de recuperação."}</p>}
      {!registering && !sent && <label>E-mail ou usuário
        <input required autoComplete="username" autoCapitalize="none" spellCheck={false}
          value={login} onChange={e=>setLogin(e.target.value)}/>
      </label>}
      {screen==="account" && <>
        <label>Nome completo<input required autoComplete="name" minLength={2} maxLength={60} placeholder="Nome e sobrenome"
          value={fullName} onChange={e=>setFullName(e.target.value)}/></label>
        <label>E-mail<input required type="email" autoComplete="email" maxLength={254} readOnly={!!returning}
          value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>{IS_RUR ? "Telefone ou WhatsApp com DDD" : "Celular com DDD"}<input required type="tel" autoComplete="tel" maxLength={30} placeholder="(11) 91234-5678"
          value={whatsapp} onChange={e=>setWhatsapp(e.target.value)}/></label>
        <small>{IS_RUR ? "Nome, e-mail e celular são obrigatórios." : "Uma conta por jogador. Nome completo, e-mail e celular devem ser únicos."} Esses dados ficam fora do perfil público.</small>
      </>}
      {(screen==="login" || (screen==="account" && !returning)) &&
        <PasswordField value={password} onChange={setPassword} create={registering}/>}
      {screen==="login" && <button className="access-forgot" type="button" onClick={()=>show("forgot")}>Esqueci a senha</button>}
      {screen==="planet" && <>
        {returning && <p id="commander-help">Escolha o nome que aparecerá no jogo. Seu login continua sendo <b>{returning.login}</b>.</p>}
        <div className="access-names">
          <label>Comandante<input required aria-label="Nome do comandante" autoComplete="nickname" spellCheck={false} autoCapitalize="none"
            aria-describedby={returning?"commander-help":undefined} minLength={returning?1:3} maxLength={returning?30:20} placeholder="Ex. Orion"
            value={username} onChange={e=>{setUsername(e.target.value); setError("");}}/></label>
          <select aria-label="Preposição" value={preposition} onChange={e=>setPreposition(e.target.value)}>
            <option>de</option><option>da</option><option>do</option>
          </select>
          <label>Planeta<input required maxLength={30} placeholder="Ex. Vega"
            value={planetName} onChange={e=>setPlanetName(e.target.value)}/></label>
        </div>
        <small>Seu nome no jogo · <b>{username.trim()||"Comandante"} {preposition} {planetName||"Planeta"}</b></small>
        <div role="group" aria-label="Raça">
          <strong>Raça</strong> {!IS_RUR && info?.phase==="open" && <span>· Você pode trocar na página do planeta antes do início do round.</span>}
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
      {screen==="login" ? blocked ? <button onClick={()=>show("account")}>Ver inscrições</button>
        : <>{IS_RUR ? "Primeira vez aqui?" : info?.phase==="open" ? "Ainda não se inscreveu no Beta 2?" : "Precisa se inscrever?"} <button onClick={()=>show("account")}>Criar conta</button></>
        : screen==="planet" ? <button onClick={()=>show("account")}>← Voltar aos dados da conta</button>
        : <>{registering && "Já tem conta? "}<button onClick={()=>show("login")}>{registering?"Entrar":"Voltar ao login"}</button></>}
    </div>
    {registering && !IS_RUR && <div className="gw-in-form" ref={showMeasurement}/>}
  </AuthShell>;
}
