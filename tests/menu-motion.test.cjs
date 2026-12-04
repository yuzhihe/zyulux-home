// Run with: node --test tests/menu-motion.test.cjs (no dependencies).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf('function createLandscapeMotion('),html.indexOf('    function prepareMotion('));

function fixture(W=390,H=844,dpr=1) {
  const records=[],listeners=new Map(),classes=new Set();let reads=0,observer,removed=false;
  const viewport={W,H};
  const style=()=>({removeProperty(key){delete this[key.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())];}});
  const center={style:style()},zoom={style:style(),parentElement:center};
  const image={naturalWidth:W<=700?960:2200,naturalHeight:1464,style:style(),parentElement:zoom,
    addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  const landscape={style:style()};
  function animate(frames,options){
    const animation={target:this,frames,options,startTime:document.timeline.currentTime,
      get currentTime(){return document.timeline.currentTime-this.startTime;},
      cancelled:false,cancel(){this.cancelled=true;}};
    records.push(animation);return animation;
  }
  image.animate=landscape.animate=center.animate=zoom.animate=animate;
  const metrics={setAttribute(){},getBoundingClientRect(){reads++;
    const mobile=viewport.W<=700;
    const quantize=x=>Math.floor(x*64)/64;
    return {left:10,top:10,width:quantize(mobile?viewport.W-20:.7305*viewport.W-10),
      height:quantize(mobile?.59*viewport.H-10:viewport.H-20)};
  },remove(){removed=true;}};
  const stage={append(){},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)},
    getBoundingClientRect(){reads++;return {left:0,top:0,width:viewport.W,height:viewport.H};}};
  const document={timeline:{currentTime:0},createElement:()=>metrics};
  const context={document,performance:{now:()=>document.timeline.currentTime},
    CSS:{supports:()=>true},window:{devicePixelRatio:dpr,ResizeObserver:true},
    ResizeObserver:class{constructor(fn){observer=this;this.callback=fn;}observe(){}disconnect(){this.disconnected=true;}}};
  const create=vm.runInNewContext(source+';createLandscapeMotion',context);
  const motion=create(stage,landscape,image,false);
  return {motion,records,document,image,landscape,center,zoom,viewport,listeners,classes,
    active:()=>records.filter(a=>!a.cancelled),
    setDpr:value=>{context.window.devicePixelRatio=value;},
    resize:()=>observer.callback(),get reads(){return reads;},get removed(){return removed;}};
}

function easing(x,[x1,y1,x2,y2]=[.22,1,.36,1]) {
  if(x<=0)return 0;if(x>=1)return 1;
  let a=0,b=1;
  for(let n=0;n<60;n++){
    const t=(a+b)/2,v=3*(1-t)**2*t*x1+3*(1-t)*t*t*x2+t**3;
    if(v<x)a=t;else b=t;
  }
  const t=(a+b)/2;return 3*(1-t)**2*t*y1+3*(1-t)*t*t*y2+t**3;
}
const numbers=s=>s.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi).map(Number);
function interpolate(animation,time,property) {
  const offset=Math.min(1,Math.max(0,time/animation.options.duration)),frames=animation.frames;
  let i=1;while(i<frames.length-1&&frames[i].offset<offset)i++;
  const a=frames[i-1],b=frames[i],linear=(offset-a.offset)/(b.offset-a.offset);
  const f=a.easing?.startsWith('cubic-bezier') ? easing(linear,numbers(a.easing)) : linear;
  const va=numbers(a[property]),vb=numbers(b[property]);
  return va.map((v,j)=>v+(vb[j]-v)*f);
}
function position(f,animations,time) {
  const sample=(el,property)=> {
    const animation=animations.find(a=>a.target===el);
    return animation ? interpolate(animation,time,property) : numbers(el.style[property]);
  };
  const [x,y,s]=sample(f.image,'transform'),[cx,cy]=sample(f.center,'transform'),[z]=sample(f.zoom,'transform');
  return [s*z*f.image.naturalWidth,s*z*f.image.naturalHeight,cx+z*x,cy+z*y,...sample(f.landscape,'clipPath')];
}

