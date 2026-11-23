const page = document.querySelector('#lost');
const sceneElement = document.querySelector('#scene');
const computer = document.querySelector('.computer');
const crt = document.querySelector('#crt');
const message = document.querySelector('.message');
const windowClose = crt.querySelector('.close');
const address = crt.querySelector('.address');
const {origin, pathname, search, hash, href} = location;
address.querySelector('.address-origin').textContent = origin;
address.querySelector('.address-path').textContent = pathname + search + hash;
address.title = href;
address.setAttribute('aria-label', href);
const commands = crt.querySelector('.commands');
const progress = crt.querySelector('.progress');
const result = crt.querySelector('.result');
const status = crt.querySelector('.status span');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const digits = {
  '4': ['0000110','0001110','0011110','0110110','1100110','1111111','0000110','0000110','0000110'],
  '0': ['0111110','1100011','1100011','1100111','1101111','1111011','1110011','1100011','0111110'],
};
const face = [
  '11111111111','10000000001','10010001001','10010001001','10000000001','10000100001',
  '10001100001','10000000001','10001110001','10010001001','11111111111',
];

function pixelArt(rows, ink) {
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = ink;
  rows.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '1') ctx.fillRect(x, y, 1, 1);
  }));
  return canvas;
}

const hand = [
  '...##..........',
  '..#++#.........',
  '..#++#.........',
  '..#++#.........',
  '..#++####......',
  '..#++#++###....',
  '..#++#++#++##..',
  '..#++#++#++#+#.',
  '###++#++#++#+#.',
  '#++++++++++++#.',
  '.#+++++++++++#.',
  '..#+++++++++#..',
  '...#++++++++#..',
  '....#++++++#...',
  '....#++++++#...',
  '....########...',
];

const number = digits['4'].map((row, y) => [row, digits['0'][y], row].join('0'));
crt.querySelector('.code').append(pixelArt(number, '#595b59'));
crt.querySelector('.sad-face').append(pixelArt(face, '#565956'));

let model;
let phase = 'wide';
let busy = false;
let operation = 0;
let pointer;
let ignoreNextClick = false;
const pose = {yaw:0, pitch:0};
const limitPitch = pitch => Math.max(-.26, Math.min(.61, pitch));
const wait = ms => new Promise(resolve => setTimeout(resolve, reduced.matches ? 0 : ms));
const clamp = t => Math.max(0, Math.min(1,t));
const ease = t => t*t*(3-2*t);
const between = (value, start, end) => ease(clamp((value-start)/(end-start)));

async function openScreen() {
  if (phase !== 'wide') return;
  phase = 'moving';
  computer.inert = true;
  page.classList.add('zooming');
  message.inert = true;
  if (model) await model.move(true);
  page.classList.replace('zooming', 'expanded');
  crt.inert = false;
  phase = 'close';
  windowClose.focus({preventScroll:true});
}

async function closeScreen() {
  if (phase !== 'close') return;
  phase = 'moving';
  operation++;
  crt.inert = true;
  page.classList.replace('expanded', 'zooming');
  if (model) await model.move(false);
  resetScreen();
  page.classList.remove('zooming','returning');
  message.inert = false;
  computer.inert = false;
  phase = 'wide';
  computer.focus({preventScroll:true});
}

function setSearching(label) {
  busy = true;
  result.textContent = label;
  status.textContent = label;
  commands.hidden = true;
  progress.hidden = false;
  crt.setAttribute('aria-busy','true');
}

function resetScreen() {
  operation++;
  crt.classList.remove('powering-off');
  result.textContent = '';
  status.textContent = 'Document: 404 Not Found';
  commands.hidden = false;
  progress.hidden = true;
  crt.removeAttribute('aria-busy');
  busy = false;
}

async function retry() {
  if (phase !== 'close' || busy) return;
  const current = ++operation;
  setSearching('Searching the web…');
  await wait(1150);
  if (current !== operation) return;
  result.textContent = 'Still no sign of that page.';
  status.textContent = 'Document: 404 Not Found';
  commands.hidden = false;
  progress.hidden = true;
  crt.removeAttribute('aria-busy');
  busy = false;
  crt.querySelector('.commands button').focus({preventScroll:true});
}

