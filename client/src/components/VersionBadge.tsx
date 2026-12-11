import { useState } from "react";
import { CHANGELOG, CURRENT_VERSION } from "../changelog";

const SEEN_KEY = "gw_seen_version";

function fmtDate(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

// Badge fixo no canto com a versão atual + indicador "novo" quando o jogador ainda não
// viu a última versão (guarda a última vista no navegador). Clica → abre o histórico.
export function VersionBadge() {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string>(() => {
    try { return localStorage.getItem(SEEN_KEY) ?? ""; } catch { return ""; }
  });
  const isNew = seen !== CURRENT_VERSION;

  function openLog() {
    setOpen(true);
    try { localStorage.setItem(SEEN_KEY, CURRENT_VERSION); } catch {}
    setSeen(CURRENT_VERSION);
  }

  return (
    <>
      <button className="version-badge" onClick={openLog} title="Ver o que mudou">
        v{CURRENT_VERSION}
        {isNew && <span className="version-new" aria-label="novidades">novo</span>}
      </button>

      {open && (
        <div className="version-overlay" onClick={() => setOpen(false)}>
          <div className="version-modal" onClick={(e) => e.stopPropagation()}>
            <div className="version-modal-head">
              <h2>📜 Novidades do Galactic War</h2>
              <button className="version-close" onClick={() => setOpen(false)} aria-label="Fechar">✕</button>
            </div>
            <div className="version-list">
              {CHANGELOG.map((e) => (
                <div className="version-entry" key={e.version}>
                  <div className="version-entry-head">
                    <span className="version-tag">v{e.version}</span>
                    {e.title && <span className="version-title">{e.title}</span>}
                    <span className="version-date">{fmtDate(e.date)}</span>
                  </div>
                  <ul className="version-changes">
                    {e.changes.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