for(const [W,H,dpr] of [[375,667,3],[390,844,3],[412,915,2.625],[1363,936,1],[844,390,2]]) {
  test(`cover, crop and independent timing match the intended motion at ${W}x${H} DPR ${dpr}`,()=>{
    const f=fixture(W,H,dpr);f.motion.setOpen(true);
    const [imageAnimation,centerAnimation,zoomAnimation,clipAnimation]=f.records;
    assert.equal(imageAnimation.options.duration,500);
    assert.equal(clipAnimation.options.duration,500);
    assert.ok(imageAnimation.frames.length<=4,'the cover track only needs a keyframe at a change of fit axis');
    assert.equal(centerAnimation.frames.length,3);
    assert.equal(zoomAnimation.frames.length,2);
    assert.equal(clipAnimation.frames.length,3);
    const iw=f.image.naturalWidth,ih=f.image.naturalHeight;
    const cw=Math.floor((W<=700?W-20:.7305*W-10)*64)/64;
    const ch=Math.floor((W<=700?.59*H-10:H-20)*64)/64;
    let worst=0;
    for(let time=0;time<=500;time+=.5){
      const g=easing(time/420),z=1+.055*easing(time/500),w=W+(cw-W)*g,h=H+(ch-H)*g;
      const k=Math.max(w/iw,h/ih),s=k*z,x=10*g,y=10*g,py=W<=700?.5:.52;
      const expected=[s*iw,s*ih,x+w/2-s*iw/2,y+(1-z)*h/2+z*py*(h-k*ih),y,W-x-w,H-y-h,x,8*g];
      const actual=position(f,f.records,time);
      for(let i=0;i<expected.length;i++)worst=Math.max(worst,Math.abs(actual[i]-expected[i]));
    }
    assert.ok(worst*dpr<.00001,`maximum interpolation error ${worst*dpr} physical px`);
    assert.equal(f.reads,2,'no layout reads while preparing or running a toggle');
  });
}

test('changing pixel ratio does not increase keyframes and a layout resize updates the crop',()=>{
  const f=fixture();
  const play=open=>{
    f.motion.setOpen(open);
    const active=f.active();
    f.document.timeline.currentTime+=500;
    active[0].onfinish();
    return active.map(a=>a.frames);
  };
  const initial=play(true);
  play(false);
  const repeat=play(true);
  assert.deepEqual(repeat,initial);
  play(false);
  f.setDpr(3);
  const highDpr=play(true);
  assert.deepEqual(highDpr,initial);
  play(false);
  f.viewport.W=412;
  f.resize();
  const resized=play(true);
  assert.notDeepEqual(resized,highDpr);
});

test('rapid reversals start at the currently displayed position and cancel superseded work',()=>{
  const f=fixture();f.motion.setOpen(true);let currentTime=0;
  for(let i=0;i<60;i++){
    const old=f.active();
    const elapsed=20+[0,25,60,100,10][i%5];currentTime+=elapsed;
    const oldPosition=position(f,old,currentTime-old[0].startTime);
    f.document.timeline.currentTime=currentTime;f.motion.setOpen(i%2!==0);
    const next=f.active(),newPosition=position(f,next,0);
    for(let j=0;j<oldPosition.length;j++)assert.ok(Math.abs(newPosition[j]-oldPosition[j])<.00001);
    assert.ok(old.every(a=>a.cancelled));
    assert.ok(next.length<=4);
    assert.ok(next[0].options.duration<=500);
  }
  assert.equal(f.reads,2,'rapid input never forces layout');
  f.active()[0].onfinish();
  assert.equal(f.records.filter(a=>!a.cancelled).length,0);
});

test('reversing before the browser starts playback does not jump ahead on the wall clock',()=>{
  const f=fixture();const initial=f.image.style.transform;f.motion.setOpen(true);
  for(const animation of f.records)Object.defineProperty(animation,'currentTime',{get:()=>0});
  f.document.timeline.currentTime=450;f.motion.setOpen(false);
  assert.equal(f.image.style.transform,initial);
  assert.equal(f.records.length,4,'an unstarted open can return directly to its displayed closed state');
  assert.equal(f.records.filter(a=>!a.cancelled).length,0);
});

test('resize and image source replacement preserve the current animation instead of restarting it',()=>{
  const f=fixture();f.motion.setOpen(true);
  f.document.timeline.currentTime=200;f.viewport.W=844;f.viewport.H=390;
  f.image.naturalWidth=2200;f.resize();
  const active=f.active(),current=active[0];
  assert.equal(current.options.duration,300);
  assert.equal(current.startTime,200);
  assert.equal(f.image.style.width,'2200px');
  for(let elapsed=0;elapsed<=300;elapsed+=5) {
    const time=200+elapsed,g=easing(time/420),z=1+.055*easing(time/500);
    const cw=Math.floor((.7305*844-10)*64)/64,w=844+(cw-844)*g,h=390-20*g;
    const k=Math.max(w/2200,h/1464),s=k*z;
    const expected=[s*2200,s*1464,10*g+w/2-s*2200/2,10*g+(1-z)*h/2+z*.52*(h-k*1464)];
    const actual=position(f,active,elapsed);
    for(let i=0;i<expected.length;i++) assert.ok(Math.abs(actual[i]-expected[i])<.00001);
  }
  const reads=f.reads;f.document.timeline.currentTime=250;f.motion.setOpen(false);
  assert.equal(f.reads,reads);
});

