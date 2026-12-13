import { useState } from "react";
import { api } from "../api";
import { AccessButton, AuthShell, PasswordField } from "./AuthShell";

export function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get("token") ?? "";
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr("");
    if (pw !== confirm) return setErr("As senhas não coincidem.");
    setBusy(true);
    try { await api.resetPassword(token, pw); setDone(true); }
    catch (e) { setErr(e instanceof Error ? e.message : "Falha ao redefinir a senha."); }
    finally { setBusy(false); }
  }

  return <AuthShell title="Redefinir senha">
    {!token ? <p role="alert">Link inválido. Peça outro na tela de login.</p>
      : done ? <p role="status">Senha redefinida com sucesso!</p>
      : <form onSubmit={submit}>
        <PasswordField label="Nova senha" create value={pw} onChange={setPw}/>
        <PasswordField label="Confirmar senha" create value={confirm} onChange={setConfirm}/>
        {err && <p role="alert">{err}</p>}
        <AccessButton disabled={busy}>{busy?"Aguarde…":"Redefinir senha"}</AccessButton>
      </form>}
    <div className="access-switch"><a href="/jogar?tab=entrar">Voltar ao login</a></div>
  </AuthShell>;
}
