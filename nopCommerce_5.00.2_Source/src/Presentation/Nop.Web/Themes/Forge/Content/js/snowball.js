(() => {
  'use strict';
  const CONFIG={enabled:true,start:42,maxViewportHeight:.76,rotationPerViewport:430,particleCount:220,mobileParticleFactor:.5,cyan:'#5cd6e8',flash:0.16,resetAt:.12};
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  if(!CONFIG.enabled||reduce.matches)return;
  const ball=document.querySelector('#forge-snowball');
  const canvas=document.querySelector('#forge-snowball-canvas');
  const footer=document.querySelector('.footer.forge-footer-v2');
  if(!ball||!canvas||!footer)return;
  const ctx=canvas.getContext('2d',{alpha:true});
  if(!ctx)return;
  const fine=matchMedia('(max-width: 767px)');
  const coarse=matchMedia('(pointer: coarse)');
  const reducedPower=()=>fine.matches&&(navigator.hardwareConcurrency||8)<=4;
  const canvasCss=canvas.style;
  const rootStyle=document.documentElement.style;
  let vw=innerWidth,vh=innerHeight,dpr=1,scrollMax=1,footerY=0,lastY=scrollY,scrollTravel=0;
  let raf=0,burstRaf=0,burstTimer=0,burst=[],pool=[],exploded=false,exploding=false,resizeTimer=0;
  let footerReady=false;
  const signal=new AbortController();
  const listen=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal:signal.signal});
  const viewport=()=>{
    vw=innerWidth;vh=innerHeight;dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(vw*dpr);canvas.height=Math.round(vh*dpr);
    canvasCss.width=vw+'px';canvasCss.height=vh+'px';
    scrollMax=Math.max(1,document.documentElement.scrollHeight-vh);
    footerY=footer.getBoundingClientRect().top+scrollY;
    paint();
  };
  const paint=()=>{
    if(exploding||exploded)return;
    const y=scrollY,progress=Math.max(0,Math.min(1,y/scrollMax));
    const size=CONFIG.start+progress*(Math.min(vh*.76,innerWidth*.8)-CONFIG.start);
    const toFooter=Math.max(0,Math.min(1,(y-(footerY-vh*.82))/(vh*.72)));
    const shift=(vw*.25)*toFooter;
    const side=getComputedStyle(document.documentElement).direction==='rtl'?-1:1;
    ball.hidden=false;
    rootStyle.setProperty('--ball-size',size+'px');
    rootStyle.setProperty('--ball-scale',String(1+toFooter*.06));
    rootStyle.setProperty('--ball-x',`${-side*shift}px`);
    rootStyle.setProperty('--ball-y',`${Math.sin(progress*Math.PI*2)*vh*.055}px`);
    rootStyle.setProperty('--ball-turn',`${scrollTravel*1.8}deg`);
    rootStyle.setProperty('--ball-opacity',String(.9-toFooter*.06));
    canvas.hidden=true;
  };
  const schedule=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;paint()})};
  const random=(a,b)=>a+Math.random()*(b-a);
  const makeParticle=(x,y,speedScale=1)=>{
    const angle=random(0,Math.PI*2),speed=random(2,12)*speedScale;
    const p=pool.pop()||{};
    Object.assign(p,{x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-1.5,gravity:random(.025,.13),drag:random(.982,.995),size:random(2,9),alpha:random(.52,1),life:random(55,110),spin:random(-.13,.13),angle:random(0,6.28),hue:Math.random()>.35?'#f6fdff':CONFIG.cyan});
    return p;
  };
  const draw=(p)=>{ctx.save();ctx.globalAlpha=p.alpha*Math.min(1,p.life/22);ctx.translate(p.x,p.y);ctx.rotate(p.angle);ctx.fillStyle=p.hue;ctx.shadowBlur=p.size*1.4;ctx.shadowColor=CONFIG.cyan;ctx.beginPath();ctx.ellipse(0,0,p.size*.62,p.size,0,0,Math.PI*2);ctx.fill();ctx.restore()};
  const explode=()=>{
    if(exploded||exploding)return;
    exploded=true;exploding=true;
    const box=ball.getBoundingClientRect(),x=box.left+box.width*.5,y=box.top+box.height*.5;
    ball.dataset.state='burst';
    ball.style.transition='opacity 150ms ease,transform 150ms ease';
    ball.style.transform+=' scale(1.13,.84)';
    burstTimer=setTimeout(()=>{
      ball.hidden=true;canvas.hidden=false;
      const count=reducedPower()?Math.round(CONFIG.particleCount*.22):fine.matches||coarse.matches?Math.round(CONFIG.particleCount*CONFIG.mobileParticleFactor):CONFIG.particleCount;
      for(let i=0;i<count;i++)burst.push(makeParticle(x,y,reducedPower()?.7:1));
      let frame=0,ring=0,flash=CONFIG.flash;
      const render=()=>{
        ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,vw,vh);
        ctx.fillStyle=`rgba(238,251,255,${flash})`;ctx.fillRect(0,0,vw,vh);flash*=.76;
        ring=Math.min(1,ring+.045);
        ctx.beginPath();ctx.arc(x,y,12+ring*Math.max(vw,vh)*.48,0,Math.PI*2);ctx.strokeStyle=`rgba(92,214,232,${.55*(1-ring)})`;ctx.lineWidth=2+8*(1-ring);ctx.shadowColor=CONFIG.cyan;ctx.shadowBlur=22*(1-ring);ctx.stroke();ctx.shadowBlur=0;
        for(let i=burst.length-1;i>=0;i--){const p=burst[i];p.vx*=p.drag;p.vy=p.vy*p.drag+p.gravity;p.x+=p.vx;p.y+=p.vy;p.angle+=p.spin;p.life--;draw(p);if(p.life<=0){pool.push(p);burst[i]=burst[burst.length-1];burst.pop()}}
        if(burst.length&&frame++<240)burstRaf=requestAnimationFrame(render);
        else{burst=[];canvas.hidden=true;exploding=false;footer.classList.add('forge-snow-arrive')}
      };
      burstRaf=requestAnimationFrame(render);
    },150);
  };
  const observer=new IntersectionObserver(entries=>{
    footerReady=entries[0].isIntersecting;
    if(footerReady&&scrollY>vh*CONFIG.resetAt)explode();
    else if(!footerReady&&!exploded&&scrollY>0)schedule();
  },{threshold:.04});
  observer.observe(footer);
  listen(window,'scroll',()=>{
    const now=scrollY,delta=now-lastY;
    if(Math.abs(delta)>1){scrollTravel+=delta;scrolling=true;}
    lastY=now;
    if(now/scrollMax<CONFIG.resetAt){
      exploded=false;exploding=false;ball.hidden=false;ball.style.cssText='';ball.dataset.state='roll';footer.classList.remove('forge-snow-arrive');canvas.hidden=true;burst=[];if(burstRaf)cancelAnimationFrame(burstRaf);schedule();
    }else if(!exploded){schedule();if(footerReady)explode()}
  },{passive:true});
  listen(window,'resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{viewport();schedule()},130)},{passive:true});
  listen(window,'pagehide',()=>{observer.disconnect();if(raf)cancelAnimationFrame(raf);if(burstRaf)cancelAnimationFrame(burstRaf);signal.abort();clearTimeout(resizeTimer);clearTimeout(burstTimer)});
  listen(reduce,'change',()=>{if(reduce.matches){observer.disconnect();if(raf)cancelAnimationFrame(raf);if(burstRaf)cancelAnimationFrame(burstRaf);signal.abort();ball.hidden=true;canvas.hidden=true}});
  viewport();schedule();
})();
