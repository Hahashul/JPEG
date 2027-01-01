// Motion script for every participant page except the landing page. CSS does the arriving; this only
// 1. holds back papers that are still below the screen until you reach them, 2. throws paper scraps, 3. lets the drawings react.
// Call it after every landingInit() (first draw and each `watch` change). It returns a stop function. Papers already seen never play twice.
window.siteMotion=function(){
const root=document.querySelector('.lp.mv');
if(!root||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const seen=root._seen??=new WeakSet(),rnd=(a,b)=>a+Math.random()*(b-a),phone=innerWidth<=700,COL=['accent','second','paper','block','white'];
const burst=(x,y,n,far)=>{
  const o=root.getBoundingClientRect();
  for(let i=0;i<n;i++){
    const b=document.createElement('i'),k=` skew(${rnd(-32,32)}deg)`,a=rnd(0,6.283),d=rnd(.35,1)*far,dx=Math.cos(a)*d,dy=Math.sin(a)*d-far*.35;
    b.className='shred';b.setAttribute('aria-hidden','true');
    b.style.cssText=`left:${x-o.left}px;top:${y-o.top}px;--s:${rnd(9,far>220?28:18)}px;--h:${rnd(.5,1.3)};--c:var(--${COL[i%5]})`;
    root.append(b);
    b.animate([{transform:'translate(-50%,-50%) scale(.4)'+k,opacity:1,easing:'cubic-bezier(.1,.8,.4,1)'},
      {transform:`translate(${dx}px,${dy}px) rotate(${rnd(-300,300)}deg)`+k,opacity:1,offset:.45,easing:'cubic-bezier(.5,0,.9,.6)'},
      {transform:`translate(${dx*1.25}px,${dy+far*1.3}px) rotate(${rnd(-700,700)}deg)`+k,opacity:0}],{duration:rnd(750,1250)}).finished.finally(()=>b.remove());
  }
};
const at=(e,fy=.5)=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height*fy]};

// 1. papers below the screen wait
const held=new Map(),io=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){io.unobserve(e.target);held.get(e.target)?.forEach(a=>a.playState==='paused'&&a.play());held.delete(e.target)}}),{rootMargin:'0px 0px -7% 0px'});
const PAPER='.sh,.nw2,.pkt,.an,.add,.lab,.lb,.pick1,.deal,.go,.env',PART='.nw2>.st,.an .tp,.tiles span,.stamp,.pm';
const fresh=[...root.querySelectorAll('main :is('+PAPER+')')].filter(e=>e.offsetHeight&&!seen.has(e));
const later=fresh.filter(e=>e.getBoundingClientRect().top>innerHeight); // read everything first, then write
fresh.forEach(e=>seen.add(e));
const parts=later.flatMap(e=>[e,...e.querySelectorAll(PART)].map(x=>[e,x]));
parts.forEach(([,x])=>x.style.animation='none');void root.offsetHeight;parts.forEach(([,x])=>x.style.animation=''); // back to the start, also when it had already played
for(const[e,x]of parts){const a=x.getAnimations().filter(a=>a.animationName&&a.timeline===document.timeline);a.forEach(a=>a.pause());held.set(e,[...(held.get(e)||[]),...a])}
later.forEach(e=>io.observe(e));
// safety net: the observer is the fast way, this is the sure way. Anything held that is on screen, gone, hidden or stuck is let go.
const free=e=>{io.unobserve(e);held.get(e)?.forEach(a=>{try{a.playState==='paused'&&a.play()}catch{}});held.delete(e)};
const sweep=()=>{held.forEach((_,e)=>{const r=e.getBoundingClientRect();if(!e.isConnected||!r.height||r.top<innerHeight*.97)free(e)});if(!held.size)clearInterval(tick)};
const tick=setInterval(sweep,400);

// 2. registered: scraps from behind the title, once
const won=root.querySelector('.top.done .ttl');let t;
if(won&&!seen.has(won)){seen.add(won);t=setTimeout(()=>{t=0;burst(...at(won),phone?16:34,phone?230:420)},650)}

// 3. taps
const poke=e=>{if(!e||e.classList.contains('poke'))return;e.classList.add('poke');setTimeout(()=>e.classList.remove('poke'),1050)};
const still=matchMedia('(prefers-reduced-motion:reduce)');
// A mouse moving onto a drawing plays its small pop once (not on touch, not while held, not under reduced motion).
const over=e=>{
  if(e.pointerType!=='mouse')return;
  const d=e.target.closest?.('.guy,.peek');
  if(d){if(!e.relatedTarget?.closest?.('.guy,.peek'))poke(d);return}
  if(still.matches)return;
  const a=e.target.closest?.('[data-st]');
  if(!a||a.closest('.rps,.tabs')||a.contains(e.relatedTarget)||a.classList.contains('tap'))return;
  a.classList.add('tap');setTimeout(()=>a.classList.remove('tap'),600);
};
const click=e=>{
  const d=e.target.closest('.top .guy,.top .peek'),g=e.target.closest('.go:not(:disabled),.add,header .tape');
  poke(d);
  if(d||g)burst(e.clientX||at(d||g)[0],e.clientY||at(d||g)[1],phone?8:14,140);
};
const change=e=>{if(e.target.matches('.pick1 input')&&e.target.checked)burst(...at(e.target.parentElement.querySelector('.stub')),phone?7:12,110)};
root.addEventListener('pointerover',over);root.addEventListener('click',click);root.addEventListener('change',change);
return()=>{
  clearInterval(tick);io.disconnect();held.forEach((l,e)=>{seen.delete(e);l.forEach(a=>a.playState==='paused'&&a.play())}); // nothing may stay hidden
  if(t){clearTimeout(t);seen.delete(won)}
  root.removeEventListener('pointerover',over);root.removeEventListener('click',click);root.removeEventListener('change',change);
};
};
