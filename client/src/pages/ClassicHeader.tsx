import type { ReactNode } from "react";
import type { PlanetView } from "../api";
import { CoordLink } from "../components/CoordLink";
import { MemberCrest } from "../components/MemberCrest";

type Destination = "planeta" | "mensagens" | "forumgalaxia" | "noticias" | "trafego" | "recursos";
type Props = {
  view: PlanetView;
  go: (page: Destination) => void;
  section: string;
  countdown: string | null;
  roundStatus: { label: string; time: string } | null;
  alerts: { underAttack: boolean; incomingDefense: boolean; galaxyUnderAttack: boolean };
  messages: number;
  news: number;
  bell: ReactNode;
  score: ReactNode;
};

const fmt = (n: number) => n.toLocaleString("pt-BR");
const ores = [["metalium", "Metalium"], ["carbonum", "Carbonum"], ["plutonium", "Plutonium"]] as const;

function Atom() {
  return <svg aria-hidden="true" viewBox="0 0 36 25" fill="none" stroke="currentColor">
    <ellipse cx="18" cy="13" rx="16" ry="5" transform="rotate(29 18 13)"/>
    <ellipse cx="18" cy="13" rx="16" ry="5" transform="rotate(-29 18 13)"/>
    <circle cx="18" cy="13" r="3.2" fill="currentColor"/><circle cx="30" cy="5" r="1.6" fill="#fff"/>
  </svg>;
}

// Faixa superior do R16. Só o radar e as contagens mudam o estado das luzes.
export function ClassicHeader({view, go, section, countdown, roundStatus, alerts, messages, news, bell, score}: Props) {
  const { planet: p, game, galaxyFund: g } = view;
  const role = g.iAmCG ? "cg" : g.iAmMD ? "md" : g.iAmME ? "me" : g.iAmMG ? "mg" : undefined;
  const roles = {cg:"Comandante Geral", md:"Ministro da Diplomacia", me:"Ministro da Economia", mg:"Ministro da Guerra"};
  const shortcuts: [Destination, string, ReactNode, string?, number?][] = [
    ["mensagens","Mensagem",<path d="M3 5h18v14H3z M3 6l9 8 9-8"/>, messages ? "gold" : "", messages],
    ["forumgalaxia","Fórum",<path d="M5 3h14v18H5z M8 7h8M8 11h8M8 15h5"/>],
    ["noticias","Notícias",<path d="M3 7h8l8-4v17l-8-5H3z M6 15l2 6h3l-2-6 M11 7v8"/>,news ? "gold" : "",news],
    ["trafego","Radar",<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12L19 4M4 12h16M12 3v18"/></>,alerts.galaxyUnderAttack ? "red" : "radar"],
    ["trafego","Ataque",<path strokeWidth="3" d="M6 5l12 14M18 5L6 19"/>,alerts.underAttack ? "red" : ""],
    ["trafego","Defesa",<path strokeWidth="3" d="M4 12l5 6L20 6"/>,alerts.incomingDefense ? "green" : ""],
  ];
  return <header className="gw16-head" aria-label="Comando do planeta">
    <button className="gw16-emblem" onClick={()=>go("planeta")} title="Página principal" aria-label="Página principal">
      <img alt="" src={view.race.key ? "/art/races/"+view.race.key+".png" : "/art/logo/brasao.jpg"}/>
    </button>
    <div className="gw16-status">
      <div className="gw16-facts">
        <div>
          <div>Comandante: {view.commander}<MemberCrest rounds={view.memberRounds}/></div>
          <div>Planeta: {p.name}</div>
          <div>Cargo: <span data-office={role}>{role ? roles[role] : p.cargo || "Comandante"}</span></div>
          <div>Status: {p.onVacation ? "Em férias" : "Ativo"}</div>
          <div>Proteção: {p.protection?.active ? p.protection.ticksLeft+" ticks" : "Inativa"}</div>
        </div>
        <div>
          <div>Coordenadas: <CoordLink c={p.coords}/></div>
          <div>Raça: {view.race.name}</div>
          <div>Roids: {fmt(p.roids.total)}</div>
          <div title={"Produção a "+p.moralePct+"%"}>Moral: {p.morale}</div>
          <div>Frotas: {p.fleetSlots} / 5</div>
        </div>
        <div>
          <div>Tick: {fmt(game.tickNumber)}T {countdown}</div>
          <div>Usuários: {view.onlineCount}</div>
          <div>Ranking: {p.rank ? p.rank+"º" : "—"}</div>
          <div>Pontuação: {score}</div>
          <div>{roundStatus ? roundStatus.label+": "+roundStatus.time : "Duração: "+fmt(game.roundTicks)+" ticks"}</div>
        </div>
      </div>
      <div className="gw16-minerals">{ores.map(([key,label])=>
        <button key={key} data-ore={key} onClick={()=>go("recursos")} title={label+" +"+fmt(p.productionPerTick[key])+" por tick"}>
          <Atom/><span>{label}: <b>{fmt(p.resources[key])}</b></span>
        </button>)}</div>
    </div>
    <nav className="gw16-actions" aria-label="Comandos rápidos">
      {shortcuts.map(([key,label,glyph,light,count])=>
        <button key={label} data-light={light} onClick={()=>go(key)} aria-current={section===key && key!=="trafego"?"page":undefined}
          title={label==="Radar" ? (alerts.galaxyUnderAttack?"Ataque no sistema":"Radar do sistema") : label}>
          <i><svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none">{glyph}</svg></i>
          <span>{label}{!!count && " ("+count+")"}</span>
        </button>)}
      <span className="gw16-alerts">{bell}<span>Avisos</span></span>
    </nav>
  </header>;
}
