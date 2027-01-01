// Landing motion and the warm-up round. Runs after landingInit() has drawn the stickers.
// Returns a function that stops the window listeners and observers again.
window.landingMotion=function(){
const root=document.querySelector('.lp');
if(!root||root.dataset.motion)return;root.dataset.motion='1'; // once per page, also when React runs the effect twice
const undo=[],$=(s,e=root)=>e.querySelector(s),$$=(s,e=root)=>[...e.querySelectorAll(s)];
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,phone=()=>innerWidth<=700;
const el=(cls,html='',tag='div')=>Object.assign(document.createElement(tag),{className:cls,innerHTML:html});
const wait=ms=>new Promise(r=>setTimeout(r,ms)),rnd=(a,b)=>a+Math.random()*(b-a);
const COL=['accent','second','paper','block','white'];

// Torn paper bits thrown from a point of the page
const burst=(x,y,n=12,far=170)=>{
  if(calm)return;
  const o=root.getBoundingClientRect();
  for(let i=0;i<n;i++){
    const b=el('shred','','i'),k=` skew(${rnd(-32,32)}deg)`,a=rnd(0,6.283),d=rnd(.35,1)*far,dx=Math.cos(a)*d,dy=Math.sin(a)*d-far*.35;
    b.style.cssText=`left:${x-o.left}px;top:${y-o.top}px;--s:${rnd(9,far>250?30:20)}px;--h:${rnd(.5,1.3)};--c:var(--${COL[i%5]})`;
    root.append(b);
    b.animate([{transform:'translate(-50%,-50%) scale(.4) rotate(0deg)'+k,opacity:1,easing:'cubic-bezier(.1,.8,.4,1)'},
      {transform:`translate(${dx}px,${dy}px) scale(1) rotate(${rnd(-300,300)}deg)`+k,opacity:1,offset:.45,easing:'cubic-bezier(.5,0,.9,.6)'},
      {transform:`translate(${dx*1.25}px,${dy+far*1.3}px) scale(1) rotate(${rnd(-700,700)}deg)`+k,opacity:0}],{duration:rnd(750,1250)}).finished.then(()=>b.remove());
  }
};
const mid=e=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r]};
const flash=(host,x,y,size,c='white')=>{
  if(calm)return;
  const f=el('flash','','i');f.style.cssText=`left:${x};top:${y};width:${size}px;height:${size}px;margin:${-size/2}px;--c:var(--${c})`;host.append(f);
  f.animate([{transform:'scale(.1) rotate(-20deg)',opacity:1},{transform:'scale(1) rotate(0)',opacity:1,offset:.35},{transform:'scale(1.25) rotate(8deg)',opacity:0}],{duration:480,easing:'ease-out'}).finished.then(()=>f.remove());
};
const poke=e=>{
  if(calm||e.classList.contains('poke'))return;
  e.classList.add('poke');setTimeout(()=>e.classList.remove('poke'),1050);
  const cam=$('.art>[data-st=camera]',e);if(cam)setTimeout(()=>flash(cam,'50%','56%',cam.offsetHeight*1.5),180);
  if(e.id==='guy')setTimeout(()=>flash(e,'46%','46%',e.offsetWidth*.95),180);
};

