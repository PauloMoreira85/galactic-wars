import { api, IS_RUR, MAIN_URL } from "./api";

let checkAgain=0;
let pending=false;
let confirmed="";

// Só existe cookie quando o jogador permitiu a medição na campanha. O RUR
// devolve um comprovante de entrada, nunca o token da conta, ao app principal.
export async function recordCampaignEntry() {
  if (pending || Date.now()<checkAgain) return;
  checkAgain=Date.now()+60_000;
  try {
    const visit=document.cookie.match(/(?:^|;\s*)gw_solo_visit=([a-f0-9-]{36})(?:;|$)/)?.[1];
    if (!visit || visit===confirmed || sessionStorage.getItem("gw_solo_entered")===visit) return;
    pending=true;
    const result=await api.campaignEntry(visit);
    let ok=result.ok;
    if(IS_RUR && result.mac && result.time) {
      const response=await fetch(MAIN_URL+"/api/campaign/rur-entry",{
        method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({visit,time:result.time,mac:result.mac}),
        signal:AbortSignal.timeout(10000),
      });
      ok=response.ok && (await response.json()).ok===true;
    }
    if (ok) {
      confirmed=visit;
      sessionStorage.setItem("gw_solo_entered",visit);
    }
  } catch { /* Sem impacto no jogo se o navegador bloquear a medição. */ }
  finally { pending=false; }
}
