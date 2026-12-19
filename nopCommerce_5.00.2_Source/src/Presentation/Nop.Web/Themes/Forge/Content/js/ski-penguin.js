(() => {
  'use strict';
  const home = document.querySelector('.home-page');
  const host = document.querySelector('#forge-ski-penguin');
  const footer = document.querySelector('.forge-footer-v2');
  if (!home || !host || !footer) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const smooth = n => n * n * (3 - 2 * n);
  const imageBase = new URL('.', home.querySelector('.forge-home-help img')?.src || new URL('/forge-assistant/', location.href));
  const ridingUrl = new URL('skiing-reference.png', imageBase).href;
  const grumpyUrl = new URL('skiing-grumpy.png', imageBase).href;
  host.innerHTML = `<div class="ski-penguin-art"><div class="ski-sprite">
    <img class="ski-riding-image" src="${ridingUrl}" width="1254" height="1254" alt="" decoding="async" draggable="false" />
    <img class="ski-grumpy-image" src="${grumpyUrl}" width="1254" height="1254" alt="" decoding="async" draggable="false" />
    <img class="ski-flying-pole ski-flying-pole-left" src="${ridingUrl}" width="1254" height="1254" alt="" draggable="false" />
    <img class="ski-flying-pole ski-flying-pole-right" src="${ridingUrl}" width="1254" height="1254" alt="" draggable="false" />
    <span class="ski-powder"></span>
  </div></div><span class="ski-penguin-caption"></span>`;
  host.querySelector('.ski-penguin-caption').textContent = document.documentElement.lang.startsWith('ar') ? 'خلص الثلج؟! 😤' : 'Who moved the snow?!';
  let points = [], frame = 0, resizeTimer, finishTimer, maxScroll = 1, start = 0;
  let width = innerWidth, height = innerHeight, size = 110, previous = scrollY, lastTime = 0, speed = 0;
  let position = scrollY, ended = false, sleeping = false, observer;
  const box = el => { const r = el.getBoundingClientRect(); return { top:r.top+scrollY, bottom:r.bottom+scrollY, left:r.left, right:r.right }; };
  function measure() {
    width = document.documentElement.clientWidth; height = innerHeight;
    size = width < 600 ? 88 : width < 1100 ? 116 : 150;
    host.style.width = size+'px';
    maxScroll = Math.max(1, document.documentElement.scrollHeight-height);
    const hero = home.querySelector('.forge-film');
    const sections = ['#forge-categories','.forge-home-products','.forge-home-guide','.forge-home-help','.forge-journal'].map(s=>document.querySelector(s)).filter(Boolean);
    if (!hero || !sections.length) return;
    const h = box(hero), f = box(footer);
    start = Math.max(0,h.bottom-height*.7);
    const left = size*.48+5, right=width-size*.48-5;
    points=[{s:start,x:right,y:h.bottom+14}];
    let onRight = true;
    sections.forEach((el,index)=>{
      const r=box(el), gap= index ? Math.max(14,r.top-box(sections[index-1]).bottom) : 44;
      const crossing=Math.min(130,Math.max(42,gap));
      let top=Math.max(points.at(-1).s+crossing,r.top-height*.52);
      const side=onRight?left:right;
      points.push({s:top,x:side,y:r.top-12});
      points.push({s:Math.max(top+50,r.bottom-height*.52),x:side,y:r.bottom+12});
      onRight=!onRight;
    });
    // Compress only if short mobile sections would otherwise run beyond the footer.
    const endScroll=Math.max(start+1,maxScroll-8);
    const last=points.at(-1).s;
    if(last>endScroll-110){ const scale=(endScroll-start-110)/Math.max(1,last-start); points=points.map(p=>({...p,s:start+(p.s-start)*Math.max(.1,scale)})); }
    points.push({s:endScroll,x:clamp(f.left+size*.85+20,left,right),y:Math.min(f.top+130,maxScroll+height-size)});
    schedule();
  }
  function resetFinish(){clearTimeout(finishTimer);ended=false;host.dataset.state='skiing';}
  function finish(){
    if(ended)return;
    ended=true;host.dataset.state='braking';
    finishTimer=setTimeout(()=>{host.dataset.state='grumpy';},700);
  }
  function render(time){
    frame=0;
    if(sleeping || reduce.matches || points.length<2){host.hidden=true;return;}
    const target=clamp(scrollY,0,maxScroll), dt=lastTime?Math.min(48,time-lastTime):16;
    lastTime=time;position+=(target-position)*(1-Math.exp(-dt/75));
    if(Math.abs(target-position)<.15)position=target;
    const delta=position-previous;previous=position;speed+=(Math.abs(delta)-speed)*.2;
    host.hidden=target<start-15;
    if(ended && target<maxScroll-140)resetFinish();
    const s=clamp(position,start,points.at(-1).s);
    let i=1;while(i<points.length-1&&points[i].s<s)i++;
    const a=points[i-1],b=points[i],t=clamp((s-a.s)/Math.max(1,b.s-a.s),0,1),e=smooth(t);
    const x=a.x+(b.x-a.x)*e, documentY=a.y+(b.y-a.y)*t;
    const y=clamp(documentY-target,size*.65+80,height-size*.7-20);
    const direction=(b.x-a.x)*(delta<-.1?-1:1);
    const face=direction<0?-1:1;
    const lean=ended?0:clamp((b.x-a.x)/width*18*Math.sin(t*Math.PI),-16,16);
    const bob=ended?0:Math.sin(position*.055)*Math.min(2.8,speed*.55);
    host.style.transform=`translate3d(${(x-size/2).toFixed(2)}px,${(y-size*.55+bob).toFixed(2)}px,0)`;
    host.style.setProperty('--ski-face',ended?1:face);
    host.style.setProperty('--ski-lean',lean+'deg');
    host.style.setProperty('--ski-stride',Math.sin(position*.035)*Math.min(12,speed*3)+'deg');
    host.classList.toggle('is-moving',speed>.3&&!ended);
    if(target>=points.at(-1).s-1 && Math.abs(position-target)<3)finish();
    if(Math.abs(target-position)>.15||speed>.15){speed*=.94;schedule();}
  }
  function schedule(){if(!frame&&!sleeping)frame=requestAnimationFrame(render);}
  const controller=new AbortController(),opts={signal:controller.signal};
  addEventListener('scroll',schedule,{...opts,passive:true});
  addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(measure,120);},{...opts,passive:true});
  document.addEventListener('visibilitychange',()=>{sleeping=document.hidden;if(sleeping){cancelAnimationFrame(frame);frame=0;}else{lastTime=0;schedule();}},opts);
  reduce.addEventListener('change',()=>{resetFinish();host.hidden=reduce.matches;measure();},opts);
  addEventListener('pagehide',()=>{cancelAnimationFrame(frame);frame=0;clearTimeout(finishTimer);sleeping=true;},opts);
  addEventListener('pageshow',()=>{sleeping=false;position=scrollY;previous=scrollY;resetFinish();measure();},opts);
  if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(measure,100);});observer.observe(home);observer.observe(footer);}
  host.dataset.state='skiing'; measure();
})();
