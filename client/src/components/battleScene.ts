import type { api } from "../api";
import { hullScale } from "./flightFormation";

type Report=Awaited<ReturnType<typeof api.combat>>["detail"];
export type BattleEvent=NonNullable<Report["log"]>[number];
export const duration=3.6;
export const effects={
  destroy:{name:"Destruição",color:"#ff8b43"},
  pem:{name:"Paralisia por PEM",color:"#b693ff"},
  assim:{name:"Assimilação",color:"#47ffcd"},
};
export const clamp=(x:number)=>Math.max(0,Math.min(1,x));
export function combatPair(event:BattleEvent,attacker:Report["attacker"],defender:Report["defender"]){
  const attack=event.side==="a";
  const left=attack?event.ship:event.target,right=attack?event.target:event.ship;
  const zoom=Math.min(1.7,1/Math.max(hullScale(left),hullScale(right)));
  const side=(name:string,count:number)=>({name,count,scale:hullScale(name)*zoom});
  return {
    left:side(left,attack?event.count:attacker.find(row=>row.name===left)?.before??1),
    right:side(right,attack?defender.find(row=>row.name===right)?.before??1:event.count)
  };
}

export type Pair=ReturnType<typeof combatPair>;
export function battleFrame(event:BattleEvent,time:number){
  const u=(time%duration)/duration;
  const attack=event.side==="a";
  const impact=clamp((u-.46)/.49);
  const hit=event.amount>0;
  const recoil=hit?Math.sin(Math.PI*impact)*Math.exp(-impact*3):0;
  const advance=Math.sin(Math.PI*u);
  function wing(sign:number){
    const source=attack===(sign===1);
    const angle=u*3.4+sign*.8;
    return {
      x:sign*(-1.93+(source ? .69 : .33)*advance-(source?0:recoil*.62)),
      y:sign*(.27+.26*Math.sin(angle))+(source?0:recoil*.24),
      z:sign*(.78*Math.cos(angle)),
      bank:sign*.32*Math.sin(angle)+(source?0:recoil*1.2)
    };
  }
  const left=wing(1),right=wing(-1);
  const from=attack?left:right,target=attack?right:left;
  const color=effects[event.action].color;
  const beam=event.action==="destroy"?(attack?"#ff7549":"#69edff"):color;
  const bolts=Array.from({length:Math.min(3,Math.max(1,event.shots))},(_,i)=>{
    const t=(u-.16-i*.042)/.30;
    return {t,visible:t>0 && t<(hit?1:1.5),offset:(i-1)*.12*(1-t)};
  });
  return {left,right,from,target,bolts,impact,hit,advance,color,beam,u};
}
