import { MathUtils, Vector3 } from "three";

export const departure = .19;
export const arrival = .81;
export const orbitRadius = 2.65;
export const angularRate = 5.1;

// A curva começa tangente ao voo e ganha velocidade até completar meia volta.
export function orbitAngle(t:number) {
  const elapsed=Math.max(0,t-arrival);
  return elapsed*angularRate+(Math.PI-angularRate*(1-arrival))*(elapsed/(1-arrival))**2;
}

export function transitPower(t:number) {
  return MathUtils.smoothstep(t,.1,.38)*(1-MathUtils.smoothstep(t,.59,.84));
}

export function flightPlan(from:string, to:string) {
  const [sector,parallel] = from.split(":");
  const [end,ring] = to.split(":");
  const local = sector===end && parallel===ring;
  const adjacent = sector===end || parallel===ring;
  const span = local ? 5.4 : adjacent ? 10 : 17;
  const duration = local ? 16 : adjacent ? 21 : 26;
  const phases = [
    {at:0,label:"Decolagem",detail:from},
    {at:departure,label:"Aceleração",detail:"Sistema "+sector+":"+parallel},
    {at:.4,label:local?"Voo local":adjacent?"Travessia":"Salto",detail:local?"Entre planetas":sector===end?"Paralelo "+parallel+" → "+ring:"Setor "+sector+" → "+end},
    {at:.68,label:"Aproximação",detail:"Sistema "+end+":"+ring},
    {at:arrival,label:"Órbita",detail:to}
  ];
  return {local, span, duration, phases};
}

// Tangente e velocidade contínuas na transição entre a órbita e o voo livre.
// Cada escolta percorre sua própria pista, mantendo distância do planeta na curva.
export function flightPoint(t:number, span:number, out:Vector3, lane=0, rise=0) {
  // Sobe da órbita baixa até a tangente de saída, sem salto na aceleração.
  const climb=Math.min(.65,Math.max(0,orbitRadius+lane-2));
  const radius=orbitRadius+lane-climb*(1-MathUtils.smoothstep(t,0,departure));
  const height=.45+rise;
  if(t<departure || t>=arrival) {
    const start=t<departure;
    const angle=start?(t-departure)*angularRate:orbitAngle(t);
    return out.set((start?-span:span)+radius*Math.sin(angle),height,radius*Math.cos(angle));
  }
  const u=(t-departure)/(arrival-departure);
  const slope=angularRate*radius*(arrival-departure)/(2*span);
  const p=slope*u+(1-slope)*MathUtils.smoothstep(u,0,1);
  const arch=Math.sin(Math.PI*u)**2;
  return out.set(span*(2*p-1),height+.85*arch,radius+.8*arch);
}
