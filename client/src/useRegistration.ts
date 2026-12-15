import { useEffect, useState } from "react";
import { api, IS_RUR } from "./api";

type Registration = Awaited<ReturnType<typeof api.registration>>["registration"];

// A troca de round pode acontecer com a aba aberta. Só o servidor confirma
// a abertura, inclusive quando o relógio do jogador está adiantado.
export function useRegistration() {
  const [info,setInfo] = useState<Registration>(null);
  const [loading,setLoading] = useState(!IS_RUR);
  const [failed,setFailed] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    if (IS_RUR) return;
    let active=true, pending=false;
    async function load() {
      if (document.hidden || pending) return;
      pending=true;
      try {
        const result=await api.registration();
        if (active) {
          setInfo(result.registration ?? null);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
        pending=false;
      }
    }
    void load();
    const timer=window.setInterval(load,60000);
    document.addEventListener("visibilitychange",load);
    return ()=>{
      active=false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange",load);
    };
  },[attempt]);
  return {info,loading,failed,retry:()=>{setLoading(true);setAttempt(n=>n+1);}};
}
