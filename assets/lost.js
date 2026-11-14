const page = document.querySelector('#lost');
const sceneElement = document.querySelector('#scene');
const computer = document.querySelector('.computer');
const crt = document.querySelector('#crt');
const message = document.querySelector('.message');
const returnToModel = document.querySelector('.return-to-model');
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
let retryCount = 0;
let busy = false;
let operation = 0;
let pointer;
let ignoreNextClick = false;
const pose = {yaw:-.54, pitch:.20};
const limitPitch = pitch => Math.max(-.26, Math.min(.61, pitch));
const wait = ms => new Promise(resolve => setTimeout(resolve, reduced.matches ? 0 : ms));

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
  returnToModel.hidden = false;
  returnToModel.focus({preventScroll:true});
}

async function closeScreen() {
  if (phase !== 'close') return;
  phase = 'moving';
  returnToModel.hidden = true;
  crt.inert = true;
  resetScreen();
  page.classList.replace('expanded', 'zooming');
  if (model) await model.move(false);
  page.classList.remove('zooming');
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
  retryCount++;
  if (retryCount % 2 === 0) {
    crt.classList.add('powering-off');
    await wait(440);
    if (current !== operation) return;
    crt.classList.remove('powering-off');
  }
  result.textContent = retryCount % 2 ? 'Checked under the couch. Just crumbs.' : 'Still no sign of that page.';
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

returnToModel.addEventListener('click', closeScreen);
crt.querySelector('.close').addEventListener('click', closeScreen);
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
  sceneElement.append(canvas);

  const frontZ = .94;
  const screenY = 1.94;
  const screenWidth = 1.385;
  const screenHeight = 1.02;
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
  let zoom = 0;
  let angle = 0;
  let tilt = 0;
  let power = 0;
  let interrupted = false;

  const faces = [
    {map:(u,v,d)=>[u,v,d], normal:[0,0,1], palette:['#dfd9cc','#bfb8a9','#a29c90'], detail:'front'},
    {map:(u,v,d)=>[d,v,-u], normal:[1,0,0], palette:['#a6a093','#827f74','#68685e'], detail:'side'},
    {map:(u,v,d)=>[-u,v,-d], normal:[0,0,-1], palette:['#9b978a','#7b796c','#66665c'], detail:'back'},
    {map:(u,v,d)=>[-d,v,u], normal:[-1,0,0], palette:['#b1ab9c','#908b7e','#79776b'], detail:'side'},
    {map:(u,v,d)=>[u,d,-v], normal:[0,1,0], palette:['#eee9dc','#d8d3c5','#bcb6a7'], detail:'top'},
    {map:(u,v,d)=>[u,-d,v], normal:[0,-1,0], palette:['#77756a','#69665d','#56564e']},
  ];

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

  function shadow() {
    const outline = [[-.84,0,.73],[.82,0,.91],[2.45,0,-.35],[3.20,0,-1.28],[1.73,0,-1.47],[.51,0,-1.06],[-.91,0,-.71]];
    const points = outline.map(v => project(...v,false));
    const ground = Math.min(1,Math.max(0,(tilt+.22)*4));
    ctx.save();
    ctx.globalAlpha = (1-zoom)*ground*.5;
    ctx.filter = 'blur('+Math.max(3,size*.022)+'px)';
    ctx.fillStyle = '#080a08';
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    points.slice(1).forEach(p => ctx.lineTo(...p));
    ctx.fill();
    ctx.restore();
    const [x,y]=project(.27,0,.20,false);
    const contact=ctx.createRadialGradient(x,y,0,x,y,size*.55);
    contact.addColorStop(0,'#070806a0');
    contact.addColorStop(1,'#07080600');
    ctx.save();
    ctx.globalAlpha=(1-zoom)*ground;
    ctx.translate(x,y);
    ctx.scale(1,.21);
    ctx.translate(-x,-y);
    ctx.fillStyle=contact;
    ctx.fillRect(x-size*.55,y-size*.55,size*1.1,size*1.1);
    ctx.restore();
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

  function drawDisplay(map) {
    const outer = [-.85,1.28,1.70,1.31];
    plate(map,...outer,.074,gradient(map,...outer,['#6f6b60','#9b9587','#d9d2c1']));
    const inner = [-.762,1.357,1.524,1.17];
    plate(map,...inner,.069,gradient(map,...inner,['#767773','#444644','#2b2d2b']));
    plate(map,-.725,1.399,1.45,1.082,.046,'#222623');
    plate(map,-.708,1.417,1.416,1.046,.043,gradient(map,-.708,1.417,1.416,1.046,['#191c19','#515750','#343a35']));
    const x=-screenWidth/2;
    const y=screenY-screenHeight/2;
    const lit = power >= 1;
    const display = [x,y,screenWidth,screenHeight];
    plate(map,...display,.037,gradient(map,...display,lit?
      ['#c7d1c9','#e0e6dc','#ced7ce']:['#afb9b6','#525b57','#272a2a']));

    ctx.save();
    shape(map,...display,.037);
    ctx.clip();
    const art = (rows, colors, left, top, w, h) =>
      screenPixels(rows,colors,map,x+left*screenWidth,y+(1-top)*screenHeight,w*screenWidth,h*screenHeight);
    if (lit) {
      art(number,{'1':'#172022'},.276,.273,.447,.226);
      art(face,{'1':'#3b4443'},.455,.543,.09,.122);
      if (zoom < .72) {
        ctx.globalAlpha=Math.min(1,(.72-zoom)/.24);
        art(hand,{'#':'#202625','+':'#f0f2e5'},.73,.57,.14,.204);
        ctx.globalAlpha=1;
      }
      ctx.beginPath();
      for (let i=1;i<42;i++) {
        const line=y+i*screenHeight/42;
        ctx.moveTo(...project(...map(x,line)));
        ctx.lineTo(...project(...map(x+screenWidth,line)));
      }
      ctx.strokeStyle='#576f7820';
      ctx.lineWidth=.65;
      ctx.stroke();
    } else if (power > 0) {
      const lineWidth=screenWidth*power*.89;
      plate(map,-lineWidth/2,screenY-.003,lineWidth,.006,0,'#eafeff');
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
    const zTarget = frontZ*t;
    const yTarget = mix(1.40,screenY,t);
    const pitch = tilt;
    const eye = [0,yTarget+distance*Math.sin(pitch),zTarget+distance*Math.cos(pitch)];
    const cos=Math.cos(angle),sin=Math.sin(angle);
    function rotate(x,y,z) { return [cos*x+sin*z,y,-sin*x+cos*z]; }
    project = (x,y,z,rotates=true) => {
      const [rx,ry,rz] = rotates ? rotate(x,y,z) : [x,y,z];
      const vy=ry-eye[1],vz=rz-eye[2];
      const depth=-(vy*Math.sin(pitch)+vz*Math.cos(pitch));
      const py=vy*Math.cos(pitch)-vz*Math.sin(pitch);
      const scale=focal/Math.max(.025,depth);
      return [mix(centerX,width/2,t)+rx*scale,mix(centerY,height/2,t)-py*scale];
    };
    shadow();
    hitFaces = [];

    function solid(inset,base,high,depth,rounding) {
      const halfWidth=1.035-inset;
      const halfDepth=.94-depth;
      for (const {map,normal,palette,detail} of faces) {
        const n=rotate(...normal);
        const d=normal[1]===1?high:normal[1]===-1?-base:normal[0]?halfWidth:halfDepth;
        if (n[0]*eye[0]+n[1]*eye[1]+n[2]*eye[2]<=d) continue;
        const surface = (u,v)=>map(u,v,d);
        const half=normal[0]?halfDepth:halfWidth;
        const box=normal[1] ? [-halfWidth,-halfDepth,2*halfWidth,2*halfDepth] : [-half,base,2*half,high-base];
        if (zoom === 0) {
          const [x,y,w,h]=box;
          hitFaces.push([[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([u,v])=>project(...surface(u,v))));
        }
        const colors = base < .1 ? [palette[1],palette[2]] : palette;
        const flatFace=gradient(surface,...box,colors);
        shape(surface,...box,rounding);
        ctx.fillStyle=flatFace;
        ctx.fill();
        ctx.lineJoin='round';
        ctx.lineWidth=1.15;
        ctx.strokeStyle=flatFace;
        ctx.stroke();
        plate(surface,...box,rounding,texture);
        if (base < .1) {
          if (detail === 'front') {
            plate(surface,.68,.058,.13,.061,.010,'#3a3930');
            if (power >= 1) plate(surface,.705,.071,.072,.036,.008,'#a8543d');
          }
          if (normal[1] === -1) {
            for (const x of [-.82,.70]) {
              for (const y of [-.73,.62]) plate(surface,x,y,.13,.13,.03,'#393b37');
            }
          }
          continue;
        }
        if (detail === 'front') {
          drawDisplay(surface);
          plate(surface,.01,.72,.83,.121,.023,gradient(surface,.01,.72,.83,.121,['#817d70','#c7c0af']));
          plate(surface,.087,.769,.59,.025,.007,'#292e29');
          plate(surface,.725,.751,.073,.053,.010,'#333933');
        }
        if (detail === 'side') {
          const ventsAt=normal[0]===1?.20:-.72;
          for(let i=0;i<9;i++) {
            plate(surface,ventsAt,.37+i*.036,.48,.014,.005,'#3c423a');
          }
        }
        if (detail === 'back') {
          plate(surface,-.83,.66,1.66,.60,.037,'#5b6257');
          for(let i=0;i<9;i++) plate(surface,-.75,.74+i*.048,1.50,.017,.005,'#383e37');
          plate(surface,-.52,.38,.20,.095,.011,'#3b4239');
          plate(surface,.29,.38,.26,.102,.011,'#434a40');
        }
        if (detail === 'top') {
          plate(surface,-.97,.82,1.94,.093,.026,
            gradient(surface,-.97,.82,1.94,.093,['#a49f90','#dfd9cc']));
        }
      }
    }
    if (eye[1] >= .195) solid(0,.014,.195,0,.019);
    solid(.024,.18,2.77,0,.026);
    if (eye[1] < .195) solid(0,.014,.195,0,.019);

    if (zoom === 1) {
      page.style.setProperty('--crt-w', (closeHeight*screenWidth/screenHeight-1)+'px');
      page.style.setProperty('--crt-h', (closeHeight-1)+'px');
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
    render();
  }

  function animate(ms, frame) {
    if (reduced.matches || document.hidden) {
      frame(1);
      render();
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const start=performance.now();
      function step(now) {
        const p = document.hidden ? 1 : Math.min((now-start)/ms,1);
        frame(p);
        render();
        if (p < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  const smooth = t => t*t*(3-2*t);
  function move(close) {
    interrupted=true;
    power=1;
    const startAngle=angle;
    const startTilt=tilt;
    const endAngle=close ? 0 : pose.yaw;
    const endTilt=close ? 0 : pose.pitch;
    const angleChange=Math.atan2(Math.sin(endAngle-startAngle),Math.cos(endAngle-startAngle));
    return animate(close?920:720,p => {
      const q=smooth(p);
      zoom=close?q:1-q;
      angle=startAngle+angleChange*q;
      tilt=startTilt+(endTilt-startTilt)*q;
    });
  }

  let pendingRotation = 0;
  function rotateModel({yaw,pitch}) {
    interrupted=true;
    power=1;
    tilt=pitch;
    angle=yaw;
    if (pendingRotation) return;
    pendingRotation=requestAnimationFrame(() => {
      pendingRotation=0;
      render();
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
      if (interrupted) return;
      power=Math.max(0,Math.min(1,(p-.18)/.19));
      if (p > .37) {
        const q=smooth((p-.37)/.63);
        angle=pose.yaw*q;
        tilt=pose.pitch*q;
      }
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
