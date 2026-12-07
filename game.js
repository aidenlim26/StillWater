"use strict";

const byId=id=>document.getElementById(id);
const water=byId("water"), opening=byId("opening"), sheet=byId("pause-sheet");
const begin=byId("begin"), done=byId("done"), pause=byId("pause"), sound=byId("sound");
const hint=byId("hint"), message=byId("message");
const scene=new CoveScene(byId("painting"),water);
const audio=new CoveAudio();
const countdown=byId("countdown"), targetDescription=byId("target-description");
const initialBearing=0, maxBearing=scene.maxBearing;
// Bearings are measured clockwise from straight out into the cove.
const invitations=[
  {kind:"ripple", from:0, until:.22, bearing:.48, power:.30, width:50, height:17,
    description:"An optional broad ripple is close to shore, a little to the right."},
  {kind:"leaf", from:.25, until:.43, bearing:.70, power:.61, width:29, height:12,
    description:"A floating leaf is farther out on the right."},
  {kind:"pair", from:.49, until:.64, bearing:-.35, power:.50, width:22, height:13,
    description:"Two leaves float left of centre. Try skipping into the gap."},
  {kind:"stillLeaf", from:.74, until:Infinity, bearing:.48, power:.57, width:29, height:12,
    description:"One stationary leaf rests out to the right."}
];
let displayedSeconds=-1;
const localBuild=location.protocol==="file:" || ["localhost","127.0.0.1","[::1]"].includes(location.hostname);
const dev=localBuild && new URLSearchParams(location.search).has("dev");
let sessionRate=1, lastFrame=performance.now(), raf=0, pointerTrail=null, lingeringAt=0;
let returnFocus=null, lastSoundUpdate=-1;
if (dev) {
  const requestedRate=Number(new URLSearchParams(location.search).get("rate"));
  if (requestedRate>=1 && requestedRate<=10000) sessionRate=requestedRate;
}
const game={
  mode:"opening", paused:false, duration:420, elapsed:0, sceneTime:0,
  bearing:initialBearing, visualAim:.58, hoverX:null, keyboardAim:false,
  charge:null, flight:null, bankAge:1, hasThrown:false, target:null,
  get aim() { return landingPoint(this.bearing,.55); },
  launchPosition(power) {
    const o=scene.origin;
    const distance=power*fullPullLength()*.80;
    return {x:o.x-Math.sin(this.bearing)*distance/scene.w,
      y:o.y+Math.cos(this.bearing)*distance/scene.h};
  },
  strength() {
    if (!this.charge) return 0;
    if (this.charge.kind==="pointer") return this.charge.power;
    const t=clamp((performance.now()-this.charge.start)/1000,0,1);
    return t*(1.25-.25*t);
  }
};
function fullPullLength() { return clamp(scene.h*.135,76,124); }
function landingPoint(bearing, power) {
  const origin=scene.origin, dx=Math.sin(bearing), dy=Math.cos(bearing);
  const sideRoom=dx<0 ? origin.x-.045 : .955-origin.x;
  const far=Math.min((origin.y-scene.farWater)*scene.h/dy,sideRoom*scene.w/Math.max(.001,Math.abs(dx)));
  const near=Math.min(scene.nearThrowDepth*scene.h/dy,far);
  const distance=mix(near,far,power);
  return {x:origin.x+dx*distance/scene.w,y:origin.y-dy*distance/scene.h};
}
function updateTarget(elapsed) {
  const progress=elapsed/game.duration;
  const next=invitations.find(item=>progress>=item.from && progress<item.until);
  if(next?.kind!==game.target?.kind) {
    game.target=next ? {...next, lastHit:-Infinity} : null;
    targetDescription.textContent=next?.description || "";
  }
  if(!next) return;
  Object.assign(game.target,landingPoint(next.bearing,next.power));
  const fadeIn=next.from===0 ? 1 : smooth(0,2.5,elapsed-next.from*game.duration);
  game.target.opacity=fadeIn*smooth(0,3,next.until*game.duration-elapsed);
}
function updateCountdown() {
  const seconds=Math.max(0,Math.ceil(game.duration-game.elapsed));
  if(seconds===displayedSeconds) return;
  displayedSeconds=seconds;
  const minutes=Math.floor(seconds/60), rest=seconds%60;
  const value=minutes+":"+String(rest).padStart(2,"0");
  countdown.replaceChildren(...Array.from(value,char=>{
    const digit=document.createElement("span");
    digit.textContent=char;
    digit.setAttribute("aria-hidden","true");
    if(char===":") digit.className="colon";
    return digit;
  }));
  countdown.setAttribute("aria-label","Time remaining, "+minutes+" minutes "+rest+" seconds");
}
function setInputMode(keyboard) {
  game.keyboardAim=keyboard;
  if(keyboard) game.hoverX=null;
  const text=keyboard ? "Use ← and → to aim. Hold Space, then release to skip." :
    "Grab the pale stone. Pull back and release to skip.";
  if(!game.hasThrown && hint.textContent!==text) hint.textContent=text;
}
function mode(value) {
  game.mode=value;
  byId("cove").dataset.mode=value;
  opening.inert=value!=="opening";
  opening.setAttribute("aria-hidden",String(opening.inert));
  water.tabIndex=value==="playing" ? 0 : -1;
  pause.hidden=value!=="playing" && value!=="settling";
  countdown.hidden=pause.hidden;
  if(!countdown.hidden) updateCountdown();
  done.hidden=value!=="done";
  hint.hidden=value!=="playing" || game.hasThrown;
}
function cancelCharge() {
  const old=game.charge;
  game.charge=null;
  delete byId("cove").dataset.pulling;
  pointerTrail=null;
  if (old?.kind==="pointer" && water.hasPointerCapture(old.id)) water.releasePointerCapture(old.id);
}
function animate() {
  if (!raf && !game.paused && !document.hidden && game.mode!=="done") raf=requestAnimationFrame(frame);
}
function start() {
  if (game.mode!=="opening" || begin.disabled) return;
  game.duration=Number(document.querySelector('input[name="length"]:checked').value)*60;
  game.elapsed=0; game.flight=null; game.bankAge=1; game.hasThrown=false;
  game.bearing=initialBearing; game.visualAim=game.aim.x; game.hoverX=null;
  setInputMode(begin.matches(":focus-visible"));
  updateTarget(0);
  game.paused=false;
  cancelCharge(); scene.clear(); scene.setLight(0);
  lingeringAt=game.duration*.79;
  audio.nextBird=game.sceneTime+8;
  lastSoundUpdate=-1;
  mode("playing");
  audio.activate(true,true);
  water.focus({preventScroll:true});
  message.textContent="The cove is open.";
  lastFrame=performance.now();
  animate();
}
function reset() {
  if (game.mode!=="done") return;
  cancelCharge(); scene.clear(); game.elapsed=0; game.bankAge=1;
  game.keyboardAim=false; game.bearing=initialBearing; game.visualAim=game.aim.x; game.hoverX=null;
  game.target=null; targetDescription.textContent="";
  mode("opening"); scene.setLight(0,true);
  audio.activate(false); lastFrame=performance.now();
  message.textContent="";
  begin.focus({preventScroll:true});
  scene.render(game); animate();
}
function pauseGame() {
  if(game.paused || !["playing","settling"].includes(game.mode)) return;
  advanceTo(performance.now());
  if(game.mode==="done") return;
  cancelCharge();
  game.paused=true;
  cancelAnimationFrame(raf); raf=0;
  scene.render(game);
  audio.activate(false);
  returnFocus=document.activeElement;
  sheet.showModal();
  byId("resume").focus({preventScroll:true});
}
function resumeGame() {
  if(!game.paused || document.hidden) return;
  sheet.close(); game.paused=false;
  if(returnFocus===sound || returnFocus===pause) returnFocus.focus({preventScroll:true});
  else water.focus({preventScroll:true});
  lastFrame=performance.now();
  audio.activate(true,true);
  animate();
}
function makeFlight(strength) {
  const count=1+Math.min(4,Math.floor(strength*4.8));
  const launch=game.launchPosition(strength);
  const landing=landingPoint(game.bearing,strength);
  const legs=[];
  // Equal gravity for every hop. Each impact retains 72% of vertical
  // velocity and 82% of planar speed, giving shorter, lower rebounds.
  const rebound=.72, skim=.82, gravity=.55;
  const travelRatio=rebound*skim;
  const total=(1-travelRatio**count)/(1-travelRatio);
  let from=launch, startSize=31, distance=0, duration=.52+.30*strength;
  for(let i=0;i<count;i++) {
    distance+=travelRatio**i/total;
    const to={x:mix(launch.x,landing.x,distance),y:mix(launch.y,landing.y,distance)};
    const endSize=i===0 ? 8.5 : startSize*.86;
    legs.push({from,to,duration,startSize,endSize,startOffset:i===0 ? 5+strength*6 : 0,
      height:gravity*duration*duration/8});
    from=to;startSize=endSize;duration*=rebound;
  }
  return {legs,index:0,age:0,touched:false};
}
function charge(kind,id,anchor=null) {
  if(game.mode!=="playing" || game.paused || game.charge || game.flight || document.hidden) return;
  game.charge={kind,id,start:performance.now(),anchor,current:anchor,power:0,backwards:false};
  pointerTrail=null;
}
function throwStone(kind,id) {
  const held=game.charge;
  if(!held || held.kind!==kind || held.id!==id) return;
  advanceTo(performance.now());
  if(!game.charge || game.mode!=="playing" || game.paused){cancelCharge();return;}
  const strength=game.strength();
  cancelCharge();
  game.flight=makeFlight(strength);
  game.hasThrown=true; hint.hidden=true;
}
function advanceWorld(dt, elapsedAtStart=game.elapsed, rate=0) {
  // Slice at each impact so late frames still give every ring its true age.
  while(game.flight && dt>0) {
    const f=game.flight,leg=f.legs[f.index];
    // Substeps catch a grazing contact even when the display drops a frame.
    const step=Math.min(dt,leg.duration-f.age,1/120);
    scene.tick(step); f.age+=step; dt-=step; elapsedAtStart+=step*rate;
    const pose=scene.flightPose(leg,f.age);
    const vx=(leg.to.x-leg.from.x)*scene.w/leg.duration;
    const vy=(leg.to.y-leg.from.y)*scene.h/leg.duration;
    const speed=Math.hypot(vx,vy);
    const direction={x:vx/speed,y:vy/speed};
    const hit=scene.floats.contact(pose.x,pose.ground,pose.lift,pose.radius);
    if(hit) {
      scene.floats.strike(hit,vx,vy);
      const size=clamp(.52+speed/scene.h*.35,.60,1.18);
      scene.splash(pose.x/scene.w,pose.ground/scene.h,size,true,direction);
      if(dt<.10) audio.tick(pose.x/scene.w,size,true,game.elapsed/game.duration);
      game.flight=null;game.bankAge=0;
      break;
    }
    if(f.age+1e-8<leg.duration) continue;
    const end=f.index===f.legs.length-1;
    const size=(.88+.20*clamp(speed/scene.h,0,1))*.80**f.index;
    updateTarget(elapsedAtStart);
    const target=game.target;
    if(target && !f.touched && target.opacity>.12) {
      const dx=(leg.to.x-target.x)*scene.w/(target.width*scene.unit);
      const dy=(leg.to.y-target.y)*scene.h/(target.height*scene.unit);
      if(dx*dx+dy*dy<=1) {
        f.touched=true;
        target.lastHit=game.sceneTime;
        scene.ring(target.x,target.y,1.18);
      }
    }
    scene.splash(leg.to.x,leg.to.y,size,end,direction);
    if(dt<.10) audio.tick(leg.to.x,size,end,game.elapsed/game.duration);
    f.index++; f.age=0;
    if(end){game.flight=null;game.bankAge=0;}
  }
  scene.tick(dt);
  game.bankAge+=dt;
}
function advanceTo(now) {
  const dt=Math.max(0,(now-lastFrame)/1000);
  lastFrame=Math.max(now,lastFrame);
  if(game.paused) return;
  game.sceneTime+=dt;
  if(game.mode==="playing") {
    const previousElapsed=game.elapsed;
    const running=Math.min(dt,Math.max(0,(game.duration-game.elapsed)/sessionRate));
    game.elapsed=Math.min(game.duration,game.elapsed+running*sessionRate);
    scene.setLight(game.elapsed/game.duration);
    if(game.elapsed>=lingeringAt && game.elapsed<game.duration) {
      if(!scene.rings.some(r=>r.lingering)) scene.ring(.766,.548,1,true);
      lingeringAt=game.elapsed+25;
    }
    advanceWorld(running,previousElapsed,sessionRate);
    updateTarget(game.elapsed);
    updateCountdown();
    if(game.elapsed>=game.duration-1e-7) {
      game.elapsed=game.duration;
      cancelCharge(); mode("settling");
      advanceWorld(dt-running);
    }
  } else if(game.mode==="settling") advanceWorld(dt);
  else if(game.mode==="opening"){game.bankAge+=dt;scene.tick(dt);}
  if(game.mode==="settling" && !game.flight && !scene.resolving) {
    mode("done");
    message.textContent="The session is complete.";
    done.focus({preventScroll:true});
  }
  const faceToward=game.hoverX ?? game.aim.x;
  game.visualAim=mix(game.visualAim,faceToward,1-Math.exp(-dt*13));
  if(game.sceneTime-lastSoundUpdate>.10) {
    audio.update(game.sceneTime,game.elapsed/game.duration,
      game.mode==="playing" && game.elapsed/game.duration<.86);
    lastSoundUpdate=game.sceneTime;
  }
}
function frame(now) {
  raf=0;
  if (game.paused || document.hidden) return;
  advanceTo(now); scene.render(game); animate();
}

