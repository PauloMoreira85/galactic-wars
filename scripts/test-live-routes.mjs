import assert from "node:assert/strict";
import {atPlanet,currentMission,flightSystem,galaxyMissions,progress,systemFlights} from "../client/src/components/liveRoutes.ts";
const fleet={id:"a",origin:"3:1:1",target:"4:2:3",mission:"defense",status:"outbound",
  units:{Artemis:5},totalShips:5,travelTicks:8,ticksRemaining:6};
const home=(f,contacts=[])=>systemFlights("3:1",[f],contacts);
assert.equal(progress(fleet),.25);
assert.equal(home(fleet)[0].exiting,true);
assert.equal(atPlanet(home(fleet)[0],1),"out");
assert.equal(atPlanet(home(fleet)[0],3),null);
assert.equal(atPlanet(home({...fleet,status:"returning"})[0],1),"in");
assert.equal(home(fleet)[0].progress,.25);
assert.equal(systemFlights("4:2",[fleet],[]).length,1);
assert.equal(systemFlights("4:2",[{...fleet,ticksRemaining:2}],[])[0].progress,.75);
assert.equal(home({...fleet,status:"returning",ticksRemaining:2})[0].toSlot,1);
assert.equal(home({...fleet,status:"returning",ticksRemaining:2})[0].progress,.75);
for(const status of ["engaged","garrison"]){
  const f={...fleet,status};
  assert.equal(home(f).length,0);
  assert.equal(systemFlights("4:2",[f],[])[0].stationed,true);
}
assert.equal(home({idle:true,totalShips:12}).length,0);
assert.equal(home({...fleet,status:"scheduled"}).length,0);
const local={...fleet,target:"3:1:4"};
assert.equal(atPlanet(home(local)[0],1),"out");
assert.equal(atPlanet(home(local)[0],4),"in");
assert.equal(atPlanet(home({...local,status:"garrison"})[0],1),null);
assert.equal(atPlanet(home({...local,status:"garrison"})[0],4),"orbit");
const contact={origin:"5:1:2",target:"3:1:4",mission:"attack",status:"outbound",ships:0,ticks:2};
const slot5={...contact,target:"3:1:5",ships:77,own:false,toMe:false};
const chart=galaxyMissions("3:1:1",[fleet],[
  contact,{...slot5,own:true},{...slot5,target:"3:2:5"},{...slot5,status:"scheduled"},
  {...slot5,status:"returning"},slot5,{...slot5,status:"engaged"},
  {...slot5,mission:"transport",status:"garrison",origin:"3:1:3"},
]);
assert.equal(chart.length,4);
assert.equal(new Set(chart.map(f=>f.id)).size,4);
assert.equal(currentMission(chart,"").target,"3:1:5");
assert.equal(currentMission(chart,"a"),fleet);
assert.equal(chart[1].totalShips,77);
assert.deepEqual(chart[1].units,{});
assert.equal(chart[3].mission,"transport");
assert.equal(galaxyMissions("3:2:1",[],[slot5]).length,0);
console.log("OK · Ataque ao slot 5, rotas simultâneas, reforço, visibilidade e seleção.");
const routes=home(local,[contact,{...contact,ships:3,own:true},{...contact,ships:2}]);
assert.equal(routes.length,2);
assert.equal(routes[0].ownUnits,fleet.units);
assert.equal(routes[0].progress,.25);
assert.equal(routes[1].ships,2);
assert.equal(routes[1].ownUnits,undefined);
assert.equal(routes[1].fromSlot,null);
assert.equal(home({...local,status:"returning"})[0].fromSlot,4);
console.log("OK: own departures, arrivals, recalls, defense, radar visibility");
for(const status of ["outbound","returning"]){
  for(let ticksRemaining=8;ticksRemaining>=0;ticksRemaining--){
    const f={...fleet,status,ticksRemaining};
    const route=flightSystem(f);
    const expected=(status==="returning") === (ticksRemaining<=4) ? "3:1":"4:2";
    assert.equal(route,expected);
    assert.equal(systemFlights(route,[f],[]).length,1);
    assert.equal(systemFlights(route=== "3:1"?"4:2":"3:1",[f],[]).length,1);
  }
}
assert.equal(flightSystem({...fleet,status:"garrison"}),"4:2");
assert.equal(flightSystem({...fleet,status:"scheduled"}),"3:1");
const outgoing=systemFlights("3:1",[
 {...fleet,target:"4:1:1",ticksRemaining:5,totalShips:9467},
 {...fleet,id:"b",target:"4:2:2",ticksRemaining:1,totalShips:1186},
 {...fleet,id:"c",target:"2:1:1"}
],[]);
assert.deepEqual(outgoing.map(f=>f.side),[-1,-1,1]);
assert.notEqual(outgoing[0].lane,outgoing[1].lane);
assert.deepEqual(outgoing.map(f=>f.ships),[9467,1186,5]);