test('cleanup removes effects, observers, temporary geometry and inline overrides',()=>{
  const f=fixture();f.motion.setOpen(true);f.motion.destroy();
  assert.ok(f.removed);assert.ok(!f.classes.has('motion-ready'));
  assert.equal(f.records.filter(a=>!a.cancelled).length,0);
  assert.equal(f.listeners.size,0);
  for(const key of ['width','height','transform'])assert.equal(f.image.style[key],undefined);
  assert.equal(f.landscape.style['clip-path'],undefined);
  assert.equal(f.landscape.style.clipPath,undefined);
  assert.equal(f.center.style.transform,undefined);
  assert.equal(f.zoom.style.transform,undefined);
  const count=f.records.length;f.motion.setOpen(false);assert.equal(f.records.length,count);
  f.resize();assert.equal(f.records.length,count,'a queued resize cannot resurrect a destroyed animation');
});

function pageFixture({unsupported=false,loaded=true}={}) {
  const f=fixture(),events={},media={matches:false,addEventListener(_,fn){this.change=fn;}},timers=[];
  // Destroy the isolated renderer before running the actual page initialization.
  f.motion.destroy();
  const metrics={setAttribute(){},getBoundingClientRect:()=>({left:10,top:10,width:370,height:487.953125}),remove(){}};
  const image=f.image;image.complete=loaded;if(!loaded)image.naturalWidth=0;
  if(unsupported)image.animate=undefined;
  const stage={classList:{add:x=>f.classes.add(x),remove:x=>f.classes.delete(x),toggle(x,on){on?f.classes.add(x):f.classes.delete(x);}},
    append(){},getBoundingClientRect:()=>({left:0,top:0,width:390,height:844})};
  const nav={inert:true},attributes={};
  const toggle={setAttribute:(k,v)=>attributes[k]=v,addEventListener:(k,v)=>events[k]=v,focus(){events.focused=true;}};
  const landscape=f.landscape;landscape.querySelector=()=>image;landscape.addEventListener=()=>{};
  const document={timeline:{currentTime:0},createElement:()=>metrics,
    getElementById:id=>({stage,menuToggle:toggle,navigation:nav,landscape}[id]),addEventListener:(k,v)=>events[k]=v};
  const context=vm.createContext({document,performance:{now:()=>document.timeline.currentTime},
    window:{matchMedia:()=>media,ResizeObserver:true,devicePixelRatio:1},CSS:{supports:()=>true},
    ResizeObserver:class{observe(){}disconnect(){}},
    setTimeout:(fn,delay)=>{timers.push({fn,delay});return timers.length;},clearTimeout(){}});
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
  return {f,media,document,events,attributes,nav,timers,run:code=>vm.runInContext(code,context)};
}

test('changing reduced-motion preference cleans up an active effect and restores native controls',()=>{
  const p=pageFixture();assert.ok(p.f.classes.has('motion-ready'));
  p.events.click();assert.equal(p.attributes['aria-expanded'],'true');assert.equal(p.nav.inert,false);
  p.media.matches=true;p.media.change();
  assert.ok(!p.f.classes.has('motion-ready'));assert.equal(p.f.image.style.transform,undefined);
  assert.equal(p.f.records.filter(a=>!a.cancelled).length,0);
  p.events.keydown({key:'Escape'});
  assert.equal(p.attributes['aria-expanded'],'false');assert.equal(p.nav.inert,true);assert.ok(p.events.focused);
  p.media.matches=false;p.media.change();p.document.timeline.currentTime=1200;
  p.timers.at(-1).fn();assert.ok(p.f.classes.has('motion-ready'));
});

test('unsupported animation APIs keep the original menu functional',()=>{
  const p=pageFixture({unsupported:true});assert.ok(!p.f.classes.has('motion-ready'));
  p.events.click();assert.equal(p.attributes['aria-expanded'],'true');assert.equal(p.nav.inert,false);
  p.events.click();assert.equal(p.attributes['aria-expanded'],'false');assert.equal(p.nav.inert,true);
});

test('a late image load does not replace a native transition in progress',()=>{
  const p=pageFixture({loaded:false});assert.ok(!p.f.classes.has('motion-ready'));
  p.document.timeline.currentTime=200;p.events.click();
  p.f.image.naturalWidth=960;p.run('prepareMotion()');
  assert.ok(!p.f.classes.has('motion-ready'));assert.equal(p.timers.at(-1).delay,550);
  p.document.timeline.currentTime=1000;p.timers.at(-1).fn();
  assert.ok(p.f.classes.has('motion-ready'));assert.equal(p.f.records.filter(a=>!a.cancelled).length,0);
});