function point(event) {
  const rect=water.getBoundingClientRect();
  return {x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};
}
function measurePull(position) {
  const pull=game.charge;
  const dx=(pull.anchor.x-position.x)*scene.w, down=(position.y-pull.anchor.y)*scene.h;
  const distance=Math.hypot(dx,down);
  pull.current=position;
  // A short dead zone absorbs trackpad jitter; a deliberate upward drag cancels.
  pull.backwards=distance>6 && down < -3;
  const fullPull=fullPullLength();
  pull.power=pull.backwards ? 0 : clamp((distance-5)/(fullPull-5),0,1);
  if(distance>5 && !pull.backwards) game.bearing=clamp(Math.atan2(dx,down),-maxBearing,maxBearing);
}
water.addEventListener("pointermove",e=>{
  if(!e.isPrimary || game.mode!=="playing" || game.paused) return;
  const p=point(e);
  if(game.charge) {
    if(game.charge.kind==="pointer" && e.pointerId===game.charge.id) measurePull(p);
    return;
  }
  if(!scene.waterAt(p.x,p.y)){pointerTrail=null;return;}
  setInputMode(false);
  game.hoverX=p.x;
  const prev=pointerTrail, now=performance.now();
  if(!prev || now-prev.seen>450){pointerTrail={...p,time:now,seen:now};return;}
  prev.seen=now;
  const dx=(p.x-prev.x)*scene.w,dy=(p.y-prev.y)*scene.h;
  const distance=Math.hypot(dx,dy),spacing=scene.reduced.matches ? 13 : 7;
  if(distance<spacing && (distance<1.5 || now-prev.time<105)) return;
  const steps=clamp(Math.floor(distance/spacing),1,10);
  for(let i=1;i<=steps;i++) {
    const x=mix(prev.x,p.x,i/steps),y=mix(prev.y,p.y,i/steps);
    if(scene.waterAt(x,y)) scene.wake(x,y,Math.atan2(dy,dx),distance*1000/Math.max(1,now-prev.time));
  }
  pointerTrail={...p,time:now,seen:now};
});
water.addEventListener("pointerleave",()=>{pointerTrail=null;});
water.addEventListener("pointerdown",e=>{
  if(!e.isPrimary || e.button!==0 || game.mode!=="playing" || game.paused || game.charge || game.flight) return;
  const p=point(e);
  if(!scene.waterAt(p.x,p.y)) return;
  e.preventDefault();
  water.focus({preventScroll:true});
  setInputMode(false);
  game.hoverX=null;
  charge("pointer",e.pointerId,p);
  if(game.charge?.id===e.pointerId) {
    byId("cove").dataset.pulling="";
    if(e.isTrusted) water.setPointerCapture(e.pointerId);
  }
});
water.addEventListener("pointerup",e=>{
  if(e.button!==0 || game.charge?.kind!=="pointer" || e.pointerId!==game.charge.id) return;
  const under=document.elementFromPoint(e.clientX,e.clientY);
  measurePull(point(e));
  if(under!==water || game.charge.backwards){cancelCharge();return;}
  throwStone("pointer",e.pointerId);
});
water.addEventListener("lostpointercapture",e=>{if(game.charge?.kind==="pointer" && game.charge.id===e.pointerId)cancelCharge();});
water.addEventListener("pointercancel",e=>{if(game.charge?.kind==="pointer" && e.pointerId===game.charge.id) cancelCharge();});
water.addEventListener("blur",cancelCharge);
water.addEventListener("keydown",e=>{
  if(game.mode!=="playing" || game.paused || game.charge?.kind==="pointer" || e.altKey || e.ctrlKey || e.metaKey) return;
  if(!["ArrowLeft","ArrowRight","Space","Enter"].includes(e.code)) return;
  e.preventDefault();
  advanceTo(performance.now());
  if(game.mode!=="playing") return;
  setInputMode(true); pointerTrail=null;
  if(e.code==="ArrowLeft" || e.code==="ArrowRight") {
    game.bearing=clamp(game.bearing+(e.code==="ArrowLeft"?-.055:.055),-maxBearing,maxBearing);
  } else if(!e.repeat && e.code==="Space") charge("key","Space");
  else if(!e.repeat && e.code==="Enter") scene.ring(game.aim.x,game.aim.y,1);
});
water.addEventListener("keyup",e=>{
  if(e.code==="Space"){e.preventDefault();throwStone("key","Space");}
});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape" || e.repeat) return;
  if(game.paused){e.preventDefault();resumeGame();}
  else if(["playing","settling"].includes(game.mode)){e.preventDefault();pauseGame();}
});
sheet.addEventListener("cancel",e=>{e.preventDefault();resumeGame();});
function soundLabel() {
  sound.setAttribute("aria-pressed",String(audio.muted));
  sound.setAttribute("aria-label",audio.muted?"Unmute sound":"Mute sound");
  sound.title=audio.muted?"Unmute sound":"Mute sound";
}
sound.addEventListener("click",()=>{audio.toggle(); soundLabel();});
begin.addEventListener("click",start); pause.addEventListener("click",pauseGame);
byId("resume").addEventListener("click",resumeGame); done.addEventListener("click",reset);
window.addEventListener("blur",cancelCharge);
window.addEventListener("pagehide",()=>{cancelCharge();pauseGame();audio.activate(false);});
document.addEventListener("visibilitychange",()=>{
  pointerTrail=null;
  if(document.hidden){
    cancelCharge(); pauseGame(); audio.activate(false);
    cancelAnimationFrame(raf); raf=0;
  } else {
    lastFrame=performance.now();
    if(!game.paused && game.mode==="done") audio.activate(true);
    animate();
  }
});
window.addEventListener("resize",()=>{
  cancelCharge();scene.resize();
  if(game.mode!=="opening") updateTarget(game.elapsed);
  scene.render(game);
});
scene.reduced.addEventListener("change",()=>scene.render(game));
soundLabel(); mode("opening");
scene.load().then(()=>{
  begin.disabled=false; lastFrame=performance.now(); scene.render(game); animate();
}).catch(()=>{
  message.className="";
  message.textContent="The cove painting could not load. Keep the assets folder beside index.html, then reload.";
});

