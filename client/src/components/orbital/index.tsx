// ============================================================
// Orbital Command — kit de UI da modernização gráfica (UI 02).
// Componentes React reutilizáveis que consomem o tema isolado
// `.gw-orbital-ui` (client/src/theme-orbital.css) + assets em
// /art/ui/orbital/. Tudo cosmético; NÃO altera dados/regras.
//
// Uso: envolva uma tela com <OrbitalScope> (aplica o escopo do tema)
// e monte com <Panel>, <OrbitalButton>, <Icon>, <PageHead> etc.
// Fora de <OrbitalScope> nada do tema vaza — o app antigo segue igual.
// ============================================================
import type { ReactNode, ButtonHTMLAttributes } from "react";

const ICON_DIR = "/art/ui/orbital/icons";

/** Nomes dos ícones originais do pacote (assets/icons/*.svg). */
export type IconName =
  | "admin" | "arrow" | "calculator" | "check" | "close" | "combat" | "dashboard"
  | "fleet" | "forum" | "galaxy" | "government" | "intel" | "lock" | "mark"
  | "message" | "minus" | "mission" | "museum" | "news" | "planet" | "plus"
  | "poll" | "premium" | "rank" | "sabotage" | "search" | "settings" | "shield" | "traffic";

/** Ícone por máscara CSS (herda currentColor). */
export function Icon({ name, size = 20, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <i
      className={`icon ${className}`}
      aria-hidden="true"
      style={{ width: size, height: size, ["--icon" as string]: `url('${ICON_DIR}/${name}.svg')` }}
    />
  );
}

/** Container que ativa o tema orbital isolado. Envolva a raiz da tela. */
export function OrbitalScope({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`gw-orbital-ui ${className}`}>{children}</div>;
}

/** Painel com moldura SVG (border-image). variant "selected"/"danger" troca a moldura. */
export function Panel({
  title, icon, headExtra, children, variant, className = "",
}: {
  title?: ReactNode; icon?: IconName; headExtra?: ReactNode; children: ReactNode;
  variant?: "selected" | "danger"; className?: string;
}) {
  return (
    <section className={`panel ${variant ?? ""} ${className}`}>
      {title && (
        <div className="panelhead">
          <h2>{icon && <Icon name={icon} size={17} />}{title}</h2>
          {headExtra}
        </div>
      )}
      <div className="panelbody">{children}</div>
    </section>
  );
}

/** Cabeçalho de página (eyebrow + título + descrição). */
export function PageHead({ eyebrow, title, desc, serial }: { eyebrow?: string; title: string; desc?: string; serial?: string }) {
  return (
    <div className="pagehead">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {serial && <div className="serial">{serial}</div>}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "danger";
  icon?: IconName;
};
/** Botão do tema (default / primary âmbar / danger). */
export function OrbitalButton({ variant = "default", icon, children, className = "", ...rest }: BtnProps) {
  return (
    <button className={`btn ${variant === "default" ? "" : variant} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </button>
  );
}

/** Tag/etiqueta pequena (cyan/amber/neutra). */
export function Tag({ children, tone }: { children: ReactNode; tone?: "cyan" | "amber" }) {
  return <span className={`tag ${tone ?? ""}`}>{children}</span>;
}

/** Aviso lateral (notice). */
export function Notice({ children }: { children: ReactNode }) {
  return <div className="notice">{children}</div>;
}
