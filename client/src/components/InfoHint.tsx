import { useEffect, useRef, useState, type ReactNode } from "react";

// Botãozinho "?" que abre um balão explicativo ao clicar. Fecha ao clicar fora
// ou apertar Esc. Reutilizável em qualquer lugar (ex: cabeçalho da Moral).
export function InfoHint({ title, children }: { title?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <span className="info-hint" ref={wrapRef}>
      <button
        type="button"
        className="info-hint-btn"
        aria-label={title ?? "Ajuda"}
        aria-expanded={open}
        title={title ?? "O que é isto?"}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
      >?</button>
      {open && (
        <span className="info-hint-pop" role="dialog">
          {title && <b className="info-hint-title">{title}</b>}
          <span className="info-hint-body">{children}</span>
        </span>
      )}
    </span>
  );
}
