import { useState } from "react";
import type { api } from "../api";
import { CoordLink } from "../components/CoordLink";
import { ShipIcon } from "../components/ShipIcon";
import { shipLabel } from "../shipClass";
import "./battle-reports.css";

type Report = Awaited<ReturnType<typeof api.combat>>;
type Rows = Report["detail"]["attacker"];
const fmt = (n:number)=>n.toLocaleString("pt-BR");
const remaining = (r:Rows[number])=>Math.max(0,r.before-r.lost);

function totals(rows:Rows) {
  return rows.reduce((total,r)=>({
    initial:total.initial+r.before, lost:total.lost+r.lost,
    left:total.left+remaining(r), pem:total.pem+(r.pem??0),
  }),{initial:0,lost:0,left:0,pem:0});
}

export function battleResult(report:Report) {
  const d=report.detail;
  const attacking=report.iAmAttacker && !d.allyDefense;
  const attack=totals(d.attacker), defense=totals(d.defender);
  // O relatório é de um tick. Como no simulador, PEM não elimina uma nave
  // e as assimiladas passam a integrar o lado que as capturou.
  const gained=(ships:typeof d.assimByAttacker,enemy:Rows)=>
    ships?.reduce((sum,s)=>sum+s.count,0) ?? enemy.reduce((sum,r)=>sum+(r.assim??0),0);
  const sides=[
    {name:"Ataque",rows:d.attacker,own:attacking,stats:attack,added:gained(d.assimByAttacker,d.defender),points:d.aScoreLost},
    {name:"Defesa",rows:d.defender,own:!attacking,stats:defense,added:gained(d.assimByDefense,d.attacker),points:d.dScoreLost},
  ];
  const [a,b]=sides.map(s=>s.stats.left+s.added);
  const result=(!attack.initial && !defense.initial) ? ["neutral","Sem naves registradas"] :
    !attack.initial ? ["neutral","Sem força atacante"] :
    !defense.initial ? ["neutral","Planeta sem defesa"] :
    !a && !b ? ["neutral","Ambos os lados eliminados"] :
    a && b ? ["neutral","Sem vencedor neste tick"] :
    (!!a===attacking) ? ["win","Vitória neste tick"] : ["loss","Derrota neste tick"];
  const reason=attack.initial && defense.initial && (a>0)!==(b>0)
    ? (a>0 ? "Defesa eliminada" : "Ataque eliminado") : "";
  return {attacking,sides,tone:result[0],title:result[1],reason};
}

