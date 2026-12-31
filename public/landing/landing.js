// Draws the stickers and tears the paper edges. Run once the page is in place: landingInit().
window.landingInit=function(){
document.querySelectorAll('[data-st]').forEach(e=>{const a=e.dataset.st,i=c=>`<i class="${c}" data-art="${a}"></i>`;e.innerHTML=i('s')+i('c')+('ink' in e.dataset?`<div class="ht">${i('')}</div>`:'')});
// Original drawings for all three looks. Colours come from CSS variables; use <i data-art="name">.
const K='var(--k,#111)',W='var(--w,#fff)',A='var(--a,#f36)',B='var(--b,#38f)',Y='var(--y,#fd0)',J='var(--j,#222)';
const R=(x,y,w,h,r,f,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${e}/>`;
const C=(x,y,r,f,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
const P=(d,f='none',e='')=>`<path d="${d}" fill="${f}" ${e}/>`;
const rot=(a,x,y,s)=>`<g transform="rotate(${a} ${x} ${y})">${s}</g>`;
const n0='stroke="none"';
const S='var(--skin,#fff)';
const band=R(56,192,88,34,4,K)+[72,100,128].map(x=>P(`M${x-11} 219L${x} 197L${x+11} 219Z`,W,n0)).join('');
const wrist=R(62,150,76,100,8,S)+band;
const rock=wrist+R(36,74,128,96,34,S)+[0,1,2,3].map(i=>R(34+i*33,46+[6,0,2,10][i],34,74,16,S)).join('')+rot(-8,90,128,R(40,112,92,34,17,S)+P('M50 129h14','none'));
const paper=wrist+rot(-16,60,110,R(38,24,30,100,15,S))+rot(-5,85,110,R(69,4,31,120,15,S))+rot(5,115,110,R(101,8,31,120,15,S))+rot(17,140,110,R(133,32,28,90,14,S))+rot(-52,60,150,R(36,82,32,84,16,S))+R(46,92,108,86,30,S,n0)+P('M50 130Q46 178 72 180H128Q156 176 154 116M72 140Q100 118 134 138M84 162Q100 146 112 164')+rot(5,115,110,R(99,72,35,13,4,Y));
const scissors=wrist+rot(-13,80,110,R(58,2,34,120,17,S))+rot(13,112,110,R(98,2,34,120,17,S))+R(44,86,116,88,32,S)+R(100,92,31,56,15,S)+R(130,98,30,50,15,S)+rot(18,80,140,R(48,120,86,33,16,S))+rot(-13,80,110,R(56,58,38,16,3,Y));
const spikes=(cx,cy,r0,r1,n,sp)=>Array.from({length:n},(_,i)=>{const t=(-sp+2*sp*i/(n-1)),q=a=>(a-90)*Math.PI/180,w=sp/n*2.1,r=r1*(1-.0024*Math.abs(t))*(i%2?.86:1);
 return P(`M${cx+r0*Math.cos(q(t-w))} ${cy+r0*Math.sin(q(t-w))}L${cx+r*Math.cos(q(t+3))} ${cy+r*Math.sin(q(t+3))}L${cx+r0*Math.cos(q(t+w))} ${cy+r0*Math.sin(q(t+w))}Z`,i%2?Y:A)}).join('');
const teeth=(x,y,w,h,n)=>{const s=w/n;let u=`M${x} ${y}`,d=`M${x} ${y+h}`;for(let i=0;i<n;i++){u+=`L${x+s*(i+.5)} ${y+h*.62}L${x+s*(i+1)} ${y}`;d+=`L${x+s*(i+.5)} ${y+h*.5}L${x+s*(i+1)} ${y+h}`}return R(x-8,y-6,w+16,h+12,10,K)+P(u+'Z',W,n0)+P(d+'Z',W,n0)};
const punk=spikes(320,350,120,345,11,66)
+P('M20 780L62 640Q90 566 220 556H420Q550 566 578 640L620 780Z',J)
+[90,140,190,450,500,550].map((x,i)=>P(`M${x-20} ${[626,592,570,570,592,626][i]}L${x+(x<320?-14:14)} ${[560,526,506,506,526,560][i]}L${x+20} ${[606,580,566,566,580,606][i]}Z`,W)).join('')
+P('M210 556L320 780L150 690L190 640Z',J)+P('M430 556L320 780L490 690L450 640Z',J)
+[[205,664],[232,700],[262,734],[435,664],[408,700],[378,734]].map(([x,y])=>C(x,y,9,W)).join('')
+R(146,176,96,60,10,W)+R(162,160,64,26,6,Y)+R(264,168,112,60,12,B)+R(400,170,104,58,8,W)+P('M418 184v30M434 184v30M450 184v30M466 184v30M482 184v30')
+R(96,212,448,346,40,B)+R(96,268,448,168,0,J)
+C(320,340,136,K)+C(320,340,118,W)+P('M212 330l34 8M222 380l30-10M428 330l-34 10M418 384l-32-14M250 256l22 26M392 258l-20 24','none',`style="stroke:${A}" stroke-width="5"`)
+C(320,344,80,A)+C(320,344,44,K)+C(292,314,20,W,n0)+C(346,372,9,W,n0)
+P('M180 214L320 296L460 214L470 262L320 326L170 262Z',K)
+teeth(190,474,260,56,8)
+P('M346 506Q356 590 330 640Q306 690 336 756L420 742Q396 690 414 640Q436 586 428 506Z',K)
+[524,560,596,632,668,704].map((y,i)=>{const x=[348,350,342,326,320,328][i];return R(x+4,y,10,14,2,W,n0)+R(x+68,y,10,14,2,W,n0)+(i%2?'':R(x+20,y,42,44,4,Y,n0))}).join('')
+P('M96 330Q60 330 60 370V430Q60 452 78 452T96 430V356','none','stroke-width="10"')+C(552,300,14,Y)+C(552,336,14,Y)+C(552,372,14,Y)
+`<g transform="translate(478 470) rotate(10) scale(1.12)">${scissors}</g>`;
const ART={rock:['0 -4 200 258',rock],paper:['0 -14 200 268',paper],scissors:['0 -14 200 268',scissors],punk:['-20 -20 740 810',punk],
camera:['0 0 240 200',spikes(120,120,50,118,7,46)+R(16,62,208,124,20,A)+R(40,46,50,24,6,W)+R(160,44,48,28,6,Y)+C(120,118,50,K)+C(120,118,40,W)+C(120,120,26,B)+C(120,120,13,K)+C(111,111,7,W,n0)+P('M66 70L120 98L174 70L176 88L120 112L64 88Z',K)+teeth(78,166,84,20,5)],
cat:['0 0 200 200',P('M30 190Q18 100 36 24L78 56H122L164 24Q182 100 170 190Z',K)+P('M52 92L92 104Q86 124 68 122Q52 116 52 92Z',Y)+P('M148 92L108 104Q114 124 132 122Q148 116 148 92Z',Y)+P('M76 104v16M124 104v16','none','stroke-width="6"')+P('M92 130h16l-8 10Z',A)+P('M100 140v8M84 152q8 6 16-4q8 10 16 4',`none`,`style="stroke:${W}" stroke-width="4"`)+R(34,164,132,20,4,A)+[54,77,100,123,146].map(x=>C(x,174,6,W,n0)).join('')],
onigiri:['0 0 200 200',spikes(100,110,40,108,7,44)+P('M100 46Q118 46 130 66L176 146Q188 180 156 184H44Q12 180 24 146L70 66Q82 46 100 46Z',W)+R(72,136,56,48,4,K)+P('M36 92H164L156 122Q132 134 112 110H88Q68 134 44 122Z',K)+P('M56 102l16 0M122 102l16 0','none',`style="stroke:${W}" stroke-width="5"`)],
key:['0 0 200 200',rot(38,100,100,C(100,48,38,Y)+C(86,44,9,K,n0)+C(114,44,9,K,n0)+P('M100 54l-6 10h12Z',K,n0)+P('M88 72v10M100 72v12M112 72v10')+R(90,86,20,104,4,Y)+P('M110 144h28v16h-12v10h12v16h-28Z',Y))],
film:['0 0 200 200',P('M96 60H190V170L176 158L162 172L148 158L134 172L120 158L96 172Z',K)+[106,126,146,166].map(x=>R(x,68,10,12,2,W,n0)+R(x,138,10,12,2,W,n0)).join('')+R(108,88,34,42,3,Y,n0)+R(148,88,34,42,3,B,n0)+R(16,36,84,144,8,A)+R(8,26,100,20,6,W)+R(8,170,100,20,6,W)+R(44,8,28,20,4,K)+P('M60 74L36 118H56L48 150L82 104H62L72 74Z',Y)],
can:['0 0 160 260',R(56,8,46,34,6,W)+C(60,24,6,K,n0)+P('M34 74Q34 44 80 44T126 74Z',W)+R(26,72,108,180,12,A)+R(26,100,108,100,0,K)+P('M88 104L46 158H76L66 196L114 138H84Z',Y)+R(38,84,10,154,5,W,n0+' opacity=".7"')],
bolt:['0 0 160 200',P('M96 8L16 112H70L50 192L144 78H88Z',Y)],
daruma:['0 0 200 200',P('M100 14Q186 20 184 110Q180 188 100 188T16 110Q14 20 100 14Z',A)+P('M100 48Q160 46 158 98Q152 142 100 142T42 98Q40 46 100 48Z',W)+C(74,88,20,W)+C(74,88,8,K)+P('M106 68h42v28q-20 16-42 2ZM148 68l32-28M106 70L60 42',K)+P('M80 122q20-14 40 0','none','stroke-width="9"')+P('M64 160q36 20 72 0','none',`style="stroke:${Y}"`)],
boot:['0 0 200 200',P('M54 10H130V104Q186 112 190 156H54Z',K)+P('M46 156H194V184H46Z',Y)+P('M58 184v10M84 184v10M110 184v10M136 184v10M162 184v10M188 184v8','none','stroke-width="12"')+P('M96 34l34-6M96 56l34-6M96 78l34-6M98 100l34-6','none',`style="stroke:${W}" stroke-width="6"`)+R(48,14,88,14,3,A)]};
const p1='var(--p1,#111)',p2='var(--p2,#777)',p3='var(--p3,#eee)';
const line=(d,w,c)=>P(d,'none',`style="stroke:${c}" stroke-width="${w}"`);
const umb=(x,y,r,f)=>`<g transform="translate(${x} ${y}) rotate(${x})">`+P(Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return(i?'L':'M')+r*Math.cos(a)+' '+r*Math.sin(a)}).join('')+'Z',f,n0)+Array.from({length:4},(_,i)=>line(`M${-r*Math.cos(i*Math.PI/4)} ${-r*Math.sin(i*Math.PI/4)}L${r*Math.cos(i*Math.PI/4)} ${r*Math.sin(i*Math.PI/4)}`,2,p1)).join('')+C(0,0,4,p1,n0)+'</g>';
const bg=f=>R(0,0,300,200,0,f,n0);
const SC=[
bg(p2)+C(214,74,48,p3,n0)+line('M0 40Q150 90 300 30M0 62Q150 112 300 52M0 96Q150 132 300 90M0 14Q140 60 300 6',3,p1)+R(58,0,14,200,0,p1,n0)+R(24,34,82,9,0,p1,n0)+R(32,62,66,8,0,p1,n0)+R(78,76,24,38,4,p1,n0)+P('M196 104q4-24 28-24l8-10q12-2 14 8l14 6l-14 4q-4 20-26 22l-34 20Z',p1,n0),
bg(p1)+C(150,120,130,p2,n0)+P('M80 200Q70 110 92 48L126 78H174L208 48Q230 110 220 200Z',p1,n0)+C(124,116,16,p3,n0)+C(176,116,16,p3,n0)+R(121,102,6,28,3,p1,n0)+R(173,102,6,28,3,p1,n0)+line('M100 146L56 138M100 154L58 162M200 146L244 138M200 154L242 162',2,p3),
bg(p1)+[0,1,2,3,4,5].map(i=>R(i*54,0,28,200,0,p2,n0)).join('')+umb(78,66,56,p3)+umb(196,128,66,p3)+umb(262,34,40,p2)+umb(60,176,38,p3),
bg(p1)+[0,1,2].map(i=>R(20+i*92,24,80,156,4,i==1?p3:p2,n0)+R(28+i*92,34,64,70,2,i==1?p2:p3,n0)+[0,1,2,3].map(j=>R(33+i*92+j*14,42,9,22,3,p1,n0)+R(33+i*92+j*14,74,9,22,3,p1,n0)).join('')+R(34+i*92,146,52,18,3,p1,n0)).join('')+R(0,180,300,20,0,p2,n0),
bg(p3)+P('M0 150Q150 124 300 150V200H0Z',p2,n0)+P('M96 0H140V74Q176 80 180 106H96Z',p1,n0)+P('M186 0H232V54Q266 58 272 84H186Z',p1,n0)+line('M70 176Q60 130 30 118M100 170Q96 140 84 126M150 172Q156 140 172 128M200 176Q220 130 256 122M130 176V146',6,p1)+C(24,100,6,p1,n0)+C(82,112,5,p1,n0)+C(266,106,6,p1,n0),
bg(p2)+P('M0 0H300L190 84H110Z',p1,n0)+P('M0 200H300L190 118H110Z',p3,n0)+R(110,84,80,34,0,p3,n0)+[0,1,2].map(i=>line(`M${70-i*32} 0V${58+i*22}M${230+i*32} 0V${58+i*22}`,4,p3)+C(70-i*32,68+i*24,8+i*3,'none',`style="stroke:${p3}" stroke-width="${3+i}"`)+C(230+i*32,68+i*24,8+i*3,'none',`style="stroke:${p3}" stroke-width="${3+i}"`)).join('')+R(140,84,20,34,0,p1,n0)];
SC.forEach((s,i)=>ART['photo'+(i+1)]=['0 0 300 200',s]);
// Webmaster portrait: our own character. </> is on the shades because this one builds the site.
const dot=(x,y,r=8)=>C(x,y,r,W);
const webby=
P('M150 330H262V430H150Z',S)
+P('M10 520Q14 420 74 400L150 372L206 440L262 372L338 400Q398 420 402 520Z',J)
+[[54,410],[92,392],[318,392],[356,410]].map(([x,y])=>P(`M${x-17} ${y+6}L${x+(x<200?-9:9)} ${y-44}L${x+17} ${y}Z`,W)).join('')
+P('M150 356L206 446L140 500L92 410Z',K)+P('M262 356L206 446L272 500L320 410Z',K)+dot(126,424)+dot(142,454)+dot(286,424)+dot(270,454)
+P('M206 446V520','none',`style="stroke:${W}" stroke-dasharray="7 9" stroke-width="6"`)
+rot(-8,330,466,R(306,450,54,40,6,A)+C(333,470,11,W)+C(333,470,3,K))
+P('M104 336Q96 408 206 414Q316 408 308 336','none','stroke-width="30"')+P('M104 336Q96 408 206 414Q316 408 308 336','none',`style="stroke:${B}" stroke-width="16"`)
+R(82,308,42,72,16,B)+R(290,308,42,72,16,B)
+P('M108 236Q82 222 82 252T112 288Z',S)+P('M304 236Q330 222 330 252T300 288Z',S)+C(84,288,9,W)+C(84,306,9,W)
+P('M108 160V282Q112 330 158 360L206 382L254 360Q300 330 304 282V160Z',S)
+P('M108 236V168L140 176L132 214L124 240ZM304 236V168L272 176L280 214L288 240Z',J)
+P('M100 186L64 134L112 138L84 62L146 104L150 14L200 82L246 2L252 84L330 30L304 106L364 104L312 160L306 190L274 170L262 196L226 166L196 202L176 168L140 196L130 172Z',A)
+P('M150 14L200 82L186 134L150 62ZM246 2L252 84L232 130L222 70ZM330 30L304 106L268 142L286 84ZM84 62L146 104L144 148L112 104Z',B)
+P('M128 214L178 220M234 212L288 196','none','stroke-width="13"')
+P('M98 232L314 228L306 252Q300 300 254 298Q222 296 214 254H200Q190 300 158 300Q112 300 106 254Z',K)
+P('M150 250L134 266L150 282M262 248L278 264L262 280','none',`style="stroke:${A}" stroke-width="8"`)
+P('M172 250l12-8M284 246l10-6','none',`style="stroke:${W}" stroke-width="6"`)
+P('M206 296L196 318H212','none')
+P('M170 344Q208 354 246 326','none')+P('M246 326l8-8','none')
+P('M226 338L292 366','none','stroke-width="14"')+P('M228 339L290 365','none',`style="stroke:${W}" stroke-width="5"`)+C(300,370,19,A)+P('M292 366q6-8 14-4','none',`style="stroke:${W}" stroke-width="5"`)
+rot(-24,140,322,R(118,312,44,18,8,W)+P('M134 313v16M146 313v16','none','stroke-width="4"'));
ART.peek=['0 0 520 370',spikes(260,190,100,190,11,66)
+R(70,104,90,50,8,W)+P('M86 112v26M102 112v26M118 112v26M134 112v26')+R(366,96,96,56,8,Y)+R(382,108,64,24,4,B)
+R(30,140,460,220,38,B)+R(30,190,460,130,0,J)
+C(260,236,112,K)+C(260,236,96,W)+C(260,252,66,A)+C(260,266,36,K)+C(238,246,15,W,n0)
+P('M168 196l26 12M160 236l24 0M352 196l-26 12M360 236l-24 0','none',`style="stroke:${A}" stroke-width="5"`)
+P('M176 188A96 96 0 0 1 344 188L260 216Z',A)+P('M130 116L260 186L390 116L398 160L260 222L122 160Z',K)+C(66,166,9,W)+C(454,166,9,W)+C(66,344,9,W)+C(454,344,9,W)];
ART.grip=['0 0 150 96',[0,1,2,3].map(i=>R(5+i*35,[14,4,6,18][i],34,[74,86,82,66][i],17,S)).join('')+R(41,30,32,14,3,K)+R(76,32,32,14,3,K)];
ART.webmaster=['0 -10 412 530',webby];
document.querySelectorAll('[data-art]').forEach(e=>{const [v,s]=ART[e.dataset.art];e.innerHTML=`<svg viewBox="${v}" preserveAspectRatio="xMidYMid ${e.dataset.art.startsWith('photo')?'slice':'meet'}" style="display:block;width:100%;height:100%;overflow:${e.dataset.art.startsWith('photo')?'hidden':'visible'}" stroke="${K}" stroke-width="var(--sw,7)" stroke-linejoin="round" stroke-linecap="round">${s}</svg>`});
// Torn paper: jagged polygon, white fibre edge comes from the parent's drop-shadow.
let sd=7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
window.landingTear=(list)=>list.forEach(e=>{const w=e.offsetWidth,h=e.offsetHeight,m=+e.dataset.tear||7,p=[],st=11;let o=0;const j=()=>(o=Math.max(0,Math.min(m,o+(rnd()-.5)*m*.9)))+rnd()*2;
for(let x=0;x<w;x+=st)p.push([x,j()]);for(let y=0;y<h;y+=st)p.push([w-j(),y]);for(let x=w;x>0;x-=st)p.push([x,h-j()]);for(let y=h;y>0;y-=st)p.push([j(),y]);
e.style.clipPath=`polygon(${p.map(q=>q.map(v=>v.toFixed(1)+'px').join(' ')).join()})`});
document.fonts.ready.then(()=>window.landingTear(document.querySelectorAll('[data-tear]')));

document.querySelectorAll('[data-ink]').forEach(e=>{const v=e.querySelector('.s svg').outerHTML.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"').replace('var(--sw,7)','24');const m=`url("data:image/svg+xml,${encodeURIComponent(v)}") center/100% 100% no-repeat`,h=e.querySelector('.ht');h.style.webkitMask=m;h.style.mask=m});
};
