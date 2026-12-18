const links=[...document.querySelectorAll('[data-file]')], frame=document.querySelector('iframe')
function locate(){
 const el=links.find(a=>a.hash===location.hash)||links[0]
 document.body.style.setProperty('--left',el.offsetLeft+'px')
 document.body.style.setProperty('--width',el.offsetWidth+'px')
 return el
}
let pending
async function show(){
 const el=locate()
 links.forEach(a=>a===el?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
 frame.title=el.textContent
 if(el.parentNode.scrollWidth>el.parentNode.clientWidth)el.scrollIntoView({block:"nearest",inline:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})
 pending?.abort()
 const request=pending=new AbortController()
 const url=new URL(el.dataset.file,location.href)
 frame.setAttribute('aria-busy','true')
 try {
  const response=await fetch(url,{signal:request.signal})
  if(!response.ok)throw Error(response.status)
  const html=await response.text()
  if(request.signal.aborted)return
  const base='<base href="'+url.href+'">'
  frame.srcdoc=html.replace(/<html[^>]*>\s*(?:<head>)?/i,tag=>tag+base)
 } catch(error) {
  if(!request.signal.aborted)frame.srcdoc='<body style="background:#101011;color:#eee;font:16px Arial;display:grid;place-items:center"><a style="color:inherit" target="_top" href="'+location.pathname+el.hash+'" onclick="event.preventDefault();parent.location.reload()">Retry</a></body>'
 }
}
onhashchange=show;onresize=locate;show()
frame.onload=()=>{frame.removeAttribute("aria-busy");if(!matchMedia('(prefers-reduced-motion:reduce)').matches)frame.animate([{opacity:.4},{opacity:1}],{duration:230})}
