"use strict";

class CoveAudio {
  constructor() {
    this.muted=false;
    try { this.muted=localStorage.getItem("stillwater.muted")==="true"; } catch {}
    this.active=false;
    this.nextBird=7;
    this.sleepTimer=0;
  }
  init() {
    if (this.ctx) return;
    const Audio=window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try { this.ctx=new Audio(); } catch { return; }
    const ctx=this.ctx;
    this.master=ctx.createGain();
    this.master.gain.value=0;
    this.master.connect(ctx.destination);
    const count=Math.round(ctx.sampleRate*4);
    this.noise=ctx.createBuffer(1,count,ctx.sampleRate);
    const samples=this.noise.getChannelData(0);
    const rand=randomSequence(1279);
    let brown=0;
    for(let i=0;i<count;i++) {
      const white=rand()*2-1;
      brown=(brown+.045*white)/1.025;
      samples[i]=brown*2.4+white*.14;
    }
    const blend=Math.round(ctx.sampleRate*.09);
    for(let i=0;i<blend;i++) samples[count-blend+i]=mix(samples[count-blend+i],samples[0],i/blend);
    const bed=ctx.createBufferSource();
    bed.buffer=this.noise; bed.loop=true;
    this.filter=ctx.createBiquadFilter();
    this.filter.type="lowpass"; this.filter.frequency.value=1200; this.filter.Q.value=.4;
    this.wash=ctx.createGain(); this.wash.gain.value=.10;
    bed.connect(this.filter).connect(this.wash).connect(this.master);
    bed.start();
  }
  activate(active, userGesture=false) {
    this.active=active;
    if (userGesture && active && !this.muted) this.init();
    if (!this.ctx) return;
    clearTimeout(this.sleepTimer);
    const ctx=this.ctx, on=active && !this.muted;
    const now=ctx.currentTime, gain=this.master.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else { const current=gain.value; gain.cancelScheduledValues(now); gain.setValueAtTime(current,now); }
    if (on) {
      ctx.resume().catch(()=>{});
      gain.linearRampToValueAtTime(.54,now+.18);
    } else {
      gain.linearRampToValueAtTime(0,now+.06);
      this.sleepTimer=setTimeout(()=>{
        if ((!this.active || this.muted) && ctx.state==="running") ctx.suspend().catch(()=>{});
      },75);
    }
  }
  toggle() {
    this.muted=!this.muted;
    try { localStorage.setItem("stillwater.muted",String(this.muted)); } catch {}
    this.activate(this.active,true);
  }
  tone(start,length,from,to,volume,pan) {
    const ctx=this.ctx, osc=ctx.createOscillator(), env=ctx.createGain();
    osc.frequency.setValueAtTime(from,start);
    osc.frequency.exponentialRampToValueAtTime(to,start+length*.82);
    env.gain.setValueAtTime(.0001,start);
    env.gain.exponentialRampToValueAtTime(volume,start+.009);
    env.gain.exponentialRampToValueAtTime(.0001,start+length);
    osc.connect(env);
    let last=env;
    if(ctx.createStereoPanner) {
      last=ctx.createStereoPanner(); last.pan.value=clamp(pan,-.8,.8); env.connect(last);
    }
    last.connect(this.master);
    osc.onended=()=>{osc.disconnect(); env.disconnect(); if(last!==env)last.disconnect();};
    osc.start(start); osc.stop(start+length+.015);
  }
  tick(x,size,sink,progress) {
    if(!this.ctx || this.muted || !this.active || this.ctx.state!=="running") return;
    const ctx=this.ctx, now=ctx.currentTime, pan=(x-.5)*1.35;
    const vol=.12*size, pitch=sink ? 380 : 640;
    this.tone(now,sink ? .19 : .12,pitch*(.91+size*.14),pitch*.36,vol,pan);
    this.tone(now+.020,.10,pitch*.59,pitch*.83,vol*.28,pan);
    const src=ctx.createBufferSource(), env=ctx.createGain();
    const filter=ctx.createBiquadFilter();
    src.buffer=this.noise;
    filter.type="bandpass"; filter.frequency.value=mix(2300,920,progress); filter.Q.value=.8;
    env.gain.setValueAtTime(.0001,now);
    env.gain.linearRampToValueAtTime(.32*size,now+.007);
    env.gain.exponentialRampToValueAtTime(.0001,now+.096);
    src.connect(filter); filter.connect(env); env.connect(this.master);
    src.onended=()=>{src.disconnect();filter.disconnect();env.disconnect();};
    src.start(now,.4); src.stop(now+.11);
  }
  update(time,progress,birds) {
    if (!this.ctx || !this.active || this.muted || this.ctx.state!=="running") return;
    const now=this.ctx.currentTime;
    const breath=(Math.sin(time*.71)+Math.sin(time*.39)*.45+1.45)/2.9;
    this.wash.gain.setTargetAtTime((.073+.077*breath)*(1-progress*.69),now,.21);
    this.filter.frequency.setTargetAtTime(mix(1420,580,progress)+210*breath,now,.28);
    if (birds && time>=this.nextBird) {
      const pan=-.57+Math.sin(time)*.17;
      this.tone(now,.21,1900,2430,.018*(1-progress*.75),pan);
      this.tone(now+.28,.26,2250,1750,.012*(1-progress*.75),pan);
      this.nextBird=time+mix(12,64,progress)+Math.random()*9;
    }
  }
}
