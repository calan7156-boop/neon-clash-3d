(() => {
  'use strict';

  const buttonLabels = { left:'左移', right:'右移', jump:'跳跃', guard:'格挡', dash:'身法', attack:'轻击', heavy:'重击', special:'必杀' };
  const actionPaths = {
    special:'M14 2 3 14h7l-1 8 12-13h-8z',
    jump:'M12 19V5m-6 6 6-6 6 6',
    guard:'m12 3 7.7 3v5.7c0 4.9-3.5 7.7-7.7 10-4.2-2.3-7.7-5.1-7.7-10V6z',
    dash:'M3 7h5M2 12h7m-4 5h3m1.5-1.5 7.7-7.7m-4.7-.3h5v5',
    heavy:'M2 16 14 4l5 5L7 21zm4-4 6 6m2-9 6-6M3 7l3-3',
    attack:'M4 19.8 8 16m-2.7-2.4 5.4 5.2m-2.4-3.6L17 5.4 21 3l-1.7 5.5-8.6 9.2'
  };
  let instance;
  const parked = new Map();
  const phone = matchMedia('(max-width:1100px), (pointer:coarse) and (max-width:1366px)');
  const coarse = matchMedia('(any-pointer:coarse)');
  let watchedDeck;

  function park(node,host) {
    if(!node || !host || parked.has(node)) return;
    const origin=document.createComment('battle-control');
    node.before(origin); parked.set(node,origin); host.append(node);
  }
  function restore() {
    for(const [node,origin] of parked) origin.replaceWith(node);
    parked.clear();
  }

  // Put the original, functioning utility controls on one rail while fighting.
  // Returning to the menu or attaching a mouse restores their regular locations.
  function layout() {
    const playing=document.body.dataset.arcadePage==='fight' && watchedDeck && !watchedDeck.hidden;
    const compact=Boolean(playing && phone.matches && (coarse.matches || navigator.maxTouchPoints>0));
    document.body.classList.toggle('touch-match',compact);
    if(!compact){restore();return;}
    const rail=document.querySelector('#cabinet .monitor-actions');
    ['depth','help','sound','ak-match-exit'].forEach(id=>park(document.getElementById(id),rail));
    const status=document.querySelector('#cabinet .status');
    park(document.getElementById('ak-location'),status);
  }
  const observer=new MutationObserver(layout);
  function watch(deck) {
    if(watchedDeck===deck)return;
    observer.disconnect();
    watchedDeck=deck;
    observer.observe(document.body,{attributes:true,attributeFilter:['data-arcade-page']});
    observer.observe(deck,{attributes:true,attributeFilter:['hidden']});
    const guide=document.getElementById('guide');
    if(guide&&!guide.querySelector('.tc-help')){
      const help=makeControl('section','tc-help');
      help.append(makeControl('h3','','触控操作'),makeControl('p','','在左侧滑动切换方向，上划跳跃。轻击点按出招，前进＋轻击出中击。格挡＋轻击投技，格挡＋必杀释放 EX。'));
      const actions=guide.querySelector('h3');
      if(actions)actions.before(help);else guide.append(help);
    }
    layout();
  }
  phone.addEventListener('change',layout);
  coarse.addEventListener('change',layout);

  function makeControl(tag,className,text) {
    const node=document.createElement(tag);
    node.className=className;
    if(text)node.textContent=text;
    if(tag==='button')node.type='button';
    return node;
  }
  function svg(action) {
    const ns='http://www.w3.org/2000/svg';
    const el=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    el.setAttribute('viewBox','0 0 24 24');
    el.setAttribute('aria-hidden','true');
    el.setAttribute('fill','none');el.setAttribute('stroke','currentColor');
    el.setAttribute('stroke-width','1.8');el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round');
    path.setAttribute('d',actionPaths[action]);el.append(path);
    return el;
  }
  function button(seat,action,className) {
    const node=makeControl('button',className);
    node.dataset.action=action;
    node.setAttribute('aria-label','P'+(seat+1)+' '+buttonLabels[action]);
    node.setAttribute('aria-pressed','false');
    return node;
  }

  function build(deck,seats,onInput) {
    if(instance)instance.dispose();
    const controller=new AbortController();
    const options={signal:controller.signal};
    const listen=(el,type,handle)=>el.addEventListener(type,handle,options);
    const contacts=new Map(),holds=new Map(),panels=[],dashKeys=[],cool=[];
    const timers=new Set();
    let disposed=false;
    deck.replaceChildren();deck.classList.add('tc-deck');
    deck.dataset.players=String(seats.length);

    function report(index,action,change) {
      const key=index+':'+action, previous=holds.get(key)||0, n=Math.max(0,previous+change);
      if(n)holds.set(key,n);else holds.delete(key);
      if(Boolean(previous)===Boolean(n))return;
      const panel=panels[index],down=n>0;
      const node=panel.querySelector('[data-action="'+action+'"]');
      node?.classList.toggle('is-held',down);
      node?.setAttribute('aria-pressed',String(down));
      if(action==='crouch')panel.querySelector('.tc-stick').classList.toggle('is-low',down);
      if(action==='jump')panel.querySelector('.tc-stick').classList.toggle('is-jumping',down);
      onInput(index,action,down);
    }
    // A jump from the stick and one from a button may overlap. Each finger
    // owns its own set of actions so releasing one never cancels the other.
    function change(contact,next) {
      for(const a of contact.actions)if(!next.includes(a))report(contact.index,a,-1);
      for(const a of next)if(!contact.actions.includes(a))report(contact.index,a,1);
      contact.actions=next;
    }
    function release(id) {
      const contact=contacts.get(id);
      if(!contact)return;
      contacts.delete(id);
      change(contact,[]);
      if(contact.stick){
        contact.stick.style.removeProperty('--tc-shift');
        contact.stick.classList.remove('is-active');
      }
      if(typeof id==='number' && contact.capture?.hasPointerCapture(id)){
        contact.capture.releasePointerCapture(id);
      }
    }
    function clear() {
      for(const id of [...contacts.keys()])release(id);
      for(const timer of timers)clearTimeout(timer);
      timers.clear();
    }
    function pointerStart(e,index,capture,stick) {
      if(e.pointerType==='mouse' && e.button!==0)return null;
      if(stick && [...contacts.values()].some(c=>c.stick===stick))return null;
      e.preventDefault();
      const contact={index,capture,stick,startY:e.clientY,actions:[]};
      contacts.set(e.pointerId,contact);
      capture.setPointerCapture(e.pointerId);
      return contact;
    }
    function stickMove(e,contact) {
      const track=contact.stick,r=track.getBoundingClientRect();
      if(!r.width)return;
      const axis=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/(r.width/2)));
      const next=[];
      if(axis<-.11)next.push('left'); else if(axis>.11)next.push('right');
      if(contact.startY-e.clientY>Math.max(15,r.height*.25))next.push('jump');
      else if(e.clientY-contact.startY>Math.max(13,r.height*.21))next.push('crouch');
      track.style.setProperty('--tc-shift',(axis*r.width*.23).toFixed(1)+'px');
      change(contact,next);
    }
    function buttonAt(e,group) {
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('button[data-action]');
      return target && group.contains(target)?[target.dataset.action]:[];
    }
    function bindPointers(group,index,stick) {
      listen(group,'pointerdown',e=>{
        if(!stick&&!e.target.closest('button[data-action]'))return;
        const contact=pointerStart(e,index,group,stick);
        if(!contact)return;
        if(stick){stick.classList.add('is-active');stickMove(e,contact);}
        else change(contact,buttonAt(e,group));
      });
      listen(group,'pointermove',e=>{
        const contact=contacts.get(e.pointerId);
        if(!contact || contact.capture!==group)return;
        if(stick)stickMove(e,contact);else change(contact,buttonAt(e,group));
      });
      ['pointerup','pointercancel','lostpointercapture'].forEach(event=>{
        listen(group,event,e=>release(e.pointerId));
      });
    }
    function bindAccessible(group,index) {
      group.querySelectorAll('button[data-action]').forEach(node=>{
        const action=node.dataset.action,key='key:'+index+':'+action;
        function press(){
          if(contacts.has(key))return;
          const contact={index,actions:[]};contacts.set(key,contact);change(contact,[action]);
        }
        listen(node,'keydown',e=>{
          if(e.key!==' '&&e.key!=='Enter')return;
          e.preventDefault();e.stopPropagation();if(!e.repeat)press();
        });
        listen(node,'keyup',e=>{
          if(e.key!==' '&&e.key!=='Enter')return;
          e.preventDefault();e.stopPropagation();release(key);
        });
        listen(node,'blur',()=>release(key));
        listen(node,'click',e=>{
          if(e.detail!==0 || e.pointerType)return;
          press();
          const timer=setTimeout(()=>{timers.delete(timer);release(key);},85);
          timers.add(timer);
        });
      });
    }

    seats.forEach((seat,index)=>{
      const panel=makeControl('div','tc-player');
      panel.dataset.seat=String(seat+1);
      panel.setAttribute('role','group');panel.setAttribute('aria-label','玩家 '+(seat+1)+' 触控手柄');
      const move=makeControl('div','tc-move'),caption=makeControl('div','tc-caption');
      caption.append(makeControl('b','tc-seat','P'+(seat+1)),makeControl('span','tc-stick-name','移动'));
      const stick=makeControl('div','tc-stick');
      stick.setAttribute('role','group');stick.setAttribute('aria-label','左右滑动移动，上划跳跃，下划蹲伏');
      const l=button(seat,'left','tc-direction'),r=button(seat,'right','tc-direction');
      const lg=makeControl('span','tc-direction-glyph','◀'),rg=makeControl('span','tc-direction-glyph','▶');
      lg.setAttribute('aria-hidden','true');rg.setAttribute('aria-hidden','true');l.append(lg);r.append(rg);
      const knob=makeControl('span','tc-knob');knob.setAttribute('aria-hidden','true');
      const up=makeControl('span','tc-up','⌃');up.setAttribute('aria-hidden','true');
      stick.append(l,r,knob,up);move.append(caption,stick);
      const actionGroup=makeControl('div','tc-actions');
      for(const action of ['jump','special','guard','dash','heavy','attack']){
        const node=button(seat,action,'tc-key tc-'+action);
        node.append(svg(action),makeControl('span','tc-key-label',buttonLabels[action]));actionGroup.append(node);
        if(action==='dash')dashKeys.push(node);
      }
      panel.append(move,actionGroup);panels.push(panel);deck.append(panel);
      bindPointers(stick,index,stick);bindPointers(actionGroup,index,null);
      bindAccessible(panel,index);
    });
    listen(deck,'contextmenu',e=>e.preventDefault());
    listen(window,'blur',clear);listen(window,'pagehide',clear);
    listen(document,'visibilitychange',()=>{if(document.hidden)clear();});
    listen(window,'orientationchange',clear);
    instance={
      clear,
      cooldowns(fractions,fighters){
        panels.forEach((panel,i)=>{
          const key=panel.querySelector('.tc-special'),p=fighters[i];
          if(!p)return;
          const text=p.energy>=120&&p.crouch&&p.guard?'终结':p.artCool>0?p.artCool.toFixed(1):p.energy>=40 && p.guard?'EX':'必杀';
          const label=key.querySelector('.tc-key-label');
          if(label.textContent!==text)label.textContent=text;
          key.classList.toggle('charged',p.energy>=40);
        });
        if(deck.hidden||!fractions)return;
        dashKeys.forEach((node,i)=>{
          const fraction=Number.isFinite(fractions[i])?Math.max(0,Math.min(1,fractions[i])):0;
          const level=Math.ceil(fraction*24);
          if(cool[i]===level)return;
          cool[i]=level;
          node.style.setProperty('--tc-cooldown',String(level/24));
          node.classList.toggle('is-cooling',level>0);
        });
      },
      dispose(){if(disposed)return;disposed=true;clear();controller.abort();}
    };
    watch(deck);
  }
  window.ArenaTouch={build,clear:()=>instance?.clear(),cooldowns:(values,players)=>instance?.cooldowns(values,players)};
})();
