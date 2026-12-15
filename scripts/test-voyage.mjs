// node --import tsx scripts/test-voyage.mjs
import assert from "node:assert/strict";
import {Vector3,Object3D,MathUtils} from "three";
import {flightPoint,flightPlan,departure,arrival} from "../client/src/components/flightPath.ts";
import {flightFormation,wingPose} from "../client/src/components/flightFormation.ts";

const routes=["3:1:2","3:2:1","4:1:1","4:2:1"].map(to=>flightPlan("3:1:1",to));
assert.deepEqual(routes.map(p=>p.duration),[16,21,21,26]);
assert.deepEqual(routes.map(p=>p.phases[2].label),["Voo local","Travessia","Travessia","Salto"]);
for(const {span,phases} of routes) {
  assert.equal(phases.length,5);
  for(const lane of [-.98,0,.98]) {
    const pos=t=>flightPoint(t,span,new Vector3(),lane);
    assert.ok(Math.abs(pos(1).x-span)<1e-6);
    assert.ok(Math.abs(pos(1).z+pos(arrival).z)<1e-6);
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
assert.deepEqual(flightFormation({count:4,units:{Thor:0}}),[]);
const mixed=flightFormation({count:1002,units:{"Amon-Rá":1,Osíris:1000,Geb:1}});
assert.equal(new Set(mixed.slice(0,3).map(s=>s.name)).size,3);
assert.equal(mixed.filter(s=>s.name==="Geb").length,1);
assert.ok(wingPose(1,.06).thrust>wingPose(4,.06).thrust);
assert.ok(Math.abs(wingPose(1,0).lateral)<Math.abs(wingPose(1,.3).lateral));
assert.ok(wingPose(4,.5).lateral>wingPose(4,1).lateral);
for(const {span} of routes){
  const group=new Object3D();
  for(let step=0;step<=1000;step++){
    const p=step/1000;
    const boost=MathUtils.smoothstep(p,.1,.38)*(1-MathUtils.smoothstep(p,.59,.84));
    flightPoint(p,span,group.position);
    group.lookAt(flightPoint(p+.0001,span,new Vector3()));
    group.rotateZ(-.18*(1-boost)+.09*Math.sin(2*Math.PI*p));
    for(let i=0;i<5;i++){
      const pose=wingPose(i,p);
      const v=group.localToWorld(new Vector3(pose.lateral,pose.lift,-pose.trail));
      for(const x of [-span,span])assert.ok(v.distanceTo(new Vector3(x,0,0))>1.76,JSON.stringify({span,p,i,v}));
    }
  }
}
const formation=flightFormation({count:42,units:{"Amon-Rá":1,Artemis:41,Thor:0}});
assert.equal(formation.length,5);
assert.equal(formation[0].name,"Amon-Rá");
assert.ok(formation.slice(1).every(s=>s.name==="Artemis" && s.scale<formation[0].scale));
console.log("OK: rotas, tangentes orbitais, distância dos planetas e composição da frota");