async function goHome(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (phase !== 'close' || busy) return;
  const current = ++operation;
  setSearching('Heading home…');
  await wait(850);
  if (current !== operation) return;
  crt.classList.add('powering-off');
  await wait(330);
  if (current !== operation) return;
  location.assign(new URL('./', location.href));
}

addEventListener('pageshow', event => {
  if (event.persisted && busy) resetScreen();
});

computer.addEventListener('click', event => {
  if (event.detail && ignoreNextClick) return;
  openScreen();
});
computer.addEventListener('pointerdown', event => {
  if (phase !== 'wide' || !event.isPrimary || event.button !== 0) return;
  ignoreNextClick = Boolean(model && !model.hit(event.clientX,event.clientY));
  if (ignoreNextClick) return;
  pointer = {x:event.clientX, y:event.clientY, id:event.pointerId};
  computer.setPointerCapture(event.pointerId);
});
computer.addEventListener('pointermove', event => {
  if (!pointer || pointer.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (Math.hypot(dx, dy) > 6) ignoreNextClick = true;
  if (ignoreNextClick && model) {
    pose.yaw = (pose.yaw + dx * .012) % (2 * Math.PI);
    pose.pitch = limitPitch(pose.pitch + dy * .009);
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    model.rotate(pose);
  }
});
const release = event => {
  if (pointer?.id === event.pointerId) pointer = undefined;
};
computer.addEventListener('pointerup', release);
computer.addEventListener('pointercancel', release);
computer.addEventListener('lostpointercapture', release);
computer.addEventListener('keydown', event => {
  if (phase !== 'wide' || !model) return;
  const steps = {ArrowLeft:[-.12,0], ArrowRight:[.12,0], ArrowUp:[0,.10], ArrowDown:[0,-.10]};
  const step = steps[event.key];
  if (!step) return;
  event.preventDefault();
  pose.yaw = (pose.yaw + step[0]) % (2 * Math.PI);
  pose.pitch = limitPitch(pose.pitch + step[1]);
  model.rotate(pose);
});

page.addEventListener('click', event => {
  if (phase === 'close' && !crt.contains(event.target)) closeScreen();
});
windowClose.addEventListener('click', closeScreen);
crt.querySelector('[data-action=back]').addEventListener('click', closeScreen);
crt.querySelectorAll('[data-action=retry]').forEach(button => button.addEventListener('click', retry));
crt.querySelector('[data-action=home]').addEventListener('click', goHome);
crt.querySelector('.home').addEventListener('click', goHome);
addEventListener('keydown', event => {
  if (event.key === 'Escape') closeScreen();
});

function makeModel() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {alpha:true});
  if (!ctx) return;
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.className='scene-shadow';
  const shadowCtx = shadowCanvas.getContext('2d');
  if (!shadowCtx) return;
  sceneElement.append(shadowCanvas,canvas);

  const frontZ = 1.08;
  const glassZ = .925;
  const screenY = 1.91;
  const screenWidth = 1.526;
  const screenHeight = 1.077;
  const grain = document.createElement('canvas');
  grain.width = grain.height = 96;
  const grainContext = grain.getContext('2d');
  const pixels = grainContext.createImageData(96,96);
  let seed = 71;
  for (let i=0;i<pixels.data.length;i+=4) {
    seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
    const shade = seed >>> 31 ? 255 : 0;
    pixels.data.set([shade,shade,shade,(seed >>> 28) & 7],i);
  }
  grainContext.putImageData(pixels,0,0);
  const texture = ctx.createPattern(grain,'repeat');
  let width, height, centerX, centerY, size, ratio, project;
  let hitFaces = [];
  let shadowVisible = false;
  const projected = new Map();
  let zoom = 0;
  let screenZoom = 0;
  let angle = 0;
  let tilt = 0;
  let beam = 0;
  let phosphor = 0;


  const plastic = [205,196,175];
  const rearPlastic = [203,194,173];
  const darkPlastic = [160,151,132];
  const front = (x,y)=>[x,y,frontZ];
  const glass = (x,y)=>[x,y,glassZ+.044*(1-(2*x/screenWidth)**2)*(1-(2*(y-screenY)/screenHeight)**2)];
  const screenOpening = [-.889,1.246,1.778,1.332,.059];
  const driveOpening = [.027,.775,.805,.118,.021];
  const rearPanel = (x,y)=>[-x,y,-1.160];
  const body = [];
  const light = [-.39,.74,.55];
  const screenRing = (w,h,r,z)=>ring(0,screenY,w,h,r,z);
  const badge = [
    '...........##...',
    '..........###...',
    '.........###....',
    '....###.####....',
    '..############..',
    '.############...',
    '############....',
    '############....',
    '############....',
    '#############...',
    '.##############.',
    '.##############.',
    '..############..',
    '...##########...',
    '....####.###....',
  ];
  const badgeColors=['#598047','#598047','#598047','#598047','#598047','#aaa249','#aaa249','#bc8744','#bc8744','#b4654e','#b4654e','#965f73','#965f73','#53778a','#53778a'];

  function ring(x,y,w,h,r,z) {
    const points = [];
    for (let corner=0;corner<4;corner++) {
      const cx=x+(corner===0||corner===3?1:-1)*(w/2-r);
      const cy=y+(corner<2?1:-1)*(h/2-r);
      for (let step=0;step<=5;step++) {
        const a=(corner+step/5)*Math.PI/2;
        points.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r,z]);
      }
    }
    return points;
  }

  function normal(points) {
    const [a,b,c]=points;
    const u=b.map((v,i)=>v-a[i]), v=c.map((v,i)=>v-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...n);
    return n.map(value=>value/length);
  }

  function colorFor(n,tint) {
    const facing=Math.max(0,n.reduce((sum,v,i)=>sum+v*light[i],0));
    const exposure=.70+.33*facing+.07*Math.max(0,n[2]);
    return 'rgb('+tint.map(value=>Math.round(value*exposure)).join(',')+')';
  }

  function connect(list, from, to, tint, inward=false) {
    for (let i=0;i<from.length;i++) {
      const j=(i+1)%from.length;
      const points=[from[i],to[i],to[j],from[j]];
      if (inward) points.reverse();
      const n=normal(points);
      const plane=n[0]*points[0][0]+n[1]*points[0][1]+n[2]*points[0][2];
      list.push({points,n,plane,fill:colorFor(n,tint)});
    }
  }

  function shell(list, sections, tint) {
    const rings=sections.map(args=>ring(...args));
    for (let i=1;i<rings.length;i++) connect(list,rings[i-1],rings[i],tint);
    return rings;
  }

  // Cross-sections follow the two molded parts and the parting line between them.
  const frontEdges=shell(body, [
    [0,1.475,1.84,2.405,.102,frontZ],
    [0,1.471,1.95,2.48,.107,1.062],
    [0,1.462,2.025,2.535,.115,1.024],
    [0,1.446,2.051,2.577,.126,.968],
    [0,1.443,2.054,2.585,.128,.805],
    [0,1.443,2.046,2.575,.125,.748],
  ],plastic);
  const rearEdges=shell(body,[
    [0,1.443,2.032,2.562,.124,.744],
    [0,1.442,2.054,2.578,.128,.701],
    [0,1.432,2.016,2.555,.124,-.958],
    [0,1.417,1.98,2.515,.12,-1.102],
    [0,1.380,1.875,2.414,.109,-1.160],
  ],rearPlastic);
  const foot=[];
  const footEdges=shell(foot,[
    [0,.143,1.90,.221,.067,1.025],
    [0,.139,2.010,.251,.070,.969],
    [0,.136,2.030,.256,.073,.890],
    [0,.127,1.982,.242,.071,-.990],
    [0,.129,1.870,.219,.066,-1.090],
  ],darkPlastic);

  const bodyAbove=[...foot,...body];
  const bodyBelow=[...body,...foot];

  const section=(box,z)=>ring(box[0]+box[2]/2,box[1]+box[3]/2,box[2],box[3],box[4],z);
  const screenLip=section(screenOpening,frontZ);
  const screenSeat=screenRing(1.635,1.205,.058,.877);
  const screenMask=screenRing(1.604,1.171,.065,.898);
  const glassEdge=screenRing(screenWidth,screenHeight,.072,glassZ);
  const driveLip=section(driveOpening,frontZ);
  const driveSeat=ring(.433,.834,.710,.070,.012,.953);
  const driveSlit=ring(.437,.840,.608,.025,.009,1.003);
  const handleLip=ring(0,2.335,.94,.352,.055,-1.160);
  const handleWell=ring(0,2.405,.78,.195,.032,-.985);
  const handleWalls=[];
  connect(handleWalls,handleLip,handleWell,rearPlastic);
  const handleGrip=(x,y)=>[-x,y,-1.071];
  const screenWalls=[];
  const driveWalls=[];
  connect(screenWalls,screenLip,screenSeat,plastic,true);
  connect(screenWalls,screenSeat,screenMask,[75,73,64],true);
  connect(screenWalls,screenMask,glassEdge,[43,45,42],true);
  connect(driveWalls,driveLip,driveSeat,plastic,true);

  function projectVertex(point) {
    let xy=projected.get(point);
    if (!xy) {
      xy=project(...point);
      projected.set(point,xy);
    }
    return xy;
  }

  function trace(points) {
    ctx.moveTo(...projectVertex(points[0]));
    for (let i=1;i<points.length;i++) ctx.lineTo(...projectVertex(points[i]));
    ctx.closePath();
  }

  function polygon(points,fill,join=false) {
    ctx.beginPath();
    trace(points);
    ctx.fillStyle=fill;
    ctx.fill();
    if (join) {
      ctx.lineJoin='round';
      ctx.lineWidth=.85;
      ctx.strokeStyle=fill;
      ctx.stroke();
    }
  }

  function facePanel(points,fill,holes=[]) {
    ctx.beginPath();
    trace(points);
    for (const hole of holes) trace(hole);
    ctx.fillStyle=fill;
    ctx.fill('evenodd');
    ctx.fillStyle=texture;
    ctx.fill('evenodd');
  }

  function shape(map, x, y, w, h, radius) {
    const r = Math.min(radius, w/2, h/2);
    const to = (u,v) => project(...map(u,v));
    const move = (u,v) => ctx.moveTo(...to(u,v));
    const line = (u,v) => ctx.lineTo(...to(u,v));
    const curve = (u,v,x2,y2) => ctx.quadraticCurveTo(...to(u,v),...to(x2,y2));
    ctx.beginPath();
    move(x+r,y); line(x+w-r,y); curve(x+w,y,x+w,y+r);
    line(x+w,y+h-r); curve(x+w,y+h,x+w-r,y+h);
    line(x+r,y+h); curve(x,y+h,x,y+h-r);
    line(x,y+r); curve(x,y,x+r,y);
    ctx.closePath();
  }

  function plate(map,x,y,w,h,r,paint) {
    shape(map,x,y,w,h,r);
    ctx.fillStyle = paint;
    ctx.fill();
  }

  function gradient(map,x,y,w,h,colors) {
    const top = project(...map(x+w*.10,y+h));
    const bottom = project(...map(x+w*.78,y));
    const paint = ctx.createLinearGradient(...top,...bottom);
    colors.forEach((color,i)=>paint.addColorStop(i/(colors.length-1),color));
    return paint;
  }

  const shadowOutline=[[-.84,0,.73],[.82,0,.91],[2.45,0,-.35],[3.20,0,-1.28],[1.73,0,-1.47],[.51,0,-1.06],[-.91,0,-.71]];
  function shadow() {
    const opacity=(1-between(zoom,.02,.65))*clamp((tilt+.22)*4);
    if (!opacity) {
      if (shadowVisible) shadowCanvas.style.opacity='0';
      shadowVisible=false;
      return;
    }
    shadowVisible=true;
    // The soft ground shadow has its own low-resolution layer. Avoid running
    // a blur filter for every shape drawn on the full-resolution model.
    shadowCanvas.style.opacity=opacity.toFixed(3);
    shadowCtx.clearRect(0,0,width,height);
    shadowCtx.fillStyle='#00000070';
    shadowCtx.beginPath();
    shadowCtx.moveTo(...project(...shadowOutline[0],false));
    for (let i=1;i<shadowOutline.length;i++) {
      shadowCtx.lineTo(...project(...shadowOutline[i],false));
    }
    shadowCtx.fill();
    const [x,y]=project(.27,0,.20,false);
    const radius=size*.55;
    shadowCtx.save();
    shadowCtx.translate(x,y);
    shadowCtx.scale(1,.21);
    const contact=shadowCtx.createRadialGradient(0,0,0,0,0,radius);
    contact.addColorStop(0,'#00000094');
    contact.addColorStop(1,'#00000000');
    shadowCtx.fillStyle=contact;
    shadowCtx.fillRect(-radius,-radius,2*radius,2*radius);
    shadowCtx.restore();
  }

  function screenPixels(rows, colors, map, x, y, w, h) {
    const stepX=w/rows[0].length, stepY=h/rows.length;
    for (const [pixel, color] of Object.entries(colors)) {
      ctx.beginPath();
      rows.forEach((row,j)=>{
        for (let i=0;i<row.length;) {
          if (row[i] !== pixel) { i++; continue; }
          const left=x+i*stepX;
          while (row[i] === pixel) i++;
          const right=x+i*stepX;
          const top=y-j*stepY, bottom=top-stepY;
          ctx.moveTo(...project(...map(left,top)));
          ctx.lineTo(...project(...map(right,top)));
          ctx.lineTo(...project(...map(right,bottom)));
          ctx.lineTo(...project(...map(left,bottom)));
          ctx.closePath();
        }
      });
      ctx.fillStyle=color;
      ctx.fill();
    }
  }

  function drawDisplay() {
    const x=-screenWidth/2;
    const y=screenY-screenHeight/2;
    const [cx,cy]=project(...glass(0,screenY+.22));
    const [edgeX,edgeY]=project(...glass(screenWidth/2,y));
    const radius=Math.max(1,Math.hypot(edgeX-cx,edgeY-cy));
    function paintGlass(colors, opacity) {
      const glow=ctx.createRadialGradient(cx,cy+radius*.15,radius*.03,cx,cy,radius);
      colors.forEach((color,i)=>glow.addColorStop([0,.56,1][i],color));
      ctx.globalAlpha=opacity;
      polygon(glassEdge,glow);
    }

    ctx.save();
    if (phosphor<1) paintGlass(['#76877f','#4c5b55','#242b28'],1);
    if (phosphor>0) paintGlass(['#e8f0e6','#d5e1d7','#9fad9f'],phosphor);
    ctx.beginPath();
    trace(glassEdge);
    ctx.clip();

    const windowProgress=between(screenZoom,.16,.92);
    const art=(rows,colors,left,top,w,h)=>
      screenPixels(rows,colors,glass,x+left*screenWidth,y+(1-top)*screenHeight,w*screenWidth,h*screenHeight);

    const idleInk=between(phosphor,.52,1)*(1-between(screenZoom,.04,.23));
    if (idleInk>0) {
      ctx.globalAlpha=idleInk;
      art(number,{'1':'#172022'},.276,.273,.447,.226);
      art(face,{'1':'#3b4443'},.455,.543,.09,.122);
      art(hand,{'#':'#202625','+':'#f0f2e5'},.707,.52,15/512,16/342);
    }

    if (windowProgress>0) {
      const width=screenWidth, height=screenHeight;
      ctx.globalAlpha=between(screenZoom,.17,.42);
      plate(glass,x+width*.038,y+height*.868,width*.924,height*.073,.005,'#edf0e9');
      ctx.lineWidth=.8;
      ctx.strokeStyle='#555d54';
      // Historical Mac window zoom: a short trail of growing outlines drawn on the glass.
      for (let i=3;i>=0;i--) {
        const size=clamp(windowProgress-i*.11);
        if (!size) continue;
        const w=width*(.09+.81*size);
        const h=height*(.06+.72*size);
        ctx.globalAlpha=(i===0?.64:.24)*(1-between(windowProgress,.76+i*.015,1));
        shape(glass,-w/2,screenY-height*.035-h/2,w,h,0);
        ctx.stroke();
      }
      ctx.globalAlpha=between(windowProgress,.76,1)*.67;
      plate(glass,x+width*.05,y+height*.075,width*.90,height*.78,0,'#f4f5ed');
    }

    if (beam>0 && phosphor<1) {
      ctx.globalAlpha=beam*(1-phosphor);
      const w=screenWidth*(.15+.80*beam);
      plate(glass,-w/2,screenY-.004,w,.008+phosphor*.023,.004,'#effff0');
    }

    if (phosphor>0) {
      ctx.globalAlpha=phosphor;
      ctx.beginPath();
      for(let i=1;i<42;i++) {
        const line=y+i*screenHeight/42;
        ctx.moveTo(...project(...glass(x,line)));
        ctx.lineTo(...project(...glass(x+screenWidth,line)));
      }
      ctx.strokeStyle='#576f7816';
      ctx.lineWidth=.65;
      ctx.stroke();
    }
    ctx.restore();
  }

  function render() {
    if (!width || !height) return;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,width,height);
    const focal = height/(2*Math.tan(17*Math.PI/180));
    const wideDistance = 3.29*focal/size;
    const closeHeight = Math.min(.655*height,.848*width*screenHeight/screenWidth);
    const closeDistance = focal*screenHeight/closeHeight;
    const mix = (a,b,t)=>a+(b-a)*t;
    const distance = 1/mix(1/wideDistance,1/closeDistance,zoom);
    const t = zoom * distance/closeDistance;
    const zTarget = glassZ*t;
    const yTarget = mix(1.40,screenY,t);
    const pitchSin=Math.sin(tilt), pitchCos=Math.cos(tilt);
    const eyeY=yTarget+distance*pitchSin, eyeZ=zTarget+distance*pitchCos;
    const cos=Math.cos(angle), sin=Math.sin(angle);
    const originX=mix(centerX,width/2,t), originY=mix(centerY,height/2,t);
    project = (x,y,z,rotates=true) => {
      const rx=rotates ? cos*x+sin*z : x;
      const rz=rotates ? -sin*x+cos*z : z;
      const vy=y-eyeY, vz=rz-eyeZ;
      const depth=-(vy*pitchSin+vz*pitchCos);
      const scale=focal/Math.max(.025,depth);
      const py=vy*pitchCos-vz*pitchSin;
      return [originX+rx*scale,originY-py*scale];
    };
    projected.clear();
    shadow();
    hitFaces = [];

    // Test each face against the camera in model coordinates without
    // rotating its normal and first vertex on every frame.
    const modelEyeX=-sin*eyeZ, modelEyeZ=cos*eyeZ;
    const forward=modelEyeZ>frontZ;
    const backward=modelEyeZ<rearEdges.at(-1)[0][2];
    const visibleBody=eyeY<.27?bodyBelow:bodyAbove;
    for (const {points,n,plane,fill} of visibleBody) {
      if (n[0]*modelEyeX+n[1]*eyeY+n[2]*modelEyeZ<=plane) continue;
      polygon(points,fill,true);
      if (zoom===0) hitFaces.push(points.map(projectVertex));
    }

    if (forward) {
      if (zoom === 0) hitFaces.push(frontEdges[0].map(projectVertex), footEdges[0].map(projectVertex));
      const panel=frontEdges[0];
      facePanel(panel,gradient(front,-.91,.27,1.82,2.4,['#dcd3bd','#cfc4ad','#bcb39f']),[screenLip,driveLip]);
      // Draw the glass and slot before the sloped walls so they disappear behind the lip at an angle.
      ctx.save();
      ctx.beginPath();
      trace(screenLip);
      ctx.clip();
      drawDisplay();
      for (const {points,fill} of screenWalls) polygon(points,fill,true);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      trace(driveLip);
      ctx.clip();
      polygon(driveSeat,'#958b75');
      for (const {points,fill} of driveWalls) polygon(points,fill,true);
      polygon(driveSlit,'#292721');
      ctx.restore();
      plate(front,.835,.810,.017,.017,.009,'#524e41');
      plate(front,-.767,.461,.102,.105,.013,'#b5ab94');
      plate(front,-.762,.466,.092,.096,.009,'#d8cdb3');
      badge.forEach((row,i)=>screenPixels([row],{'#':badgeColors[i]},front,-.753,.548-i*.0048,.074,.0048));
      const footFront=(x,y)=>[x,y,1.025];
      facePanel(footEdges[0],gradient(footFront,-.94,.035,1.88,.22,['#c8bda4','#9e9580']));
      plate(footFront,.647,.074,.176,.108,.022,gradient(footFront,.647,.074,.176,.108,['#9d9279','#cabfa5']));
      plate(footFront,.691,.091,.095,.071,.012,'#464032');
      plate(footFront,.704,.113,.069,.045,.006,'#25251f');
    }
    for (const sign of [-1,1]) {
      if (sign*modelEyeX<=1.005) continue;
      const side=(u,v)=>[sign*(1.019-u*.011),v,-u];
      for(let i=0;i<9;i++) {
        const y=.345+i*.038;
        plate(side,.39,y-.007,.486,.023,.009,'#a39c87');
        plate(side,.40,y,.466,.012,.006,'#504c3e');
      }
    }
    if (backward) {
      const rear=rearPanel;
      const back=rearEdges.at(-1);
      if (zoom === 0) hitFaces.push(back.map(projectVertex));
      facePanel(back,gradient(rear,-.93,.17,1.86,2.41,['#beb59f','#aaa18b','#928974']),[handleLip]);
      ctx.save();
      ctx.beginPath();
      trace(handleLip);
      ctx.clip();
      polygon(handleWell,'#3d392d');
      for(const {points,fill} of handleWalls) polygon(points,fill,true);
      plate(handleGrip,-.379,2.429,.758,.086,.020,'#736b55');
      ctx.restore();
      for (let i=0;i<7;i++) {
        const y=2.17+i*.037;
        for (const x of [-.826,.487]) {
          plate(rear,x,y-.007,.339,.026,.009,'#b1a68d');
          plate(rear,x+.009,y,.321,.013,.005,'#625b49');
        }
      }
      plate(rear,-.80,1.90,.52,.079,.012,'#8d8470');
      plate(rear,-.10,.68,.62,.61,.021,'#c4bba3');
      plate(rear,-.08,1.186,.34,.011,.004,'#8e8673');
      plate(rear,-.08,1.152,.24,.008,.003,'#8e8673');
      plate(rear,.565,.66,.225,1.16,.026,'#91866c');
      plate(rear,.586,1.236,.182,.557,.017,'#aa9e82');
      plate(rear,.615,1.005,.104,.162,.019,'#595448');
      plate(rear,.592,.72,.172,.187,.022,'#37372e');
      plate(rear,-.80,.255,1.60,.158,.029,'#8b826d');
      for (const [x,w] of [[-.70,.205],[-.426,.29],[-.082,.205],[.181,.205]]) {
        plate(rear,x,.288,w,.079,.012,'#bbb6a4');
        plate(rear,x+.022,.302,w-.044,.050,.009,'#434539');
        for(let pin=0;pin<5;pin++) {
          plate(rear,x+.037+pin*(w-.073)/4,.326,.009,.009,.003,'#8d8c78');
        }
      }
      plate(rear,.427,.301,.061,.061,.030,'#34352e');
      plate(rear,-.78,.512,.039,.218,.011,'#534e3f');
      facePanel(footEdges.at(-1), '#9b927d');
    }
    if (eyeY<.014) {
      const bottom=(x,z)=>[x,.008,z];
      plate(bottom,-.965,-1.06,1.93,2.09,.093,'#726c5d');
      for (const x of [-.85,.72]) for (const z of [-.89,.77]) {
        plate(bottom,x,z,.13,.13,.027,'#393b37');
      }
    }

    if (zoom>.91) {
      const [left,top]=project(-screenWidth/2,screenY+screenHeight/2,glassZ);
      const [right,bottom]=project(screenWidth/2,screenY-screenHeight/2,glassZ);
      const reveal=between(screenZoom,.91,1);
      const x=(left+right-width)/2, y=(top+bottom-height)/2;
      crt.style.transform='translate('+x.toFixed(3)+'px,'+y.toFixed(3)+'px) scale('+((bottom-top)/closeHeight).toFixed(5)+')';
      crt.style.setProperty('--crt-reveal',reveal.toFixed(4));
    } else if (crt.style.getPropertyValue('--crt-reveal')!=='0') {
      crt.style.setProperty('--crt-reveal','0');
    }
  }

  function resize() {
    const bounds=sceneElement.getBoundingClientRect();
    const hit=computer.getBoundingClientRect();
    width=bounds.width;
    height=bounds.height;
    centerX=hit.left-bounds.left+hit.width/2;
    centerY=hit.top-bounds.top+hit.height/2;
    size=hit.height;
    ratio=Math.min(devicePixelRatio,1.6);
    canvas.width=Math.round(width*ratio);
    canvas.height=Math.round(height*ratio);
    shadowCanvas.width=Math.ceil(width/2);
    shadowCanvas.height=Math.ceil(height/2);
    shadowCtx.setTransform(shadowCanvas.width/width,0,0,shadowCanvas.height/height,0,0);
    shadowCanvas.style.setProperty('--shadow-blur',Math.max(3,size*.022)+'px');
    const closeHeight=Math.min(.655*height,.848*width*screenHeight/screenWidth);
    crt.style.setProperty('--crt-w',(closeHeight*screenWidth/screenHeight)+'px');
    crt.style.setProperty('--crt-h',closeHeight+'px');
    render();
  }

  let animationFrame=0;
  let finishAnimation;
  function animate(ms, frame) {
    cancelAnimationFrame(animationFrame);
    finishAnimation?.();
    finishAnimation=undefined;
    if (reduced.matches || document.hidden) {
      frame(1);
      render();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      finishAnimation=resolve;
      let start;
      function step(now) {
        start ??= now;
        const p = document.hidden ? 1 : Math.min((now-start)/ms,1);
        frame(p);
        render();
        if (p < 1) animationFrame=requestAnimationFrame(step);
        else {
          animationFrame=0;
          finishAnimation=undefined;
          resolve();
        }
      }
      animationFrame=requestAnimationFrame(step);
    });
  }

  function move(close) {
    phosphor=1;
    const startAngle=angle;
    const startTilt=tilt;
    const endAngle=close ? 0 : pose.yaw;
    const endTilt=close ? 0 : pose.pitch;
    const angleChange=Math.atan2(Math.sin(endAngle-startAngle),Math.cos(endAngle-startAngle));
    return animate(close?740:660,p => {
      // Settle the face slightly ahead of the final push. On exit, let the
      // browser UI disappear before pulling the camera away from the glass.
      const turn=close?between(p,0,.78):between(p,.34,1);
      zoom=close?between(p,.025,1):1-between(p,.13,1);
      screenZoom=close?zoom:1-between(p,0,.92);
      angle=startAngle+angleChange*turn;
      tilt=startTilt+(endTilt-startTilt)*turn;
      if (!close) page.classList.toggle('returning', p>=.68);
    });
  }

  let pendingRotation = 0;
  function rotateModel({yaw,pitch}) {
    phosphor=1;
    tilt=pitch;
    angle=yaw;
    if (pendingRotation) return;
    cancelAnimationFrame(animationFrame);
    animationFrame=0;
    finishAnimation?.();
    finishAnimation=undefined;
    pendingRotation=requestAnimationFrame(() => {
      pendingRotation=0;
      if (!animationFrame) render();
    });
  }

  new ResizeObserver(resize).observe(sceneElement);
  async function boot() {
    page.classList.add('has-model');
    if (reduced.matches) {
      rotateModel(pose);
      resize();
      return;
    }
    resize();
    await animate(1160,p => {
      beam=between(p,.12,.32);
      phosphor=between(p,.25,.58);
      const q=clamp((p-.14)/.86);
      const rock=q===1?0:Math.sin(q*Math.PI)**2;
      angle=-.070*rock;
      tilt=.038*rock;
    });
  }
  function hit(clientX,clientY) {
    const bounds=canvas.getBoundingClientRect();
    const x=clientX-bounds.left,y=clientY-bounds.top;
    return hitFaces.some(points=>{
      const sides=points.map(([ax,ay],i)=>{
        const [bx,by]=points[(i+1)%points.length];
        return (bx-ax)*(y-ay)-(by-ay)*(x-ax);
      });
      return sides.every(side=>side>=0) || sides.every(side=>side<=0);
    });
  }
  return {move,rotate:rotateModel,boot,hit};
}

model = makeModel();
model?.boot();
