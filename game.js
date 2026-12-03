"use strict";

const byId=id=>document.getElementById(id);
const water=byId("water"), opening=byId("opening"), sheet=byId("pause-sheet");
const begin=byId("begin"), done=byId("done"), pause=byId("pause"), sound=byId("sound");
const hint=byId("hint"), message=byId("message");
const scene=new CoveScene(byId("painting"),water);
const audio=new CoveAudio();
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
  aim:{x:.68,y:.53}, visualAim:.68, keyboardAim:false,
  charge:null, flight:null, bankAge:1, hasThrown:false,
  strength() {
    if (!this.charge) return 0;
    const t=clamp((performance.now()-this.charge.start)/1000,0,1);
    return t*(1.25-.25*t);
  }
};
function mode(value) {
  game.mode=value;
  byId("cove").dataset.mode=value;
  opening.inert=value!=="opening";
  opening.setAttribute("aria-hidden",String(opening.inert));
  water.tabIndex=value==="playing" ? 0 : -1;
  pause.hidden=value!=="playing" && value!=="settling";
  done.hidden=value!=="done";
  hint.hidden=value!=="playing" || game.hasThrown;
}
function cancelCharge() {
  const old=game.charge;
  game.charge=null;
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
  game.aim={x:.68,y:.53}; game.visualAim=.68;
  game.keyboardAim=begin.matches(":focus-visible");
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
  game.keyboardAim=false; game.visualAim=.68; game.aim={x:.68,y:.53};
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
  const origin=scene.origin;
  const legs=[];
  const weights=Array.from({length:count},(_,i)=>.52**i);
  const total=weights.reduce((sum,w)=>sum+w,0);
  // Near-shore aiming can leave the mathematical first bounce on dry pebbles.
  // Move the first contact into water and distribute later skips in what remains.
  let first=1/total;
  for(let step=0;step<40;step++) {
    if(scene.waterAt(mix(origin.x,game.aim.x,first),mix(origin.y,game.aim.y,first))) break;
    first=Math.min(1,first+.025);
  }
  let distance=0,from=origin,startSize=31;
  for (let i=0;i<count;i++) {
    distance=i===0 ? first : distance+(1-first)*weights[i]/(total-1);
    const to={x:mix(origin.x,game.aim.x,distance),y:mix(origin.y,game.aim.y,distance)};
    const endSize=i===0 ? 8.5 : legs[i-1].endSize*.86;
    const duration=i===0 ? .54+.24*strength : .44*.83**(i-1);
    legs.push({from,to,duration,startSize,endSize,startOffset:i===0?6:0,
      height:i===0 ? .105+.045*strength : .048*.64**(i-1)});
    from=to; startSize=endSize;
  }
  return {legs,index:0,age:0};
}
function charge(kind,id) {
  if(game.mode!=="playing" || game.paused || game.charge || game.flight || document.hidden) return;
  game.charge={kind,id,start:performance.now()};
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
function advanceWorld(dt) {
  // Slice at each impact so late frames still give every ring its true age.
  while(game.flight && dt>0) {
    const f=game.flight,leg=f.legs[f.index];
    const step=Math.min(dt,leg.duration-f.age);
    scene.tick(step); f.age+=step; dt-=step;
    if(f.age+1e-8<leg.duration) return;
    const end=f.index===f.legs.length-1;
    const size=1.06*.80**f.index;
    scene.splash(leg.to.x,leg.to.y,size,end);
    audio.tick(leg.to.x,size,end,game.elapsed/game.duration);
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
    const running=Math.min(dt,Math.max(0,(game.duration-game.elapsed)/sessionRate));
    game.elapsed=Math.min(game.duration,game.elapsed+running*sessionRate);
    scene.setLight(game.elapsed/game.duration);
    if(game.elapsed>=lingeringAt && game.elapsed<game.duration) {
      if(!scene.rings.some(r=>r.lingering)) scene.ring(.766,.548,1,true);
      lingeringAt=game.elapsed+25;
    }
    advanceWorld(running);
    if(game.elapsed>=game.duration-1e-7) {
      game.elapsed=game.duration;
      cancelCharge(); mode("settling");
      advanceWorld(dt-running);
    }
  } else if(game.mode==="settling") advanceWorld(dt);
  else if(game.mode==="opening") game.bankAge+=dt;
  if(game.mode==="settling" && !game.flight && !scene.resolving) {
    mode("done");
    message.textContent="The session is complete.";
    done.focus({preventScroll:true});
  }
  game.visualAim=mix(game.visualAim,game.aim.x,1-Math.exp(-dt*13));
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
water.addEventListener("pointermove",e=>{
  if(!e.isPrimary || game.mode!=="playing" || game.paused || game.charge) return;
  const p=point(e);
  if(!scene.waterAt(p.x,p.y)){pointerTrail=null;return;}
  game.aim=p; game.keyboardAim=false;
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
  if(!e.isPrimary || e.button!==0 || game.mode!=="playing" || game.paused) return;
  const p=point(e);
  if(!scene.waterAt(p.x,p.y)) return;
  e.preventDefault();
  water.focus({preventScroll:true});
  game.aim=p; game.keyboardAim=false;
  charge("pointer",e.pointerId);
  if(game.charge?.id===e.pointerId) water.setPointerCapture(e.pointerId);
});
water.addEventListener("pointerup",e=>{
  if(e.button!==0 || game.charge?.kind!=="pointer") return;
  const under=document.elementFromPoint(e.clientX,e.clientY);
  if(under!==water){cancelCharge();return;}
  throwStone("pointer",e.pointerId);
});
water.addEventListener("lostpointercapture",e=>{if(game.charge?.kind==="pointer" && game.charge.id===e.pointerId)cancelCharge();});
water.addEventListener("pointercancel",cancelCharge);
water.addEventListener("blur",cancelCharge);
water.addEventListener("keydown",e=>{
  if(game.mode!=="playing" || game.paused || e.altKey || e.ctrlKey || e.metaKey) return;
  if(!["ArrowLeft","ArrowRight","Space","Enter"].includes(e.code)) return;
  e.preventDefault();
  advanceTo(performance.now());
  if(game.mode!=="playing") return;
  game.keyboardAim=true; pointerTrail=null;
  if(e.code==="ArrowLeft" || e.code==="ArrowRight") {
    const x=clamp(game.aim.x+(e.code==="ArrowLeft"?-.024:.024),.04,.96);
    game.aim={x,y:.53+.055*Math.cos(x*Math.PI)};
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
window.addEventListener("resize",()=>{scene.resize();scene.render(game);});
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
      return {mode:game.mode,paused:game.paused,elapsed:game.elapsed,duration:game.duration,
        sceneTime:game.sceneTime,light:scene.stage,charging:!!game.charge,strength:game.strength(),
        flight:game.flight ? {leg:game.flight.index,contacts:game.flight.legs.length,age:game.flight.age}:null,
        rings:scene.rings.length,wakes:scene.wakes.length,reflectionWakes:scene.wakes.filter(w=>w.x>.68).length,
        aim:{...game.aim},keyboardAim:game.keyboardAim,muted:audio.muted,audioState:audio.ctx?.state,
        gain:audio.master?.gain.value,reduced:scene.reduced.matches,canvas:[water.width,water.height]};
    }
  });
}
