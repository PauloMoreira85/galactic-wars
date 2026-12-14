import assert from "node:assert/strict";
import {progress,systemFlights} from "../client/src/components/liveRoutes.ts";
const fleet={id:"a",origin:"3:1:1",target:"4:2:3",mission:"defense",status:"outbound",
  units:{Artemis:5},totalShips:5,travelTicks:8,ticksRemaining:6};
const home=(f,contacts=[])=>systemFlights("3:1",[f],contacts);
assert.equal(progress(fleet),.25);
assert.equal(home(fleet)[0].exiting,true);
assert.equal(home(fleet)[0].progress,.5);
assert.equal(systemFlights("4:2",[fleet],[]).length,0);
assert.equal(systemFlights("4:2",[{...fleet,ticksRemaining:2}],[])[0].progress,.5);
assert.equal(home({...fleet,status:"returning",ticksRemaining:2})[0].toSlot,1);
assert.equal(home({...fleet,status:"returning",ticksRemaining:2})[0].progress,.5);
for(const status of ["engaged","garrison"]){
  const f={...fleet,status};
  assert.equal(home(f).length,0);
  assert.equal(systemFlights("4:2",[f],[])[0].stationed,true);
}
assert.equal(home({idle:true,totalShips:12}).length,0);
assert.equal(home({...fleet,status:"scheduled"}).length,0);
const local={...fleet,target:"3:1:4"};
const contact={origin:"5:1:2",target:"3:1:4",mission:"attack",status:"outbound",ships:0,ticks:2};
const routes=home(local,[contact,{...contact,ships:3,own:true},{...contact,ships:2}]);
assert.equal(routes.length,2);
assert.equal(routes[0].ownUnits,fleet.units);
assert.equal(routes[0].progress,.25);
assert.equal(routes[1].ships,2);
assert.equal(routes[1].ownUnits,undefined);
assert.equal(routes[1].fromSlot,null);
assert.equal(home({...local,status:"returning"})[0].fromSlot,4);
console.log("OK: own departures, arrivals, recalls, defense, radar visibility");
