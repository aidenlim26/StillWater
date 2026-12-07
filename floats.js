"use strict";

// Positions and impulses use reference pixels. Projection into the cove happens
// at the last step, so Retina scaling does not change the mass or the drag.
class CoveFloats {
  constructor(scene) {
    this.scene=scene;
    this.specs=[
      {id:"buoy", x:.455, y:.354, rx:12, ry:7, height:43, mass:1.75, scale:1.09},
      {id:"teal", x:.68, y:.370, rx:30, ry:10, height:27, mass:1.05, scale:1.20},
      {id:"birch", x:.345, y:.397, rx:31, ry:10, height:27, mass:.85, scale:1.24}
    ];
    this.sprites=this.specs.map(s=>this.paint(s.id));
    this.reset();
  }
  reset() {
    this.bodies=this.specs.map((s,i)=>({...s,index:i,dx:0,dy:0,vx:0,vy:0,roll:0,spin:0,
      swellX:0,swellY:0,swellLift:0,swellTilt:0,bob:0,verticalSpeed:0,wet:0}));
  }
  position(body) {
    const s=this.scene;
    return {x:body.x*s.w+(body.dx+body.swellX)*s.unit,
      y:body.y*s.h+(body.dy+body.swellY)*s.unit};
  }
  // Exact underdamped spring solution. The mooring, roll and buoyancy
  // therefore settle at the same pace on slow and fast displays.
  spring(body,position,velocity,damping,frequency,dt) {
    const decay=Math.exp(-damping*dt), cosine=Math.cos(frequency*dt), sine=Math.sin(frequency*dt);
    const x=body[position],v=body[velocity],b=(v+damping*x)/frequency;
    const next=x*cosine+b*sine;
    body[position]=next*decay;
    body[velocity]=decay*(frequency*(b*cosine-x*sine)-damping*next);
  }
  tick(dt) {
    if(dt<0) return;
    for(const b of this.bodies) {
      if(b.id==="buoy") {
        this.spring(b,"dx","vx",1.25,1.55,dt);
        this.spring(b,"dy","vy",1.25,1.55,dt);
      } else {
        // A loose decoy carries momentum first, then drifts back with the cove's current.
        this.spring(b,"dx","vx",.62,.40,dt);
        this.spring(b,"dy","vy",.62,.40,dt);
      }
      const s=this.scene;
      const wave=s.swellAt(b.x+b.dx*s.unit/s.w,b.y+b.dy*s.unit/s.h,s.swellTime);
      const freedom=b.id==="buoy" ? .30 : 1;
      const motion=s.swellStrength;
      b.swellX=wave.side*17*motion*freedom;
      b.swellY=wave.surge*12*motion*freedom;
      b.swellLift=-wave.lift*2.2*motion;
      b.swellTilt=wave.side*.044*motion;
      // Leave enough open water on the shoreward part of each orbit for the
      // player to repeat a throw, including after several strikes or a resize.
      const p=this.position(b);
      const y=clamp(p.y,(s.farWater+.008)*s.h,(s.origin.y-s.nearThrowDepth-.007)*s.h);
      const reach=(s.origin.y*s.h-y)*Math.tan(s.maxBearing-.01);
      const x=clamp(p.x,Math.max(.10*s.w,s.origin.x*s.w-reach),Math.min(.90*s.w,s.origin.x*s.w+reach));
      if(x!==p.x){b.dx+=(x-p.x)/s.unit;b.vx*=.5;}
      if(y!==p.y){b.dy+=(y-p.y)/s.unit;b.vy*=.5;}
      this.spring(b,"roll","spin",1.85,5.4,dt);
      this.spring(b,"bob","verticalSpeed",2.0,6.7,dt);
      b.wet=Math.max(0,b.wet-dt);
    }
  }
  contact(x,y,lift,radius) {
    const s=this.scene,u=s.unit;
    for(const b of this.bodies) {
      const p=this.position(b);
      const k=b.scale*u;
      const height=lift+(b.bob+b.swellLift)*u;
      // Account for the stone's lower edge and the projected face of each
      // hull. A skim through a drawn duck should feel like contact.
      if(height>b.height*k+8*u+radius*.40) continue;
      const nx=(p.x-x)/(b.rx*k+6*u+radius*.80);
      const ny=(p.y-y)/(b.ry*k+5*u+radius*.38);
      if(nx*nx+ny*ny<=1) return {body:b,nx,ny};
      const screenY=y-lift;
      const faceY=p.y+(b.bob+b.swellLift)*u-b.height*k*.43;
      const faceX=(p.x-x)/(b.rx*k+radius*.70);
      const faceHeight=(faceY-screenY)/(b.height*k*.53+radius*.38);
      if(Math.abs(ny)<2.2 && faceX*faceX+faceHeight*faceHeight<=1)
        return {body:b,nx:faceX,ny:clamp(ny,-1,1)};
    }
    return null;
  }
  strike(hit,vx,vy) {
    const b=hit.body,speed=Math.max(1,Math.hypot(vx,vy));
    const impulse=clamp(speed/this.scene.unit*.22,35,148)/b.mass;
    const side=clamp(hit.nx*1.5,-1,1);
    b.vx+=impulse*(side*.86+vx/speed*.28);
    b.vy+=impulse*(hit.ny*.30+vy/speed*.45);
    b.spin+=impulse*(side*.026+vx/speed*.006);
    b.verticalSpeed+=Math.min(32,impulse*.30);b.wet=2;
  }
  wave(b,nx,ny,amplitude) {
    b.verticalSpeed-=4.8*amplitude;
    b.spin+=nx*.12*amplitude;
    b.vx+=nx*.85*amplitude;b.vy+=ny*.48*amplitude;
  }
  paint(id) {
    const art=buffer(336,256),c=art.getContext("2d");
    c.translate(168,200);c.scale(4,4);
    const path=(data,fill,stroke,width=.7)=>{
      const shape=new Path2D(data);c.fillStyle=fill;c.fill(shape);
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(shape);}
    };
    if(id==="buoy") {
      path("M-2 -35 L-1 -45 Q0 -47 1 -45 L2 -34 Z","#494e48","#454a45");
      path("M-6 -29 Q-6 -34 -3 -36 L3 -36 Q6 -33 6 -29 L8 -17 Q14 -9 12 -3 Q8 2 -4 2 Q-14 1 -13 -5 Q-13 -10 -8 -17 Z","#ad5642","#545a4d",1.1);
      path("M-7 -25 Q0 -22 7 -25 L8 -18 Q0 -15 -8 -18 Z","#e5dac0");
      path("M-11 -6 Q0 -2 12 -7 L11 -3 Q5 2 -5 1 Q-11 0 -11 -2 Z","#6c4c3c");
      path("M-5 -29 Q-3 -31 -2 -27 L-4 -11 L-8 -7 Z","rgba(255,211,153,.45)");
      c.beginPath();c.ellipse(0,-36,3.5,1.4,0,0,TAU);c.fillStyle="#605f4b";c.fill();
    } else {
      if(id==="birch")c.scale(-1,1);
      const green=id==="teal",edge="#4c5146";
      path("M-26 -10 Q-21 -15 -12 -16 Q-2 -20 13 -14 Q20 -14 29 -18 L25 -12 L32 -13 Q28 -4 15 -1 Q-11 5 -25 -2 Q-29 -5 -26 -10 Z",
        green?"#c4af8e":"#dfc79b",edge,1.15);
      path("M-25 -5 Q-10 0 5 -3 Q19 -5 27 -10 Q22 -2 10 0 Q-14 4 -25 -2 Z",green?"#76694f":"#978569");
      path("M-23 -5 Q-30 -7 -25 -14 Q-22 -17 -22 -20 Q-26 -23 -24 -27 Q-23 -32 -17 -31 Q-10 -31 -9 -25 Q-9 -20 -14 -17 Q-17 -14 -12 -12 Q-15 -5 -23 -5 Z",green?"#36544a":"#a1815b",edge,.9);
      path("M-22 -29 Q-17 -32 -12 -27 L-11 -24 Q-17 -28 -23 -25 Z",green?"#607c65":"#c5a678");
      path("M-25 -25 L-35 -22 Q-36 -21 -33 -20 L-23 -21 Z","#bc9258",edge,.65);
      path("M-20 -14 Q-17 -14 -13 -12 L-14 -10 Q-21 -10 -22 -12 Z",green?"#e2d4b0":"#d7bd94");
      path("M-11 -13 Q-3 -16 7 -13 Q13 -11 22 -13 Q17 -7 7 -5 Q-7 -3 -11 -9 Z",green?"#817f65":"#b09a76","#84785d",.7);
      c.strokeStyle=green?"#b6ac8d":"#d4bc95";c.lineWidth=.65;
      for(let i=0;i<3;i++){c.beginPath();c.moveTo(-7+i*2,-11+i*1.5);c.quadraticCurveTo(2,-6+i,13+i*2,-11+i);c.stroke();}
      c.fillStyle="#292f28";c.beginPath();c.arc(-21,-26,1.25,0,TAU);c.fill();
      c.fillStyle="#f0dcb4";c.fillRect(-21.6,-26.7,.65,.65);
    }
    // Stipple confined to the painted silhouette gives the props the same
    // matte surface as the bank. The texture is baked once.
    const rand=randomSequence(id==="buoy"?19:41);
    c.globalCompositeOperation="source-atop";
    for(let i=0;i<1100;i++){
      c.fillStyle=rand()>.5?"rgba(248,227,180,.15)":"rgba(65,68,53,.14)";
      c.fillRect(rand()*82-41,rand()*51-48,rand()*1.1+.15,.4);
    }
    return art;
  }
  draw(time,progress,reduced) {
    const s=this.scene,c=s.ctx,u=s.unit;
    const ordered=this.bodies.slice().sort((a,b)=>this.position(a).y-this.position(b).y);
    for(const b of ordered) {
      const p=this.position(b),sprite=this.sprites[b.index],k=b.scale*u;
      const breeze=(1-.83*smooth(.12,.84,progress))*(reduced?.12:1);
      const phase=time*.93+b.index*2.7;
      const bob=(b.bob+b.swellLift)*u;
      const tilt=clamp(b.roll,-.56,.56)+b.swellTilt;
      c.save();c.translate(p.x,p.y);
      // Reflected horizontal bands break up around the hull as it moves.
      c.save();c.globalAlpha=.20;
      for(let y=0;y<17;y+=3) {
        const sourceY=200-(y+2)*6;
        const drift=Math.sin(y*.9+phase)*(breeze+b.wet)*u;
        c.drawImage(sprite,0,sourceY,336,12,-42*k+drift,y*k,84*k,2*k);
      }
      c.restore();
      s.ellipse(0,1.6*k,(b.rx+3)*k,(b.ry+.5)*k,.08,3.08,"rgba(232,225,199,.62)",1);
      if(b.wet>.07) s.ellipse(0,2*k,(b.rx+8)*k,(b.ry+3)*k,.2,2.75,"rgba(235,229,203,"+(b.wet*.18)+")",1);
      c.translate(0,bob);c.rotate(tilt);
      c.drawImage(sprite,-42*k,-50*k,84*k,64*k);c.restore();
    }
  }
}