/* ---------- arriving ---------- */
if(!calm){
  for(const w of [$('.hero>.kana'),$('#e1 .d')]){w.setAttribute('aria-label',w.textContent);w.setAttribute('role','img');w.innerHTML=[...w.textContent].map(c=>`<span aria-hidden="true">${c}</span>`).join('')}
  // the sheet over the prize board, torn down a random line
  let L=[],W=[];for(let y=0;y<=100;y+=4){const x=50+Math.sin(y/13)*5+rnd(-1.6,1.6);L.push([x,y]);W.push([x+rnd(.6,1.6),y])}
  const poly=(line,left)=>`polygon(${left?'0 0':'100% 0'},${line.map(([x,y])=>`${left?x:100-(100-x)}% ${y}%`).join()},${left?'0 100%':'100% 100%'})`;
  const shift=(line,d)=>line.map(([x,y])=>[x+d*rnd(.5,1.6),y]);
  const rip=el('rip',[1,0].map(l=>`<div><div class="w" style="clip-path:${poly(l?W:shift(L,-1),l)}"></div><div class="s" style="clip-path:${poly(l?L:shift(L,.4),l)}">？</div></div>`).join(''));
  rip.setAttribute('aria-hidden','true');$('.prz .flo').before(rip);

  // [what, how, delay between them, extra, what starts them (default: each one itself)]
  const wide=!phone(),plan=[
    ['.hero>.kana span','drop',.09,'--t:.6s'],
    ['#guy','rise',0,'--d:.45s;--t:.7s','.hero>.kana'],
    ['#lg','slap',0,'--d:.75s;--fr:-30deg','.hero>.kana'],
    ['.hero>.tp','stick',0,'--d:1.4s;--t:.25s','.hero>.kana'],
    ['#hd','slap',0,'--d:.95s;--fr:22deg','.hero>.kana'],
    ['#fx','side',0,'--d:.3s;--fx:-100vw;--t:.7s','.hero>.kana'],
    ['.lab','slap',0,'--fx:-60vw;--fr:-24deg'],
    ['.ev>.p','slap',wide?.17:0,''],
    ['.pkt','rise',0,'--t:.7s'],['.all','slap',0,'--fx:50vw;--fr:20deg'],
    ['.rps>.p:not(.vs)','slap',.14,'','.rps'],
    ['.pick .p','drop',.09,'--d0:.45','.rps'],
    ['.sch>.p','slap',wide?.18:0,''],
    ['.sch .n','flip',0,'--d:.38s;--t:.8s','^.p'],
    ['.sch h3,.sch .row','side',.09,'--d0:.5;--t:.45s','^.p'],
    ['.pk','rise',0,'--d:.75s;--t:.6s','.prz h2'],
    ['.prz .up','slap',0,'--d:.8s;--fx:-40vw','.prz h2'],
    ['.prz h2 b .p','drop',.13,'--d0:.95;--t:.55s','.prz h2'],
    ['.gr','stick',.1,'--d0:1.3;--t:.3s','.prz h2'],
    ['.hs .st','stick',.12,'--d0:1.55;--t:.35s','.prz h2'],
    ['.film figure','develop',.22,'--d0:.25','.film'],
    ['.ab>.p','slap',0,'--fx:40vw;--fr:12deg'],
    ['.post','slap',0,'--d:.4s;--fr:-30deg','.ab>.p'],
    ['.post .tp','stick',.12,'--d0:.95;--t:.25s','.ab>.p'],
    ['.ab .by','slap',0,'--d:1.15s;--fr:30deg','.ab>.p'],
    ['#e1 .d span','drop',.1,'','#e1'],
    ['#e2','slap',0,'--d:.15s;--fx:50vw;--fr:18deg'],['#e3','slap',0,'--fr:-40deg'],['.wmb','rise',0,'']];
  const groups=new Map(),arrive=e=>{
    for(const x of groups.get(e))x.classList.add('in');
    const hit=(x,n,ms)=>setTimeout(()=>{const[a,b,r]=mid(x);if(r.top<innerHeight&&r.bottom>0){burst(a,Math.min(b,innerHeight*.8),phone()?Math.ceil(n*.45):n,phone()?190:300)}},ms);
    for(const x of groups.get(e)){
      const d=parseFloat(x.style.getPropertyValue('--d'))*1000||0;
      if(x.matches('.ev>.p,.sch>.p,#e2,.post,#lg'))hit(x,9,d+320);
      if(x.matches('.ev>.p'))setTimeout(()=>poke(x),d+900);
    }
    if(e.matches('.prz h2'))hit($('.bst'),26,330);
  };
  for(const[s,an,gap,extra,by]of plan){const seen=new Map();$$(s).forEach(x=>{
    const t=!by?x:by[0]==='^'?x.closest(by.slice(1)+'[data-m]')||x.closest('.sch>.p'):$(by),i=seen.get(by||s)?.get(by?t:0)??0;
    if(!seen.has(by||s))seen.set(by||s,new Map());seen.get(by||s).set(by?t:0,i+1);
    x.style.cssText+=';'+extra;x.style.setProperty('--an',an);
    if(gap)x.style.setProperty('--d',(+x.style.getPropertyValue('--d0')||0)+i*gap+'s');
    x.dataset.m='';groups.set(t,[...(groups.get(t)||[]),x]);
  })}
  groups.get($('.prz h2')).push(rip);
  const wm=$('.wm');groups.set(wm,[wm]);
  root.classList.add('mo');
  // Plays when it comes up from below. Rewinds only once it is completely below the screen again, so nothing vanishes in view.
  const on=new IntersectionObserver(l=>l.forEach(e=>e.isIntersecting&&!e.target._in&&(e.target._in=1,arrive(e.target))),{rootMargin:'0px 0px -12% 0px'});
  const off=new IntersectionObserver(l=>l.forEach(e=>{if(!e.isIntersecting&&e.boundingClientRect.top>=innerHeight&&e.target._in){e.target._in=0;groups.get(e.target).forEach(x=>x.classList.remove('in'))}}));
  // A fast fling can pass a whole sheet between two frames, so the observer never sees it. Whatever is left above the screen is put in place.
  let sweep=0;const catchUp=()=>{clearTimeout(sweep);sweep=setTimeout(()=>groups.forEach((_,t)=>{if(!t._in&&t.getBoundingClientRect().top<innerHeight*.88)(t._in=1,arrive(t))}),150)};
  addEventListener('scroll',catchUp,{passive:true});
  undo.push(()=>{on.disconnect();off.disconnect();clearTimeout(sweep);removeEventListener('scroll',catchUp)});
  document.fonts.ready.then(()=>groups.forEach((_,t)=>{on.observe(t);off.observe(t)}));

  /* ---------- tied to the scroll ---------- */
  // Runs on the browser's own scroll timeline where there is one (off the main thread), else follows scroll in one frame loop.
  const late=[];
  const scrub=(e,frames,from=0,to=100,sub=e)=>{
    if(!e)return;
    if(window.ViewTimeline)return e.animate(frames,{fill:'both',timeline:new ViewTimeline({subject:sub,axis:'block'}),rangeStart:`cover ${from}%`,rangeEnd:`cover ${to}%`});
    const a=e.animate(frames,{fill:'both',duration:1000});a.pause();late.push([a,from/100,to/100,sub]);
  };
  const R='rotate(var(--r,0deg))',hero=$('.hero'),k=phone()?.55:1;
  const move=(e,x,y,s=1,from=50,to=100)=>scrub(e,{transform:[R,`translate(${x*k}px,${y*k}px) ${R} scale(${s})`]},from,to,hero);
  scrub($('.hero>.kana'),{translate:['0 0',`0 ${200*k}px`]},50,100,hero);
  move($('#guy'),0,30,1.16);move($('#lg'),-60,-170);move($('#hd'),70,-230);move($('#or'),0,110);
  $$('section .old').forEach(e=>{const left=e.offsetLeft+e.offsetWidth/2<innerWidth/2,d=(left?-1:1)*(e.offsetWidth+120)*.9;
    scrub(e,{transform:[`translateX(${d}px) rotate(${left?-16:16}deg)`,R]},4,phone()?38:34)});
  $$('.stk').forEach((e,i)=>{const y=phone()?14:120,t=i%2?1:-1;scrub(e,{transform:[`translateY(${y}px) rotate(${-55*t}deg)`,`translateY(${-y}px) rotate(${55*t}deg)`]})});
  scrub($('.film>div'),{transform:phone()?['translateX(110px)','translateX(0)']:['translateX(170px)','translateX(-250px)']},phone()?5:0,phone()?45:100,$('.film'));
  scrub($('.ray'),{transform:['rotate(-40deg)','rotate(40deg)']},0,100,$('.prz'));
  scrub($('.cam'),{transform:['rotate(-30deg) translateY(60px)','rotate(24deg) translateY(-30px)']},0,100,$('.ab'));
  if(late.length){
    let due=0;const place=()=>{due=0;const y=scrollY,h=innerHeight;for(const[a,f,t,s]of late){const top=s._y??=(()=>{let v=0;for(let n=s;n;n=n.offsetParent)v+=n.offsetTop;return v})(),p=(y+h-top)/(h+s.offsetHeight);a.currentTime=Math.max(0,Math.min(999.9,(p-f)/(t-f)*1000))}};
    const onScroll=()=>due||=requestAnimationFrame(place),onSize=()=>{late.forEach(l=>l[3]._y=undefined);place()};
    addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',onSize);place();
    undo.push(()=>{removeEventListener('scroll',onScroll);removeEventListener('resize',onSize)});
  }
}