if(dev) {
  window.stillwaterDev=Object.freeze({
    clock(rate) {
      if(!Number.isFinite(rate) || rate<.001 || rate>10000) throw RangeError("Invalid clock rate");
      if(!game.paused && !document.hidden) advanceTo(performance.now());
      sessionRate=rate;
    },
    read() {
      const floats=scene.floats.bodies.map(b=>{
        const p=scene.floats.position(b);
        return {id:b.id,x:p.x/scene.w,y:p.y/scene.h,vx:b.vx,vy:b.vy,roll:b.roll,spin:b.spin,driftX:b.dx,driftY:b.dy,wet:b.wet};
      });
      return {floats,origin:scene.origin,farWater:scene.farWater,nearThrowDepth:scene.nearThrowDepth,mode:game.mode,paused:game.paused,elapsed:game.elapsed,duration:game.duration,
        sceneTime:game.sceneTime,light:scene.stage,charging:!!game.charge,strength:game.strength(),
        flight:game.flight ? {leg:game.flight.index,contacts:game.flight.legs.length,age:game.flight.age,
          hops:game.flight.legs.map(leg=>({height:leg.height,duration:leg.duration,
            range:Math.hypot((leg.to.x-leg.from.x)*scene.w,(leg.to.y-leg.from.y)*scene.h)})),
          landing:{...game.flight.legs[game.flight.legs.length-1].to}}:null,
        bearing:game.bearing,target:game.target ? {...game.target}:null,
        rings:scene.rings.length,wakes:scene.wakes.length,reflectionWakes:scene.wakes.filter(w=>w.x>.68).length,
        aim:{...game.aim},keyboardAim:game.keyboardAim,muted:audio.muted,audioState:audio.ctx?.state,
        gain:audio.master?.gain.value,reduced:scene.reduced.matches,canvas:[water.width,water.height]};
    }
  });
}
