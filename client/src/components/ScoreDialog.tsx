import type { RefObject } from "react";
import type { ScoreBreakdown } from "../api";
import "./score-dialog.css";

type DialogRef = { dialogRef: RefObject<HTMLDialogElement> };
const fmt = (n: number) => n.toLocaleString("pt-BR");

export function ScoreValue({ score, dialogRef }: DialogRef & { score: number }) {
  return <button type="button" className="score-value" aria-haspopup="dialog"
    title="Ver cálculo da pontuação" aria-label={fmt(score) + " pontos. Ver cálculo da pontuação"}
    onClick={() => dialogRef.current?.showModal()}>
    {fmt(score)} <i aria-hidden="true">i</i>
  </button>;
}

export function ScoreDialog({ dialogRef, breakdown }: DialogRef & { breakdown?: ScoreBreakdown }) {
  const counts = breakdown?.counts;
  const points = breakdown?.points;
  const rows = [
    ["Naves", points?.ships, "10% de Metalium e Carbonum + 7,5% de Plutonium do custo das naves na base e em missão."],
    ["Vagas de frota", points?.fleetSlots, breakdown?.fleetSlotsScored === false
      ? "As vagas ainda não pontuavam no Beta 1."
      : (counts ? counts.fleetSlots + " de 5 · " : "") + "10% do Metalium e Carbonum pagos pelas vagas, mesmo vazias."],
    ["Recursos em estoque", points?.stored, counts ? fmt(counts.stock) + " ÷ 100 · Metalium, Carbonum e Plutonium somados." : "1 ponto a cada 100 recursos guardados."],
    ["Asteroides", points?.roids, counts ? fmt(counts.roids) + " × 250 pontos" : "250 pontos por asteroide iniciado."],
    ["Agentes de inteligência", points?.agents, counts ? fmt(counts.agents) + " × 50 pontos" : "50 pontos por agente disponível."],
    ["Pesquisas e construções", points?.research, (counts ? fmt(counts.evolutions) + "² × 200 · " : "") + "Total de evoluções concluídas ao quadrado, vezes 200."],
  ] as const;
  return <dialog ref={dialogRef} className="score-dialog" aria-label="Cálculo dos pontos">
    <div className="score-heading">
      <div>{breakdown ? <>Minha pontuação<strong>{fmt(breakdown.total)} pontos</strong></> : <strong>Cálculo dos pontos</strong>}</div>
      <form method="dialog"><button type="submit" autoFocus>Fechar</button></form>
    </div>
    <dl>
      {rows.map(([label, value, rule]) => <div key={label}>
        <dt>{label}</dt>
        {value !== undefined && <dd className="score-points">{fmt(value)}</dd>}
        <dd className="score-rule">{rule}</dd>
      </div>)}
    </dl>
    <p>Ao gastar recursos, você perde pontos de estoque. Naves e evoluções na fila só pontuam quando ficam prontas.</p>
  </dialog>;
}
