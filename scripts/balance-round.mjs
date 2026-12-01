// Rebalanceia com o CALIFA ("212") fixado no LADO DO FELIPE (B), por pedido do Felipe.
// Califa atualizado pra 2.750.958 pts. Mantém os agrupamentos pedidos e equilibra o resto.
const P = {
  Felipe:[5173739,190], BGNWEB:[3906422,213], Soraggi:[2469238,150], Kxsto:[2456774,172],
  Califa:[2750958,32], Turs:[2312410,150], Jah:[2063636,141], MuOST:[1930376,140],
  Ramb2016:[1453205,125], lordberwanger:[1034795,73], Codigo:[828267,155], Hunter:[425450,50],
  DarkSol:[373792,537], lythorf:[359050,665], Reda:[357978,602], Morgan:[336423,139],
  hokage:[321400,126], Kiloph:[254074,79], BlackPhillip:[217883,506], Endless:[202243,61],
  Zima:[193917,99], Enders:[185133,60], Lion:[133861,50], RafaPorto:[42358,38],
  Starlord:[38403,33], JJIM:[24252,39],
};
const names = Object.keys(P);
const pts=(n)=>P[n][0], roid=(n)=>P[n][1];
const sum=(a,f)=>a.reduce((s,n)=>s+f(n),0);

// Blocos que devem ficar no MESMO LADO.
const blocosLado = [
  ["BGNWEB","Felipe","Califa"],              // Califa agora JUNTO do Felipe (Lado B)
  ["Jah","lythorf","JJIM","MuOST","Reda"],   // lado do Jah (A)
  ["hokage","Kxsto","Soraggi","Hunter"],
  ["Endless","Zima","Enders","RafaPorto"],   // + mesma galáxia (tratado depois)
];
const presos = new Set(blocosLado.flat());
const livres = names.filter(n=>!presos.has(n));

const FIX_A = blocosLado[1]; // Jah, lythorf, JJIM, MuOST, Reda
const FIX_B = blocosLado[0]; // BGNWEB, Felipe, Califa
const blocosMoveis = [blocosLado[2], blocosLado[3]];

// 1) Divide em 2 lados equilibrados, com FIX_A/FIX_B fixos.
let bestSplit=null;
for(let bm=0; bm<(1<<blocosMoveis.length); bm++){
  for(let lm=0; lm<(1<<livres.length); lm++){
    const A=[...FIX_A],B=[...FIX_B];
    for(let i=0;i<blocosMoveis.length;i++)(bm&(1<<i)?A:B).push(...blocosMoveis[i]);
    for(let i=0;i<livres.length;i++)(lm&(1<<i)?A:B).push(livres[i]);
    if(Math.abs(A.length-B.length)>1) continue;
    const dP=Math.abs(sum(A,pts)-sum(B,pts)), dR=Math.abs(sum(A,roid)-sum(B,roid));
    const sc=dP+dR*2000;
    if(!bestSplit||sc<bestSplit.sc) bestSplit={A:[...A],B:[...B],dP,dR,sc};
  }
}

const gJunto = new Set(["Endless","Zima","Enders","RafaPorto"]);
function splitGalaxias(lado){
  const juntos = lado.filter(n=>gJunto.has(n));
  const resto = lado.filter(n=>!gJunto.has(n));
  const temJunto = juntos.length>0;
  let best=null;
  for(let m=0;m<(1<<resto.length);m++){
    const g1=[...(temJunto?juntos:[])], g2=[];
    for(let i=0;i<resto.length;i++)(m&(1<<i)?g1:g2).push(resto[i]);
    if(g1.length>7||g2.length>7||g1.length===0||g2.length===0) continue;
    if(Math.abs(g1.length-g2.length)>1) continue;
    const dP=Math.abs(sum(g1,pts)-sum(g2,pts)), dR=Math.abs(sum(g1,roid)-sum(g2,roid));
    const sc=dP+dR*2000;
    if(!best||sc<best.sc) best={g1:[...g1],g2:[...g2],dP,dR,sc};
  }
  return best;
}

const show=(t,arr)=>{
  arr.sort((a,b)=>pts(b)-pts(a));
  console.log(`  ${t} (${arr.length}) · ${sum(arr,pts).toLocaleString()} pts · ${sum(arr,roid)} roids`);
  console.log(`     ${arr.join(", ")}`);
};
console.log(`LADO A: ${sum(bestSplit.A,pts).toLocaleString()} pts / ${sum(bestSplit.A,roid)} roids`);
const gA=splitGalaxias(bestSplit.A); show("Galáxia A1",gA.g1); show("Galáxia A2",gA.g2);
console.log(`     dif entre galáxias A: ${gA.dP.toLocaleString()} pts / ${gA.dR} roids`);
console.log(`\nLADO B: ${sum(bestSplit.B,pts).toLocaleString()} pts / ${sum(bestSplit.B,roid)} roids`);
const gB=splitGalaxias(bestSplit.B); show("Galáxia B1",gB.g1); show("Galáxia B2",gB.g2);
console.log(`     dif entre galáxias B: ${gB.dP.toLocaleString()} pts / ${gB.dR} roids`);
console.log(`\nDif entre LADOS: ${bestSplit.dP.toLocaleString()} pts / ${bestSplit.dR} roids`);
