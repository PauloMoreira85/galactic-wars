import { useEffect, useState } from "react";
import { REFRESH_MS } from "../api";

// As duas listas permanecem legíveis se uma atualização periódica falhar.
export function useCommandFeed<T>(request: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const next = await request();
        if (active) { setData(next); setFailed(false); }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) timer = setTimeout(load, REFRESH_MS);
      }
    }
    load();
    return () => { active = false; clearTimeout(timer); };
  }, [request, attempt]);
  return { data, failed, retry: () => { setFailed(false); setAttempt(n => n + 1); } };
}
