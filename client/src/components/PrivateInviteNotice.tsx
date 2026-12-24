import { useState } from "react";
import { api, type PrivateView } from "../api";

type Invites = PrivateView["invites"];

export function PrivateInviteNotice({invites,onChanged}:{
  invites:Invites;
  onChanged:(remaining:Invites,joined:boolean)=>void;
}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<{galaxy:number;message:string}>();
  async function answer(inv:Invites[number],join:boolean) {
    if (busy) return;
    if (join && !window.confirm("Mudar seu planeta para o sistema privado "+inv.name+"? Você sairá do sistema atual.")) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = join ? await api.privateJoin(inv.galaxy) : await api.privateDecline(inv.galaxy);
      onChanged(result.invites,join);
    } catch (e) {
      setError({galaxy:inv.galaxy,message:e instanceof Error ? e.message : "Falha ao responder ao convite."});
    } finally {
      setBusy(false);
    }
  }
  return <section aria-label="Convites para sistemas privados" aria-live="polite">
    {invites.map(inv=><div key={inv.galaxy} className="private-invite">
      <div className="invite-target"><strong>Convite para sistema privado</strong>
        {inv.name}{inv.coords && " · "+inv.coords}
      </div>
      <div className="invite-actions">
        <button type="button" disabled={busy} className="invite-accept" onClick={()=>answer(inv,true)}>Aceitar</button>
        <button type="button" disabled={busy} onClick={()=>answer(inv,false)}>Recusar</button>
      </div>
      {error?.galaxy===inv.galaxy && <div role="alert">{error.message}</div>}
    </div>)}
  </section>;
}