/* ---------- hover and tap ---------- */
const POKE='.ev>.p,.guy,.stk,.hs .st,.post,.prz h2 b .p';
$$(POKE).forEach(e=>e.addEventListener('pointerenter',v=>v.pointerType==='mouse'&&poke(e)));
// A mouse moving onto a drawing that has no hover reaction of its own plays a small pop once (not on touch, not while held).
root.addEventListener('pointerover',v=>{
  if(v.pointerType!=='mouse'||calm)return;
  const a=v.target.closest('[data-st]');
  if(!a||a.closest(POKE+',.rps,.tabs,.pick')||a.contains(v.relatedTarget)||a.classList.contains('tap'))return;
  a.classList.add('tap');setTimeout(()=>a.classList.remove('tap'),600);
});
root.addEventListener('click',e=>{
  if(e.target.closest('.tabs b'))return;
  const p=e.target.closest(POKE),b=e.target.closest('.reg,#e2,.wmb,header a,.pick .p,#lg,#e3');
  if(p)poke(p);
  if((p&&!p.matches('.ev>.p'))||b)burst(e.clientX||mid(b||p)[0],e.clientY||mid(b||p)[1],14,150);
});

/* ---------- price tabs and the pocket (same rules as the live page) ---------- */
{
  const num=s=>+s.replace(/\D/g,''),posters=$$('.ev>.p'),rows=$$('.rc>div'),slips=$$('.pkt .tab'),total=$('.rc .sum b');
  const prices=[0,1,2].map(i=>num(rows[i].lastElementChild.textContent)),all=num(total.textContent),torn=[null,null,null];
  const draw=()=>{
    const full=torn.every(Boolean),now=full?all:prices.reduce((a,p,i)=>a+(torn[i]?p:0),0);
    torn.forEach((t,i)=>{rows[i].classList.toggle('off',!t);slips[i].classList.toggle('in',!!t);
      $$('.tabs b',posters[i]).forEach(b=>b.removeAttribute('tabindex'));
      const s=t||$('.tabs b:not(.g)',posters[i]);s.tabIndex=0;s.setAttribute('aria-pressed',!!t)});
    rows[3].classList.toggle('off',!full);
    if(num(total.textContent)!==now){total.textContent='₹'+now;total.classList.remove('fresh');void total.offsetWidth;total.classList.add('fresh')}
  };
  posters.forEach(p=>$$('.tabs b:not(.g)',p).forEach(b=>{b.setAttribute('role','button');b.setAttribute('aria-label',$('h3',p).textContent+' '+b.textContent)}));
  root.classList.add('live');draw();
  root.addEventListener('click',e=>{
    const tab=e.target.closest('.tabs b:not(.g)');if(!tab)return;
    const p=tab.closest('.ev>.p'),i=posters.indexOf(p);
    const back=b=>{delete b.dataset.torn;if(calm)return;b.classList.add('back');setTimeout(()=>b.classList.remove('back'),500)}; // slides back into its gap
    if('torn'in tab.dataset){back(tab);torn[i]=null}
    else{
      if(torn[i])back(torn[i]); // one tab per event: the earlier one goes back
      if(!calm){
        const g=tab.cloneNode(true);g.removeAttribute('role');g.setAttribute('aria-hidden','true');
        g.style.cssText=`position:absolute;pointer-events:none;z-index:9;left:${tab.offsetLeft}px;top:${tab.offsetTop}px;width:${tab.offsetWidth}px;height:${tab.offsetHeight}px`;
        tab.parentElement.append(g);
        g.animate([{transform:'none'},{transform:'translateY(26px) rotate(9deg) scale(1.15)',offset:.18,easing:'cubic-bezier(.5,0,.9,.6)'},{transform:'translate(60px,460px) rotate(210deg) scale(1.1)',opacity:1,offset:.9},{transform:'translate(66px,500px) rotate(230deg)',opacity:0}],{duration:1000}).finished.then(()=>g.remove());
        p.animate([{translate:'0 0'},{translate:'0 16px',rotate:'1.6deg'},{translate:'0 -8px',rotate:'-1deg'},{translate:'0 0'}],{duration:420,easing:'ease-out'});
        const[x,,r]=mid(tab);burst(x,r.top+8,12,120);
      }
      tab.dataset.torn='';torn[i]=tab;
    }
    root.querySelector('.hint')?.classList.add('done');
    draw();
  });
}

