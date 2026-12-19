(function () {
    'use strict';
    class ForgePenguin {
        constructor(root) {
            this.root=root;
            this.button=root.querySelector('.forge-chat-toggle');
            this.character=root.querySelector('.forge-penguin');
            this.badge=root.querySelector('.forge-penguin-notification');
            this.motion=window.matchMedia('(prefers-reduced-motion: reduce)');
            this.fine=window.matchMedia('(hover: hover) and (pointer: fine)');
            this.events=new AbortController();
            this.timers=new Set();
            this.frame=0;this.x=0;this.y=0;this.targetX=0;this.targetY=0;
            this.busy=false;this.opened=false;this.hovered=false;this.disposed=false;
            this.state='idle';
            const signal=this.events.signal;
            this.button.addEventListener('pointerenter',()=>{
                if(!this.fine.matches)return;
                this.hovered=true;this.wake();
                this.button.dataset.greeting=String(!this.opened);
                if(!this.busy)this.set('hover');
            },{signal});
            this.button.addEventListener('pointerleave',()=>{
                this.hovered=false;this.button.dataset.greeting='false';
                this.look(0,0);
                if(!this.busy && !['happy','talking'].includes(this.state))this.set('idle');
            },{signal});
            window.addEventListener('pointermove',event=>{
                if(!this.fine.matches || this.motion.matches || document.hidden)return;
                this.wake();
                if(this.busy)return;
                const b=this.character.getBoundingClientRect();
                const dx=event.clientX-b.left-b.width*.49,dy=event.clientY-b.top-b.height*.34;
                if(Math.hypot(dx,dy)>750){this.look(0,0);return;}
                this.look(Math.max(-10,Math.min(10,dx/24)),Math.max(-8,Math.min(8,dy/30)));
            },{signal,passive:true});
            document.addEventListener('pointerout',event=>{
                if(!event.relatedTarget)this.look(0,0);
            },{signal});
            root.addEventListener('forge:mascot',event=>this.react(event.detail),{signal});
            document.addEventListener('visibilitychange',()=>{
                root.dataset.pageHidden=String(document.hidden);
                if(document.hidden){
                    cancelAnimationFrame(this.frame);this.frame=0;
                    this.character.style.animationPlayState='paused';
                }else{
                    this.character.style.animationPlayState='';
                    this.wake();this.look(0,0);
                }
            },{signal});
            this.motion.addEventListener('change',()=>{
                cancelAnimationFrame(this.frame);this.frame=0;this.look(0,0);
            },{signal});
            window.addEventListener('pagehide',()=>this.destroy(),{signal});
            // Idle schedules are one-shot and stop permanently when the component is removed.
            this.armSleep();this.blinkLoop();this.idleLoop();
        }
        later(callback,delay){
            const id=setTimeout(()=>{this.timers.delete(id);if(!this.disposed)callback();},delay);
            this.timers.add(id);return id;
        }
        clear(id){clearTimeout(id);this.timers.delete(id);}
        set(state){this.state=state;this.character.dataset.state=state;}
        rest(){return this.busy?'thinking':this.hovered?'hover':'idle';}
        armSleep(){
            this.clear(this.sleepTimer);
            this.sleepTimer=this.later(()=>{
                if(!this.opened&&!this.busy&&!this.hovered){this.set('sleeping');this.look(0,0);}
                else this.armSleep();
            },90000);
        }
        wake(){
            if(this.state==='sleeping')this.set('idle');
            // Avoid scheduling one timer for every pointer event.
            if(!this.lastWake || performance.now()-this.lastWake>3000){
                this.lastWake=performance.now();this.armSleep();
            }
        }
        react(action){
            this.wake();this.clear(this.stateTimer);
            if(action==='open'){
                this.opened=true;this.badge.hidden=true;this.button.dataset.greeting='false';
                this.set(this.busy?'thinking':'happy');
                if(!this.busy)this.stateTimer=this.later(()=>this.set(this.rest()),1500);
            }else if(action==='close'||action==='minimize'){
                this.opened=false;this.set(this.rest());this.armSleep();
            }else if(action==='thinking'){
                this.busy=true;this.set('thinking');this.look(0,-8);
            }else if(action==='talking'){
                this.busy=false;this.look(0,0);this.set('talking');
                if(!this.opened)this.badge.hidden=false;
                this.stateTimer=this.later(()=>{
                    this.set('happy');
                    this.stateTimer=this.later(()=>this.set(this.rest()),1400);
                },2200);
            }else if(action==='error'){
                this.busy=false;this.look(0,0);this.set(this.rest());
            }
        }
        look(x,y){
            this.targetX=this.motion.matches?0:x;this.targetY=this.motion.matches?0:y;
            if(this.motion.matches){
                this.x=this.y=0;this.paint();return;
            }
            if(this.frame || document.hidden)return;
            const step=()=>{
                if(this.disposed||document.hidden){this.frame=0;return;}
                this.x+=(this.targetX-this.x)*.12;this.y+=(this.targetY-this.y)*.12;
                this.paint();
                if(Math.abs(this.targetX-this.x)+Math.abs(this.targetY-this.y)>.05)this.frame=requestAnimationFrame(step);
                else{this.frame=0;this.x=this.targetX;this.y=this.targetY;this.paint();}
            };
            this.frame=requestAnimationFrame(step);
        }
        paint(){
            this.character.style.setProperty('--look-x',this.x.toFixed(2)+'px');
            this.character.style.setProperty('--look-y',this.y.toFixed(2)+'px');
        }
        blinkLoop(){
            this.later(()=>{
                if(!document.hidden&&!this.motion.matches&&this.state!=='sleeping'){
                    this.character.classList.add('is-blinking');
                    this.later(()=>this.character.classList.remove('is-blinking'),220);
                }
                this.blinkLoop();
            },3500+Math.random()*5000);
        }
        idleLoop(){
            this.later(()=>{
                if(!document.hidden&&!this.motion.matches&&this.state==='idle'){
                    this.character.style.setProperty('--idle-tilt',(Math.random()*3-1.5).toFixed(2)+'deg');
                }
                this.idleLoop();
            },7000+Math.random()*6000);
        }
        destroy(){
            if(this.disposed)return;
            this.disposed=true;this.events.abort();cancelAnimationFrame(this.frame);
            for(const id of this.timers)clearTimeout(id);
            this.timers.clear();
        }
    }
    function mount(){
        const root=document.getElementById('forge-chat');
        if(root?.querySelector('.forge-penguin')&&!root.forgePenguin)root.forgePenguin=new ForgePenguin(root);
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