export function BattleSummary({report,result=battleResult(report)}:{report:Report;result?:ReturnType<typeof battleResult>}) {
  const d=report.detail;
  const {attacking,sides}=result;
  const personal=d.yourSide && totals(d.yourSide);
  const [side,select]=useState(d.yourSide ? 2 : attacking ? 0 : 1);
  const [onlyLost,filter]=useState(false);
  const [compact,setCompact]=useState(()=>window.matchMedia("(max-width: 960px)").matches);
  const rows=side===2 ? d.yourSide??[] : sides[side].rows;
  const visible=rows.filter(r=>!onlyLost || r.lost>0).sort((a,b)=>b.before-a.before);
  const sum=totals(rows);
  const planet=d.allyDefense?d.defendedName:report.defenderName;
  const coord=d.allyDefense?d.defendedCoords:report.defenderCoords;
  const loot=attacking?d.captured:d.capturedByRes??d.captured;
  const captured=loot && loot.metalium+loot.carbonum+loot.plutonium;
  const totalLoot=d.capturedByRes ? d.capturedByRes.metalium+d.capturedByRes.carbonum+d.capturedByRes.plutonium : d.raid?.capturedTotal;
  return <section className="battle-summary">
    <header className="battle-banner" data-result={result.tone}>
      <div>
        <small>Tick #{report.tick} · {d.allyDefense?"Defesa aliada":attacking?"Ataque":"Defesa"}{result.reason && " · "+result.reason}</small>
        <h2>{result.title}</h2>
        <div>Órbita de {planet || "planeta aliado"} {coord && <CoordLink c={coord}/>}</div>
      </div>
      {loot && captured!==undefined && <div className="battle-loot">
        <small>{attacking?"Sua captura":d.capturedByRes?"Perda do planeta":"Captura registrada"}</small>
        <strong>{fmt(captured)} {captured===1?"asteroide":"asteroides"}</strong>
        {captured>0 && <div><span>Metalium <b>{fmt(loot.metalium)}</b></span><span>Carbonum <b>{fmt(loot.carbonum)}</b></span><span>Plutonium <b>{fmt(loot.plutonium)}</b></span></div>}
        {attacking && totalLoot!==undefined && totalLoot>captured && <small>Total do ataque · {fmt(totalLoot)}</small>}
      </div>}
      {personal && <div className="battle-personal">
        <strong>Suas naves</strong>
        <dl>
          <div><dt>Início</dt><dd>{fmt(personal.initial)}</dd></div>
          <div><dt>Perdidas</dt><dd>{fmt(personal.lost)}</dd></div>
          <div><dt>Sobreviventes</dt><dd>{fmt(personal.left)}</dd></div>
        </dl>
      </div>}
    </header>
    <div className="battle-comparison">
      {sides.map(({name,rows,own,stats:n,added,points},i)=>{
        const lead=[...rows].sort((a,b)=>b.before-a.before)[0];
        return <article key={name}>
          <header>
            <div><small>{name}{own?" · Seu lado":""}</small>
              <strong>{fmt(n.initial)} {n.initial===1?"nave":"naves"}</strong></div>
            {lead && <ShipIcon name={lead.name} size={60}/>}
          </header>
          <div className="battle-bar" aria-hidden="true">
            <i style={{width:(n.initial?100*n.left/n.initial:0)+"%"}}/>
            <i style={{width:(n.initial?100*n.lost/n.initial:0)+"%"}}/>
          </div>
          <dl><div><dt>Perdidas</dt><dd className="loss">{fmt(n.lost)}</dd></div>
            <div><dt>Sobreviventes</dt><dd className="alive">{fmt(n.left)}</dd></div>
            {points!=null && <div><dt>Saldo em pontos</dt><dd>{points<0?"+":""}{fmt(-points || 0)}</dd></div>}</dl>
          {added>0 && <small className="battle-gained">+{fmt(added)} {added===1?"nave assimilada":"naves assimiladas"} · {fmt(n.left+added)} no fim</small>}
          <div className="battle-parties">
            {i===0 ? d.attackers?.length ? d.attackers.map((a,j)=>
              <div key={j}>{a.name} {a.coords && <CoordLink c={a.coords}/>} · {fmt(a.ships)}</div>)
              : d.allyDefense ? "Atacante não informado" : report.attackerName :
              d.defenders?.length ? d.defenders.map((a,j)=>
                <div key={j}>{a.name} {a.coords && <CoordLink c={a.coords}/>} · {fmt(a.ships)}</div>)
                : planet}
          </div>
        </article>;
      })}
    </div>
    <section className="battle-manifest">
      <header>
        <h3>Naves participantes</h3>
        <div className="battle-filters" role="group" aria-label="Visualização das naves">
          <button aria-pressed={compact} onClick={()=>setCompact(true)}>Tabela</button>
          <button aria-pressed={!compact} onClick={()=>setCompact(false)}>Cartões</button>
        </div>
      </header>
      <div className="battle-toolbar">
      <div className="battle-filters" role="group" aria-label="Naves por participante">
        {[...sides.map(s=>s.name),...(d.yourSide?["Suas naves"]:[])].map((name,i)=>
          <button key={name} aria-pressed={side===i} onClick={()=>select(i)}>{name}</button>)}
      </div>
      <div className="battle-filters">
        <button aria-pressed={onlyLost} onClick={()=>filter(!onlyLost)}>Só com perdas</button>
      </div>
      </div>
      {!d.yourSide && <p>Este relatório não separa sua frota das demais naves do seu lado.</p>}
      {compact ? visible.length>0 && <div className="battle-ledger" key={side} tabIndex={0} role="region" aria-label="Resultado por modelo">
        <table aria-label={side===2?"Suas naves":sides[side].name}>
          <thead><tr><th scope="col">Nave</th><th scope="col">Início</th><th scope="col">Perdas</th><th scope="col">PEM</th><th scope="col">Fim</th></tr></thead>
          <tbody>{visible.map(r=><tr key={r.name}>
            <th scope="row"><span><ShipIcon name={r.name} size={20}/>{shipLabel(r.name)}</span></th>
            <td>{fmt(r.before)}</td>
            <td className={r.lost?"loss":undefined}>{fmt(r.lost)}
              {r.assim>0 && <span className="battle-assim"> ({fmt(r.assim)})</span>}
            </td>
            <td>{fmt(r.pem??0)}</td>
            <td className="alive">{fmt(remaining(r))}</td>
          </tr>)}</tbody>
          <tfoot><tr><th scope="row">Total do grupo</th>
            <td>{fmt(sum.initial)}</td><td className="loss">{fmt(sum.lost)}</td>
            <td>{fmt(sum.pem)}</td><td className="alive">{fmt(sum.left)}</td>
          </tr></tfoot>
        </table>
      </div> : <div className="battle-models">
        {visible.map(r=><article key={r.name}>
          <header><ShipIcon name={r.name} size={52}/><div><b>{shipLabel(r.name)}</b><small>{fmt(r.before)} no início</small></div></header>
          <dl>
            <div><dt>Perdidas</dt><dd className="loss">{fmt(r.lost)}</dd></div>
            <div><dt>Sobreviventes</dt><dd className="alive">{fmt(remaining(r))}</dd></div>
            <div><dt>PEM</dt><dd>{fmt(r.pem??0)}</dd></div>
          </dl>
          {!!r.assim && <small>Assimiladas entre as perdas · {fmt(r.assim)}</small>}
        </article>)}
      </div>}
      {!visible.length && <p>{onlyLost?"Nenhuma perda neste grupo.":"Nenhuma nave registrada."}</p>}
      {(!compact || !visible.length) && <p>Total do grupo · {fmt(sum.initial)} no início · {fmt(sum.lost)} perdidas · {fmt(sum.left)} sobreviventes · {fmt(sum.pem)} atingidas por PEM</p>}
      {compact && visible.some(r=>r.assim>0) && <small>As naves entre parênteses foram assimiladas pelo inimigo e já estão nas perdas.</small>}
      {onlyLost && <small>O total inclui todos os modelos do grupo.</small>}
      <small>Sobreviventes incluem naves paralisadas que não foram perdidas. PEM indica quantas foram atingidas, inclusive as perdidas depois.</small>
    </section>
  </section>;
}
