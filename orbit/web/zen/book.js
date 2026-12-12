const $=s=>document.querySelector(s), body=document.body, flags=body.classList
const title=$('h1'),page=$('article'),nav=$('nav'),panel=$('main'),tools=$('#tools'),types=$('#types')
const art=['snow.jpg','river.jpg','fan.jpg']
const seed=[
 ['湖心亭看雪','崇祯五年十二月，余住西湖。大雪三日，湖中人鸟声俱绝。','是日更定矣，余拏一小舟，拥毳衣炉火，独往湖心亭看雪。雾凇沆砀，天与云与山与水，上下一白。湖上影子，惟长堤一痕、湖心亭一点、与余舟一芥、舟中人两三粒而已。','到亭上，有两人铺毡对坐，一童子烧酒炉正沸。见余大喜曰：“湖中焉得更有此人！”拉余同饮。余强饮三大白而别。问其姓氏，是金陵人，客此。','及下船，舟子喃喃曰：“莫说相公痴，更有痴似相公者！”','张岱《陶庵梦忆》'],
 ['记承天寺夜游','元丰六年十月十二日夜，解衣欲睡，月色入户，欣然起行。念无与为乐者，遂至承天寺寻张怀民。怀民亦未寝，相与步于中庭。','庭下如积水空明，水中藻、荇交横，盖竹柏影也。','何夜无月？何处无竹柏？但少闲人如吾两人者耳。','苏轼'],
 ['答谢中书书','山川之美，古来共谈。高峰入云，清流见底。两岸石壁，五色交辉。青林翠竹，四时俱备。','晓雾将歇，猿鸟乱鸣。夕日欲颓，沉鳞竞跃。实是欲界之仙都。自康乐以来，未复有能与其奇者。','陶弘景']]
const plain=html=>new DOMParser().parseFromString(html,'text/html').body.textContent
let book=JSON.parse(localStorage.getItem('folio2')||'null')
if(!book){
 book={i:0,entries:seed.map(([name,...ps],art)=>({name,art,html:ps.map(s=>'<p>'+s+'</p>').join('')}))}
 if(localStorage.content||localStorage.header){
 const old=document.createElement('p');old.textContent=plain(localStorage.content||'')
 book.entries.unshift({name:plain(localStorage.header||'无题'),art:0,html:old.outerHTML})
 }
}
function persist(){
 try{localStorage.setItem('folio2',JSON.stringify(book))}
 catch{$('#status').textContent='未保存'}
}
function paint(){
 nav.replaceChildren()
 book.entries.forEach(({name,html},i)=>{
 let b=document.createElement('button')
 b.innerHTML='<strong></strong><small></small>'
 b.firstChild.textContent=name||'无题';b.lastChild.textContent=plain(html).slice(0,45)
 if(i===book.i)b.setAttribute('aria-current','page')
 b.onclick=()=>openNote(i)
 nav.append(b)
 })
}
function count(){$('#status').textContent=page.innerText.replace(/\s/g,'').length+' 字'}
function openNote(i){
 book.i=i;const entry=book.entries[i]
 title.textContent=entry.name;page.innerHTML=entry.html
 $('img').src=art[entry.art];panel.scrollTop=0;flags.remove('opened');paint();count();persist()
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches)$('section').animate([{opacity:.2,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:330})
}
function save(){
 Object.assign(book.entries[book.i],{name:title.textContent,html:page.innerHTML})
 count();persist();let b=nav.children[book.i];b.firstChild.textContent=title.textContent||'无题';b.lastChild.textContent=page.innerText.slice(0,45)
}
title.oninput=page.oninput=save
title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();page.focus()}}
page.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}
page.ondrop=e=>e.preventDefault()
$('#add').onclick=()=>{book.entries.unshift({name:'',html:'',art:book.entries.length%3});openNote(0);title.focus()}
$('#picture').onclick=()=>{const n=book.entries[book.i];n.art=(n.art+1)%3;$('img').src=art[n.art];persist()}
$('#list').onclick=()=>{flags.remove('focus');flags.toggle(innerWidth<=780?'opened':'closed')}
$('#shade').onclick=()=>flags.remove('opened')
$('#focusMode').onclick=()=>{flags.toggle('focus');types.hidden=true}
$('#night').onclick=()=>{book.night=flags.toggle('dark');persist()}
$('#font').onclick=()=>types.hidden=!types.hidden
function typography(){
 body.style.setProperty('--writing',book.sans?'Arial,"PingFang SC",sans-serif':'var(--font)')
 if(book.size){$('#size').value=book.size;body.style.setProperty('--size',book.size+'px')}
 flags.toggle('dark',!!book.night);persist()
}
$('#serif').onclick=()=>{book.sans=false;typography()}
$('#sans').onclick=()=>{book.sans=true;typography()}
$('#size').oninput=e=>{book.size=e.target.value;typography()}
$('#exporter').onclick=()=>{
 const a=document.createElement('a');a.download=(title.textContent||'无题')+'.txt'
 a.href=URL.createObjectURL(new Blob([title.textContent+'\n\n'+page.innerText],{type:'text/plain'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
document.onselectionchange=()=>{
 const s=getSelection()
 if(!s.rangeCount||s.isCollapsed||!page.contains(s.anchorNode)||!page.contains(s.focusNode)){tools.hidden=true;return}
 const r=s.getRangeAt(0).getBoundingClientRect();tools.hidden=false
 tools.style.left=Math.max(4,Math.min(innerWidth-182,r.left+r.width/2-89))+'px'
 tools.style.top=(r.top>65?r.top-55:r.bottom+7)+'px'
}
tools.onmousedown=e=>e.preventDefault()
tools.onclick=e=>{const b=e.target.closest('button');if(b){document.execCommand(b.dataset.action);save()}}
panel.onscroll=()=>tools.hidden=true
document.onpointerdown=e=>{if(!e.target.closest('#types,#font'))types.hidden=true}
document.onkeydown=e=>{if(e.key==='Escape'){flags.remove('focus','opened');types.hidden=tools.hidden=true}if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();save()}}
openNote(book.i);typography()
