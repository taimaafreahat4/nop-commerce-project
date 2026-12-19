(function () {
    function init() {
        const root=document.getElementById('forge-chat');
        if(!root || root.dataset.ready) return;
        root.dataset.ready='true';
        const panel=root.querySelector('.forge-chat-panel'), toggle=root.querySelector('.forge-chat-toggle');
        const messages=root.querySelector('.forge-chat-messages'),form=root.querySelector('.forge-chat-form');
        const input=form.querySelector('input'),send=form.querySelector('button'),quick=root.querySelector('.forge-chat-quick');
        const ar=root.dataset.ar==='true',history=[];
        const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
        let closeTimer;
        const mascot=action=>root.dispatchEvent(new CustomEvent('forge:mascot',{detail:action}));
        function message(text,who){
            const el=document.createElement('p');el.className='forge-chat-message forge-chat-'+who;
            el.textContent=text;el.dir='auto';messages.appendChild(el);return el;
        }
        function open(value,action){
            clearTimeout(closeTimer);
            panel.classList.remove('is-closing');
            toggle.setAttribute('aria-expanded',String(value));
            mascot(value?'open':action||'close');
            if(value){panel.hidden=false;input.focus();}
            else{
                panel.classList.add('is-closing');
                closeTimer=setTimeout(()=>{panel.hidden=true;panel.classList.remove('is-closing');},reduced.matches?0:180);
                toggle.focus();
            }
        }
        toggle.addEventListener('click',()=>open(toggle.getAttribute('aria-expanded')!=='true'));
        root.querySelector('.forge-chat-close').addEventListener('click',()=>open(false));
        root.querySelector('.forge-chat-minimize').addEventListener('click',()=>open(false,'minimize'));
        window.addEventListener('pagehide',()=>clearTimeout(closeTimer),{once:true});
        root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){open(false);e.stopPropagation();}});
        function scroll(){messages.scrollTop=messages.scrollHeight;}
        async function ask(text){
            text=text.trim();
            if(!text || text.length>500 || form.dataset.busy) return;
            form.dataset.busy='true';send.disabled=true;mascot('thinking');
            message(text,'user');input.value='';
            const typing=document.createElement('div');
            typing.className='forge-chat-message forge-chat-bot forge-chat-typing';
            typing.setAttribute('aria-label',ar?'جارٍ البحث':'Searching');
            for(let i=0;i<3;i++) typing.appendChild(document.createElement('i'));
            messages.appendChild(typing);scroll();
            try{
                const res=await fetch('/ForgeAssistant/Ask',{method:'POST',headers:{
                    'Content-Type':'application/json',
                    'RequestVerificationToken':root.querySelector('input[name="__RequestVerificationToken"]').value
                },body:JSON.stringify({message:text,history:history.slice(-6)})});
                if(!res.ok) throw new Error(String(res.status));
                const data=await res.json();typing.remove();mascot('talking');
                const answer=message(data.answer,'bot');
                if(data.cards?.length){
                    const group=document.createElement('div');group.className='forge-chat-results';
                    for(const card of data.cards){
                        const a=document.createElement('a');a.className='forge-chat-card';a.href=card.url;
                        const img=document.createElement('img');img.src=card.image;img.alt=card.name;img.loading='lazy';
                        const info=document.createElement('span');info.className='forge-chat-card-info';
                        const name=document.createElement('span');name.className='forge-chat-card-name';name.textContent=card.name;name.dir='auto';
                        const price=document.createElement('span');price.className='forge-chat-card-price';
                        price.textContent=new Intl.NumberFormat(ar?'ar-JO':'en-JO',{style:'currency',currency:'JOD'}).format(card.price);
                        const link=document.createElement('span');link.className='forge-chat-card-link';link.textContent=ar?'اكتشف المنتج ←':'Explore product →';
                        info.append(name,price,link);a.append(img,info);group.appendChild(a);
                    }
                    messages.appendChild(group);
                }
                history.push(text,data.answer);history.splice(0,Math.max(0,history.length-6));
                messages.scrollTo({top:answer.offsetTop-messages.offsetTop-12,behavior:reduced.matches?'auto':'smooth'});
            }catch(error){mascot('error');
                typing.remove();
                message(error.message==='429'?(ar?'خلّينا نرتاح لحظة، جرّب بعد دقيقة.':'Please try again in a minute.'):(ar?'ما قدرت أوصل للنتائج هلأ. جرّب سؤالك مرة ثانية.':'I couldn’t load results. Please try your question again.'),'bot');scroll();
            }finally{delete form.dataset.busy;send.disabled=false;}
        }
        const suggestions=ar?
            [['↗','أول مرة أتزلج','معدات تزلج للمبتدئين'],['◈','خوذ تحت 100','خوذ تحت 100'],['❄','معدات للأطفال','معدات أطفال'],['%','العروض والكوبونات','كوبون']]:
            [['↗','First time skiing','Best skis for beginners'],['◈','Helmets under 100','Helmets under 100'],['❄','Kids equipment','Kids gear'],['%','Offers & coupons','Which coupons are available?']];
        for(const [icon,label,question] of suggestions){
            const b=document.createElement('button');b.type='button';
            const symbol=document.createElement('b');symbol.textContent=icon;symbol.setAttribute('aria-hidden','true');
            b.append(symbol,document.createTextNode(label));b.addEventListener('click',()=>ask(question));quick.appendChild(b);
        }
        form.addEventListener('submit',e=>{e.preventDefault();ask(input.value);});
    }
    if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);else init();
})();


