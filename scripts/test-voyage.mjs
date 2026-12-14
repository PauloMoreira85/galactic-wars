// node --import tsx scripts/test-voyage.mjs
import assert from "node:assert/strict";
import {Vector3} from "three";
import {flightPoint,flightPlan,departure,arrival} from "../client/src/components/flightPath.ts";
import {flightFormation} from "../client/src/components/flightFormation.ts";

const routes=["3:1:2","3:2:1","4:1:1"].map(to=>flightPlan("3:1:1",to));
assert.deepEqual(routes.map(p=>p.duration),[16,21,26]);
for(const {span,phases} of routes) {
  assert.equal(phases.length,5);
  for(const lane of [-.98,0,.98]) {
    const pos=t=>flightPoint(t,span,new Vector3(),lane);
    for(const t of [departure,arrival]){
      const dt=.000001;
      const left=pos(t).sub(pos(t-dt)).divideScalar(dt);
      const right=pos(t+dt).sub(pos(t)).divideScalar(dt);
      assert.ok(left.distanceTo(right)<.002);
    }
    for(let i=0;i<=1000;i++){
      const p=pos(i/1000);
      for(const planet of [-span,span]) assert.ok(p.distanceTo(new Vector3(planet,0,0))>1.6);
    }
  }
}
assert.deepEqual(flightFormation({count:0}),[]);
const formation=flightFormation({count:42,units:{"Amon-Rá":1,Artemis:41,Thor:0}});
assert.equal(formation.length,5);
assert.equal(formation[0].name,"Amon-Rá");
assert.ok(formation.slice(1).every(s=>s.name==="Artemis" && s.scale<formation[0].scale));
console.log("OK: rotas, tangentes orbitais, distância dos planetas e composição da frota");
