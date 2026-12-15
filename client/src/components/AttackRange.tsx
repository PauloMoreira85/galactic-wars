import type { api } from "../api";
import "./attack-range.css";

export type Standings = Awaited<ReturnType<typeof api.ranking>>;
type Target = Pick<Standings["ranking"][number], "inRange" | "attackBlock">;

// Sem uma consulta atual, o servidor ainda valida a ordem no envio.
export function targetStatus(data: Standings | undefined, coords: string): Target | undefined {
  if (!data || !coords) return;
  const row = data.ranking.find(p => p.coords === coords);
  if (row) return row;
  if (data.attackLimit) return { inRange: false, attackBlock: "Sem planeta nessa coordenada" };
}

export function RangeLabel({ target }: { target?: Target }) {
  return <span className="attack-label" data-ok={target?.inRange}>
    {target?.inRange ? "No alcance" : target?.attackBlock ?? "A confirmar"}
  </span>;
}

export function AttackLimit({ data, target }: { data?: Standings; target?: Target }) {
  const limit = data?.attackLimit;
  return <div className="attack-limit">
    {target && <RangeLabel target={target}/>}
    {limit ? <span>Pontuação mínima do alvo <b>{limit.minimum.toLocaleString("pt-BR")} pts</b> · {limit.percent}% da sua pontuação</span>
      : <span>Alcance indisponível. O servidor verifica o alvo no envio.</span>}
  </div>;
}