/* ---------- the warm-up round ---------- */
{
  const board=$('.rps'),[you,wall]=$$('.rps>.p:not(.vs)'),vs=$('.vs'),picks=$$('[data-pick]');
  const beats={rock:'scissors',paper:'rock',scissors:'paper'},order=Object.keys(beats);
  const hand={},score={you:0,wall:0};let streak=0,busy=false;
  for(const[side,p]of[['you',you],['wall',wall]]){
    p.dataset.side=side;hand[side]=$('.st',p);hand[side].classList.add('hand');board.append(hand[side]); // out of the paper, so a hand can cross the middle
    const d=$('.d',p);d.innerHTML=`<span class="w">${d.textContent}</span><b class="n">0</b>${side==='you'?'<span class="bolts" aria-hidden="true"></span>':''}`;d.style.textAlign='';
    $('.t',p).prepend(el('r'));
  }
  const beat=el('beat d');beat.lang='ja';beat.setAttribute('aria-hidden','true');board.append(beat);
  const show=(side,h)=>{const from=$(`.hs .st:nth-child(${order.indexOf(h)+1})`);for(const c of['.s','.c'])$(c,hand[side]).innerHTML=$(c,from).innerHTML};
  const bolt=$('.stk[data-st=bolt] .c').innerHTML;
  const go=(e,f,duration,o={})=>e.animate(f,{duration,easing:'ease-out',...o});
  const thump=n=>go(board,[{scale:1},{scale:1+n,translate:`0 ${n*220}px`},{scale:1}],240);
  show('you','rock');show('wall','rock');board.classList.add('idle');
  picks.forEach(p=>{const on=p.dataset.pick==='rock';p.setAttribute('aria-pressed',on);$('.t',p).classList.toggle('bk',on)}); // the dark one is the one you hold

  const play=async mine=>{
    if(busy)return;busy=true;
    const theirs=order[Math.floor(Math.random()*3)],draw=mine===theirs,win=beats[mine]===theirs;
    picks.forEach(p=>{const on=p.dataset.pick===mine;p.classList.toggle('on',on);p.setAttribute('aria-pressed',on);$('.t',p).classList.toggle('bk',on)});
    board.classList.remove('idle');board.classList.add('busy');vs.classList.remove('show','lose');
    you.classList.remove('won');wall.classList.remove('won');
    Object.values(hand).forEach(h=>h.getAnimations().forEach(a=>a.cancel()));
    if(!calm){
      show('you','rock');show('wall','rock');
      for(const[i,w]of['じゃん','けん'].entries()){ // two shakes, then the throw
        beat.textContent=w;
        go(beat,[{scale:2,opacity:0,rotate:'-10deg'},{scale:1,opacity:1,rotate:i?'5deg':'-5deg',offset:.3},{scale:.96,opacity:1,offset:.8},{scale:.7,opacity:0}],470);
        for(const[s,h]of Object.entries(hand)){const t=s==='you'?-1:1;go(h,[{translate:'0 0',rotate:'0deg'},{translate:'0 -88px',rotate:18*t+'deg',offset:.48,easing:'cubic-bezier(.6,0,1,.6)'},{translate:'0 26px',rotate:-8*t+'deg',offset:.84},{translate:'0 0',rotate:'0deg'}],470)}
        await wait(395);thump(.012);await wait(75);
      }
      for(const[s,h]of Object.entries(hand))go(h,{translate:['0 0',`${s==='you'?-30:30}% -20px`],rotate:['0deg',(s==='you'?-26:26)+'deg']},210,{fill:'forwards'});
      await wait(210);
    }
    show('you',mine);show('wall',theirs);
    if(!calm){
      // the throw: both hands slam to the middle
      beat.textContent='ぽん！';go(beat,[{scale:2.4,opacity:0},{scale:1,opacity:1,offset:.3},{scale:1.06,opacity:1,offset:.75},{scale:1.3,opacity:0}],620);
      const x=phone()?9:44;
      for(const[s,h]of Object.entries(hand)){const t=s==='you'?1:-1;h.getAnimations().forEach(a=>a.cancel());go(h,[{translate:`${-30*t}% -20px`,rotate:-26*t+'deg',scale:1},{translate:`${x*t}% 0`,rotate:10*t+'deg',scale:1.3,offset:.55},{translate:`${x*.7*t}% 0`,rotate:6*t+'deg',scale:1.12}],260,{fill:'forwards',easing:'cubic-bezier(.5,0,.9,.6)'})}
      await wait(140);
      flash(board,'50%','58%',phone()?330:620);thump(.035);navigator.vibrate?.(35);
      const[a,b]=mid(board);burst(a,b+30,16,phone()?200:330);
      await wait(520);
    }
    if(!draw){
      const w=win?'you':'wall',l=win?'wall':'you',W=hand[w],Lo=hand[l],t=w==='you'?1:-1;
      score[w]++;(win?you:wall).classList.add('won');
      const n=$('.n',win?you:wall);n.textContent=score[w];
      streak=win?streak+1:0;
      const bolts=$('.bolts');if(win){if(bolts.children.length<5)bolts.append(el('',bolt,'i'))}
      else [...bolts.children].forEach((b,i)=>calm?b.remove():go(b,[{transform:'none',opacity:1},{transform:`translate(${rnd(-20,20)}px,260px) rotate(${rnd(-200,200)}deg)`,opacity:0}],600,{delay:i*50,fill:'both',easing:'ease-in'}).finished.then(()=>b.remove()));
      if(!calm){
        go(n,{scale:[1,1.9,.9,1],rotate:['0deg','-14deg','4deg','0deg']},520);
        const kind=win?mine:theirs;
        // each hand wins its own way: rock smashes, paper wraps, scissor snips
        const c=`${(phone()?9:44)*.7*t}% `;
        go(W,kind==='rock'?[{translate:c+'0'},{translate:c+'-90px',scale:1.3,offset:.45},{translate:`${t*46}% 20px`,scale:1.4,offset:.7},{translate:`${t*10}% 0`,scale:1.2}]
          :kind==='paper'?[{translate:c+'0',scale:1.12},{translate:`${t*50}% -10px`,scale:1.6,rotate:16*t+'deg',offset:.6},{translate:`${t*10}% 0`,scale:1.2,rotate:'0deg'}]
          :[{translate:c+'0',rotate:'0deg'},{translate:`${t*36}% 0`,rotate:24*t+'deg',scale:1.3,offset:.3},{translate:`${t*44}% 0`,rotate:-10*t+'deg',scale:1.3,offset:.5},{translate:`${t*48}% 0`,rotate:24*t+'deg',scale:1.35,offset:.7},{translate:`${t*10}% 0`,rotate:'0deg',scale:1.2}],620,{fill:'forwards'});
        go(Lo,[{translate:`${-(phone()?9:44)*.7*t}% 0`,scale:1.12,offset:0},{translate:`${-(phone()?9:44)*.7*t}% 0`,scale:1.12,offset:.5},{translate:`${18*t}% 44px`,rotate:62*t+'deg',scale:.72,opacity:.75}],760,{fill:'forwards'});
        await wait(400);
      }
    }else if(!calm){
      for(const[s,h]of Object.entries(hand)){const t=s==='you'?1:-1,x=(phone()?9:44)*.7*t;go(h,[{translate:x+'% 0',scale:1.12},{translate:`${-14*t}% 0`,rotate:-14*t+'deg',scale:1,offset:.6},{translate:'0% 0',rotate:'0deg',scale:1}],480,{fill:'forwards'})}
      await wait(200);
    }
    vs.innerHTML=draw?'A draw!':win?'You win!'+(streak>1?`<small>Streak ${streak}</small>`:''):'The wall wins!';
    vs.classList.toggle('lose',!draw&&!win);vs.classList.add('show');
    if(win&&!calm){
      const r=board.getBoundingClientRect(),big=Math.min(streak,4);
      await wait(260);
      for(const f of big>1?[.5,.2,.8]:[.5]){burst(r.left+r.width*f,r.top+r.height*.4,(phone()?16:26)+big*4,phone()?260:460);await wait(110)}
    }
    await wait(calm?0:200);board.classList.remove('busy');busy=false;
  };
  root.addEventListener('click',e=>{const p=e.target.closest('[data-pick]');if(p)play(p.dataset.pick)});
}
root.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const t=e.target.closest('.tabs b,[data-pick]');if(t){e.preventDefault();t.click()}});
return()=>undo.forEach(f=>f());
};
