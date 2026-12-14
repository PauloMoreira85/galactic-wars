import { progress } from "./liveRoutes";
import { Flagship } from "./FlightHull";
import { flightFormation } from "./flightFormation";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line } from "@react-three/drei";
import * as THREE from "three";
import type { api } from "../api";
import { corridor } from "./universeGeometry";
import { Route3D } from "./Route3D";

type Fleet = Awaited<ReturnType<typeof api.fleets>>["fleets"][number];
export type Mission = Pick<Fleet,"id"|"name"|"status"|"origin"|"target"|"mission"|"units"|"totalShips"|"ticksRemaining"|"travelTicks">;
export const systemOf = (coord:string) => coord.slice(0,coord.lastIndexOf(":"));

function describe(f:Mission) {
  const back = f.status === "returning";
  const combat = f.status === "engaged";
  const stationed = f.status === "garrison";
  const waiting = f.status === "scheduled";
  const attack = f.mission === "attack";
  const label = back ? "Retorno" : combat ? "Em combate" : stationed ? "Em defesa" :
    waiting ? "Partida" : attack ? "Ataque" : "Defesa";
  return {
    label, back, attack, waiting, arrived:combat || stationed,
    color: back ? "#40dfff" : waiting ? "#ffce78" : attack ? "#ff816e" : "#54ebbe",
    from:back ? f.target : f.origin, to:back ? f.origin : f.target,
  };
}

function Arc({ start,end,f,index,active,sector,sectors,parallels }: {
  start:THREE.Vector3; end:THREE.Vector3; f:Mission; index:number; active:boolean; sector:boolean; sectors:number; parallels:number;
}) {
  const {color,waiting,arrived,from,to}=describe(f);
  const flight=useRef(progress(f));
  const drive=useRef(.65);
  const leader=useMemo(()=>flightFormation({from,to,label:"",attack:f.mission==="attack",units:f.units,count:1})[0]?.name,[from,to,f.units,f.mission]);
  const head=useRef<THREE.Group>(null);
  const curve=useMemo(()=>{
    if (!sector && !arrived) {
      const lane=corridor(systemOf(from),systemOf(to),sectors,parallels);
      return new THREE.CatmullRomCurve3(lane.map(p=>p.setZ(p.z+.12)));
    }
    const mid=start.clone().lerp(end,.5);
    const diff=end.clone().sub(start);
    const bend=.2+.07*(index%3);
    mid.add(new THREE.Vector3(-diff.y*bend,diff.x*bend,1+diff.length()*.1));
    return new THREE.QuadraticBezierCurve3(start,mid,end);
  },[start,end,index,sector,arrived,from,to,sectors,parallels]);
  const points=useMemo(()=>curve.getPoints(56),[curve]);
  const target=useMemo(()=>new THREE.Vector3(),[]);
  useFrame(({clock},delta)=>{
    if(!head.current) return;
    const group=head.current;
    const t=clock.elapsedTime;
    if (arrived) {
      group.position.copy(end);
      group.scale.setScalar((1.1+.14*Math.sin(3*t)));
      return;
    }
    const u=flight.current=THREE.MathUtils.damp(flight.current,progress(f),2,delta);
    curve.getPointAt(u,group.position);
    group.lookAt(curve.getTangentAt(u,target).add(group.position));
    group.scale.setScalar(active?1.65:1.15);
  });
  return <>
    {active && !arrived && <>
      <Line points={points} color="#031223" lineWidth={6} transparent opacity={.9}
        renderOrder={7} depthTest={false} depthWrite={false}/>
      {[start,end].map((point,i)=><mesh key={i} position={point} renderOrder={9}>
        <ringGeometry args={i ? [.55,.66,48] : [.42,.48,48]}/>
        <meshBasicMaterial color={color} transparent depthTest={false} depthWrite={false} toneMapped={false}/>
      </mesh>)}
    </>}
    {!arrived && <Line points={points} color={color} dashed={waiting} dashSize={.26} gapSize={.17}
      renderOrder={active?8:0} depthTest={!active} toneMapped={false}
      lineWidth={active ? 3 : 1.6} transparent opacity={active ? .98 : .62} depthWrite={false} />}
    {!waiting && <group ref={head}>
      {arrived ? <mesh><torusGeometry args={[sector ? 2 : .68,.055,6,64]} />
        <meshBasicMaterial color={color} toneMapped={false} /></mesh> :
        <Flagship name={leader} color={color} drive={drive}/>}
    </group>}
  </>;
}

export function MissionPaths({ missions, positions, list, selected,sector=false }: {
  missions:Mission[]; positions:THREE.Vector3[]; list:{coord:string; setor:number; paralelo:number}[]; selected:string; sector?:boolean;
}) {
  const sectors=Math.max(5,...list.map(g=>g.setor));
  const parallels=Math.max(6,...list.map(g=>g.paralelo));
  const nodes=useMemo(()=>new Map(list.map((g,i)=>[g.coord,positions[i]])),[list,positions]);
  return <>{missions.map((f,index)=>{
    const {from,to,arrived}=describe(f);
    const end=nodes.get(systemOf(to));
    const start=arrived ? end : nodes.get(systemOf(from));
    if(!start || !end || (start===end && !arrived)) return null;
    return <Arc sectors={sectors} parallels={parallels} sector={sector} key={f.id+f.status} start={start} end={end} f={f} index={index} active={selected===f.id}/>;
  })}</>;
}

export function MissionPanel({ missions, selected, choose, go }: {
  missions:Mission[]; selected:string; choose:(id:string)=>void; go:(coord:string)=>void;
}) {
  const f=missions.find(m=>m.id===selected) ?? missions[0];
  if(!f) return null;
  const {label,from,to,color,back,attack}=describe(f);
  return <details className="mission-panel" open={window.innerWidth>720}>
    <summary className="orbit-kicker" style={{cursor:"pointer"}}>Minhas frotas · {missions.length}</summary>
    <select aria-label="Acompanhar frota" value={f.id} onChange={e=>choose(e.target.value)}>
      {missions.map(m=><option key={m.id} value={m.id}>{m.name} · {describe(m).label}</option>)}
    </select>
    <div style={{color}}>{label}{f.status!=="garrison" && ` · ${f.ticksRemaining} ${f.ticksRemaining===1?"tick":"ticks"}`}</div>
    <div className="mission-ends">
      <button onClick={()=>go(from)} title="Ver origem">{from}</button> →
      <button onClick={()=>go(to)} title="Ver destino">{to}</button>
    </div>
    <div className="mission-ends">
      <span>{f.totalShips.toLocaleString("pt-BR")} {f.totalShips===1?"nave":"naves"}</span>
      <Route3D key={f.id+f.status} from={f.origin} to={f.target} label={f.name} attack={attack}
        returning={back} liveProgress={progress(f)} count={f.totalShips} units={f.units}/>
    </div>
    <small>Posição estimada por tick</small>
  </details>;
}
