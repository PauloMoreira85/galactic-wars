// Renderiza um relatório de espionagem (intel) de forma legível — usado tanto na
// tela Inteligência (espionagem ao vivo) quanto em Ferramentas (Visualizar Espionagem).
import { useState } from "react";
import { CoordLink, linkifyCoords } from "./CoordLink";
import { shipLabel } from "../shipClass";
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
  if (intel.morale != null) L.push("Moral: "+intel.morale);
  if (intel.readiness != null) L.push("Prontidão: "+intel.readiness);
  if (intel.totalShips != null) L.push(`Total de naves: ${fmt(intel.totalShips)}`);
  if (intel.ships) {
    for (const x of intel.ships) L.push(`  ${shipLabel(x.name)}: ${fmt(x.count)}`);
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
    L.push(`${f.name ?? `Frota ${i + 1}`}${f.status ? ` [${f.status}]` : ""}${dest}: ${u.map(([n, q]: any) => `${shipLabel(n)} ×${fmt(q)}`).join(" · ")}`);
  }
  if (intel.news?.length) { L.push("Notícias:"); for (const n of intel.news) L.push(`  ${n}`); }
  if (intel.traffic?.length) {
    L.push("Tráfego (chegando):");
    for (const t of intel.traffic) {
      const tipo = t.attack ? "- ataque" : "+ defesa";
      const quando = t.status === "engaged" ? "em combate" : t.status === "garrison" ? "no local" : `${t.ticks}t`;
      const orig = t.originName ? `${t.owner} de ${t.originName} (${t.origin})` : `${t.owner} (${t.origin})`;
      L.push(`  ${tipo}: ${orig} · ${t.fleetName} · ${fmt(t.ships)} nave(s) · ${quando}`);
    }
  }
  return L.join("\n");
}

// Exporta uma frota (base ou frota em movimento) pra Calculadora de Combate, como
// DEFESA. Grava o preset e avisa a Ferramentas (se estiver aberta) pra trocar de aba;
// senão, abre a Ferramentas na calculadora. Para espionagem AD (várias frotas), cada
// coluna tem seu botão — o jogador escolhe qual frota exportar.
function exportToCalc(units: Record<string, number>, race?: string) {
  const clean: Record<string, number> = {};
  for (const [n, q] of Object.entries(units)) { const v = Number(q) || 0; if (v > 0) clean[n] = v; }
  // add:true → soma na defesa (permite juntar vários defensores de relatórios diferentes)
  try { localStorage.setItem("gw_calc_preset", JSON.stringify({ defUnits: clean, race, add: true })); } catch {}
  // Se a Ferramentas está montada, ela troca pra aba calculadora sem recarregar.
  const ev = new CustomEvent("gw-open-calc");
  window.dispatchEvent(ev);
  // Fallback (fora da Ferramentas): abre a Ferramentas já na calculadora.
  setTimeout(() => {
    if (!(window as any).__gwCalcOpened) window.location.href = "/ferramentas?tool=calculadora";
  }, 60);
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
      {intel.morale != null && <div className="roid-count">Moral · {intel.morale}/100</div>}
      {intel.readiness != null && <div className="roid-count">Prontidão · {intel.readiness}/100</div>}
      {intel.totalShips != null && (
        <div className="roid-count">Total de naves: {fmt(intel.totalShips)} (use agente M p/ detalhar)</div>
      )}
      {/* Tráfego do alvo logo no topo (pedido do usuário: facilita decidir ataque/defesa
          sem rolar até o fim do relatório). */}
      {intel.news && (
        <div style={{ marginTop: 8 }}>
          <div className="cost" style={{ marginBottom: 4 }}>
            Tráfego do alvo (frotas chegando): <span style={{ color: "var(--danger)" }}>− ataques</span>, <span style={{ color: "var(--carbonum)" }}>+ defesas</span>
          </div>
          {!intel.traffic || intel.traffic.length === 0
            ? <div className="roid-count">nenhuma frota a caminho do alvo</div>
            : (
              <table className="traffic-table">
                <thead><tr><th>Origem</th><th>Frota</th><th>Naves</th><th>TEC</th></tr></thead>
                <tbody>
                  {intel.traffic.map((t: any, i: number) => (
                    <tr key={i} style={{ color: t.attack ? "var(--danger)" : "var(--carbonum)" }}>
                      <td>
                        <span style={{ fontFamily: "var(--mono)" }}>{t.attack ? "− " : "+ "}</span>
                        {t.originName ? <>{t.owner} <span style={{ opacity: 0.85 }}>de {t.originName}</span> </> : <>{t.owner} </>}
                        (<CoordLink c={t.origin} />)
                      </td>
                      <td>{t.fleetName}</td>
                      <td>{fmt(t.ships)}</td>
                      <td>{t.status === "engaged" ? "em combate" : t.status === "garrison" ? "✓ no local" : `${t.ticks}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      )}
      {intel.ships && (
        <>
          <table>
            <thead><tr><th>Nave</th><th>Qtd</th></tr></thead>
            <tbody>
              {intel.ships.map((x: any) => <tr key={x.name}><td>{shipLabel(x.name)}</td><td>{fmt(x.count)}</td></tr>)}
              <tr><td className="roid-count"><b>Total de naves</b></td><td className="roid-count"><b>{fmt(intel.ships.reduce((s: number, x: any) => s + (x.count ?? 0), 0))}</b></td></tr>
            </tbody>
          </table>
          <div style={{ marginTop: 4 }}>
            <button className="link" title="Exportar a frota total do alvo pra Calculadora de Combate como defesa"
              onClick={() => { const u: Record<string, number> = {}; for (const x of intel.ships) { const v = Number(x.count) || 0; if (v > 0) u[x.name] = (u[x.name] || 0) + v; } exportToCalc(u, intel.race); }}>
              → exportar pra Calculadora de Combate
            </button>
          </div>
        </>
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
                  <tr key={n}><td className="fg-name"><b>{shipLabel(n)}</b></td>{cols.map((c) => <td key={c.key}>{(c.units[n] ?? 0) > 0 ? fmt(c.units[n]) : "·"}</td>)}</tr>
                ))}
                <tr><td className="roid-count">Estado</td>{cols.map((c) => <td key={c.key} className="roid-count">{c.info ? c.info.status : "na base"}</td>)}</tr>
                <tr><td className="roid-count">Destino</td>{cols.map((c) => <td key={c.key} className="roid-count">{c.info && c.info.target && c.info.target !== "—" ? <><CoordLink c={c.info.target} /> ({c.info.ticksRemaining}t)</> : "—"}</td>)}</tr>
                {/* exportar cada frota (coluna) direto pra Calculadora de Combate */}
                <tr><td className="roid-count">Calc.</td>{cols.map((c) => {
                  const tot = Object.values(c.units).reduce((a, b) => a + (Number(b) || 0), 0);
                  return <td key={c.key}>{tot > 0
                    ? <button className="link" title={`Exportar ${c.label} (${fmt(tot)} naves) pra Calculadora de Combate como defesa`} onClick={() => exportToCalc(c.units, intel.race)}>→ calc</button>
                    : "·"}</td>;
                })}</tr>
              </tbody>
            </table>
          </div>
        );
      })()}
    </>
  );
}
