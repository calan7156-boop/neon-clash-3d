(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const ui = window.ArenaIcons;
  const icon = name => ui.icon(name);
  const fighters = [
    {name:'烬刃', call:'EMBER', color:'#ff6334'},
    {name:'青岚', call:'GALE', color:'#66edf4'},
    {name:'紫电', call:'VOLT', color:'#be8cff'},
    {name:'曜影', call:'ECLIPSE', color:'#ffce46'}
  ];
  const stages = ['落日云城','雨夜街区','深空轨道','雪夜神社','熔岩工厂','赛博天台'];
  const weaponList = [['katana','光刃'],['staff','脉冲棍'],['twin','双刃']];
  const skillList = [['dash','冲刺'],['step','疾步']];
  const panes = ['menu','lobby','roster','loadout','fight'];
  const pageNames = {menu:'主菜单',lobby:'联机大厅',roster:'角色选择',loadout:'备战',fight:'对战中'};

  let page = 'menu', seat = 0, state = {
    online:false,running:false,paused:false,role:'local',ready:false,inRoom:false,
    chars:[0,1],skills:['dash','step'],gear:['katana','katana'],arena:0,phase:'countdown'
  };
  let confirmExit = false;
  const game = () => window.ArcadeGame;
  const apply = (method,...args) => game()?.[method]?.(...args);
  const fx = () => window.ArenaAudio?.play('select');
  const body = document.body;
  const shell = document.createElement('main');
  shell.id='ak-shell';
  shell.innerHTML = `
    <div class="ak-stage" id="ak-stage" data-page="menu">
      <div class="ak-vignette" aria-hidden="true"></div>
      <section class="ak-page ak-menu" data-pane="menu" aria-label="主菜单">
        <div class="ak-menu-logo"><h1 id="ak-title"><span class="sr-only">NEON CLASH 霓虹对决</span></h1><p>霓虹对决</p></div>
        <div class="ak-modes">
          <button class="ak-mode featured" id="ak-online"><span class="ak-mode-icon">${icon('wireless')}</span><b>好友联机</b><small>ONLINE VS</small></button>
          <button class="ak-mode" id="ak-local"><span class="ak-mode-icon">${icon('pad')}</span><b>同屏对战</b><small>LOCAL VS</small></button>
          <button class="ak-mode" id="ak-cpu"><span class="ak-mode-icon">${icon('trophy')}</span><b>人机对战</b><small>VS CPU</small></button>
        </div>
      </section>
      <section class="ak-page ak-lobby" data-pane="lobby" aria-label="联机大厅" hidden>
        <div class="ak-lobby-card"><span class="ak-kicker">ONLINE VERSUS</span><h2>联机大厅</h2><div id="ak-lobby-controls"></div><button class="ak-text-btn" data-back>‹ 返回主菜单</button></div>
      </section>
      <section class="ak-page ak-pick" data-pane="roster" aria-label="角色选择" hidden>
        <header class="ak-scene-title"><span class="ak-kicker">FIGHTER SELECT</span><h2>选择斗士</h2></header>
        <div class="ak-roster-body"><div class="ak-portrait-slot" id="ak-fighter-0"></div><div class="ak-draft"><div id="ak-seats" class="ak-seats"></div><div id="ak-cast" class="ak-cast"></div><div id="art-note"></div><button class="ak-confirm" id="ak-roster-next"></button><button class="ak-text-btn" data-back>‹ 返回</button></div><div class="ak-portrait-slot right" id="ak-fighter-1"></div></div>
      </section>
      <section class="ak-page ak-load" data-pane="loadout" aria-label="对战配置" hidden>
        <header class="ak-scene-title"><span class="ak-kicker">BATTLE SETUP</span><h2>对战配置</h2></header>
        <div class="ak-kit-layout"><div id="ak-kits" class="ak-kits"></div><div class="ak-arena-pick"><div class="ak-field-head"><h3>选择竞技场</h3><button id="v-rules"></button><small id="ak-stage-ownership"></small><select id="ak-level" aria-label="电脑难度和训练模式" hidden><option>入门</option><option selected>标准</option><option>困难</option><option>大师</option><option>训练</option></select></div><div id="ak-stage-tiles"></div></div>
          <div class="ak-go"><button class="ak-text-btn" data-back>‹ 重选斗士</button><button class="ak-confirm" id="ak-ready"></button></div>
        </div>
      </section>
      <section class="ak-page ak-match" data-pane="fight" aria-label="双人对战" hidden><div id="ak-match-mount"></div><div id="ak-result" hidden><div id="ak-result-box"></div></div></section>
    </div>
    <footer class="ak-bottom"><button class="ak-text-btn" id="ak-back">‹ 返回</button><div class="ak-keytips" id="ak-navkeys"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>ENTER</kbd> 确认</span></div><span id="ak-location"></span><button class="ak-text-btn" id="v-watch" hidden>邀请观战</button><button id="ak-match-exit" class="ak-text-btn" hidden>${icon('exit')} 离开对战</button></footer>`;
  document.querySelector('.shell').before(shell);
  $('v-rules').onclick=()=>window.ArenaSeries.configure();
  $('v-watch').onclick=()=>apply('watchLink');
  $('ak-title').append($('wordmark'));
  $('ak-lobby-controls').append($('network-actions'));
  $('ak-stage-tiles').append($('arenas'));
  $('ak-match-mount').append($('cabinet'));
  $('screen').append($('ak-result'));
  $('guide-ok').before($('controls'));
  const fc = document.createElement('button');
  fc.id='ak-full'; fc.className='top-button';
  fc.innerHTML=icon('expand'); fc.title='全屏街机';fc.setAttribute('aria-label','全屏街机');
  document.querySelector('.top-actions').append(fc);
  fc.onclick = async () => {
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { $('ak-stage').scrollIntoView({block:'start'}); }
  };
  document.addEventListener('fullscreenchange',() => {
    fc.innerHTML=icon(document.fullscreenElement?'shrink':'expand');
    fc.setAttribute('aria-label',document.fullscreenElement?'退出全屏':'全屏街机');
  });
  body.classList.add('arcade-on');
  const isOnline = () => state.online;
  const ownSeat = () => state.role==='guest'?1:0;
  const canPick = i => !isOnline() || i===ownSeat();
  const selectedChar = i => fighters[state.chars?.[i]]?state.chars[i]:i;
  const primary = (button,label,enabled=true) => {
    button.innerHTML='<strong>'+label+'</strong>';
    button.disabled=!enabled;
  };
  const sheet=new Image();
  sheet.onload=()=>drawPortraits(shell);
  sheet.src='./cast.jpg';
  function paintPortrait(canvas,id,flip=false) {
    const ctx=canvas.getContext('2d');
    const {width:w,height:h}=canvas;
    ctx.clearRect(0,0,w,h);
    if(!sheet.naturalWidth) {
      window.ArenaCombat.drawPortrait(ctx,id,w,h,flip);
      return;
    }
    const sw=sheet.naturalWidth/2, sh=sheet.naturalHeight/2;
    const scale=Math.max(w/sw,h/sh);
    const cw=w/scale,ch=h/scale;
    ctx.save();
    if(flip){ctx.translate(w,0);ctx.scale(-1,1);}
    ctx.drawImage(sheet,(id%2)*sw+(sw-cw)*.5,Math.floor(id/2)*sh+(sh-ch)*.46,cw,ch,0,0,w,h);
    ctx.restore();
  }

  function drawPortraits(element) {
    element.querySelectorAll('canvas[data-char]').forEach(c=>paintPortrait(c,Number(c.dataset.char),c.dataset.flip==='true'));
  }
  function portraitMarkup(id,i) {
    const f=fighters[id];
    return '<div class="ak-fighter-slab" style="--char:'+f.color+'"><div class="ak-portrait-graphic"><i></i><canvas data-char="'+id+'" data-flip="'+Boolean(i)+'" width="420" height="385"></canvas></div><div class="ak-fighter-caption"><span>P'+(i+1)+'</span><div><small>'+f.call+'</small><strong>'+f.name+'</strong></div></div></div>';
  }
  function roleLabel(i) {
    if(state.cpu && i===1)return '电脑';
    if(!isOnline()) return '玩家 '+(i+1);
    return i===ownSeat()?'你':'好友';
  }
  const portraitKeys = [], kitKeys = [];
  let castKey='', seatKey='';
  function roster() {
    if(isOnline())seat=ownSeat();
    for(let i=0;i<2;i++) {
      const id=selectedChar(i),slot=$('ak-fighter-'+i);
      if(portraitKeys[i]!==id){slot.innerHTML=portraitMarkup(id,i);drawPortraits(slot);portraitKeys[i]=id;}
    }
    const seatsStamp=[seat,state.role,isOnline(),state.cpu].join();
    if(seatKey!==seatsStamp) {
      const el=$('ak-seats');
      el.innerHTML=[0,1].map(i=>'<button data-seat="'+i+'" aria-pressed="'+(seat===i)+'" '+(!canPick(i)?'disabled':'')+'>P'+(i+1)+' <b>'+roleLabel(i)+'</b></button>').join('');
      el.querySelectorAll('button').forEach(b=>b.onclick=()=>{fx();seat=+b.dataset.seat;roster();});
      seatKey=seatsStamp;
    }
    const stamp=seat+':'+state.chars;
    if(castKey!==stamp){
      const el=$('ak-cast');
      el.innerHTML=fighters.map((f,id)=>{
        const players=[0,1].filter(i=>selectedChar(i)===id).map(i=>'P'+(i+1)).join('·');
        return '<button class="ak-cast-btn" aria-label="选择'+f.name+'" aria-pressed="'+(selectedChar(seat)===id)+'" style="--char:'+f.color+'" data-char="'+id+'"><canvas data-char="'+id+'" width="150" height="102"></canvas><strong>'+f.name+'</strong>'+(players?'<span>'+players+'</span>':'')+'</button>';
      }).join('');
      el.querySelectorAll('button').forEach(b=>b.onclick=()=>{fx();apply('character',seat,+b.dataset.char);});
      drawPortraits(el);castKey=stamp;
    }
    const art=window.ArenaCombat.arts[selectedChar(seat)];
    const reverse=window.ArenaCombat.reverseArts[selectedChar(seat)];
    $('art-note').textContent=['近战压制','远距牵制','高速绕背','重投破防'][selectedChar(seat)]+'  ·  '+art.name+' / '+reverse.name;
    $('art-note').title=art.description+' / '+reverse.description;
    primary($('ak-roster-next'),!isOnline()&&seat===0?(state.cpu?'选择电脑对手':'确认 P1 · 选择 P2'):'确认斗士');
  }
  function kitColumn(i) {
    const id=selectedChar(i), f=fighters[id];
    const gear=state.gear?.[i]||'katana',skill=state.skills?.[i]||'dash';
    const locked=!canPick(i)||(isOnline()&&(i===0?state.hostArmed:state.guestReady));
    const opponent=state.cpu&&i===1?' · 电脑':!canPick(i)?' · 好友':'';
    const choices=(items,selected,kind)=>items.map(([k,label])=>'<button data-slot="'+i+'" data-'+kind+'="'+k+'" aria-pressed="'+(selected===k)+'" '+(locked?'disabled':'')+'>'+ (kind==='weapon'?icon(k):'')+label+'</button>').join('');
    return '<div class="ak-kit" style="--char:'+f.color+'"><div class="ak-kit-title"><canvas data-char="'+id+'" data-flip="'+Boolean(i)+'" width="93" height="76"></canvas><div><small>P'+(i+1)+opponent+'</small><b>'+f.name+'</b></div><strong>'+f.call+'</strong></div><div class="ak-equip"><h3>武器</h3><div class="ak-choices">'+choices(weaponList,gear,'weapon')+'</div><h3>身法</h3><div class="ak-choices ak-skills">'+choices(skillList,skill,'skill')+'</div></div></div>';
  }
  function loadout() {
    let stamps=[0,1].map(i=>[selectedChar(i),state.gear?.[i],state.skills?.[i],state.role,state.cpu,state.guestReady,state.hostArmed].join()).join('|');
    if(kitKeys[0]!==stamps){
      const el=$('ak-kits');
      const focus=el.contains(document.activeElement) ? document.activeElement.dataset : null;
      el.innerHTML=kitColumn(0)+kitColumn(1);
      drawPortraits(el);
      if(focus){
        const kind=focus.weapon?'weapon':'skill';
        el.querySelector('[data-slot="'+focus.slot+'"][data-'+kind+'="'+focus[kind]+'"]')?.focus({preventScroll:true});
      }
      el.querySelectorAll('[data-weapon]').forEach(b=>b.onclick=()=>{
        const select=$('weapons').querySelectorAll('select')[+b.dataset.slot];
        if(select.disabled)return;
        select.value=b.dataset.weapon;select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      el.querySelectorAll('[data-skill]').forEach(b=>b.onclick=()=>{fx();apply('skill',+b.dataset.slot,b.dataset.skill);});
      kitKeys[0]=stamps;
    }
    $('ak-stage-ownership').textContent=isOnline()?'房主选图':'';
    const training=state.cpu&&state.difficulty==='训练';
    $('v-rules').disabled=training;
    $('v-rules').textContent=training?'自由训练':'赛制 · '+(window.ArenaCombat.formats[state.rules?.mode]||'经典对决')+'  ▾';
    $('ak-level').hidden=!state.cpu;
    $('ak-level').value=state.difficulty||'标准';
    const armed=state.role==='guest'?state.guestReady:state.hostArmed;
    const other=state.role==='guest'?state.hostArmed:state.guestReady;
    primary($('ak-ready'),!isOnline()?(state.cpu&&state.difficulty==='训练'?'进入训练':'开始对战'):armed?'已就绪 · 取消':other?'好友已就绪 · 准备开战':'准备就绪');
  }

  function scorecard(summary){
    const panel=document.createElement('div');
    panel.className='v-stats';
    const [a,b]=summary.stats;
    const label=i=>(state.cpu&&i===1?'CPU':'P'+(i+1))+'  '+fighters[summary.ids[i]].name;
    const head=document.createElement('header');
    for(const value of [label(0),summary.rounds.join('  —  '),label(1)]){
      const el=document.createElement('b');el.textContent=value;head.append(el);
    }
    panel.append(head);
    for(const [k,name] of [['damage','总伤害'],['combo','最高连击'],['guard','成功格挡'],['parry','精准格挡'],['punish','反击命中'],['tech','拆投']]){
      if(!a[k]&&!b[k]&&k==='tech')continue;
      const row=document.createElement('div');
      for(const n of [a[k],name,b[k]]){
        const node=document.createElement(typeof n==='number'?'b':'span');
        node.textContent=n;
        if(n===Math.max(a[k],b[k]) && a[k]!==b[k])node.className='leader';
        row.append(node);
      }
      panel.append(row);
    }
    return panel;
  }
  let resultMode='';
  function result() {
    const visible=confirmExit||state.paused||state.phase==='matchover';
    const plate=$('ak-result');plate.hidden=!visible;
    if(!visible){resultMode='';return;}
    const el=$('ak-result-box');
    const mode=confirmExit?'exit':state.phase==='matchover'?'over':'pause';
    const headline=mode==='exit'?'离开本场对战？':mode==='over'?(state.summary?.outcome||'对战结束'):'已暂停';
    const stamp=mode+headline+String(state.votes)+String(state.score);
    if(resultMode===stamp)return;
    resultMode=stamp;
    apply('releaseInputs');
    el.classList.toggle('v-over',mode==='over');
    el.innerHTML='<strong></strong><button class="ak-confirm" id="ak-result-main"></button><button class="ak-text-btn" id="ak-result-alt"></button>';
    el.firstElementChild.textContent=headline;
    primary($('ak-result-main'),mode==='over'?(isOnline()?'返回备战':'再来一场'):'继续对战');
    $('ak-result-alt').textContent=mode==='exit'?'离开并返回主菜单':mode==='over'?'返回主菜单':'返回备战';
    if(mode==='over'){
      if(state.spectator){
        primary($('ak-result-main'),'结束观战');
        $('ak-result-alt').hidden=true;
      }else if(isOnline()){
        const mine=state.votes?.[ownSeat()],other=state.votes?.[1-ownSeat()];
        primary($('ak-result-main'),mine?'等待好友 · 取消':other?'接受再战':'原阵容再战');
        const edit=document.createElement('button');edit.className='ak-text-btn';edit.textContent='返回备战';
        edit.onclick=()=>{apply('reset');setPage('loadout');};$('ak-result-main').after(edit);
      }
      if(state.summary){
        el.firstElementChild.after(scorecard(state.summary));
        if(state.rules.mode!=='survival'){
          const tally=document.createElement('small');tally.textContent='累计胜场  '+state.score.join(' : ');
          el.firstElementChild.append(tally);
        }
      }
      const clips=document.createElement('div');clips.className='v-clips';
      clips.innerHTML='<button>整场回放</button><button>最后一击</button>';
      if(window.ArenaSeries.clipped()||state.spectator)clips.children[0].textContent='对战回放';
      clips.children[0].onclick=()=>window.ArenaSeries.play(false);
      clips.children[1].onclick=()=>window.ArenaSeries.play(true);
      $('ak-result-alt').before(clips);
    }
    if(mode==='over' && !isOnline()){
      const kit=document.createElement('button');
      kit.className='ak-text-btn';kit.textContent='调整装备';
      kit.onclick=()=>{apply('reset');setPage('loadout');};
      $('ak-result-main').after(kit);
    }
    $('ak-result-main').onclick=()=>{
      fx();
      if(mode==='exit'){confirmExit=false;result();}
      else if(mode==='over' && !isOnline()) apply('start');
      else if(mode==='over'){if(state.spectator)mainMenu();else apply('rematch');}
      else $('pause').click();
    };
    $('ak-result-alt').onclick=()=>{
      if(mode==='pause'){apply('reset');setPage('loadout');}
      else mainMenu();
    };
  }
  function mainMenu() {
    confirmExit=false;
    if(state.online) apply('leave');
    else if(state.running) apply('reset');
    apply('mode',false);seat=0;setPage('menu');
  }
  function back() {
    fx();
    if(page==='menu')return;
    if(page==='fight'){
      if(confirmExit){confirmExit=false;result();}
      else{confirmExit=true;result();}
    } else if(page==='loadout'){
      if(isOnline())apply(state.role==='guest'?'guestReady':'hostArmed',false);
      setPage('roster');
    } else if(page==='roster'&&!isOnline()&&seat===1){seat=0;roster();}
    else mainMenu();
  }
  function setPage(which) {
    if(!panes.includes(which))return;
    const changed=which!==page;page=which;
    $('ak-stage').dataset.page=which;body.dataset.arcadePage=which;
    for(const pane of shell.querySelectorAll('[data-pane]'))pane.hidden=pane.dataset.pane!==which;
    document.querySelector('.nav-current').innerHTML='<i></i>'+pageNames[which];
    const link=Number.isFinite(state.latency)?' · '+state.latency+' ms'+(state.jitter>=12?' · 抖动 '+state.jitter+' ms':'')+(state.delay?' · '+state.delay+'F':''):'';
    const modeStatus = state.spectator?'观战':state.cpu?'人机 · '+state.difficulty:isOnline() && state.ready?state.transport+' · P'+(ownSeat()+1)+link:'同屏对战';
    $('ak-location').textContent=which==='fight'?stages[state.arena]+' · '+modeStatus:(which==='loadout'||which==='roster')?modeStatus:'';
    $('ak-back').hidden=true;
    $('v-watch').hidden=state.role!=='host'||state.code?.[0]!=='P'||!['lobby','loadout','roster','fight'].includes(which);
    $('v-watch').textContent=state.guests?'观战 '+state.guests+' / 3':'邀请观战';
    $('ak-match-exit').hidden=which!=='fight';
    $('ak-navkeys').hidden=which==='fight';
    if(changed) $('ak-navkeys').firstElementChild.innerHTML=which==='roster'?'<kbd>←</kbd><kbd>→</kbd> 选人':'<kbd>↑</kbd><kbd>↓</kbd> 选择';
    if(which==='lobby')$('network-actions').hidden=false;
    if(which==='roster')roster();
    if(which==='loadout')loadout();
    if(which==='fight')result();
    if(changed){
      document.activeElement?.blur();
      shell.scrollIntoView({block:'start',behavior:'instant'});
      if(scrollY<100)window.scrollTo(0,0);
    }
  }
  function sync(view) {
    if(!view)return;
    const was=state;state={...state,...view};
    if(state.running){
      if($('rulebook').open)$('rulebook').close('cancel');
      setPage('fight');return;
    }
    confirmExit=false;
    if(state.online&&state.ready&&(page==='menu'||page==='lobby')){seat=ownSeat();setPage('roster');}
    else if(state.online&&!state.ready&&(state.invited||state.pending||state.inRoom||was.ready||page==='fight'))setPage('lobby');
    else if(page==='fight')setPage('loadout');
    else setPage(page);
  }
  window.ArcadeUI={sync,screen:()=>page,refreshPortraits:()=>drawPortraits(shell)};
  function mode(online,cpu=false) {
    fx();seat=0;apply('mode',online,cpu);
    if(!game())$(online?'online':'local').click();
    setPage(online?(state.ready?'roster':'lobby'):'roster');
  }
  $('ak-level').onchange=e=>{fx();apply('difficulty',e.target.value);};
  $('ak-cpu').onclick=()=>mode(false,true);
  $('ak-online').onclick=()=>mode(true);$('ak-local').onclick=()=>mode(false);
  $('ak-roster-next').onclick=()=>{fx();if(!isOnline()&&seat===0){seat=1;roster();}else setPage('loadout');};
  $('ak-ready').onclick=()=>{
    fx();
    if(!isOnline())apply('start');
    else if(state.role==='guest')apply('guestReady',!state.guestReady);
    else apply('hostArmed',!state.hostArmed);
  };
  $('ak-back').onclick=back;$('ak-match-exit').onclick=back;
  shell.querySelectorAll('[data-back]').forEach(b=>b.onclick=back);
  document.querySelector('.brand').onclick=e=>{e.preventDefault();if(page==='fight'){confirmExit=true;result();}else mainMenu();};
  document.addEventListener('keydown',e=>{
    if(window.ArenaSeries.active()){if(e.key==='Escape')window.ArenaSeries.end();return;}
    if($('rulebook').open||$('guide').open || e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    if(page==='fight') {
      if(!$('ak-result').hidden && e.key==='Enter' && !e.target.matches('button')) {
        e.preventDefault();e.stopImmediatePropagation();$('ak-result-main').click();return;
      }
      if(state.online && !confirmExit && e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back();return;}
      if(confirmExit&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back();}
      return;
    }
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back();return;}
    if(e.target.matches?.('input,select,textarea'))return;
    if(page==='roster' && e.key.startsWith('Arrow')){
      e.preventDefault();e.stopImmediatePropagation();
      const offset={ArrowLeft:3,ArrowRight:1,ArrowUp:2,ArrowDown:2}[e.key];
      apply('character',seat,(selectedChar(seat)+offset)%4);
      $('ak-roster-next').focus({preventScroll:true});return;
    }
    if(e.key==='Enter' && !e.target.matches('button,a') && (page==='roster'||page==='loadout')){
      e.preventDefault();e.stopImmediatePropagation();
      $(page==='roster'?'ak-roster-next':'ak-ready').click();return;
    }
    if(!['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Enter'].includes(e.key))return;
    const pane=shell.querySelector('[data-pane="'+page+'"]');
    const buttons=[...pane.querySelectorAll('button:not([disabled])')].filter(b=>b.offsetWidth&&b.offsetHeight);
    if(!buttons.length)return;
    const current=buttons.indexOf(document.activeElement);
    if(e.key==='Enter' && document.activeElement?.matches('button,a') && current<0)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(e.key==='Enter') (buttons[current]||buttons[0]).click();
    else {
      const dir=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;
      buttons[(current<0?(dir>0?0:buttons.length-1):(current+dir+buttons.length)%buttons.length)].focus();
    }
  },true);

  setPage('menu');
  sync(game()?.view?.());
})();
