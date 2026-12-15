import { useState } from "react";
import { IS_RUR, type PlanetView } from "../api";
import "./member-crest.css";

const levels = [
  { min: 1, number: "I", name: "Bronze", icon: "bronze" },
  { min: 2, number: "II", name: "Prata", icon: "prata" },
  { min: 3, number: "III", name: "Ouro", icon: "ouro" },
  { min: 5, number: "IV", name: "Platina", icon: "platina" },
  { min: 10, number: "V", name: "Ônix", icon: "onix" },
];

const levelOf = (rounds: number) => levels.filter(l => rounds >= l.min).length - 1;
const image = (icon: string) => "/art/ui/escudos/" + icon + ".svg";
const count = (n: number) => n + (n === 1 ? " round" : " rounds");

export function MemberCrest({ rounds = 0 }: { rounds?: number }) {
  const level = levels[levelOf(rounds)];
  if (!level || IS_RUR) return null;
  const title = "Escudo de " + level.name + " · " + count(rounds) + " como associado";
  return <img className="member-crest" width="24" height="20" src={image(level.icon)} alt={title} title={title}/>;
}

export function CommanderTitle({ view }: { view: PlanetView }) {
  const name = view.commander;
  const title = view.commanderTitle || name;
  if (!name || !title.startsWith(name)) return <>{title}</>;
  return <>{name}<MemberCrest rounds={view.memberRounds}/>{title.slice(name.length)}</>;
}

export function MemberLevels({ rounds = 0 }: { rounds?: number }) {
  const [preview, setPreview] = useState<number | null>(null);
  if (IS_RUR) return null;
  const current = levelOf(rounds);
  const selected = preview ?? Math.max(0, current);
  const level = levels[selected];
  const next = levels[current + 1];
  const viewing = current !== selected;
  const remaining = next ? next.min - rounds : 0;
  return <section className="crest-gallery" aria-label="Escudos de associado">
    <div className="crest-feature" aria-live="polite">
      <img src={image(level.icon)} width="144" height="120" alt=""/>
      <div>
        <small>{viewing ? "Prévia" : "Seu escudo"} · Nível {level.number}</small>
        <h3>Escudo de {level.name}</h3>
        <div>{viewing ? "A partir de " + count(level.min) : count(rounds)} como associado</div>
        {viewing && current >= 0
          ? <button type="button" className="crest-back" onClick={()=>setPreview(null)}>Voltar ao meu escudo</button>
          : <span>{next ? (remaining === 1 ? "Falta " : "Faltam ") + count(remaining) + " para " + next.name : "Nível máximo"}</span>}
      </div>
    </div>
    <div className="crest-tiers" role="group" aria-label="Prévia dos níveis">
      {levels.map((l,i)=><button key={l.icon} type="button" aria-pressed={i===selected}
        aria-current={i===current ? "true" : undefined}
        onClick={()=>setPreview(i===current ? null : i)}>
        <img src={image(l.icon)} width="72" height="60" alt=""/>
        <b>{l.name}</b><span>{count(l.min)}</span>
      </button>)}
    </div>
    <p>Cada round oficial que você jogar como associado conta uma vez, a partir do Beta 2.
      Você mantém o nível se pular um round. Partidas do RUR não contam.
      O brasão é visual e não altera a proteção do planeta.</p>
  </section>;
}
