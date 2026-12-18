const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const {computePullback:compute,computeStory,storyLayout,buildPullbackKeyframes,compactTrack}=vm.runInNewContext(html.slice(html.indexOf('function computePullback('),
  html.indexOf('// END pull-back geometry'))+';({computePullback,computeStory,storyLayout,buildPullbackKeyframes,compactTrack})');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} should equal ${b}`);
for(const [width,height] of [[375,667],[390,844],[768,1024],[1366,768],[1440,900],
  [2560,1080],[844,390],[1920,440],[3440,1440]]){
  const at=p=>compute(p,{width,height});
  test(`framing, aperture coverage and lens at ${width}x${height}`,()=>{
    const start=at(0),end=at(1),a=start.aperture;
    assert.ok(a.x<=-3.99 && a.y<=-3.99 && a.x+a.w>=width+3.99 && a.y+a.h>=height+3.99);
    const base=Math.max(width/2000,height/1125);
    near(start.skyScale,base);
    near(start.skyX,(width-2000*base)/2);
    near(start.skyY,(height-1125*base)*(width<=700 ? .5 : .52));
    near(end.x*2+1376*end.scale,width);
    near(end.y*2+768*end.scale,height);
    near(1376*end.scale,Math.min(1376,width*(width<=700 && height>width ? .86 : .5),height*.76*1376/768));
    let previous=start.scale;
    for(let i=0;i<=250;i++){
      const p=i/250,g=at(p),a=g.aperture;
      assert.ok(g.scale<=previous);previous=g.scale;
      near(Math.log(g.scale/start.scale),Math.log(end.scale/start.scale)*p*p*(3-2*p));
      // At the top the opening extends beyond the screen. Check every exposed
      // pixel plus the two-pixel bleed beneath all four anti-aliased edges.
      assert.ok(g.skyX<=Math.max(0,a.x-2)+1e-8 && g.skyY<=Math.max(0,a.y-2)+1e-8);
      assert.ok(g.skyX+2000*g.skyScale>=Math.min(width,a.x+a.w+2)-1e-8);
      assert.ok(g.skyY+1125*g.skyScale>=Math.min(height,a.y+a.h+2)-1e-8);
      assert.ok(g.exposure>=0 && g.exposure<=.64);
    }
    const sunX=(end.skyX+.365*2000*end.skyScale-end.aperture.x)/end.aperture.w;
    const sunY=(end.skyY+.30*1125*end.skyScale-end.aperture.y)/end.aperture.h;
    assert.ok(sunX>.20 && sunX<.45 && sunY>.25 && sunY<.5);
  });
}
const {driftRate,cloudLight,lightAt}=vm.runInNewContext(html.slice(html.indexOf('function lightAt('),
  html.indexOf('let daylight,'))+';({driftRate,cloudLight,lightAt})');

test('original sky loops with nonlinear deceleration and no blackout',()=>{
  assert.match(html,/<video[^>]*loop muted playsinline/);
  assert.doesNotMatch(html,/mask-halftone|loop-mask|data-act/);
  near(driftRate(0),1.36);
  near(driftRate(6),.34);
  near(driftRate(600),.34);
  assert.ok(driftRate(0)-driftRate(2)>driftRate(2)-driftRate(4));
  for(let s=0;s<7;s+=.1) assert.ok(driftRate(s)>=driftRate(s+.1));
});

test('window reflection tracks the encoded loop continuously',()=>{
  near(cloudLight(0),cloudLight(1));
  assert.ok(cloudLight(.7)>.9);
  for(let i=0;i<=100;i++)assert.ok(cloudLight(i/100)>=0 && cloudLight(i/100)<=1);
});

test('local light varies continuously throughout the day including midnight',()=>{
  let prev=lightAt(0);
  for(let m=1;m<=1440;m++){
    const next=lightAt(m%1440/60);
    assert.ok(next.level>=.88 && next.level<=1.025);
    assert.ok(Math.abs(next.level-prev.level)<.01);
    assert.ok(next.rgb.every((v,i)=>Math.abs(v-prev.rgb[i])<4));
    prev=next;
  }
  assert.ok(lightAt(12).level>lightAt(7).level && lightAt(7).level>lightAt(22).level);
  assert.ok(lightAt(17).rgb[0]>lightAt(17).rgb[2]);
  assert.ok(lightAt(23).rgb[0]<lightAt(23).rgb[2]);
});

test('toolbar changes preserve the room scale and meet the current crop on return',()=>{
  const width=390,height=750,largeHeight=844;
  for(const visibleHeight of [690,750,844]){
    const at=p=>compute(p,{width,height,visibleHeight,largeHeight});
    const offset=(visibleHeight-height)/2;
    near(at(0).skyScale,visibleHeight/1125);
    near(at(0).skyY+offset,0);
    for(const p of [.05,.3,.6,1]){
      const g=at(p);
      near(g.scale,compute(p,{width,height,largeHeight}).scale);
      assert.ok(g.skyY+offset<=Math.max(0,g.aperture.y+offset-2)+1e-8);
      assert.ok(g.skyY+offset+1125*g.skyScale>=Math.min(visibleHeight,g.aperture.y+offset+g.aperture.h+2)-1e-8);
    }
  }
});

test('the print finish develops only in the last 32% of the pull-back',()=>{
  for(const [p,expected] of [[0,0],[.5,0],[.68,0],[.76,.15625],[.84,.5],[1,1]])
    near(compute(p,{width:1440,height:900}).plateFinish,expected);
});

test('the editorial voice and aside enter on distinct beats',()=>{
  const at=q=>computeStory(q,{maxLift:125});
  const start=at(0),mid=at(.45),end=at(1);
  near(start.lift,0);near(start.line1Opacity,0);near(start.line2Opacity,0);
  near(start.line1Y,16);near(start.line2Y,14);assert.equal(start.interactive,false);
  assert.ok(mid.lift>0 && mid.lift<125 && mid.line1Opacity>mid.line2Opacity);
  near(at(.18).line1Opacity,0);near(at(.46).line2Opacity,0);
  near(at(.62).line1Opacity,1);near(at(.92).line2Opacity,1);
  near(end.lift,125);near(end.line1Y,0);near(end.line2Y,0);
  assert.equal(at(.349).interactive,false);assert.equal(at(.35).interactive,true);
  for(const q of [.44,.45,1]){
    const note=computeStory(q,{maxLift:125,reduced:true}),shown=q>=.45;
    near(note.lift,shown ? 125 : 0);near(note.line1Opacity,Number(shown));
    near(note.line2Opacity,Number(shown));assert.equal(note.interactive,shown);
  }
});

test('settled composition protects the note on normal and shallow viewports',()=>{
  for(const [width,height,storyH] of [[1440,900,147],[390,844,160],[844,390,128],[1920,440,191]]){
    const end=compute(1,{width,height}),roomH=768*end.scale;
    const {gap,maxLift}=storyLayout(height,roomH,storyH,44,28);
    const top=end.y-computeStory(1,{maxLift}).lift;
    const noteTop=top+roomH+gap;
    assert.ok(maxLift>=0 && noteTop>46 && noteTop+storyH<=height-28+1e-8);
    if(roomH+gap+storyH<=height-72) assert.ok(top>=44);
    else near(noteTop+storyH,height-28);
  }
});

test('ScrollTimeline keyframes preserve endpoints, strict offsets, and exposure',()=>{
  const viewport={width:1440,height:900,visibleHeight:900,largeHeight:900,positionY:.52};
  const end=compute(1,viewport);
  const kf=buildPullbackKeyframes(viewport,1260,720,120,end.scale);
  for(const [name,list] of Object.entries(kf)){
    assert.equal(list[0].offset,0,`${name} starts at 0`);
    assert.equal(list.at(-1).offset,1,`${name} ends at 1`);
    for(let i=1;i<list.length;i++) assert.ok(list[i].offset>list[i-1].offset,`${name} offsets strictly increase`);
  }
  assert.equal(kf.sky[0].transform,'matrix(1,0,0,1,0,0)');
  assert.equal(kf.scene[0].opacity,0);
  assert.equal(kf.scene.at(-1).opacity,1);
  assert.equal(kf.rim[0].opacity,0);
  assert.equal(kf.rim.at(-1).opacity,1);
  assert.equal(kf.primary[0].opacity,0);
  assert.equal(kf.primary.at(-1).opacity,1);
  assert.equal(kf.aside[0].opacity,0);
  assert.equal(kf.aside.at(-1).opacity,1);
  near(kf.exposure[0].opacity,.64);
  near(kf.exposure.at(-1).opacity,0);
});

test('scroll tracks remove only interior samples from identical runs',()=>{
  const track=[
    [0,'translateY(0px)',0],[.1,'translateY(0px)',0],[.2,'translateY(0px)',0],
    [.3,'translateY(0px)',1],[.4,'translateY(0px)',1],[.5,'translateY(0px)',1],
    [.6,'translateY(4px)',1],[.7,'translateY(4px)',1],[1,'translateY(4px)',1],
  ].map(([offset,transform,opacity])=>({offset,transform,opacity}));
  assert.deepEqual(Array.from(compactTrack(track)),[track[0],track[2],track[3],track[5],track[6],track[8]]);
});

test('second stop covers desktop and fits touch, third stop retains the note framing',()=>{
  for(const [width,height,touch] of [[1920,948,false],[1440,900,false],[390,844,true],[844,390,true]]){
    const view={width,height,touch};
    const room=compute(1,view,{storyProgress:0});
    if(touch){
      near(room.scale,Math.min(width*.94/1376,height*.94/768));
      assert.ok(room.x>0 && room.y>0);
    }else assert.ok(room.x<0 && room.y<0);
    const end=compute(1,view);
    const tracks=buildPullbackKeyframes(view,720,420,100,end.scale);
    const stop=tracks.frame.find(f=>f.offset===720/1140);
    near(Number(stop.transform.slice(7).split(',')[0]),room.scale);
    near(Number(tracks.frame.at(-1).transform.slice(7).split(',')[0]),end.scale);
    assert.ok(room.scale>end.scale);
  }
});
