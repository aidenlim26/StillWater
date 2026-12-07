"use strict";
function pointer(type,x,y) {
  el("water").dispatchEvent(new (w().PointerEvent)(type,{pointerId:7,isPrimary:true,pointerType:"mouse",
    clientX:x*w().innerWidth,clientY:y*w().innerHeight,button:0,buttons:type==="pointerup"?0:1,
    bubbles:true,cancelable:true}));
}
function pullAt(x,y,bearing,power,release=true) {
  const full=Math.max(76,Math.min(124,w().innerHeight*.135));
  const length=power===0 ? 0 : 5+power*(full-5);
  const end={x:x-Math.sin(bearing)*length/w().innerWidth,y:y+Math.cos(bearing)*length/w().innerHeight};
  pointer("pointerdown",x,y);pointer("pointermove",end.x,end.y);
  if(release) pointer("pointerup",end.x,end.y);
  return end;
}
async function targetThrow(kind) {
  const t=state().target;
  check(t?.kind===kind && t.opacity>.9,"Visible "+kind+" invitation");
  pullAt(.55,.52,t.bearing,t.power);
  await until(()=>!state().flight);
  check(state().target.lastHit>t.lastHit,"A stone contact activates "+kind);
}
async function reachFraction(fraction) {
  rate(100);
  await until(()=>state().elapsed>=state().duration*fraction,8000);
  rate(1);
}
async function pullChecks() {
  const t=state().target;
  pullAt(t.x,t.y,0,0);
  const short=state().flight;
  check(short.contacts===1 && short.landing.y>t.y+.027,"Clicking a target only plunks near the bank");
  await until(()=>!state().flight);
  check(state().target.lastHit===t.lastHit,"A miss leaves the invitation in place");
  const end=pullAt(.62,.47,.48,.30,false);
  const force=state().strength;
  await sleep(1080);
  check(Math.abs(state().strength-force)<.001 && Math.abs(force-.30)<.025,"Holding a stationary pull adds no power");
  pointer("pointerup",end.x,end.y);
  const landing=state().flight.landing;
  await until(()=>!state().flight);
  check(state().target.lastHit>t.lastHit,"Pulling down-left can deliberately hit the near ripple");
  pullAt(.31,.53,.48,.30);
  const repeat=state().flight.landing;
  check(Math.hypot(landing.x-repeat.x,landing.y-repeat.y)<.012,"The same pull works from another water position");
  await until(()=>!state().flight);
  pullAt(.42,.52,-.4,.76);
  const longer=state().flight.landing;
  check(longer.y<landing.y-.045 && longer.x<state().origin.x && landing.x>state().origin.x,"Pull length sets distance and reversing sideways motion reverses the throw");
  await until(()=>!state().flight);
  pointer("pointerdown",.5,.54);pointer("pointerup",.5,.49);
  check(!state().flight && !state().charging,"An upward pull cancels");
  pullAt(.52,.55,.3,.4,false);
  const button=el("sound").getBoundingClientRect();
  pointer("pointerup",(button.left+button.width/2)/w().innerWidth,(button.top+button.height/2)/w().innerHeight);
  check(!state().flight && !state().charging,"Releasing over a control cancels the drag");
  pullAt(.52,.55,.3,.4,false);
  w().dispatchEvent(new (w().Event)("blur"));pointer("pointerup",.5,.62);
  check(!state().flight && !state().charging,"Window blur cancels a pointer drag");
  pullAt(.52,.55,.3,.4,false);
  w().dispatchEvent(new (w().Event)("resize"));pointer("pointerup",.5,.62);
  check(!state().flight && !state().charging,"Window resize cancels a pointer drag");
  pullAt(.52,.55,.3,.4,false);
  key("keydown","Escape");el("resume").click();pointer("pointerup",.50,.62);
  check(!state().flight && !state().charging,"Pausing discards a partially drawn pointer throw");
}
async function finalLeafChecks() {
  const leaf=state().target;
  for(let i=0;i<50 && Math.abs(state().bearing-leaf.bearing)>.029;i++)
    key("keydown",state().bearing<leaf.bearing ? "ArrowRight":"ArrowLeft");
  await keyboardThrow(35);await until(()=>!state().flight);
  check(!Number.isFinite(state().target.lastHit),"A short keyboard throw can miss the final leaf");
  key("keydown","Space");
  await until(()=>state().strength>=leaf.power-.006);
  key("keyup","Space");await until(()=>!state().flight);
  check(Number.isFinite(state().target.lastHit) && state().target.x===leaf.x && state().target.y===leaf.y,
    "Keyboard aim and power hit the stationary final leaf");
  await targetThrow("stillLeaf");
}

function pullToward(x,y) {
  const origin=state().origin, width=w().innerWidth, height=w().innerHeight;
  const dx=(x-origin.x)*width, up=(origin.y-y)*height;
  const bearing=Math.atan2(dx,up);
  const outward=Math.cos(bearing);
  const sideSpace=(dx<0 ? origin.x-.045 : .955-origin.x)*width;
  const far=Math.min((origin.y-state().farWater)*height/outward,sideSpace/Math.max(.001,Math.abs(Math.sin(bearing))));
  const near=state().nearThrowDepth*height/outward;
  pullAt(origin.x,origin.y,bearing,(Math.hypot(dx,up)-near)/(far-near));
}

async function floatChecks() {
  const body=id=>state().floats.find(item=>item.id===id);
  check(state().floats.length===3,"Three floating objects share the cove");
  for(const [id,side] of [["teal",1],["birch",-1]]) {
    const before=body(id);
    pullToward(before.x-side*12/w().innerWidth,before.y);
    await until(()=>!state().flight);
    const hit=body(id);
    check(hit.wet>1 && side*hit.vx>0 && side*hit.spin>0,
      id+" decoy moves and rolls away from the side the stone struck");
    if(id==="teal") {
      key("keydown","Escape");
      const paused=body(id);
      await sleep(225);
      const still=body(id);
      check(still.x===paused.x && still.vx===paused.vx && still.roll===paused.roll,
        "Pausing freezes a moving decoy");
      el("resume").click();
    }
    await sleep(360);
    const drift=body(id);
    check(side*(drift.x-hit.x)>0 && Math.abs(drift.vx)<Math.abs(hit.vx),
      id+" decoy keeps drifting and loses speed to water drag");
  }
  const buoy=body("buoy");
  pullToward(buoy.x-5/w().innerWidth,buoy.y);
  await until(()=>!state().flight);
  check(body("buoy").wet>1,"A throw from the raised stone strikes the buoy");
  const offset=()=>Math.hypot(body("buoy").driftX,body("buoy").driftY);
  await sleep(540);
  const peak=offset();
  await sleep(2900);
  check(peak>2 && offset()<peak*.3,"The buoy yields to impact and returns to its mooring");
  const shifted=body("teal");
  pullToward(shifted.x-12/w().innerWidth,shifted.y);
  await until(()=>!state().flight);
  check(body("teal").wet>1 && body("teal").vx>0,"A displaced duck can be struck again in its new position");
}
