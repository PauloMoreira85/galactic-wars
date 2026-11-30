// Renderiza um relatório de espionagem (intel) de forma legível — usado tanto na
// tela Inteligência (espionagem ao vivo) quanto em Ferramentas (Visualizar Espionagem).
import { useState } from "react";
import { CoordLink, linkifyCoords } from "./CoordLink";
function fmt(n: number) { return n.toLocaleString("pt-BR"); }

// Monta um texto limpo do relatório (pra colar no fórum/WhatsApp). Sem HTML, só texto.
function intelToText(intel: any): string {
  const L: string[] = [];
  const header = [
    intel.name ? `Planeta: ${intel.name}` : null,
    intel.commander ? `Comandante: ${intel.commander}` : null,
    intel.coords ? `(${intel.coords})` : null,
    intel.race ? `Raça: ${intel.race}` : null,
    intel.online != null ? (intel.online ? "online" : "offline") : null,
    intel.tick != null ? `tick #${intel.tick}` : null,
  ].filter(Boolean).join(" · ");
  if (header) L.push(header);
  if (intel.score != null) L.push(`Pontuação: ${fmt(intel.score)}`);
  if (intel.resources) L.push(`Recursos: ${fmt(intel.resources.metalium)}M · ${fmt(intel.resources.carbonum)}C · ${fmt(intel.resources.plutonium)}P`);
  if (intel.roids) L.push(`Roids: ${fmt(intel.roids.metalium)}M · ${fmt(intel.roids.carbonum)}C · ${fmt(intel.roids.plutonium)}P`);
  if (intel.totalShips != null) L.push(`Total de naves: ${fmt(intel.totalShips)}`);
  if (intel.ships) {
    for (const x of intel.ships) L.push(`  ${x.name}: ${fmt(x.count)}`);
    const tot = intel.ships.reduce((s: number, x: any) => s + (x.count ?? 0), 0);
    L.push(`  Total de naves: ${fmt(tot)}`);
  }
  if (intel.base) {
    const b = Object.entries(intel.base).filter(([, q]: any) => q > 0);
    if (b.length) L.push(`Base: ${b.map(([n, q]: any) => `${n} ×${fmt(q)}`).join(" · ")}`);
  }
  if (intel.fleets) for (let i = 0; i < intel.fleets.length; i++) {
    const f = intel.fleets[i];
    const u = Object.entries(f.units ?? {}).filter(([, q]: any) => q > 0);
    if (!u.length) continue;
    const dest = f.target && f.target !== "—" ? ` → ${f.target} (${f.ticksRemaining}t)` : "";
    L.push(`${f.name ?? `Frota ${i + 1}`}${f.status ? ` [${f.status}]` : ""}${dest}: ${u.map(([n, q]: any) => `${n} ×${fmt(q)}`).join(" · ")}`);
  }
  if (intel.news?.length) { L.push("Notícias:"); for (const n of intel.news) L.push(`  ${n}`); }
  return L.join("\n");
}

export function IntelReport({ intel }: { intel: any }) {
  const [copied, setCopied] = useState(false);
  if (!intel) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(intelToText(intel)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4 }}>
        <button onClick={copy} title="copiar o relatório como texto (pra colar no fórum/WhatsApp)" style={{ fontSize: 12, padding: "3px 10px" }}>
          {copied ? "✅ Copiado!" : "📋 Copiar"}
        </button>
      </div>
      <div className="cost">
        {intel.name && <>Planeta: <b>{intel.name}</b> · </>}Comandante: <b>{intel.commander}</b> · Raça: <b>{intel.race}</b>
        {intel.online != null && ` · ${intel.online ? "online" : "offline"}`}
        {intel.tick != null && <span className="roid-count"> · enviado no tick <b>#{intel.tick}</b></span>}
      </div>
      {intel.score != null && <div className="roid-count">Pontuação: {fmt(intel.score)}</div>}
      {intel.resources && (
        <div className="roid-count">Recursos: {fmt(intel.resources.metalium)} Metalium · {fmt(intel.resources.carbonum)} Carbonum · {fmt(intel.resources.plutonium)} Plutonium</div>
      )}
      {intel.roids && (
        <div className="roid-count">Roids: {fmt(intel.roids.metalium)} M · {fmt(intel.roids.carbonum)} C · {fmt(intel.roids.plutonium)} P</div>
      )}
      {intel.totalShips != null && (
        <div className="roid-count">Total de naves: {fmt(intel.totalShips)} (use agente M p/ detalhar)</div>
      )}
      {intel.ships && (
        <table>
          <thead><tr><th>Nave</th><th>Qtd</th></tr></thead>
          <tbody>
            {intel.ships.map((x: any) => <tr key={x.name}><td>{x.name}</td><td>{fmt(x.count)}</td></tr>)}
            <tr><td className="roid-count"><b>Total de naves</b></td><td className="roid-count"><b>{fmt(intel.ships.reduce((s: number, x: any) => s + (x.count ?? 0), 0))}</b></td></tr>
          </tbody>
        </table>
      )}
      {intel.news && (
        <div>
          <div className="cost">Notícias do alvo:</div>
          {intel.news.length === 0
            ? <div className="roid-count">sem notícias</div>
            : intel.news.map((n: string, i: number) => <div key={i} className="roid-count">{linkifyCoords(n)}</div>)}
        </div>
      )}
      {(intel.base || intel.fleets) && (() => {
        // Grade igual ao menu Frotas do alvo: naves nas linhas, Base + cada frota nas colunas.
        const cols: { key: string; label: string; units: Record<string, number>; info: any }[] = [
          { key: "base", label: "Base", units: intel.base ?? {}, info: null },
          ...((intel.fleets ?? []) as any[]).map((f, i) => ({ key: `f${i}`, label: f.name ?? `Frota ${i + 1}`, units: f.units ?? {}, info: f })),
        ];
        const ships = Array.from(new Set(cols.flatMap((c) => Object.keys(c.units)))).filter((n) => cols.some((c) => (c.units[n] ?? 0) > 0));
        if (ships.length === 0) return <div className="roid-count" style={{ marginTop: 6 }}>Nenhuma nave detectada no alvo.</div>;
        return (
          <div style={{ overflowX: "auto", marginTop: 6 }}>
            <table className="fleet-grid">
              <thead><tr><th>Nave</th>{cols.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {ships.map((n) => (
                  <tr key={n}><td className="fg-name"><b>{n}</b></td>{cols.map((c) => <td key={c.key}>{(c.units[n] ?? 0) > 0 ? fmt(c.units[n]) : "·"}</td>)}</tr>
                ))}
                <tr><td className="roid-count">Estado</td>{cols.map((c) => <td key={c.key} className="roid-count">{c.info ? c.info.status : "na base"}</td>)}</tr>
                <tr><td className="roid-count">Destino</td>{cols.map((c) => <td key={c.key} className="roid-count">{c.info && c.info.target && c.info.target !== "—" ? <><CoordLink c={c.info.target} /> ({c.info.ticksRemaining}t)</> : "—"}</td>)}</tr>
              </tbody>
            </table>
          </div>
        );
      })()}
    </>
  );
}
