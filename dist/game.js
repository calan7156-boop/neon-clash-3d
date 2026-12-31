(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { create, step, weapons } = window.ArenaCombat;
  const icons = window.ArenaIcons;
  const sound = window.ArenaAudio;
  const names = ['落日云城','雨夜街区','深空轨道'];
  const traits = {katana:'均衡',staff:'长距',twin:'速攻'};
  const actions = ['crouch','medium','heavy','grab','special','left','right','jump','attack','guard','dash'];
  const keysets = [
    {KeyS:'crouch',KeyI:'medium',KeyO:'heavy',KeyH:'grab',KeyU:'special',KeyA:'left',KeyD:'right',KeyW:'jump',KeyJ:'attack',KeyK:'guard',KeyL:'dash'},
    {ArrowDown:'crouch',Digit5:'medium',Numpad5:'medium',Digit6:'heavy',Numpad6:'heavy',Digit0:'grab',Numpad0:'grab',Digit4:'special',Numpad4:'special',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',Digit1:'attack',Digit2:'guard',Digit3:'dash',Numpad1:'attack',Numpad2:'guard',Numpad3:'dash'}
  ];
  const fresh = () => Object.fromEntries(actions.map(a => [a,false]));
  const keys = new Set();
  const touchStrike=['attack','attack'];
  const touchHeld = [fresh(),fresh()];
  const hud = [...document.querySelectorAll('.fighter-hud')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer: coarse), (any-pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const smallTouchScreen = touch && matchMedia('(pointer: coarse), (max-width: 900px), (max-height: 540px)').matches;
  const canvas=$('game');
  const paintFight=window.ArenaCamera.create(canvas);
  const depth=$('depth');
  let useDepth=!!window.Arena3D;
  try { useDepth=useDepth && localStorage.getItem('neon-depth')!=='off'; } catch {}
  let depthAvailable=!!window.Arena3D;
  function depthLabel(){
    depth.disabled=!depthAvailable;
    depth.textContent=useDepth?'3D':'2D';
    depth.title=!depthAvailable?'当前设备使用 2D 兼容画面':useDepth?'切换到 2D 兼容画面':'切换到 3D 画面';
    depth.setAttribute('aria-label',depth.title);
    depth.setAttribute('aria-pressed',String(useDepth));
  }
  depthLabel();
  depth.onclick=()=>{
    useDepth=!useDepth;
    try { localStorage.setItem('neon-depth',useDepth?'on':'off'); } catch {}
    const layer=document.querySelector('.arena-depth');
    if(layer)layer.hidden=!useDepth;
    depthLabel();
    window.ArcadeUI?.refreshPortraits();
    depth.blur();
  };
  let arena = 0, gear = ['katana','katana'], chars = [0,1], skills = ['dash','step'];
  let state = create(gear,arena,chars,skills);
  let guestReady = false, hostArmed = false, roundId = 0;
  let difficulty='标准', dummy=0, showBoxes=false, practiceDamage=0;
  const practice=()=>cpu && difficulty==='训练';
  const lab=document.createElement('div');
  lab.id='ak-lab';lab.hidden=true;
  lab.innerHTML='<button type="button" id="lab-dummy"></button><span></span><button type="button" id="lab-box">判定</button><button type="button" id="lab-reset">重置</button>';
  $('screen').append(lab);
  $('lab-dummy').onclick=()=>{dummy=(dummy+1)%4;updateLab();};
  $('lab-box').onclick=()=>{showBoxes=!showBoxes;updateLab();};
  $('lab-reset').onclick=()=>{
    if(!practice()||!running||paused)return;
    state=create(gear,arena,chars,skills);state.phase='fight';state.phaseTime=0;
    state.players[0].x=436;state.players[1].x=564;practiceDamage=0;clearInputs();cue='';hudCache='';
    updateLab();
  };
  function updateLab(){
    lab.hidden=!practice()||!running||paused;
    if(lab.hidden)return;
    state.boxes=showBoxes;
    $('lab-box').setAttribute('aria-pressed',String(showBoxes));
    const label=['木桩','站防','蹲防','重击'][dummy];
    if($('lab-dummy').textContent!==label)$('lab-dummy').textContent=label;
    const p=state.players[0], w=window.ArenaCombat.currentMove(p), t=p.attackTime;
    const phase=t<0?'待机':t<w.windup?'起手':t<w.windup+w.active?'判定':'收招';
    const text=phase+(t>=0?' '+Math.floor(t*60)+'F':'')+' · '+practiceDamage+' 伤害';
    if(lab.children[1].textContent!==text)lab.children[1].textContent=text;
  }
  let cpu=false, thinkAt=0, cpuInput={};
  let frameId=0, inputId=0, ack=0, historyInputs=[], lastReceived=0, interval=40;
  let prediction = null, lastPing = 0, latency = null;
  let invited = new URLSearchParams(location.search).has('room');
  const impulseActions = ['jump','dash','attack','medium','heavy','grab','special','guard'];
  let localImpulses = [fresh(),fresh()];
  let online = false, running = false, paused = false, enabled = true;
  let room = null, ready = false, pending = false, attempt = 0, statusText = '';
  let remote = fresh(), snapshotAt = 0, sentAt = 0;
  let prevSnapshot = null, guestAt = 0, lastInput = '', hudCache = '', cue = '', announced = '';
  let invite = '', lastFrame = performance.now();
  try { enabled = localStorage.getItem('neon-clash-sfx') !== 'off'; } catch {}
  sound.setEnabled(enabled);
  function playerInputs(i) {
    const result = {...touchHeld[i]};
    for (const code of keys) {
      const action = keysets[i][code];
      if (action) result[action] = true;
    }
    return result;
  }
  function recordPress(presses,action,input) {
    if(!impulseActions.includes(action))return;
    presses[action]=true;
    if(action==='special')presses.artDir=Number(!!input.right)-Number(!!input.left);
  }
  function clearInputs() {
    keys.clear();
    window.ArenaTouch.clear();
    touchHeld.forEach(seat => Object.assign(seat,fresh()));
    localImpulses = [fresh(),fresh()];
    if (online && room && !room.isHost && running) transmitInput(true);
  }
  function notify(text) {
    if (announced !== text) { announced = text; $('announcer').textContent = text; }
  }
  function setStatus(text) {
    if (text !== statusText) { statusText = text; $('status').textContent = text; }
  }
  function setInfo(text) { $('network-info').textContent = text; }
  function send(message) { if (room && ready) room.send(message); }
  function view() {
    return {online,cpu,difficulty,transport:room?.transport||(ready?'直连':''),running,paused,phase:state.phase,role:room?(room.isHost?'host':'guest'):'local',
      ready,inRoom:!!room,pending,arena,gear:[...gear],chars:[...chars],skills:[...skills],
      guestReady,hostArmed,invited,latency,jitter:Math.round(jitter),code:room?.code||''};
  }
  function pushSetup() {
    send({type:'setup',version:8,arena,gear,chars,skills,guestReady,hostArmed});
  }
  function canPick(slot) {
    return (slot===0||slot===1) && (!running||state.phase==='matchover') && (!online || (ready && slot===(room.isHost?0:1)));
  }
  function pick(kind,slot,value) {
    if (!canPick(slot)) return;
    if (kind==='character' && Number.isInteger(value) && value>=0 && value<4) chars[slot]=value;
    else if (kind==='skill' && ['dash','step'].includes(value)) skills[slot]=value;
    else return;
    if (online && !room.isHost) send({type:kind,value});
    changeSetup();
  }
  function confirmSeat(host,value) {
    if (!online || !ready || !room || room.isHost!==host || (running && state.phase!=='matchover')) return;
    if (host) {hostArmed=!!value;pushSetup();}
    else {guestReady=!!value;send({type:'ready',value:guestReady});}
    syncControls();
    if (host && hostArmed && guestReady) startMatch();
  }
  function soundUI() {
    $('sound').innerHTML = icons.icon(enabled ? 'volume':'mute')+'<span>音效 '+(enabled?'开':'关')+'</span>';
    $('sound').setAttribute('aria-pressed',String(enabled));
  }
  function buildSelectors() {
    names.forEach((name,i) => {
      const b = document.createElement('button');
      b.className = 'arena-btn'; b.title = name; b.setAttribute('aria-label',name);
      b.innerHTML = '<canvas width="220" height="102" aria-hidden="true"></canvas><strong>'+name+'</strong>';
      const c = b.querySelector('canvas').getContext('2d');
      c.scale(220/1000,102/450);
      window.ArenaScenery.draw(c,i,1);
      b.onclick = () => { arena = i; changeSetup(); };
      $('arenas').append(b);
    });
    gear.forEach((id,i) => {
      const el = document.createElement('label');
      el.className = 'weapon-row p'+(i+1);
      el.innerHTML = '<span class="pill">P'+(i+1)+'</span><span class="weapon-icon"></span><select aria-label="玩家 '+(i+1)+' 武器"></select><span class="weapon-kind"></span><span class="chev">'+icons.icon('chevron')+'</span>';
      const select = el.querySelector('select');
      Object.entries(weapons).forEach(([key,weapon]) => select.add(new Option(weapon.name,key)));
      select.onchange = () => {
        gear[i] = select.value;
        if (room && !room.isHost) send({type:'weapon',id:gear[1]});
        changeSetup();
      };
      $('weapons').append(el);
    });
  }
  function changeSetup(quiet = false) {
    if (!quiet) sound.play('select');
    if (!running) state = create(gear,arena,chars,skills);
    if (room?.isHost) { if(quiet)guestReady=false;else hostArmed=false;pushSetup(); }
    else if (room) guestReady=false;
    syncControls(); updateHud();
  }
  function syncControls() {
    const locked = running && state.phase !== 'matchover';
    const guest = room && !room.isHost;
    $('local').setAttribute('aria-pressed',String(!online));
    $('online').setAttribute('aria-pressed',String(online));
    $('local').disabled = (running || pending || !!room) && online;
    $('online').disabled = locked && !online;
    $('local-actions').hidden = online; $('network-actions').hidden = !online;
    [...$('arenas').children].forEach((b,i) => {
      b.setAttribute('aria-pressed',String(i === arena)); b.disabled = locked || !!guest;
    });
    [...$('weapons').children].forEach((row,i) => {
      const select = row.querySelector('select');
      select.value = gear[i]; select.disabled = locked || (guest ? i===0 : room?.isHost && ready && i===1);
      row.querySelector('.weapon-icon').innerHTML = icons.icon(gear[i]);
      row.querySelector('.weapon-kind').textContent = traits[gear[i]];
    });
    $('stage-name').textContent = names[arena]; $('stage-code').textContent = 'STAGE 0'+(arena+1);
    $('arena-index').textContent = '0'+(arena+1)+' / 03';
    $('start').querySelector('strong').textContent = !running?'开始对战':state.phase==='matchover'?'再来一场':paused?'继续对战':'暂停对战';
    $('start').querySelector('span').innerHTML = icons.icon(locked&&!paused?'pause':'play');
    $('pause').hidden = online || !locked;
    $('back-setup').hidden = online || !running || (!paused && state.phase!=='matchover');
    $('pause').innerHTML = icons.icon(paused?'play':'pause');
    $('pause').setAttribute('aria-label',paused?'继续':'暂停');
    $('keyboard-tip').hidden = online;
    $('keyboard-tip').innerHTML = locked?'<kbd>ESC</kbd> '+(paused?'继续':'暂停'):'<kbd>ENTER</kbd> 开始对战';
    $('room-idle').hidden = !!room;
    $('room-live').hidden = !room;
    $('host').disabled = pending;
    $('join-form').querySelector('button').disabled = pending;
    $('room-input').disabled = pending;
    $('room-code').textContent = room?.code || '';
    $('net-start').disabled = !ready || !room?.isHost || locked;
    $('net-start').querySelector('strong').textContent = !ready?'等待好友加入':locked?'正在对战':guest?'等待房主开始':running?'再来一场':'开始对战';
    $('touch-deck').hidden = !touch || !running;
    hud.forEach((el,i)=>{el.querySelector('.tagline strong').textContent=['烬刃','青岚','紫电','曜影'][chars[i]];});
    window.ArcadeUI?.sync(view());
  }
  const binding = (letters,text) => '<span class="binding"><span class="keys">'+letters.map(k=>'<kbd>'+k+'</kbd>').join('')+'</span>'+text+'</span>';
  function buildGuides() {
    const labels = ['移动','跳跃','下蹲','轻击','中击','重击','投技','防御','身法','必杀'];
    const groups = [[['A','D'],['W'],['S'],['J'],['I'],['O'],['H'],['K'],['L'],['U']],[['←','→'],['↑'],['↓'],['1'],['5'],['6'],['0'],['2'],['3'],['4']]];
    const seats = cpu ? [0] : online ? [room && !room.isHost ? 1 : 0] : [0,1];
    if (smallTouchScreen) {
      $('control-rows').textContent='下滑摇杆下蹲，前进＋轻击出中击，格挡＋轻击投技。';
    } else {
      $('control-rows').innerHTML = seats.map((seat,index) => '<div class="control-row p'+(seat+1)+'"><span class="player-label">P'+(seat+1)+'</span>'+groups[index].map((g,j)=>binding(g,labels[j])).join('')+'</div>').join('');
    }
    if (touch) window.ArenaTouch.build($('touch-deck'), seats, (i,action,pressed) => {
      if (pressed && (!running || paused || state.phase==='matchover' || $('guide').open || $('ak-result')?.hidden===false)) return;
      if(action==='attack'){
        if(pressed){
          const p=state.players[online && room && !room.isHost?1:i];
          const held=touchHeld[i];
          touchStrike[i]=!held.guard && !held.crouch && (p.facing===1?held.right:held.left) && p.attackTime<0?'medium':'attack';
        }
        action=touchStrike[i];
      }
      touchHeld[i][action] = pressed;
      if (pressed) recordPress(localImpulses[i],action,playerInputs(i));
      transmitInput(true);
    });
  }
  function reset() {
    historyInputs=[];lastReceived=0;thinkAt=0;
    running=false; paused=false; remote=fresh(); prevSnapshot=null; cue=''; clearInputs();
    guestReady=false;hostArmed=false;prediction=null;
    state=create(gear,arena,chars,skills); hudCache=''; setStatus('准备就绪'); syncControls(); updateHud();
  }
  function startMatch() {
    if (online && (!ready || !room?.isHost || !guestReady || !hostArmed)) return;
    if (running && state.phase!=='matchover') { togglePause(); return; }
    sound.unlock(); sound.play('start');
    state=create(gear,arena,chars,skills); running=true; paused=false; cue=''; remote=fresh(); clearInputs();
    resetClock();frameId=0;thinkAt=0;practiceDamage=0;
    if(practice()){
      state.phase='fight';state.phaseTime=0;state.players[0].x=436;state.players[1].x=564;
    }
    roundId++; guestReady=false;hostArmed=false;prediction=null;
    lastFrame=performance.now(); snapshotAt=0; hudCache='';
    send({type:'start',arena,gear,chars,skills,state,roundId}); syncControls(); updateHud();
    document.activeElement?.blur();
    if (touch) $('cabinet').scrollIntoView({block:'nearest'});
  }
  function togglePause() {
    if (online || !running || state.phase==='matchover') return;
    paused=!paused; clearInputs(); lastFrame=performance.now(); cue=''; syncControls(); updateHud();
  }
  const gauges=hud.map((el,i)=>{
    const meter=document.createElement('div');
    meter.className='art-meter';
    meter.innerHTML='<div><i></i></div><b></b>';
    const guard=document.createElement('div');
    guard.className='guard-track';
    guard.innerHTML='<i></i>';
    guard.setAttribute('role','meter');
    guard.setAttribute('aria-label','防御槽');
    guard.setAttribute('aria-valuemin','0');guard.setAttribute('aria-valuemax','100');
    el.append(guard,meter);
    const combo=document.createElement('div');
    combo.className='combo-count p'+i;
    $('screen').append(combo);
    return {meter,guard,fill:meter.querySelector('i'),label:meter.querySelector('b'),combo};
  });
  function updateMeters(){
    state.players.forEach((p,i)=>{
      const ui=gauges[i];
      const reverse=p.special ? p.reverse : p.speed*p.facing<0 && !p.stun && !p.dashTime;
      const art=(reverse ? window.ArenaCombat.reverseArts : window.ArenaCombat.arts)[p.charId];
      const energy=Math.floor(p.energy);
      const poise=Math.ceil(p.poise);
      if(ui.poise!==poise){
        ui.poise=poise;
        ui.guard.setAttribute('aria-valuenow',poise);
        ui.guard.firstElementChild.style.transform='scaleX('+poise/100+')';
        ui.guard.classList.toggle('risk',poise<=34);
      }
      const label=(energy>=120?'MAX · ':energy>=40?'EX · ':'')+art.name+(p.artCool>0?'  '+p.artCool.toFixed(1):'');
      if(ui.label.textContent!==label)ui.label.textContent=label;
      if(ui.energy!==energy){
        ui.fill.style.width=(energy/1.2)+'%';ui.energy=energy;
        ui.meter.classList.toggle('full',energy>=120);
      }
      let combo='';
      if(p.special && p.attackTime<.48)combo=(p.ex?'EX ':'')+art.name;
      if(p.streak>0 && p.hits>1)combo=p.hits+' HITS';
      if(p.callTime>0)combo=p.call;
      if(p.kind==='charge' && p.attackTime<.5)combo='蓄力';
      ui.combo.classList.toggle('notice',!!combo&&!combo.includes('HITS'));
      if(ui.combo.textContent!==combo)ui.combo.textContent=combo;
    });
  }
  function updateHud() {
    updateLab();if(running)updateMeters();
    const timer=Math.ceil(state.timeLeft);
    const round=state.round;
    const phase=!running?'ready':paused?'paused':state.phase;
    const count=Math.ceil(state.phaseTime);
    const opening=!practice() && phase==='fight' && state.timeLeft>59.66;
    const cache=[roundId,state.players[0].hp,state.players[1].hp,state.scores,round,phase,timer,count,opening,state.winner].join(',');
    if (cache===hudCache) return;
    hudCache=cache;
    window.ArenaHealth.update(hud,state,{running,matchId:roundId});
    hud.forEach((el,i) => {
      [...el.querySelectorAll('.points i')].forEach((p,j)=>p.classList.toggle('won',state.scores[i]>j));
    });
    $('clock').textContent=practice()?'∞':String(timer).padStart(2,'0');
    $('round').textContent='ROUND '+String(round).padStart(2,'0');
    const victor=cpu && state.winner===1?'CPU':'P'+(state.winner+1);
    const outcome=state.winner<0?'平局':victor+' 获胜';
    const labels = {
      paused:['PAUSED','已暂停','已暂停'],
      countdown:['ROUND '+String(round).padStart(2,'0'),'READY','准备开战'],
      fight:opening?['','FIGHT!','对战进行中']:null,
      roundover:[outcome,state.winner<0?'DRAW':state.timeLeft<=0?'TIME UP':'K.O.',state.winner<0?'平局重赛':'本局结束'],
      matchover:['MATCH COMPLETE',outcome,'对战结束']
    };
    const message=labels[phase];
    const plate=$('announcement');
    plate.hidden=!message || phase==='paused' || phase==='matchover';
    if (message) { plate.firstElementChild.textContent=message[0]; plate.lastElementChild.textContent=message[1]; }
    setStatus(message?.[2] || (phase==='fight'?'对战进行中':online&&ready?'好友已就位':'准备就绪'));
    const newCue=phase+':'+round+(phase==='countdown'?':'+count:'');
    if (cue!==newCue) {
      cue=newCue;
      if (phase==='countdown' && count>0) sound.play('countdown');
      if (phase==='fight') sound.play('start');
      if (phase==='matchover') { sound.play('win'); syncControls(); }
      if (message) notify(message[0]+' '+message[1]);
      window.ArcadeUI?.sync(view());
    }
  }
  function transmitInput(force=false) {
    if (!running || !online || !ready || !room || room.isHost || state.phase==='matchover') return;
    const input=playerInputs(0), now=performance.now();
    const bits=actions.reduce((v,a,i)=>v|(input[a]?1<<i:0),0);
    const pending=historyInputs.length && historyInputs.at(-1).id>ack;
    if(!force && bits===lastInput && now-sentAt<(pending?32:175))return;
    sentAt=now;
    if(force || bits!==lastInput || !pending || now-historyInputs.at(-1).at>170){
      lastInput=bits;
      const estimate=clockOrigin===null?0:Math.round((now-clockOrigin)*HZ/1000);
      const tick=Math.max(estimate,(historyInputs.at(-1)?.tick??-1)+1);
      historyInputs.push({id:++inputId,tick,bits,input,at:now});
      if(historyInputs.length>90)historyInputs.shift();
    }
    const samples=historyInputs.slice(-5).map(({id,tick,bits})=>({id,tick,bits}));
    send({type:'input',roundId,samples});
  }
  let habits={rush:0,shell:0},botRelease=0,lastObserved=-1;
  function computer(now,dt) {
    if(state.phase!=='fight'){
      habits={rush:0,shell:0};lastObserved=-1;thinkAt=0;return {};
    }
    const [human,bot]=state.players,dx=human.x-bot.x,d=Math.abs(dx);
    const forward=dx>0?'right':'left',back=dx>0?'left':'right';
    if(lastObserved!==human.combo){
      lastObserved=human.combo;
      if(human.combo)habits.rush=Math.min(1,habits.rush+.26);
    }
    habits.rush=Math.max(0,habits.rush-dt*.29);
    habits.shell=Math.max(0,Math.min(1,habits.shell+dt*(human.guard?1.5:-.55)));
    if(now<thinkAt)return now<botRelease?cpuInput:{};
    const {normal,currentMove}=window.ArenaCombat;
    const reach=normal(bot,'light').reach,mid=normal(bot,'medium').reach;
    const w=currentMove(human),t=human.attackTime;
    const danger=t>=0 && t<w.windup+w.active && d<w.reach+30;
    const whiff=t>=w.windup+w.active && t<w.windup+w.active+w.recovery-.06;
    const wave=state.waves.some(x=>x.player===0 && Math.abs(x.x-bot.x)<125);
    const roll=Math.random(),chance=()=>Math.random();
    const level={'入门':0,'标准':1,'困难':2,'大师':3}[difficulty]??1;
    let delay=[205,115,94,72][level]+chance()*[105,80,56,43][level];
    cpuInput={};
    if(human.y<340 && human.vy>0 && d<normal(bot,'rise').reach+15 && roll<.34+level*.19){
      cpuInput={crouch:true,heavy:true};
    }else if(bot.grabbed && roll<.16+.16*level)cpuInput.grab=true;
    else if(bot.down && bot.down<.47 && roll<.52)cpuInput={[back]:true,dash:true};
    else if(bot.attackHit && bot.follow && roll<.82){
      if(isFinisher(bot) && !bot.artCool)cpuInput.special=true;
      else if(!isFinisher(bot))cpuInput.attack=true;
    }else if(bot.counter || whiff && d<mid+12 && roll<.74){
      cpuInput=d<reach?{attack:true}:{medium:true};
    }else if(human.down){
      if(d>80)cpuInput[forward]=true;
      else if(roll<.33)cpuInput[back]=true;
    }else if((danger || wave) && roll<.32+.14*level+.23*habits.rush){
      if(human.kind==='grab' || wave && roll<.16)cpuInput.jump=true;
      else if(human.kind==='charge' && d<reach)cpuInput.attack=true;
      else if(bot.poise<26 && !bot.dashCool)cpuInput={[back]:true,dash:true};
      else {
        cpuInput.guard=true;
        cpuInput.crouch=(human.kind==='sweep'||state.waves.some(w=>w.player===0&&w.low)) && chance()<.39+.18*level;
      }
    }else if(habits.shell>.46 && roll<.76){
      if(d<55)cpuInput.grab=true;
      else if(!human.crouch && d<normal(bot,'sweep').reach)cpuInput={crouch:true,attack:true};
      else if(d<mid && roll<.36){cpuInput.heavy=true;delay=395;}
      else cpuInput[forward]=true;
    }else if(!bot.artCool && d<(bot.charId===1?555:153) && roll<.21){
      cpuInput.special=true;cpuInput.guard=bot.energy>=40 && (bot.energy>=120 || chance()<.34);
      cpuInput.crouch=bot.energy>=120;
      if([human.y<337,d<121,d>95,danger][bot.charId])cpuInput[back]=true;
    }else if(d>mid){
      cpuInput[forward]=true;
      if(d>246 && roll<.26)cpuInput.dash=true;
      if(roll>.89)cpuInput.jump=true;
    }else if(roll<.14 && d<normal(bot,'sweep').reach)cpuInput={crouch:true,attack:true};
    else if(roll<.48)cpuInput[d<reach && chance()<.78?'attack':'medium']=true;
    else if(roll<.62)cpuInput.heavy=true;
    else if(roll<.81)cpuInput[back]=true;
    else cpuInput.guard=true;
    thinkAt=now+delay;
    const pulse=cpuInput.attack||cpuInput.medium||cpuInput.heavy||cpuInput.special||cpuInput.grab;
    botRelease=now+(pulse?delay*.65:delay);
    return cpuInput;
  }
  function isFinisher(p){return p.kind==='heavy'||p.kind==='charge';}

  // Inputs are transitions on the same 120 Hz clock as combat. The host owns
  // the result, but late packets replace only the ticks they actually cover.
  const HZ=120, BACKLOG=16, timeline=[], scheduled=new Map();
  let tickNo=0, remainder=0, dirty=Infinity, newest=0, previousTick=-1;
  let clockOrigin=null, jitter=0, lastRemoteAt=0;
  function resetClock(){
    tickNo=ack=newest=remainder=0;previousTick=-1;dirty=Infinity;
    clockOrigin=null;timeline.length=0;scheduled.clear();lastRemoteAt=0;
    remote=fresh();historyInputs=[];inputId=0;sentAt=0;lastInput='';
  }
  function receiveInputs(msg){
    if(!running || !Array.isArray(msg.samples))return;
    for(const item of msg.samples.slice(-5)){
      if(!item || !Number.isSafeInteger(item.id) || item.id<=newest ||
         !Number.isSafeInteger(item.tick) || !Number.isInteger(item.bits) ||
         item.bits<0 || item.bits>=(1<<actions.length))continue;
      newest=item.id;
      const input=Object.fromEntries(actions.map((a,i)=>[a,!!(item.bits & (1<<i))]));
      const earliest=timeline[0]?.tick??tickNo;
      const tick=Math.min(tickNo+6,Math.max(earliest,previousTick+1,item.tick));
      previousTick=tick;
      scheduled.set(tick,{input,id:item.id});
      if(tick<tickNo)dirty=Math.min(dirty,tick);
      lastRemoteAt=performance.now();
    }
  }
  function runTick(frame){
    frame.before=structuredClone(state);
    frame.prior=remote;
    const sample=scheduled.get(frame.tick);
    if(sample){remote=sample.input;ack=Math.max(ack,sample.id);}
    if(frame.timeout)remote=fresh();
    frame.events=step(state,[frame.local,remote],1/HZ);
  }
  function correctedStep(now,dt,local){
    const events=[];
    if(dirty!==Infinity){
      const index=timeline.findIndex(f=>f.tick===dirty);
      if(index>=0){
        const first=timeline[index];
        state=first.before;remote=first.prior;
        const heard=timeline.slice(index).flatMap(f=>f.events);
        for(let i=index;i<timeline.length;i++){
          const frame=timeline[i];
          runTick(frame);
          for(const e of frame.events){
            const k=heard.findIndex(o=>o.player===e.player && o.type===e.type);
            if(k>=0)heard.splice(k,1);else events.push(e);
          }
        }
      }
      dirty=Infinity;
    }
    remainder+=dt*HZ;
    while(remainder>=1-1e-8){
      const frame={tick:tickNo++,local,timeout:now-lastRemoteAt>700};
      runTick(frame);events.push(...frame.events);timeline.push(frame);
      remainder-=1;
      local=playerInputs(0);
      localImpulses[0]=fresh();
      while(timeline.length>BACKLOG || (state.phase!=='fight' && timeline.length)){
        scheduled.delete(timeline.shift().tick);
      }
    }
    return events;
  }

  function simulate(now,dt) {
    if (!running || paused || state.phase==='matchover') return;
    if ($('ak-result')?.hidden===false && !online) return;
    if (online && !room?.isHost) { transmitInput(); return; }
    const p1=withPresses(playerInputs(0),localImpulses[0]);
    const p2=online ? null : practice() ? [{},{guard:true},{guard:true,crouch:true},{heavy:state.players[1].attackTime<0}][dummy] :
      cpu ? computer(now,dt) : withPresses(playerInputs(1),localImpulses[1]);
    const events=online?correctedStep(now,dt,p1):step(state,[p1,p2],dt);
    if(practice()){
      const [a,b]=state.players;
      if(b.hp<100)practiceDamage=(a.hits>1?practiceDamage:0)+100-b.hp;
      state.timeLeft=60;
      for(const p of state.players){
        p.energy=120;p.hp=100;
        if(p.attackTime<0 && !p.dashTime){p.artCool=0;p.dashCool=0;}
      }
    }
    if(!online)localImpulses=[fresh(),fresh()];
    events.forEach(e => sound.play(e.type,e.player));
    if (online && (now-snapshotAt>=(room?.transport==='直连'?29:45) || events.length || state.phase==='matchover')) {
      snapshotAt=now; send({type:'frame',state,events,roundId,frameId:++frameId,tick:tickNo,ack});
    }
  }
  function withPresses(held,presses) {
    const result={...held};
    for(const a of impulseActions) if(presses[a]) result[a]=true;
    if(presses.special)result.artDir=presses.artDir;
    return result;
  }
  function frame(now) {
    const dt=Math.min(.10,Math.max(0,(now-lastFrame)/1000)); lastFrame=now;
    simulate(now,dt);
    if (ready && now-lastPing>1100) {lastPing=now;send({type:'ping',at:now});}
    let imageState=state;
    if (online && room && !room.isHost && running && prevSnapshot && state.phase==='fight') {
      const alpha=Math.min(1,(now-guestAt)/interval);
      const ahead=Math.min(.065,Math.max(0,(now-guestAt-interval)/1000));
      imageState={...state,players:state.players.map((p,i) => {
        const old=prevSnapshot.players[i];return {...p,x:Math.max(27,Math.min(973,old.x+(p.x-old.x)*alpha+p.speed*ahead)),y:old.y+(p.y-old.y)*alpha};
      })};
      if(prediction && now-guestAt<260 && state.phase==='fight'){
        step(prediction,[{},withPresses(playerInputs(0),localImpulses[0])],dt);
        localImpulses[0]=fresh();
        const predicted=prediction.players[1];
        imageState.players[1]={...predicted,hp:state.players[1].hp,flash:state.players[1].flash};
      }
    }
    const t=reducedMotion&&!running?0:now/1000;
    const page=window.ArcadeUI?.screen();
    if(useDepth && (page==='fight'||page==='roster')){
      if(!window.Arena3D?.draw(canvas,imageState,t,dt,page==='roster')){
        useDepth=false;
        depthAvailable=!!window.Arena3D?.available();
        depthLabel();
        window.ArcadeUI?.refreshPortraits();
      }
    }
    if(page==='fight'){
      if(!useDepth)paintFight(imageState,t,!running,dt,arena);
      if (touch && running) {
        const fighters = online ? [imageState.players[room?.isHost ? 0 : 1]] : imageState.players;
        const moves=window.ArenaCombat.skills;
        window.ArenaTouch.cooldowns(fighters.map(p=>p.dashCool/(moves[p.skill]||moves.dash).cooldown),fighters);
      }
    }
    updateHud();
    requestAnimationFrame(frame);
  }
  function mode(value,solo=false) {
    if (pending || room || (running && state.phase!=='matchover')) return;
    cpu=solo;online=value; setInfo(''); reset(); buildGuides(); sound.play('select');
  }
  function validGear(value){return Array.isArray(value)&&value.length===2&&value.every(v=>typeof v==='string'&&Object.hasOwn(weapons,v));}
  function validSetup(msg){return validGear(msg.gear)&&Number.isInteger(msg.arena)&&msg.arena>=0&&msg.arena<names.length;}
  function validState(s) {
    return s && Array.isArray(s.waves) && s.waves.length<=4 && s.waves.every(w=>w && Number.isFinite(w.x) && Number.isFinite(w.y) && (w.player===0||w.player===1)) && Array.isArray(s.players) && s.players.length===2 && s.players.every(p=>p && Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.hp)&&Number.isInteger(p.charId)&&p.charId>=0&&p.charId<4&&Number.isFinite(p.poise)&&p.held&&Number.isFinite(p.energy)&&Number.isFinite(p.artCool)&&Object.hasOwn(window.ArenaCombat.skills,p.skill)&&Object.hasOwn(weapons,p.weapon)) && Array.isArray(s.effects) && s.effects.length<300 && Array.isArray(s.scores) && s.scores.length===2 && ['fight','countdown','roundover','matchover'].includes(s.phase) && Number.isFinite(s.timeLeft) && Number.isFinite(s.phaseTime);
  }
  function receive(msg) {
    if (!room || !msg || typeof msg!=='object') return;
    if ((msg.type==='setup'||msg.type==='hello') && msg.version!==8) {
      leaveRoom('双方游戏版本不同，请刷新页面后重新开房。');
      return;
    }
    if (msg.type==='ping' && Number.isFinite(msg.at)) {send({type:'pong',at:msg.at});return;}
    if (msg.type==='pong' && msg.at===lastPing) {
      const sample=Math.round(Math.max(0,performance.now()-msg.at));
      jitter=latency===null?0:.75*jitter+.25*Math.abs(sample-latency);
      latency=latency===null?sample:Math.round(.65*latency+.35*sample);
      window.ArcadeUI?.sync(view());return;
    }
    if(msg.type==='lobby' && running && state.phase==='matchover'){reset();return;}
    if (room.isHost) {
      if(msg.type==='input' && msg.roundId===roundId)receiveInputs(msg);
      if (msg.type==='weapon' && (!running || state.phase==='matchover') && Object.hasOwn(weapons,msg.id)) {
        gear[1]=msg.id; changeSetup(true);
      }
      const editable=!running||state.phase==='matchover';
      if (msg.type==='character' && editable && Number.isInteger(msg.value) && msg.value>=0 && msg.value<4){chars[1]=msg.value;changeSetup(true);}
      if (msg.type==='skill' && editable && ['dash','step'].includes(msg.value)){skills[1]=msg.value;changeSetup(true);}
      if (msg.type==='ready' && editable){guestReady=msg.value===true;pushSetup();syncControls();if(guestReady&&hostArmed)startMatch();}
      if(msg.type==='hello') pushSetup();
      return;
    }
    if (msg.type==='setup' && validSetup(msg) && (!running||state.phase==='matchover')) {
      arena=msg.arena; gear=[...msg.gear];readSetup(msg); if (!running) state=create(gear,arena,chars,skills); syncControls(); return;
    }
    if (msg.type==='start' && validSetup(msg) && validState(msg.state)) {
      arena=msg.arena; gear=[...msg.gear];readSetup(msg);roundId=msg.roundId; state=msg.state; prevSnapshot=null;prediction=null;
      lastReceived=0;resetClock();interval=40;guestAt=0;
      running=true; paused=false; clearInputs(); hudCache=''; syncControls(); updateHud();
      if(touch) $('cabinet').scrollIntoView({block:'nearest'});
    } else if (running && msg.type==='frame' && msg.roundId===roundId && validState(msg.state)) {
      if(!Number.isSafeInteger(msg.frameId) || msg.frameId<=lastReceived)return;
      if(Array.isArray(msg.events))msg.events.slice(0,10).forEach(e=>{
        if(e && ['slam','wind','charge','crush','hit','block','swing','dash','round','flare','tide','bolt','bell','parry','super'].includes(e.type))sound.play(e.type,e.player);
      });
      lastReceived=msg.frameId;
      const now=performance.now();
      if(!Number.isSafeInteger(msg.tick)||!Number.isSafeInteger(msg.ack))return;
      ack=Math.max(ack,msg.ack);
      const origin=now-(latency??interval)*.5-msg.tick*1000/HZ;
      clockOrigin=clockOrigin===null || Math.abs(origin-clockOrigin)>125 ? origin :
        clockOrigin+Math.max(-2,Math.min(2,(origin-clockOrigin)*.18));
      if(guestAt)interval=Math.max(16,Math.min(85,interval*.75+(now-guestAt)*.25));
      prevSnapshot=state;guestAt=now;state=msg.state;
      if(prevSnapshot.round!==state.round || prevSnapshot.phase!==state.phase)prevSnapshot=state;
      prediction=structuredClone(state);
      if (state.phase==='fight') {
        while(historyInputs.length>1 && historyInputs[1].id<=ack)historyInputs.shift();
        const end=Math.min(msg.tick+20,Math.round((now-clockOrigin)*HZ/1000));
        let index=0,held={};
        for(let n=msg.tick;n<end;n++){
          while(index<historyInputs.length && historyInputs[index].tick<=n)held=historyInputs[index++].input;
          step(prediction,[{},held],1/HZ);
        }
      }
      updateHud();
    }
  }
  function readSetup(msg) {
    if(Array.isArray(msg.chars)&&msg.chars.length===2&&msg.chars.every(c=>Number.isInteger(c)&&c>=0&&c<4))chars=[...msg.chars];
    if(Array.isArray(msg.skills)&&msg.skills.length===2&&msg.skills.every(s=>['dash','step'].includes(s)))skills=[...msg.skills];
    guestReady=msg.guestReady===true;hostArmed=msg.hostArmed===true;
  }
  function eraseRoomParam(){
    try {const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url);} catch {}
  }
  function leaveRoom(reason='已离开房间') {
    invited=false;attempt++;const old=room;room=null;pending=false;ready=false;latency=null;jitter=0;invite='';old?.close();eraseRoomParam();
    reset(); buildGuides(); setInfo(reason);
  }
  async function openRoom(code) {
    if (room || pending) return;
    if (code && !/^[A-Z0-9]{6}$/.test(code)) { setInfo('请输入 6 位房间码。'); return; }
    online=true;pending=true;ready=false; const current=++attempt;
    syncControls();setInfo(code?'正在加入房间…':'正在创建房间…');
    let earlyReady=false, inbox=[];
    function connected(){
      if(current!==attempt)return;
      if(!room){earlyReady=true;return;}
      ready=true;setInfo(room.isHost?'好友已加入，可以开始对战。':'已加入房间，由房主开始对战。');
      syncControls();buildGuides();setStatus('好友已就位');sound.play('select');
      if(room.isHost) pushSetup(); else send({type:'hello',version:8});
      inbox.splice(0).forEach(receive);
    }
    const callbacks={
      onStatus:text=>{if(current===attempt)setInfo(text);},
      onReady:connected,
      onMessage:msg=>{if(current===attempt){if(room)receive(msg);else if(inbox.length<12)inbox.push(msg);}},
      onClose:reason=>{if(current===attempt)leaveRoom(reason||'好友已离开，房间已关闭。');}
    };
    try {
      const result=code?await window.ArenaNetwork.join(code,callbacks):await window.ArenaNetwork.create(callbacks);
      if(current!==attempt){result.close();return;}
      room=result;pending=false;
      setInfo(code?'正在连接房主…':'将邀请链接发给好友，或分享房间码。');
      syncControls();buildGuides(); if(earlyReady)connected();
      invite=await window.ArenaNetwork.inviteUrl(room.code);
    } catch(e){
      if(current!==attempt)return;
      if(room){setInfo('房间已就绪，可分享房间码。');return;}
      pending=false;ready=false;syncControls();setInfo(e?.message||'连接失败，请重试。');
    }
  }
  async function copyInvite() {
    if(!room)return;
    const standalone=location.protocol==='file:';
    const value=standalone?room.code:(invite || await window.ArenaNetwork.inviteUrl(room.code));
    try {
      if(navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const input=document.createElement('textarea');input.value=value;document.body.append(input);input.select();
        const ok=document.execCommand('copy');input.remove();if(!ok)throw Error();
      }
      setInfo(standalone?'已复制房间码，让好友打开同一游戏后输入即可加入。':'已复制邀请链接，发给好友即可加入。');
    } catch { setInfo(value); }
  }
  function setFullscreenUI(){
    const active=!!document.fullscreenElement||$('cabinet').classList.contains('full-view');
    $('fullscreen').innerHTML=icons.icon(active?'shrink':'expand');
    $('fullscreen').setAttribute('aria-label',active?'退出全屏':'全屏');
  }
  $('fullscreen').onclick=async()=>{
    const cab=$('cabinet');
    if(document.fullscreenElement) await document.exitFullscreen();
    else if(cab.classList.contains('full-view')) cab.classList.remove('full-view');
    else { try { await cab.requestFullscreen(); } catch {cab.classList.add('full-view');} }
    setFullscreenUI();
  };
  document.addEventListener('fullscreenchange',setFullscreenUI);
  $('local').onclick=()=>mode(false);$('online').onclick=()=>mode(true);$('start').onclick=startMatch;
  $('net-start').onclick=startMatch;$('pause').onclick=togglePause;
  $('back-setup').onclick=reset;
  $('host').onclick=()=>openRoom('');$('leave').onclick=()=>leaveRoom();$('copy').onclick=copyInvite;
  $('join-form').onsubmit=e=>{e.preventDefault();openRoom($('room-input').value.trim().toUpperCase());};
  $('sound').onclick=()=>{enabled=!enabled;sound.setEnabled(enabled);sound.unlock();sound.play('select');soundUI();try{localStorage.setItem('neon-clash-sfx',enabled?'on':'off');}catch{}};
  $('help').onclick=()=>{
    clearInputs();
    if(running && !paused && !online && state.phase!=='matchover'){
      togglePause();
      $('guide').addEventListener('close',()=>{if(paused)togglePause();},{once:true});
    }
    $('guide').showModal();
  };
  $('close-guide').onclick=$('guide-ok').onclick=()=>$('guide').close();
  $('guide').onclick=e=>{if(e.target===$('guide')){const r=$('guide').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('guide').close();}};
  document.addEventListener('pointerdown',()=>sound.unlock(),{passive:true});
  document.addEventListener('keydown',e=>{
    sound.unlock();
    if($('guide').open || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
    if (window.ArcadeUI && window.ArcadeUI.screen()!=='fight') return;
    if(practice() && e.code==='KeyR' && !e.repeat){$('lab-reset').click();return;}
    if(e.code==='Escape'&&!e.repeat){if($('cabinet').classList.contains('full-view')){$('cabinet').classList.remove('full-view');setFullscreenUI();}else togglePause();return;}
    if(e.code==='Enter'&&!e.repeat&&!online&&state.phase!=='matchover'&&e.target.tagName!=='BUTTON'){e.preventDefault();startMatch();return;}
    if(!running||paused||state.phase==='matchover'||$('ak-result')?.hidden===false)return;
    if(keysets[0][e.code]||(!online&&keysets[1][e.code])){
      e.preventDefault();keys.add(e.code);
      if(!e.repeat){const seat=keysets[0][e.code]?0:1;const a=keysets[seat][e.code];recordPress(localImpulses[seat],a,playerInputs(seat));transmitInput(true);}
    }
  });
  document.addEventListener('keyup',e=>{if(keys.delete(e.code))transmitInput(true);});
  window.addEventListener('blur',clearInputs);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInputs();if(running&&!online&&!paused&&state.phase!=='matchover')togglePause();}lastFrame=performance.now();});
  setInterval(()=>{if(document.hidden&&online&&ready&&running){const now=performance.now();simulate(now,Math.min(.25,(now-lastFrame)/1000));lastFrame=now;}},50);
  window.addEventListener('pagehide',()=>room?.close());
  window.ArcadeGame={view,mode,difficulty(value){if(cpu&&!running){difficulty=value;syncControls();}},releaseInputs:clearInputs,character:(slot,id)=>pick('character',slot,id),skill:(slot,id)=>pick('skill',slot,id),
    guestReady:v=>confirmSeat(false,v),hostArmed:v=>confirmSeat(true,v),start:startMatch,leave:leaveRoom,
    reset(){if(online){if(!running||state.phase!=='matchover')return;send({type:'lobby'});}reset();}
  };
  icons.refresh();buildSelectors();buildGuides();syncControls();soundUI();requestAnimationFrame(frame);
  const incoming=new URLSearchParams(location.search).get('room');
  if(incoming){mode(true);$('room-input').value=incoming.toUpperCase().slice(0,6);openRoom(incoming.trim().toUpperCase());}
})();
