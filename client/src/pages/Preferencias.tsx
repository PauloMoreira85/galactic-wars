import { CommanderTitle } from "../components/MemberCrest";
import "./preferencias.css";
import { useContext, useEffect, useState } from "react";
import { BellPanel, DisplayContext, DisplayPanel } from "./DisplaySettings";
import { api, IS_RUR, type PlanetView, type RaceInfo } from "../api";
import { raceChangePreview } from "./raceChange";
import { mobileOf, mobileHint } from "../../../server/src/contact";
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
export function Preferencias({ view, onChanged, focusRace }: { view: PlanetView; onChanged: (next?:PlanetView) => void; focusRace?:boolean }) {
  const [error, setError] = useState("");
  // Excluir planeta: modal com 1 checkbox de confirmação.
  const [delOpen, setDelOpen] = useState(false);
  const [delChecked, setDelChecked] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetChecked, setResetChecked] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetDone, setResetDone] = useState(false);
  const allowReset = view.game.tickNumber === 0 && !view.game.roundEnded;
  useEffect(() => {
    setResetOpen(false);
    setResetChecked(false);
    setResetDone(false);
  }, [view.planet.id, view.game.roundStartAt, allowReset]);

  // ===== Notificações push =====
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg2] = useState("");
  // Preferências por TIPO de notificação (liga/desliga cada um).
  const [notif, setNotif] = useState<Record<string, boolean> | null>(null);
  const [checkingPush, setCheckingPush] = useState(true);
  const [notifError, setNotifError] = useState("");
  const [savingNotif, setSavingNotif] = useState(false);
  async function loadNotif() {
    setNotifError("");
    try { setNotif((await api.notifPrefs()).on); }
    catch { setNotifError("Não foi possível carregar os avisos."); }
  }
  useEffect(() => {
    loadNotif();
    async function checkSubscription() {
      try {
        if (pushSupported() && pushPermission() === "granted") {
          const registration = await navigator.serviceWorker.getRegistration();
          setPushOn(!!(await registration?.pushManager.getSubscription()));
        }
      } catch { setPushMsg2("Não foi possível verificar a inscrição deste dispositivo."); }
      finally { setCheckingPush(false); }
    }
    checkSubscription();
  }, []);
  async function toggleNotif(tag: string) {
    if (!notif || savingNotif) return;
    const next = { ...notif, [tag]: !notif[tag] };
    setNotif(next); setSavingNotif(true); setNotifError("");
    try { await api.saveNotifPrefs(next); }
    catch { setNotif(notif); setNotifError("Não foi possível salvar. A opção anterior foi restaurada."); }
    finally { setSavingNotif(false); }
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

  // ===== Raça =====
  const [races, setRaces] = useState<RaceInfo[]>([]);
  const [raceMsg, setRaceMsg] = useState("");
  const [raceErr, setRaceErr] = useState("");
  const [raceBusy, setRaceBusy] = useState(false);
  const preview = raceChangePreview(view);
  const canChangeRace = !!preview || view.planet.protection.active;

  const [accountReady, setAccountReady] = useState(false);
  const [accountError, setAccountError] = useState(false);
  async function loadAccount() {
    setAccountError(false);
    try {
      const a = await api.account();
      setEmail(a.email);
      setWhatsapp(a.whatsapp ?? "");
      setPixKey(a.pixKey ?? "");
      setAvatar(a.avatar ?? null);
      setAccountReady(true);
    } catch { setAccountError(true); }
  }
  useEffect(() => { loadAccount(); }, []);
  useEffect(() => {
    if (canChangeRace) api.races().then(r => setRaces(r.races)).catch(() => setRaceErr("Não foi possível carregar as raças."));
  }, [canChangeRace]);

  async function pickRace(key: string) {
    if (key === view.race.key) return;
    const name = races.find((r) => r.key === key)?.name ?? key;
    const message = preview
      ? [`Trocar para ${name}?`, "Você mantém o planeta, os roids, as pesquisas e as construções.", preview.warning].filter(Boolean).join("\n\n")
      : `Trocar para ${name}? Seu planeta RECOMEÇA do zero (naves, tecnologias, roids e agentes são zerados) com a nova raça.`;
    if (!window.confirm(message)) return;
    setRaceMsg(""); setRaceErr(""); setRaceBusy(true);
    try {
      const next = await api.changeRace(key, preview?.preparation);
      setRaceMsg(`Raça alterada para ${name}. ` + (preview ? (preview.warning ? "Naves canceladas e recursos devolvidos." : "Preparação mantida.") : "Planeta recomeçado."));
      onChanged(next);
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
    if (!IS_RUR && !mobileOf(whatsapp)) return setProfErr(mobileHint);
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
    if (!window.confirm(`Auto-exílio: seu planeta vai cair num sistema público aleatório. Restam ${view.planet.autoExiles}. Confirmar?`)) return;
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

  async function resetPlanet() {
    if (!allowReset || !resetChecked) return;
    setResetError("");
    try {
      const next = await api.resetPlanet(view.planet.id, view.game.roundStartAt);
      setResetOpen(false);
      setResetDone(true);
      setError(""); setRaceErr(""); setRaceMsg("");
      onChanged(next);
    } catch (e) {
      setResetChecked(false);
      setResetError(e instanceof Error ? e.message : "Não foi possível resetar o planeta.");
      onChanged();
    }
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

  const display = useContext(DisplayContext);
  const [section, setSection] = useState(focusRace ? "Planeta" : "Aparência");
  const [pending, setPending] = useState(false);
  async function run(action: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    try { await action(); } finally { setPending(false); }
  }

  return <div className="pref-center">
    <nav aria-label="Seções de preferências">
      {["Aparência", "Notificações", "Meu perfil", "Conta", "Planeta"].map(label =>
        <button key={label} aria-pressed={section === label} onClick={() => {
          if (section !== label) {
            setSection(label); setError("");
            setCur(""); setNw(""); setConfirm(""); setEmailPw("");
            setPwErr(""); setPwMsg(""); setEmailErr(""); setEmailMsg("");
          }
        }}>{label}</button>)}
    </nav>
    {display.temporary && <p role="alert">As preferências locais deste aparelho valem só nesta sessão. O navegador não conseguiu salvá-las.</p>}
    {section === "Aparência" && <DisplayPanel {...display}/>}
    {section === "Notificações" && <BellPanel {...display}/>}
    {section === "Notificações" && <section>
      <header>
        <div><strong>Notificações push</strong>
          <p>Receba avisos mesmo com o jogo fechado.</p></div>
        {pushSupported() && <button className="pref-primary" disabled={pushBusy || checkingPush} onClick={togglePush}>
          {pushBusy || checkingPush ? "Aguarde…" : pushOn ? "Desativar notificações" : "Ativar notificações"}
        </button>}
      </header>
      {pushMsg && <p role="status">{pushMsg}</p>}
      {!pushSupported() && (pushUnsupportedReason() === "ios-precisa-instalar" ?
        <p>No iPhone ou iPad com iOS 16.4 ou superior, abra o Safari, toque em Compartilhar e escolha Adicionar à Tela de Início. Abra o jogo pelo ícone e ative as notificações aqui.</p> :
        <p>Este navegador não oferece suporte a notificações push.</p>)}
      <div className="pref-heading"><strong>Tipos de aviso</strong><span>{savingNotif ? "Salvando…" : "Salvamento automático"}</span></div>
      {notifError && <p role="alert">{notifError} {!notif && <button onClick={loadNotif}>Tentar novamente</button>}</p>}
      {notif ? <div className="pref-alerts">
        {[
          ["ataque", "Ataque chegando"], ["defesa", "Defesa a caminho"],
          ["build", "Tecnologia ou construção concluída"], ["noticia", "Notícias e sabotagens"],
          ["pm", "Mensagem privada"], ["alianca", "Chat da aliança e sala de ataque"],
          ["chatuniverso", "Chat do universo"]
        ].map(([tag,label]) => <label key={tag}>
          {label}
          <input type="checkbox" role="switch" disabled={savingNotif} checked={!!notif[tag]} onChange={() => toggleNotif(tag)}/>
        </label>)}
      </div> : !notifError && <p>Carregando avisos…</p>}
    </section>}

    {(section === "Meu perfil" || section === "Conta") && !accountReady &&
      (accountError ? <p role="alert">Não foi possível carregar a conta. <button onClick={loadAccount}>Tentar novamente</button></p> : <p>Carregando conta…</p>)}
    {section === "Meu perfil" && accountReady && <section>
      <header>
        <div className="pref-photo">
          {avatar ? <img src={avatar} alt="Foto de perfil"/> : <span aria-hidden="true">{view.planet.name.slice(0,1)}</span>}
          <div><strong><CommanderTitle view={view}/></strong><p>Tempo de jogo · {fmtOnline(view.onlineMs)}</p></div>
        </div>
        <div className="pref-buttons">
          <label className="pref-file">Trocar foto<input type="file" accept="image/*" disabled={pending}
            onChange={e => { setProfMsg(""); void run(() => pickAvatar(e)); }}/></label>
          {avatar && <button disabled={pending} onClick={() => { setAvatar(null); setProfMsg(""); }}>Remover</button>}
        </div>
      </header>
      <strong>Contato e premiação</strong>
      <p>O celular é privado e serve para contato da administração. A chave Pix é opcional e serve para premiações.</p>
      <form onSubmit={e => { e.preventDefault(); void run(saveProfile); }}>
        <label>{IS_RUR ? "WhatsApp" : "Celular com DDD"}<input required={!IS_RUR} type="tel" autoComplete="tel" maxLength={30} disabled={pending} value={whatsapp} onChange={e => {setWhatsapp(e.target.value); setProfMsg("");}}/></label>
        <label>Chave Pix<input disabled={pending} value={pixKey} onChange={e => {setPixKey(e.target.value); setProfMsg("");}}/></label>
        <button className="pref-primary" disabled={pending}>Salvar perfil</button>
      </form>
      {profMsg && <p role="status">{profMsg}</p>}
      {profErr && <p role="alert">{profErr}</p>}
    </section>}

    {section === "Conta" && <div className="pref-pair">
      {accountReady && <section>
        <strong>E-mail de recuperação</strong>
        <p>Confirme a senha atual para trocar o e-mail.</p>
        <form onSubmit={e => { e.preventDefault(); void run(changeEmail); }}>
          <label>E-mail<input type="email" autoComplete="email" required disabled={pending} value={email} onChange={e => setEmail(e.target.value)}/></label>
          <label>Senha atual<input type="password" autoComplete="current-password" required disabled={pending} value={emailPw} onChange={e => setEmailPw(e.target.value)}/></label>
          <button disabled={pending || !email || !emailPw}>Salvar e-mail</button>
        </form>
        {emailMsg && <p role="status">{emailMsg}</p>}
        {emailErr && <p role="alert">{emailErr}</p>}
      </section>}
      <section>
        <strong>Senha de acesso</strong>
        <p>Use pelo menos seis caracteres na nova senha.</p>
        <form onSubmit={e => { e.preventDefault(); void run(changePassword); }}>
          <label>Senha atual<input type="password" autoComplete="current-password" disabled={pending} value={cur} onChange={e => setCur(e.target.value)}/></label>
          <label>Nova senha<input type="password" autoComplete="new-password" disabled={pending} value={nw} onChange={e => setNw(e.target.value)}/></label>
          <label>Confirmar nova senha<input type="password" autoComplete="new-password" disabled={pending} value={confirm} onChange={e => setConfirm(e.target.value)}/></label>
          <button disabled={pending || !cur || !nw || !confirm}>Alterar senha</button>
        </form>
        {pwMsg && <p role="status">{pwMsg}</p>}
        {pwErr && <p role="alert">{pwErr}</p>}
      </section>
    </div>}

    {section === "Planeta" && <>
      <section>
        <strong>Raça · {view.race.name}</strong>
        {canChangeRace ? <>
          {preview ? <>
            <p>Até o início do round, você pode trocar de raça quantas vezes quiser. Seu cadastro, posição, roids, pesquisas e construções serão mantidos.</p>
            {preview.warning && <p>{preview.warning}</p>}
          </> : <p>Restam {view.planet.protection.ticksLeft} ticks de proteção de novato. Trocar de raça reinicia seu planeta do zero.</p>}
          <div className="pref-buttons">{races.map(r => <button key={r.key} disabled={raceBusy || pending || r.key === view.race.key}
            title={r.tagline} aria-pressed={r.key === view.race.key} onClick={() => run(() => pickRace(r.key))}>{r.name}</button>)}</div>
        </> : <p>Você só pode mudar de raça durante a preparação ou a proteção de novato.</p>}
        {raceMsg && <p role="status">{raceMsg}</p>}
        {raceErr && <p role="alert">{raceErr}</p>}
      </section>
      {allowReset && <section>
        <header>
          <strong>Recomeçar no tick 0</strong>
          <button disabled={pending} onClick={() => {
            setResetChecked(false); setResetDone(false); setResetError(""); setResetOpen(true);
          }}>Resetar planeta</button>
        </header>
        <p>Recomece com os recursos e roids iniciais. O reset apaga notícias, missões, pesquisas e construções. Sua posição e sua aliança são mantidas.</p>
        {resetDone && <p role="status">Planeta resetado. Você já pode começar uma nova preparação.</p>}
      </section>}
      {!allowReset && resetError && <p role="alert">{resetError}</p>}
      <section>
        <header>
          <div><strong>Modo férias</strong><p>{view.planet.onVacation ? "Seu planeta está de férias." : "Seu planeta está ativo."}</p></div>
          <button disabled={pending} onClick={() => run(() => doVacation(!view.planet.onVacation))}>
            {view.planet.onVacation ? "Encerrar férias" : "Entrar em modo férias"}
          </button>
        </header>
        <p>As férias pausam a produção, a mineração e as pesquisas. O planeta não pode atacar, ser atacado, espionar ou sabotar. Para entrar, mantenha as frotas na base, esvazie as filas de produção, pesquisa e treino e aguarde o fim dos ataques contra você e das sabotagens enviadas ou recebidas.</p>
      </section>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Auto-exílio · {view.planet.autoExiles} de 3 disponíveis</summary>
        <p>Seu planeta vai para um sistema público aleatório e perde os cargos do sistema atual. Ataques, defesas e sabotagens acompanham o planeta sem reiniciar os prazos.</p>
        <button disabled={pending || view.planet.autoExiles <= 0} onClick={() => run(doAutoExile)}>Exilar planeta</button>
      </details>
      <details className="pref-danger">
        <summary>Excluir planeta</summary>
        <p>A exclusão apaga a conta e o planeta, incluindo naves, roids, recursos, pontuação e cargos. Para voltar, será preciso criar outra conta.</p>
        <button disabled={pending} onClick={() => {setDelChecked(false); setDelOpen(true);}}>Revisar exclusão</button>
      </details>
    </>}
    {allowReset && resetOpen && <dialog aria-labelledby="reset-title" aria-describedby="reset-info"
      ref={el => { if (el && !el.open) el.showModal(); }}
      onCancel={e => { if (pending) e.preventDefault(); else setResetOpen(false); }}>
      <strong id="reset-title">Resetar {view.planet.name} · {view.planet.coords}?</strong>
      <p id="reset-info">Você perde todas as notícias, missões e recompensas pendentes. Pesquisas, construções, recursos e roids voltam ao estado inicial. Todas as filas, naves, frotas, agentes e seus votos no sistema serão removidos. As férias e o escudo manual serão desativados.</p>
      <p>Você mantém sua conta, nome, raça, aparência, posição, associação, conversas, aliança e cargo nela. Os auto-exílios gastos continuam usados.</p>
      <label><input type="checkbox" checked={resetChecked} disabled={pending} onChange={e => setResetChecked(e.target.checked)}/>Entendo que esta ação não pode ser desfeita.</label>
      {resetError && <p role="alert">{resetError}</p>}
      <div className="pref-buttons">
        <button disabled={pending} onClick={() => setResetOpen(false)}>Cancelar</button>
        <button className="pref-danger" disabled={!resetChecked || pending} onClick={() => run(resetPlanet)}>
          {pending ? "Resetando…" : "Confirmar reset"}
        </button>
      </div>
    </dialog>}
    {delOpen && <dialog aria-labelledby="delete-title" ref={el => { if (el && !el.open) el.showModal(); }}
      onCancel={e => { if (pending) e.preventDefault(); else setDelOpen(false); }}>
      <strong id="delete-title">Excluir {view.planet.name} e sua conta?</strong>
      <p>Você perderá permanentemente suas naves, roids, recursos, pontuação e cargos. Você sai agora. Se houver ataques ou defesas em curso, a exclusão aguarda o fim das suas missões e dos combates no planeta. Esta ação não pode ser desfeita.</p>
      <label><input type="checkbox" checked={delChecked} disabled={pending} onChange={e => setDelChecked(e.target.checked)}/>Confirmo a exclusão definitiva.</label>
      <div className="pref-buttons">
        <button disabled={pending} onClick={() => setDelOpen(false)}>Cancelar</button>
        <button className="pref-danger" disabled={!delChecked || pending} onClick={() => run(doDeletePlanet)}>Excluir planeta</button>
      </div>
    </dialog>}
  </div>;
}
