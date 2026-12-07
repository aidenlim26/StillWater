"use strict";

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function buffer(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
function sampleLine(points, x) {
  for (let i = 1; i < points.length; i++) {
    const [right, y] = points[i];
    if (x <= right) {
      const [left, lastY] = points[i - 1];
      return mix(lastY, y, clamp((x - left) / (right - left), 0, 1));
    }
  }
  return points[points.length - 1][1];
}

const farShore = [[0,.249],[.61,.249],[.625,.299],[.71,.307],[.84,.32],[1,.338]];
const nearShore = [[0,.882],[.06,.887],[.2,.917],[.4,.941],[.63,.961],[.84,.958],[1,.928]];

class CoveScene {
  constructor(painting, water) {
    this.painting = painting;
    this.canvas = water;
    this.ctx = water.getContext("2d");
    this.base = painting.getContext("2d", {alpha: false});
    this.art = new Image();
    this.art.src = "assets/cove.webp";
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.sprite = this.makeStone();
    this.stage = -1;
    this.horizon = .245;
    this.rings = [];
    this.wakes = [];
    this.splashes = [];
    // Three waves travel at different speeds and angles. Their phases are
    // picked once so neighbouring objects ride the same unbroken swell.
    this.swellTime = 0;
    this.swells = [[-7,29,.55,.52],[10,41,.81,.30],[4,18,.34,.18]].map(
      ([kx,ky,speed,weight]) => ({kx,ky,speed,weight,phase:Math.random()*TAU}));
    this.floats = new CoveFloats(this);
    this.ledge = this.makeLedge();
    const rand = randomSequence(732);
    this.glints = Array.from({length: 90}, () => ({
      x: rand(), y: .26 + rand() * .62, phase: rand() * TAU,
      width: 3 + rand() * 14, speed: .32 + rand() * .45
    }));
    this.reeds = Array.from({length: 27}, (_, i) => ({
      x: i < 17 ? rand() * .049 - .007 : 1 - rand() * .036,
      y: .92 + rand() * .066, height: .036 + rand() * .10,
      tilt: (rand() - .51) * .045, phase: rand() * 3,
      seed: rand() > .46, light: rand()
    }));
    this.resize();
  }

  async load() {
    await this.art.decode();
    // Remap the painted horizon while keeping both the crowns and the near bank.
    this.day = buffer(this.art.naturalWidth, this.art.naturalHeight);
    const g = this.day.getContext("2d");
    const w = this.day.width, h = this.day.height;
    const sourceY = Math.round(h * .306), targetY = Math.round(h * this.horizon);
    g.drawImage(this.art, 0, 0, w, sourceY, 0, 0, w, targetY);
    g.drawImage(this.art, 0, sourceY, w, h-sourceY, 0, targetY, w, h-targetY);
    const daylight = g.createLinearGradient(0, 0, 0, h);
    daylight.addColorStop(0, "rgba(238,218,202,.25)");
    daylight.addColorStop(.25, "rgba(226,212,189,.10)");
    daylight.addColorStop(.6, "rgba(66,118,126,.07)");
    daylight.addColorStop(1, "rgba(143,153,148,.05)");
    g.fillStyle = daylight;
    g.fillRect(0, 0, w, h);

    this.dusk = buffer(w, h);
    const d = this.dusk.getContext("2d");
    d.drawImage(this.day, 0, 0);
    const pigment = d.createLinearGradient(0, 0, 0, h);
    [[0,"#a5a1b9"],[.20,"#c8b6c1"],[.255,"#b0a7b6"],[.40,"#739295"],
     [.75,"#4e787a"],[.91,"#456e74"],[1,"#99847c"]]
      .forEach(([stop,color]) => pigment.addColorStop(stop,color));
    d.globalCompositeOperation = "color";
    d.globalAlpha = .87;
    d.fillStyle = pigment;
    d.fillRect(0, 0, w, h);
    d.globalCompositeOperation = "source-over";
    d.globalAlpha = .16;
    d.fillRect(0, 0, w, h);
    d.globalAlpha = 1;
    d.globalCompositeOperation = "multiply";
    d.fillStyle = "rgba(103,116,144,.28)";
    d.fillRect(0, 0, w, h);
    this.setLight(0, true);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const canvas of [this.canvas, this.painting]) {
      canvas.width = Math.round(this.w * this.dpr);
      canvas.height = Math.round(this.h * this.dpr);
    }
    this.artW = Math.max(this.w, this.h * 1.26);
    this.left = (this.w - this.artW) / 2;
    this.unit = clamp(this.w / 1440, .76, 1.5);
    this.waterGlints = this.glints.filter(p=>this.waterAt(p.x,p.y));
    this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
    this.setLight(this.progress || 0, true);
  }

  setLight(progress, force = false) {
    this.progress = progress;
    if (!this.day || !this.dusk) return;
    const blend = .19 * smooth(.09,.72,progress) + .81 * smooth(.72,.99,progress);
    const stage = Math.round(blend * 240);
    if (stage === this.stage && !force) return;
    this.stage = stage;
    const base = this.base;
    base.setTransform(this.dpr,0,0,this.dpr,0,0);
    base.globalAlpha = 1;
    base.drawImage(this.day, this.left, 0, this.artW, this.h);
    if (stage > 0) {
      base.globalAlpha = stage / 240;
      base.drawImage(this.dusk, this.left, 0, this.artW, this.h);
      base.globalAlpha = 1;
    }
  }

  waterAt(x, y) {
    const imgX = (x * this.w - this.left) / this.artW;
    const far = sampleLine(farShore,imgX);
    const near = sampleLine(nearShore,imgX);
    return x >= 0 && x <= 1 && y > far + .005 && y < near - .006;
  }
  get origin() { return {x:.5, y:.5+5*this.unit/this.h}; }
  get maxBearing() { return 1.37; }
  get farWater() { return .329; }
  get nearThrowDepth() { return .034; }

  swellAt(x,y,time) {
    let surge=0,side=0,lift=0;
    for(const wave of this.swells) {
      const phase=wave.kx*x+wave.ky*y-wave.speed*time+wave.phase;
      const orbit=Math.sin(phase)*wave.weight;
      surge+=orbit;
      side+=Math.sign(wave.kx)*orbit;
      lift+=Math.cos(phase)*wave.weight;
    }
    return {surge,side,lift};
  }
  get swellStrength() {
    return (1-.55*smooth(.20,.98,this.progress || 0))*(this.reduced.matches ? .15 : 1);
  }

  makeLedge() {
    const art=buffer(400,144),c=art.getContext("2d");
    c.scale(2,2);
    const rock=new Path2D("M7 47 Q14 38 28 35 L43 26 Q58 22 70 22 L82 18 Q98 17 110 21 L129 20 Q141 22 146 28 L163 32 Q177 35 185 44 L195 49 Q184 55 164 55 L137 59 Q112 60 89 57 L63 59 43 53 Q23 54 7 47Z");
    c.save();c.clip(rock);
    const base=c.createLinearGradient(94,17,99,60);
    base.addColorStop(0,"#c4ae93");base.addColorStop(.52,"#a79885");base.addColorStop(.64,"#807b70");base.addColorStop(1,"#4e635f");
    c.fillStyle=base;c.fillRect(0,0,200,72);
    const facets=[["M9 47L46 32 63 32 53 40Z","#b9a38a"],["M69 23L99 20 123 25 92 27Z","#d3bea1"],
      ["M52 42L89 33 112 34 91 40Z","#ac9b86"],["M113 28L142 25 160 33 139 35Z","#b9a38a"],
      ["M110 43L155 33 178 40 152 45Z","#8b8175"],["M27 49L58 48 80 54 51 51Z","#6c7166"],
      ["M102 50L124 44 148 47 135 53Z","#75847a"]];
    for(const [d,color] of facets){c.fillStyle=color;c.fill(new Path2D(d));}
    const rand=randomSequence(840);
    for(let i=0;i<4600;i++){
      c.fillStyle=rand()>.52?"rgba(246,219,181,.21)":"rgba(70,68,60,.17)";
      c.fillRect(rand()*200,rand()*72,rand()*1.9+.2,rand()*.85+.2);
    }
    c.restore();return art;
  }
  drawLedge() {
    const c=this.ctx,u=this.unit,x=this.origin.x*this.w,y=this.origin.y*this.h;
    c.save();c.translate(x,y);
    c.fillStyle="rgba(48,76,74,.40)";c.beginPath();c.ellipse(3*u,19*u,64*u,7*u,0,0,TAU);c.fill();
    this.ellipse(0,18*u,69*u,8*u,-.05,2.95,"rgba(232,221,192,.62)",1);
    c.drawImage(this.ledge,-73*u,-22*u,146*u,52.56*u);c.restore();
  }

  makeStone() {
    const surface = buffer(240, 112);
    const c = surface.getContext("2d");
    const stone = new Path2D();
    stone.moveTo(8,64);
    stone.bezierCurveTo(9,44,53,20,98,15);
    stone.bezierCurveTo(132,11,149,14,173,18);
    stone.bezierCurveTo(206,24,229,37,233,52);
    stone.bezierCurveTo(234,64,212,78,184,86);
    stone.bezierCurveTo(153,96,106,102,67,98);
    stone.bezierCurveTo(38,95,10,81,8,64);
    stone.closePath();
    c.save();
    c.clip(stone);
    const glaze = c.createLinearGradient(99,15,109,98);
    glaze.addColorStop(0,"#f2e9cf");
    glaze.addColorStop(.35,"#e1d9c5");
    glaze.addColorStop(.62,"#d4cdbb");
    glaze.addColorStop(.78,"#aaa999");
    glaze.addColorStop(1,"#757d74");
    c.fillStyle = glaze;
    c.fillRect(0,0,240,112);
    const rand = randomSequence(215);
    for (let i=0;i<3300;i++) {
      c.fillStyle = rand() > .46 ? "rgba(84,83,67,.16)" : "rgba(255,248,214,.29)";
      c.fillRect(rand()*240,rand()*112,rand()*2.7+.4,rand()*1.4+.4);
    }
    c.beginPath();
    c.moveTo(60,93);
    c.bezierCurveTo(83,62,92,59,104,49);
    c.bezierCurveTo(123,38,129,20,145,11);
    c.strokeStyle = "rgba(255,247,223,.48)";
    c.lineWidth=2.5;
    c.stroke();
    c.restore();
    return surface;
  }

  clear() { this.rings.length=0; this.wakes.length=0; this.splashes.length=0; this.floats.reset(); this.floats.tick(0); }

  ring(x, y, size=1, lingering=false) {
    this.rings.push({x, y, age:0, life:lingering ? 13 : 2.7 + size*.8,
      size, lingering, passed:new Set()});
    // A held Enter key never repeats; keep rapid deliberate taps bounded too.
    if (this.rings.length > 60) this.rings.shift();
  }
  splash(x, y, size, sink, direction={x:0,y:0}) {
    this.ring(x,y,size);
    this.splashes.push({x,y,size,age:0,life:sink ? .48 : .37,sink,direction});
  }
  wake(x,y,angle,speed) {
    this.wakes.push({x,y,angle,age:0,life:1.5,energy:clamp(speed/320,.28,1)});
    if (this.wakes.length>64) this.wakes.shift();
  }
  tick(dt) {
    this.swellTime+=dt;
    this.floats.tick(dt);
    for(const ring of this.rings) {
      const radius=this.ringRadius(ring,Math.min(ring.life,ring.age+dt));
      for(const body of this.floats.bodies) {
        if(ring.passed.has(body.id)) continue;
        const p=this.floats.position(body);
        const dx=p.x-ring.x*this.w,dy=(p.y-ring.y*this.h)/(.17+ring.y*.09);
        const distance=Math.hypot(dx,dy);
        if(distance>radius) continue;
        ring.passed.add(body.id);
        if(distance>6*this.unit) this.floats.wave(body,dx/distance,dy/distance,
          ring.size*(1-ring.age/ring.life));
      }
    }
    for (const list of [this.wakes,this.rings,this.splashes]) {
      for (let i=list.length-1;i>=0;i--) {
        list[i].age += dt;
        if (list[i].age >= list[i].life) list.splice(i,1);
      }
    }
  }
  get resolving() { return Boolean(this.rings.length || this.splashes.length || this.wakes.length); }
  ringRadius(ring,age) {
    const max=ring.lingering ? this.w*.143 : (37+ring.size*28)*this.unit*(.66+ring.y*.55);
    return 2+max*(1-(1-age/ring.life)**1.5);
  }

  // Sample the painted reflection in horizontal ribbons. Only the disturbed
  // patch is redrawn; the paper and shore stay fixed in the camera.
  disturb(x,y,width,height,amplitude,phase) {
    if (x+width < this.w*.62 || amplitude < .25) return;
    const c=this.ctx, d=this.dpr;
    c.save();
    c.beginPath();
    c.ellipse(x,y,width,height,0,0,TAU);
    c.clip();
    const step=2*this.unit;
    for (let j=-height;j<height;j+=step) {
      const falloff=Math.max(0,1-(j/height)**2);
      const offset=Math.sin(j*.49+phase)*amplitude*falloff;
      const sx=clamp(x-width-8,0,this.w-1);
      const ex=clamp(x+width+8,0,this.w);
      const sy=clamp(y+j,0,this.h-1);
      if (ex<=sx) continue;
      c.drawImage(this.painting,sx*d,sy*d,(ex-sx)*d,step*d,
        sx+offset,sy,ex-sx,step+.2);
    }
    c.restore();
  }

  ellipse(x,y,rx,ry,from,to,color,width=1) {
    const c=this.ctx;
    c.beginPath();
    c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,from,to);
    c.strokeStyle=color;
    c.lineWidth=width*this.unit;
    c.stroke();
  }
  drawWater(time, quiet) {
    const c=this.ctx, u=this.unit;
    const breeze=(1-.79*smooth(.15,.88,this.progress))*(this.reduced.matches ? .16 : 1);
    for (const p of this.waterGlints) {
      const phase=time*p.speed+p.phase;
      const swell=this.swellAt(p.x,p.y,time);
      const light=(.5+.29*swell.lift+.21*Math.sin(phase))**2;
      const alpha=(.09+.31*light)*breeze*quiet;
      if (alpha<.025) continue;
      const x=p.x*this.w+(Math.sin(phase*.8)*2.8+7*swell.side)*breeze*u;
      const y=p.y*this.h+7*swell.surge*this.swellStrength*u;
      const length=p.width*u*(.55+light)*(.65+p.y);
      c.strokeStyle='rgba(245,220,181,'+alpha+')';
      c.lineWidth=(.5+p.y*.65)*u;
      c.beginPath(); c.moveTo(x-length,y);
      c.quadraticCurveTo(x,y+1.3*u,x+length*.52,y-.35*u); c.stroke();
    }
    for (const reed of this.reeds) {
      const x=this.left+reed.x*this.artW, y=reed.y*this.h;
      const tipX=x+reed.tilt*this.artW+Math.sin(time*1.05+reed.phase)*4.5*u*breeze;
      const tipY=y-reed.height*this.h;
      c.strokeStyle=reed.light>.55 ? "#b89560" : "#81794f";
      c.lineWidth=(.6+reed.light*.6)*u;
      c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x, y-reed.height*this.h*.55,tipX,tipY); c.stroke();
      if (reed.seed) {
        c.fillStyle=reed.light>.5 ? "#bf965f" : "#908051";
        c.beginPath(); c.ellipse(tipX,tipY,u,3.4*u,reed.tilt*12,0,TAU); c.fill();
      }
    }
    // In the first breeze, a few low-contrast strips tremble below the trees.
    if (breeze>.18 && quiet>.5) {
      for (let i=0;i<4;i++) this.disturb(this.w*(.725+i*.072),this.h*(.45+i*.078),
        this.w*.033,3.8*u,1.4*u*breeze,time*.9+i*1.7);
    }
  }
  drawEffects() {
    const c=this.ctx,u=this.unit;
    let lastRefracted=null;
    for (const wake of this.wakes) {
      const t=wake.age/wake.life, x=wake.x*this.w, y=wake.y*this.h;
      const radius=(5+t*20)*u, alpha=(1-t)**1.4;
      if (x>this.w*.61 && (!lastRefracted || Math.hypot(x-lastRefracted.x,y-lastRefracted.y)>15*u)) {
        this.disturb(x,y,(21+20*t)*u,(7+t*9)*u,alpha*(3+4*wake.energy)*u,t*6+wake.x*20);
        lastRefracted={x,y};
      }
      // Two trailing crescents, oriented in the perspective plane of the lake.
      const rear=Math.atan2(Math.sin(wake.angle)/.31,Math.cos(wake.angle))+Math.PI;
      this.ellipse(x,y,radius,radius*.31,rear-.96,rear+.96,
        'rgba(235,231,201,'+(.42*alpha)+')',1.05);
    }
    for (const ring of this.rings) {
      const t=ring.age/ring.life, x=ring.x*this.w, y=ring.y*this.h;
      const radius=this.ringRadius(ring,ring.age), ry=radius*(.17+ring.y*.09);
      const alpha=(1-t)**.87 * (ring.lingering?.65:.84);
      this.ellipse(x,y+.8*u,radius,ry,0,TAU,'rgba(40,72,72,'+alpha*.57+')',1.55);
      this.ellipse(x,y,radius,ry,-.28,3.99,'rgba(246,238,210,'+alpha+')',1.3);
      this.ellipse(x,y,radius,ry,4.21,5.91,'rgba(234,231,204,'+alpha*.78+')',.87);
      if (ring.age>.12 && !ring.lingering)
        this.ellipse(x,y,radius*.69,ry*.69,.17,5.55,'rgba(235,231,210,'+alpha*.46+')',.9);
    }
    for (const s of this.splashes) {
      const t=s.age/s.life,x=s.x*this.w,y=s.y*this.h;
      const size=u*(.65+s.size*.45);
      c.fillStyle='rgba(244,236,211,'+(1-t)*.94+')';
      for (let j=0;j<5;j++) {
        const dx=((j-2)*5.2+s.direction.x*15)*size*t;
        const dy=4*t*(1-t)*(9+(j%3)*4)*size-s.direction.y*6*size*t;
        c.beginPath(); c.ellipse(x+dx,y-dy,1.2*size,2.3*size,(j-2)*.23,0,TAU); c.fill();
      }
      if(s.sink && t<.5){
        c.fillStyle='rgba(34,62,63,'+(.64*(1-2*t))+')';
        c.beginPath();c.ellipse(x,y,(4+2*t)*u,1.7*u,0,0,TAU);c.fill();
      }
    }
  }

  drawStone(x,y,ground,halfWidth,angle,charge) {
    const c=this.ctx, u=this.unit, gap=ground-y;
    const shadowWidth=halfWidth*(.86-.22*charge)*clamp(1-gap/(this.h*.55),.55,1);
    c.save();
    c.translate(x+1.4*u,ground+1.1*u);
    c.scale(shadowWidth,Math.max(1.15*u,shadowWidth*.24));
    const shade=c.createRadialGradient(0,0,.05,0,0,1);
    shade.addColorStop(0,'rgba(30,38,33,'+(gap<10*u?.65:.36)+')');
    shade.addColorStop(.55,'rgba(30,38,33,.23)'); shade.addColorStop(1,'rgba(30,38,33,0)');
    c.fillStyle=shade; c.fillRect(-1,-1,2,2); c.restore();
    c.save(); c.translate(x,y); c.rotate(angle);
    c.drawImage(this.sprite,-halfWidth,-halfWidth*.40,halfWidth*2,halfWidth*.80);
    c.restore();
  }

  drawLeaf(x,y,angle,scale) {
    const c=this.ctx;
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(scale,scale);
    c.fillStyle="rgba(27,53,54,.42)";
    c.beginPath(); c.ellipse(1,2.4,22,5.4,0,0,TAU); c.fill();
    const leaf=new Path2D();
    leaf.moveTo(-21,1);
    leaf.bezierCurveTo(-14,-7,-3,-11,10,-6);
    leaf.quadraticCurveTo(19,-2,25,-4);
    leaf.bezierCurveTo(13,6,2,11,-9,7);
    leaf.quadraticCurveTo(-16,6,-21,1);
    const gold=c.createLinearGradient(0,-8,2,8);
    gold.addColorStop(0,"#f6d58e"); gold.addColorStop(.48,"#dcad63"); gold.addColorStop(1,"#b27946");
    c.fillStyle=gold; c.fill(leaf);
    c.strokeStyle="#635e49"; c.lineWidth=1.05; c.stroke(leaf);
    c.beginPath(); c.moveTo(-27,4); c.quadraticCurveTo(-5,-2,22,-3);
    c.strokeStyle="#7c6844"; c.stroke();
    c.lineWidth=.76; c.strokeStyle="#f6deb0"; c.beginPath();
    for(const xx of [-12,-4,4,12]) {
      c.moveTo(xx,0); c.lineTo(xx+5,-5.5);
      c.moveTo(xx+2,.5); c.lineTo(xx+7,3.4);
    }
    c.stroke(); c.restore();
  }

  drawTarget(target,time) {
    if(!target || target.opacity<=0) return;
    const c=this.ctx,u=this.unit,x=target.x*this.w,y=target.y*this.h;
    const age=time-target.lastHit;
    const response=age<2 ? Math.sin(age*Math.PI)*Math.exp(-age*1.7) : 0;
    const turn=this.reduced.matches ? 0 : response;
    c.save(); c.globalAlpha=target.opacity;
    if(target.kind==="ripple") {
      const rx=target.width*u, ry=target.height*u;
      this.ellipse(x,y+u,rx,ry,0,TAU,"rgba(44,75,73,.8)",2.2);
      this.ellipse(x,y,rx,ry,-.55,3.85,"#ede6c6",1.8);
      this.ellipse(x,y,rx,ry,4.05,5.53,"#e3dec2",1.2);
      const breath=this.reduced.matches ? 0 : Math.sin(time*.8)*1.8*u;
      this.ellipse(x,y,rx*.74+breath,ry*.74,1.4,5.3,"rgba(241,228,186,.70)",.95);
    } else if(target.kind==="pair") {
      const gap=(34+13*turn)*u;
      this.drawLeaf(x-gap,y+2*u,-.4-turn*.55,.75*u);
      this.drawLeaf(x+gap,y-2*u,.3+turn*.55,.8*u);
      this.ellipse(x,y+2*u,19*u,6*u,.08,2.89,"rgba(238,232,201,.54)",1);
    } else {
      this.ellipse(x,y+2*u,30*u,8*u,.15,2.96,"rgba(242,231,195,.65)",1);
      const sway=target.kind==="leaf" && !this.reduced.matches ? .045*Math.sin(time*.28) : 0;
      this.drawLeaf(x,y,-.18+sway+turn*.85,u);
    }
    c.restore();
  }

  drawBearing(game) {
    const c=this.ctx,u=this.unit, pull=game.charge;
    if(pull?.backwards) return;
    const length=(35+50*game.strength())*u;
    c.save();
    const launch=game.launchPosition(game.strength());
    c.translate(launch.x*this.w,launch.y*this.h-5*u);
    c.rotate(game.bearing);
    c.beginPath();c.moveTo(0,-13*u);c.lineTo(0,-length);
    c.moveTo(-3.5*u,-length+6*u);c.lineTo(0,-length);c.lineTo(3.5*u,-length+6*u);
    c.lineCap="round";c.strokeStyle="rgba(39,57,53,.8)";c.lineWidth=3*u;c.stroke();
    c.strokeStyle="#f3e8cb";c.lineWidth=1.2*u;c.stroke();c.restore();
    if(pull?.kind==="pointer") {
      const a=pull.anchor, p=pull.current;
      c.save(); c.strokeStyle="rgba(244,239,217,.72)"; c.lineWidth=1*u;
      c.beginPath(); c.moveTo(a.x*this.w,a.y*this.h); c.lineTo(p.x*this.w,p.y*this.h);c.stroke();
      this.ellipse(a.x*this.w,a.y*this.h,4*u,3*u,0,TAU,"#f1e8d4",1.2);
      c.restore();
    }
  }

  flightPose(leg,age) {
    const t=clamp(age/leg.duration,0,1);
    return {x:mix(leg.from.x,leg.to.x,t)*this.w,ground:mix(leg.from.y,leg.to.y,t)*this.h,
      lift:4*t*(1-t)*leg.height*this.h+(1-t)*leg.startOffset*this.unit,
      radius:mix(leg.startSize,leg.endSize,t)*this.unit};
  }
  render(game) {
    const c=this.ctx,u=this.unit;
    c.clearRect(0,0,this.w,this.h);
    const quiet=game.mode==="done" ? .25 : 1;
    this.drawWater(this.swellTime,quiet);
    this.drawEffects();
    this.drawTarget(game.target,game.sceneTime);
    this.floats.draw(game.sceneTime,this.progress,this.reduced.matches);
    this.drawLedge();
    const showBank=game.mode==="opening" || game.mode==="playing";
    if (showBank && !game.flight) {
      const arrive=smooth(0,.32,game.bankAge);
      const charge=game.strength();
      const launch=game.launchPosition(charge);
      const ground=launch.y*this.h;
      const x=launch.x*this.w-(1-arrive)*13*u;
      const angle=-.10+(game.visualAim-.5)*.30-charge*.35;
      if(game.mode==="playing" && (game.charge || game.keyboardAim)) this.drawBearing(game);
      c.globalAlpha=arrive;
      this.drawStone(x,ground-(5+charge*6)*u,ground,31*u,angle,charge);
      c.globalAlpha=1;
    }
    if (game.flight) {
      const f=game.flight,leg=f.legs[f.index];
      const p=this.flightPose(leg,f.age);
      this.drawStone(p.x,p.ground-p.lift,p.ground,p.radius,Math.sin(f.age*13+f.index)*.14-.09,0);
    }
  }
}
