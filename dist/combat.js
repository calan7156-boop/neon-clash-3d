/* Neon Stick Arena. The entire match is plain data so the host can send snapshots. */
(() => {
  'use strict';

  const GROUND = 374;
  const SPEED = 262;
  const FIGHTER_SCALE = 1.14;
  const colors = [
    { light: '#ff572c', bright: '#ffe6ae', dark: '#ac301b', tint: '255,83,30' },
    { light: '#5be9fc', bright: '#cefcff', dark: '#346a84', tint: '73,218,249' },
  ];
  const characters = [
    { ...colors[0], plate: '#d66542', edge: '#ffbf8f', low: '#51211c' },
    { ...colors[1], plate: '#77a1b9', edge: '#c1e8ef', low: '#243c4f' },
    { light: '#c799ff', bright: '#f3e6ff', dark: '#766092', tint: '190,133,255', plate: '#8d79ad', edge: '#cfbde4', low: '#3c2a50' },
    { light:'#ffcc39', bright:'#fff2a0', dark:'#9a5f18', tint:'255,192,24', plate:'#bb8329', edge:'#ffdf71', low:'#412811' },
  ];
  const arts = [
    {name:'炎牙', description:'贴身突进 · 击飞', reach:114, windup:.14, active:.16, recovery:.34, damage:18, speed:720, lift:315},
    {name:'潮汐', description:'远程气浪 · 牵制', reach:0, windup:.21, active:.09, recovery:.32, damage:14, speed:0, lift:120},
    {name:'雷闪', description:'高速连击 · 追身', reach:115, windup:.09, active:.31, recovery:.29, damage:6, speed:340, lift:55},
    {name:'震岳', description:'蓄力重击 · 破防', reach:159, windup:.32, active:.13, recovery:.43, damage:23, speed:125, lift:255}
  ];
  const reverseArts = [
    {name:'升焰', description:'腾空挑击', reach:98, windup:.105, active:.21, recovery:.33, damage:16, speed:175, lift:457},
    {name:'退潮', description:'后撤低波', reach:0, windup:.17, active:.12, recovery:.35, damage:12, speed:0, lift:165},
    {name:'折影', description:'闪身回斩', reach:109, windup:.205, active:.1, recovery:.32, damage:15, speed:0, lift:145},
    {name:'金钟', description:'架势反击', reach:174, windup:.40, active:.12, recovery:.31, damage:20, speed:0, lift:240}
  ];
  const artFor = p => (p.reverse ? reverseArts : arts)[p.charId];
  const skills = {
    dash: { duration: .155, speed: 675, cooldown: .74, evade: .079 },
    step: { duration: .102, speed: 590, cooldown: .40, evade: .035 },
  };
  const weapons = {
    katana: { name: '光刃', damage: 16, reach: 126, windup: .105, active: .095, recovery: .235 },
    staff: { name: '脉冲棍', damage: 20, reach: 153, windup: .185, active: .115, recovery: .335 },
    twin: { name: '双刃', damage: 11, reach: 99, windup: .065, active: .08, recovery: .155 },
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = k => k * k * (3 - 2 * k);
  const point = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k)];
  const bladeLengths = { katana: 76, staff: 92, twin: 43 };

  // Each stroke loads, reaches the opponent on the first active frame, then follows through.
  // A contact key derives its horizontal grip position from the weapon's actual tip.
  function key(x, y, angle, lean = 0, drop = 0, plant = 0) {
    return { grip:[x,y], angle, lean, drop, plant };
  }
  const strokes = {
    katana: [
      [key(-6,-106,-2.24,-9,3,-5), key(0,-69,-.13,13,6,10), key(0,-64,.19,16,8,13), key(37,-55,.67,11,8,12)],
      [key(3,-42,.98,-5,9,-3), key(0,-67,-.16,12,5,9), key(0,-77,-.34,16,3,12), key(39,-91,-1.09,8,-2,9)],
    ],
    staff: [
      [key(-9,-69,-.13,-12,9,-6), key(0,-69,-.06,17,8,13), key(0,-68,-.01,19,8,16), key(37,-68,-.09,10,7,12)],
      [key(-5,-55,.06,-9,11,-5), key(0,-61,-.16,17,10,12), key(0,-62,-.20,19,9,15), key(32,-62,-.30,8,6,8)],
    ],
    twin: [
      [key(5,-90,-1.75,-5,2,-3), key(0,-68,-.20,12,4,7), key(0,-59,.23,14,6,9), key(29,-51,.77,6,5,7)],
      [key(10,-49,.80,-5,7,-3), key(0,-64,-.24,11,5,8), key(0,-71,-.41,13,2,9), key(30,-85,-1.17,5,1,5)],
    ],
  };
  function blendKey(a,b,k) {
    return {grip:point(a.grip,b.grip,k),angle:mix(a.angle,b.angle,k),
      lean:mix(a.lean,b.lean,k),drop:mix(a.drop,b.drop,k),plant:mix(a.plant,b.plant,k)};
  }
  function contactKey(p,k) {
    if(p.kind==='sweep')return key(normal(p).reach/FIGHTER_SCALE-bladeLengths[p.weapon],-27,.09,15,24,15);
    if(p.kind==='rise')return key(30,-91,-.78,12,-3,7);
    const staff = p.weapon==='staff';
    const aim = p.aim || 0;
    const angle = k.angle + aim * .43;
    const tipX = bladeLengths[p.weapon] + (staff ? 2 : 3);
    const tipY = staff ? -1 : -7.2;
    const projectedTip = tipX*Math.cos(angle) - tipY*Math.sin(angle);
    const reach=normal(p).reach/FIGHTER_SCALE;
    const [lean,drop,plant]=[[6,2,5],[-4,-2,0],[7,6,7],[-2,3,1]][p.charId];
    const power=isHeavy(p)?1:p.kind==='light' ? .33:.65;
    return key(reach-projectedTip,k.grip[1]+aim*12+drop*power,angle,
      k.lean*power+lean,k.drop*power+drop,k.plant*power+plant);
  }
  function activePose(p,frames,progress) {
    if(p.kind==='rise')return blendKey(contactKey(p,frames[1]),key(21,-112,-1.45,3,-8,5),ease(progress));
    return contactKey(p,blendKey(frames[1],frames[2],ease(clamp(progress,0,1))));
  }
  function attackPose(p,t,rest) {
    const w = normal(p), frames = strokes[p.weapon][p.combo%2 ? 0 : 1];
    const contact=contactKey(p,frames[1]);
    if(p.kind==='sweep'||p.kind==='rise'){
      const low=p.kind==='sweep', wind=low?key(-7,-38,.32,-7,21,-6):key(11,-29,.7,-6,18,-7);
      if(t<w.windup*.55)return blendKey(rest,wind,ease(t/(w.windup*.55)));
      if(t<w.windup)return blendKey(wind,contact,ease((t/w.windup-.55)/.45));
      if(t<w.windup+w.active)return activePose(p,frames,(t-w.windup)/w.active);
      return blendKey(activePose(p,frames,1),rest,ease(clamp((t-w.windup-w.active)/w.recovery,0,1)));
    }
    const heavyLoad=[
      key(-8,-105,-2.34,-17,12,-9),key(-22,-66,-2.81,-18,5,-12),
      key(4,-28,.83,-9,21,-4),key(-4,-111,-1.95,-13,17,-8)
    ];
    const loaded=isHeavy(p)?heavyLoad[p.charId]:
      p.kind==='light'?blendKey(rest,frames[0],.35):frames[0];
    if(p.kind==='grab')return blendKey(rest,key(39,-67,-1.25,17,7,9),Math.sin(Math.PI*clamp(t/.49,0,1)));
    if(p.kind==='light' && t>w.windup+w.active)
      return blendKey(contactKey(p,frames[2]),rest,ease(clamp((t-w.windup-w.active)/w.recovery,0,1)));
    const loadTime = isHeavy(p)?Math.min(.16,w.windup*.72):w.windup*(p.weapon==='staff' ? .61:.55);
    if(p.kind==='charge' && t<.38)return loaded;
    if (t < loadTime) return blendKey(rest,loaded,ease(clamp(t/loadTime,0,1)));
    const releaseAt=p.kind==='charge' ? .38:loadTime;
    if (t < w.windup) return blendKey(loaded,contact,ease((t-releaseAt)/(w.windup-releaseAt)));
    if (t < w.windup+w.active) {
      return activePose(p,frames,(t-w.windup)/w.active);
    }
    const through = contactKey(p,frames[2]);
    const recovery = clamp((t-w.windup-w.active)/w.recovery,0,1);
    const release = frames[3];
    return recovery<.33 ? blendKey(through,release,ease(recovery/.33))
      : blendKey(release,rest,ease((recovery-.33)/.67));
  }

  function fighter(i, weapon, charId, skill) {
    return {
      x: i ? 720 : 280, y: GROUND, vx: 0, vy: 0, facing: i ? -1 : 1,
      energy: 0, artCool: 0, special: false, ex: false, artBuffer: 0,
      reverse: false, queueReverse: false, shifted: false, riposte: false, originX: 0,
      airborneStrike: false, follow: 0, guardBuffer: 0,
      counter: 0, parryCool: 0, hits: 0, streak: 0, chain: 0, strikeIndex: 0,
      held:{},kind:'light',queued:'light',queueEX:false,blockTime:0,poise:100,guardDelay:0,
      parryWindow:0,techBuffer:0,grabbed:0,throwPose:0,down:0,safe:0,wall:0,falling:false,
      juggle:0,bounced:false,reel:0,reaction:'',call:'',callTime:0,
      crouch:false,duck:0,superArt:false,queueSuper:false,returnStrike:false,
      taken:0,pressure:0,slipped:false,airTech:false,waited:0,
      landingLag:0,retaliate:false,chasing:false,knockdown:false,
      hp: 100, weapon: Object.hasOwn(weapons, weapon) ? weapon : 'katana',
      charId: Number.isInteger(charId) && characters[charId] ? charId : i,
      skill: Object.hasOwn(skills, skill) ? skill : i ? 'step' : 'dash',
      attackTime: -1, attackHit: false, combo: 0, guard: false,
      dashTime: 0, dashCool: 0, dashDir: 0,
      jumpBuffer: 0, dashBuffer: 0, attackBuffer: 0,
      stun: 0, flash: 0, walk: 0, speed: 0, motion: 0, landing: 0, brace: 0, aim: 0,
    };
  }

  const formats={classic:'经典对决',relay:'3V3 车轮战',blitz:'极限对决',rush:'无限火力',survival:'生存挑战',custom:'自定义'};
  function cleanRules(raw={},solo=false){
    const mode=Object.hasOwn(formats,raw.mode) && (solo||raw.mode!=='survival')?raw.mode:'classic';
    const pick=(key,allowed,standard)=>mode==='custom'&&allowed.includes(raw[key])?raw[key]:standard;
    return {mode,hp:pick('hp',[60,80,100,150,200],100),time:pick('time',[30,60,90,120],mode==='blitz'?30:60),
      damage:pick('damage',[.5,1,1.5,2,3],mode==='blitz'?3:1),regen:pick('regen',[0,2,5,10,20],mode==='rush'?18:0)};
  }
  function lineup(first,rest=[]){
    return [...new Set([first,...(Array.isArray(rest)?rest:[]),0,1,2,3].filter(v=>Number.isInteger(v)&&v>=0&&v<=3))].slice(0,3);
  }
  function create(weaponIds=['katana','katana'],arena=0,chars=[0,1],chosenSkills=['dash','step'],options={},teams=[]) {
    const rules=cleanRules(options,true);
    const players=[0,1].map(i=>fighter(i,weaponIds[i],chars[i],chosenSkills[i]));
    for(const p of players){p.hp=rules.hp;if(rules.mode==='rush')p.energy=80;}
    return {
      players,rules,teams:players.map((p,i)=>lineup(p.charId,teams[i])),
      stats:players.map(()=>({damage:0,combo:0,guard:0,parry:0,punish:0,tech:0})),
      scores:[0,0],round:1,arena,phase:'countdown',phaseTime:2.05,
      timeLeft:rules.time,winner:-1,effects:[],waves:[],freeze:0,film:null,
    };
  }
  function decided(s){
    if(s.rules.mode==='survival')return s.winner===1;
    return s.scores.includes(s.rules.mode==='relay'?3:2);
  }
  function newRound(s) {
    if(s.winner!==-1)s.round++;
    const {mode,hp,time}=s.rules;
    s.players=s.players.map((old,i)=>{
      const relay=mode==='relay', endless=mode==='survival';
      const id=relay?s.teams[i][s.scores[1-i]]:endless&&i===1&&s.winner===0?(old.charId+1)%4:old.charId;
      const p=fighter(i,old.weapon,id,old.skill);
      const carry=(relay||endless)&&s.winner===i;
      p.hp=carry?Math.min(hp,old.hp+(endless?22:12)):hp;
      p.energy=carry?old.energy:mode==='rush'?80:0;
      return p;
    });
    s.phase='countdown';s.phaseTime=1.75;s.timeLeft=time;s.winner=-1;
    s.effects=[];s.waves=[];s.freeze=0;s.film=null;
  }

  function finishRound(s, events) {
    const difference = s.players[0].hp - s.players[1].hp;
    const win = difference === 0 ? -1 : difference > 0 ? 0 : 1;
    s.winner = win;
    if (win !== -1) s.scores[win]++;
    s.phase = 'roundover';
    s.phaseTime = decided(s) ? 1.45 : 2.15;
    s.players.forEach(p => {
      p.attackTime=-1; p.special=false; p.ex=false; p.superArt=false;p.duck=0;p.crouch=false;p.hits=0; p.counter=0;
      p.finishTime=0;
      p.finishY=p.y;
      p.finishX=p.x;
      p.guard = false; p.speed = 0; p.dashTime = 0; p.motion = 0; p.brace = 0;
    });
    events.push({ type: 'round', player: win });
  }

  // Frame data uses 60 Hz designer units. Motion and contacts run at 120 Hz.
  const F=1/60;
  const profiles=[
    {stride:1.05, power:0, reach:0, advance:20, tempo:0},
    {stride:1, power:-1, reach:7, advance:12, tempo:0},
    {stride:1.11, power:-1, reach:-4, advance:22, tempo:-1},
    {stride:.91, power:2, reach:-2, advance:11, tempo:1}
  ];
  // startup, active, recovery, block advantage, hit stun, damage, guard damage, range
  const normals={
    sweep:[9,4,17,-8,16,8,13,.90],
    rise:[7,6,25,-17,21,12,19,.68],
    light:[5,3,9,-2,13,6,10,.82],
    medium:[8,4,15,-5,25,10,19,.96],
    heavy:[18,5,24,-12,22,16,34,1.06],
    charge:[30,6,25,3,27,20,58,1.09],
    grab:[7,3,25,0,0,15,0,0]
  };
  const moveTable=profiles.map(profile=>Object.fromEntries(Object.entries(weapons).map(([weapon,w])=>{
    const mod=weapon==='staff'?1:weapon==='twin'?-1:0;
    return [weapon,Object.fromEntries(Object.entries(normals).map(([type,row])=>{
      const [start,active,rec,plus,hit,damage,pressure,reach]=row;
      const slow=type==='grab'||type==='charge'?0:mod+profile.tempo;
      return [type,{windup:(start+slow)*F,active:active*F,recovery:(rec+slow)*F,
        block:(active+rec+slow+plus)*F,stun:hit*F,pressure,
        damage:damage+profile.power+(type==='grab'?0:mod),
        reach:type==='grab'?56:Math.round(w.reach*reach)+profile.reach}];
    }))];
  })));
  // The neutral game is different even with identical equipment.
  for(const [id,table] of moveTable.entries())for(const m of Object.values(table)){
    if(id===0){m.medium.stun+=3*F;m.rise.windup-=F;m.rise.reach+=10;}
    if(id===1){m.medium.reach+=13;m.medium.recovery+=3*F;m.sweep.reach+=8;}
    if(id===2){m.sweep.windup-=F;m.sweep.recovery-=3*F;m.sweep.damage-=1;}
    if(id===3){m.grab.reach+=11;m.grab.damage+=3;m.charge.pressure+=18;}
  }
  const normal=(p,kind=p.kind)=>moveTable[p.charId][p.weapon][kind] || moveTable[p.charId][p.weapon].light;
  const currentMove=p=>p.special?artFor(p):normal(p);
  const isHeavy=p=>p.kind==='heavy'||p.kind==='charge';
  const invulnerable=p=>p.down>0 || p.safe>0 || p.grabbed>0 ||
    p.dashTime>skills[p.skill].duration-skills[p.skill].evade;
  function stop(p) {
    p.attackTime=-1;p.attackHit=false;p.special=false;p.ex=false;p.superArt=false;p.chain=0;
    p.follow=0;p.airborneStrike=false;p.kind='light';p.retaliate=false;
  }
  function cue(p,label,duration=.51){p.call=label;p.callTime=duration;}
  function beginAttack(p,target,i,events,kind,chain=0) {
    p.retaliate=p.counter>0 && kind!=='art' && kind!=='grab';
    p.safe=0;p.kind=kind;p.chain=chain;p.special=kind==='art';p.crouch=kind==='sweep';
    p.airborneStrike=!p.special && (p.y<GROUND-1 || p.vy<0);
    p.attackTime=0;p.follow=0;p.attackHit=false;p.strikeIndex=0;
    p.aim=clamp((target.y-p.y+(p.airborneStrike?15:0))/85,-1,1);
    p.combo++;p.brace=0;p.parryWindow=0;p.guardBuffer=0;
    p.attackBuffer=0;p.artBuffer=0;p.counter=0;p.returnStrike=false;
    if(p.special) {
      p.reverse=p.queueReverse;p.shifted=false;p.riposte=false;p.originX=p.x;
      p.superArt=p.queueSuper && p.energy>=120;
      p.ex=p.superArt || p.queueEX && p.energy>=40;
      if(p.superArt){p.energy=0;p.reverse=false;cue(p,['烈日断空','深海葬歌','瞬狱连斩','天崩地裂'][p.charId],.74);}
      else if(p.ex)p.energy-=40;
      p.artCool=2.6;
      if(p.ex && p.charId===0)p.safe=.115;
      if(p.ex && p.charId===2)p.dashCool=0;
      if(p.ex && p.charId===3)p.poise=Math.min(100,p.poise+45);
    }
    const sound=p.special?(p.ex?'super':['flare','tide','bolt','bell'][p.charId]):isHeavy(p)?'wind':'swing';
    events.push({type:sound,player:i});
    if(p.airborneStrike && p.vy>0)p.vy=Math.max(300,p.vy);
  }
  const buttons=['attack','medium','heavy','grab','special','jump','dash','guard'];
  function bufferPresses(p,input,dt) {
    const held=p.held;
    const pressed=a=>input[a] && !held[a];
    for(const timer of ['attackBuffer','artBuffer','jumpBuffer','dashBuffer','guardBuffer','parryWindow','techBuffer'])
      p[timer]=Math.max(0,p[timer]-dt);
    if(pressed('guard')){
      p.guardBuffer=.09;
      if(!p.parryCool && !p.blockTime && !p.stun && !p.down && !p.falling && !p.grabbed && p.y>=GROUND && p.attackTime<0 && !p.dashTime){
        p.parryWindow=5*F;p.parryCool=.39;
      }
    }
    if(pressed('special')){
      const dir=input.artDir ?? (Number(!!input.right)-Number(!!input.left));
      p.queueReverse=dir===-p.facing;p.queueEX=!!input.guard;p.queueSuper=!!(input.guard&&input.crouch);p.artBuffer=.15;
    }
    if(pressed('jump'))p.jumpBuffer=.14;
    if(pressed('dash'))p.dashBuffer=.12;
    const grab=pressed('grab') || (pressed('attack') && input.guard && !p.counter && !p.blockTime);
    if(grab || pressed('attack') || pressed('medium') || pressed('heavy')){
      const low=input.crouch && !input.jump && p.y>=GROUND;
      p.queued=grab?'grab':pressed('heavy')?(low?'rise':'heavy'):pressed('medium')?'medium':low?'sweep':'light';
      p.attackBuffer=.145;
      p.returnStrike=p.blockTime>0 && !grab;
      if(grab)p.techBuffer=.13;
    }
    for(const a of buttons)held[a]=!!input[a];
  }
  function moveFighter(p,target,input,dt,i,events) {
    const direction=Number(!!input.right)-Number(!!input.left);
    const ground=p.y>=GROUND-.01, profile=profiles[p.charId];
    bufferPresses(p,input,dt);
    for(const timer of ['dashCool','stun','flash','dashTime','artCool','parryCool','follow','counter','streak',
      'blockTime','guardDelay','safe','callTime','landing','landingLag','throwPose','wall','reel'])
      p[timer]=Math.max(0,p[timer]-dt);
    if(!p.streak)p.hits=0;
    if(!p.guardDelay && !p.guard && !p.blockTime)p.poise=Math.min(100,p.poise+dt*23);
    if(p.grabbed>0) {p.speed=0;p.motion=0;return;}
    if(p.down>0){
      p.down=Math.max(0,p.down-dt);
      if(p.down<.51 && p.down>.18 && (p.dashBuffer || p.jumpBuffer)){
        p.down=.18;p.dashBuffer=p.jumpBuffer=0;p.vx=(direction||-p.facing)*405;cue(p,'受身');
      }
      if(!p.down){p.safe=5*F;p.poise=Math.max(p.poise,32);p.juggle=0;p.knockdown=false;}
    }
    if(!p.down && !p.stun && ground){p.juggle=0;p.falling=false;p.bounced=false;}
    if(p.attackTime>=0){
      const w=currentMove(p);
      const cancel=!p.special && p.attackHit && p.follow>0 && p.attackTime>=w.windup+w.active-1e-6 && !(p.kind==='sweep'&&p.chain);
      const reset=cancel && p.artBuffer && p.artCool && p.queueEX && p.energy>=80;
      const next=p.kind==='light'?'medium':p.kind==='medium'?'heavy':'';
      if(cancel && p.kind==='rise' && p.jumpBuffer && ground){
        stop(p);p.chasing=true;p.vx=p.facing*205;
        p.dashBuffer=p.artBuffer=0;cue(p,'空中追击',.32);
      }
      else if(reset && !(p.queueSuper && p.energy>=120)){
        p.energy-=80;p.artCool=0;p.queueEX=false;beginAttack(p,target,i,events,'art');cue(p,'再燃');
      }
      else if(cancel && p.artBuffer && (!p.artCool||reset))beginAttack(p,target,i,events,'art');
      else if((cancel || (!p.special && p.attackHit && p.kind==='light' && p.attackTime>w.windup+w.active)) && p.dashBuffer && !p.dashCool)stop(p);
      else if(cancel && ground && p.kind==='medium' && p.attackBuffer && (p.queued==='sweep'||p.queued==='rise')){
        beginAttack(p,target,i,events,p.queued,p.chain+1);
      }
      else if(cancel && next && p.attackBuffer && (p.queued==='light'||p.queued===next)){
        beginAttack(p,target,i,events,next,p.chain+1);
      }else if(p.attackTime>=w.windup+w.active+w.recovery-1e-6)stop(p);
    }
    const free=!p.down && !p.falling && !p.stun && !p.blockTime && !p.dashTime && !p.landingLag && p.attackTime<0;
    if(free && Math.abs(target.x-p.x)>2)p.facing=target.x>p.x?1:-1;
    const dash=p.dashBuffer>0 && !p.dashCool;
    const jump=p.jumpBuffer>0 && ground;
    const artReady=!p.artCool || p.queueSuper && p.energy>=120;
    const command=p.artBuffer && artReady || p.attackBuffer && (p.queued==='grab'||p.counter||p.returnStrike);
    p.crouch=!!(ground && (input.crouch && (free||p.blockTime) && !jump && !dash || p.kind==='sweep'&&p.attackTime>=0));
    p.duck=mix(p.duck,p.crouch?1:0,1-Math.exp(-dt*32));
    p.guard=!!(p.blockTime || free && ground && (input.guard||p.guardBuffer) && !jump && !dash && !command);
    p.brace=mix(p.brace,p.guard?1:0,1-Math.exp(-dt*(p.guard?38:26)));
    if(free && !p.guard){
      if(p.artBuffer && artReady)beginAttack(p,target,i,events,'art');
      else if(dash){
        const skill=skills[p.skill];
        p.dashBuffer=0;p.dashTime=skill.duration;p.dashCool=skill.cooldown;
        p.slipped=false;p.dashDir=direction||p.facing;p.parryWindow=0;
        events.push({type:'dash',player:i});
      }else{
        if(jump){p.vy=p.chasing?-467:-545;p.jumpBuffer=0;p.parryWindow=0;}
        if(p.attackBuffer && (p.queued!=='grab'||ground&&!jump))beginAttack(p,target,i,events,p.queued);
      }
    }
    p.speed=p.down||p.falling||p.stun||p.blockTime||p.throwPose||p.landingLag?0:p.dashTime?p.dashDir*skills[p.skill].speed:
      direction*SPEED*profile.stride*(p.crouch?0:p.guard ? .19:p.attackTime>=0?0:1);
    if(p.attackTime>=0 && !p.special){
      const w=normal(p);
      if(p.kind==='heavy' && !p.chain && input.heavy && !p.airborneStrike &&
        p.attackTime+dt>=w.windup*.75-1e-6 && p.attackTime<w.windup*.75-1e-6){
        p.kind='charge';events.push({type:'charge',player:i});
      }
      if(p.airborneStrike)p.speed=p.vy>0?p.facing*175:direction*145;
      else if(p.kind!=='grab' && p.attackTime<w.windup && Math.abs(target.x-p.x)>52){
        const step=p.chain&&p.kind==='rise'?profile.advance+27:p.chain?profile.advance+10:p.kind==='light'||p.kind==='rise'?4:isHeavy(p)?profile.advance:9;
        p.speed=p.facing*step/w.windup;
      }
    }
    if(p.special){
      const art=artFor(p);
      if(p.reverse && !p.shifted && p.attackTime>=art.windup*.6){
        p.shifted=true;
        if(p.charId===0 && ground)p.vy=-440;
        if(p.charId===1)p.vx=-p.facing*800;
        if(p.charId===2){
          const behind=target.x+p.facing*64;
          const canCross=Math.abs(target.x-p.x)<=210 && behind>=27 && behind<=973;
          p.x=canCross?behind:clamp(p.x+p.facing*Math.min(155,Math.max(0,Math.abs(target.x-p.x)-48)),27,973);
          p.facing=target.x>p.x?1:-1;
        }
      }
      const rush=p.attackTime>=art.windup*.55 && p.attackTime<art.windup+art.active;
      p.speed=rush && Math.abs(target.x-p.x)>48?p.facing*art.speed:0;
    }
    p.motion=mix(p.motion,clamp(p.speed*p.facing/SPEED,-1,1),1-Math.exp(-dt*22));
    p.walk+=dt*p.speed*.053*p.facing;
    p.vx*=Math.exp(-dt*(p.falling?4:10));
    p.x=clamp(p.x+(p.speed+p.vx)*dt,27,973);
    if(p.falling && !p.bounced && !ground && (p.x<=27||p.x>=973) && Math.abs(p.vx)>125){
      p.vx=p.x<=27?300:-300;p.vy=-155;p.bounced=true;p.wall=.18;
      p.stun=Math.max(p.stun,.23);events.push({type:'slam',player:i});
    }
    p.vy+=1450*dt;p.y=Math.min(GROUND,p.y+p.vy*dt);
    if(p.y>=GROUND){
      if(!ground && p.vy>0){
        p.landing=.17;p.chasing=false;
        if(p.falling) {
          p.falling=false;p.down=.58;p.stun=0;p.vx*=.4;stop(p);
          events.push({type:'slam',player:i});
        } else if(p.airborneStrike && !p.special){
          // A missed jump-in cannot turn into a second grounded attack.
          p.landingLag=(p.attackHit?2:isHeavy(p)?9:5)*F;
          stop(p);
        }
        p.airborneStrike=false;
      }
      p.vy=0;
    }
    if(p.attackTime>=0)p.attackTime+=dt;
  }
  function separate(a, b) {
    if (Math.abs(b.y - a.y) > 80) return;
    const dx = b.x - a.x;
    const space = 34 - Math.abs(dx);
    if (space <= 0) return;
    const sign = dx === 0 ? a.facing : Math.sign(dx);
    a.x = clamp(a.x - sign * space / 2, 27, 973);
    b.x = clamp(a.x + sign * 34, 27, 973);
    a.x = b.x - sign * 34;
  }

  // Body regions in stage coordinates. Only the exposed arm extends a hurtbox.
  function hurtboxes(p) {
    const low=p.crouch?31:0, out=p.attackTime>=0&&!p.special&&p.kind!=='grab';
    const boxes=[[-14,14,94-low,137-low],[-17,17,44-low*.5,97-low],[-19,19,0,48-low*.5]];
    if(out){
      const w=normal(p), since=p.attackTime-w.windup;
      const extend=clamp(1+since/.06,0,1)*clamp(1-(since-w.active)/.19,0,1);
      if(extend>0){
        const end=16+extend*29;
        boxes.push([p.facing>0?12:-end,p.facing>0?end:-12,53-low,88-low]);
      }
    }
    return boxes;
  }
  function bladeBand(p){
    const w=normal(p),frames=strokes[p.weapon][p.combo%2?0:1];
    const pose=activePose(p,frames,(p.attackTime-w.windup)/w.active);
    const heightAt=dx=>p.y+(pose.grip[1]+Math.max(0,dx/FIGHTER_SCALE-pose.grip[0])*Math.tan(pose.angle))*FIGHTER_SCALE;
    return {heightAt,radius:p.kind==='sweep'?5:isHeavy(p)?17:9,end:w.reach-17};
  }
  function drawVolumes(ctx,s,project){
    if(!s.boxes)return;
    ctx.save();ctx.lineWidth=1.6;
    function area(points,attack){
      ctx.beginPath();
      points.forEach(([x,y],i)=>{const [u,v]=project(x,y);if(i)ctx.lineTo(u,v);else ctx.moveTo(u,v);});
      ctx.closePath();ctx.fillStyle=attack?'#ff352c56':'#16ffd320';
      ctx.strokeStyle=attack?'#ff634f':'#76ffe7';ctx.fill();ctx.stroke();
    }
    function box(x,y,w,h,attack=true){area([[x,y],[x+w,y],[x+w,y-h],[x,y-h]],attack);}
    for(const p of s.players){
      if(!invulnerable(p))for(const [l,r,b,t] of hurtboxes(p))box(p.x+l,p.y-b,r-l,t-b,false);
      const w=currentMove(p);
      if(p.attackTime<w.windup || p.attackTime>=w.windup+w.active || p.attackHit)continue;
      if(p.special || p.kind==='grab'||p.kind==='rise'){
        if(w.reach)box(p.x,p.y,p.facing*w.reach,p.kind==='rise'?157:p.kind==='grab'?83:118);
      }else{
        const {heightAt,radius,end}=bladeBand(p);
        const path=Array.from({length:9},(_,i)=>[p.x+p.facing*i*end/8,heightAt(i*end/8)]);
        area([...path.map(([x,y])=>[x,y-radius]),...path.reverse().map(([x,y])=>[x,y+radius])],true);
      }
    }
    for(const w of s.waves){const r=w.ex?41:26;box(w.x-r,w.y+5,2*r,10);}
    ctx.restore();
  }
  function contact(p,target) {
    if(p.attackTime<0 || p.throwPose || invulnerable(target) || p.grabbed || target.juggle>=2 && target.falling)return null;
    const w=currentMove(p),t=p.attackTime-w.windup;
    const dx=(target.x-p.x)*p.facing;
    if(t< -1e-6 || t>=w.active-1e-6 || dx<0 || dx>w.reach+(p.special||p.kind==='grab'?0:26))return null;
    if(p.airborneStrike && target.kind==='rise' && dx<=normal(target).reach && target.attackTime>=.025 &&
      target.attackTime<normal(target).windup+normal(target).active && target.facing===-p.facing)return null;
    if(p.kind==='grab'){
      if(target.y<GROUND-.01 || target.vy<0 || target.stun || target.blockTime || target.falling)return null;
      return {grab:true};
    }
    if(p.special){
      if(p.charId===1 || p.reverse && p.charId===3 && !p.riposte)return null;
      const upper=p.reverse && p.charId===0;
      if(Math.abs(p.y-target.y)>(upper?150:90))return null;
      const index=p.charId===2 && !p.reverse?Math.min(2,Math.floor((t+1e-6)/.10)):0;
      if(index<p.strikeIndex)return null;
      p.strikeIndex=index+1;
      return {x:target.x,y:target.y-68,art:true,ex:p.ex,superArt:p.superArt,reverse:p.reverse};
    }
    if(p.attackHit)return null;
    const rise=p.kind==='rise',sweep=p.kind==='sweep';
    if(rise){
      if(dx>w.reach || p.y-target.y>157 || target.y>p.y+24 || target.crouch)return null;
      return {x:target.x,y:target.y-62,antiAir:target.y<GROUND-5};
    }
    if(Math.abs(p.y-target.y)>104)return null;
    const {heightAt,radius,end}=bladeBand(p);
    for(const [left,right,bottom,top] of hurtboxes(target)){
      const x=Math.max(0,dx+(p.facing===1?left:-right));
      if(x>end)continue;
      const y=heightAt(x), altitude=target.y-y;
      if(altitude<bottom-radius || altitude>top+radius)continue;
      return {x:p.x+x*p.facing,y:clamp(y,target.y-top,target.y-bottom),
        low:sweep,overhead:p.airborneStrike||isHeavy(p)};
    }
    return null;
  }
  // Forecast only the locked part of a grounded exchange. Reuse movement and
  // actual hit volumes so late contact, pushback and wall spacing all count.
  function punishAfterBlock(attacker,defender){
    if(attacker.y<GROUND || attacker.special || attacker.airborneStrike)return '';
    const w=normal(attacker);
    const left=w.windup+w.active+w.recovery-attacker.attackTime;
    for(const [button,label] of [['attack','轻击'],['medium','中击']]){
      const startup=normal(defender,button==='attack'?'light':'medium').windup;
      if(left+1e-6<defender.blockTime+startup)continue;
      const a={...attacker,held:{}}, b={...defender,held:{},attackBuffer:0,artBuffer:0,jumpBuffer:0,dashBuffer:0,guardBuffer:0};
      const dt=1/120;
      for(let n=0;n<Math.ceil(left*120);n++){
        const prior={x:a.x,y:a.y};
        moveFighter(a,b,{},dt,0,[]);
        if(a.attackTime<0)break;
        moveFighter(b,prior,b.blockTime<=dt+1e-7?{[button]:true}:{},dt,1,[]);
        separate(a,b);
        if(contact(b,a))return label;
      }
    }
    return '';
  }
  function spark(s,i,type,x,y,big,events){
    const p=s.players[i];
    s.effects.push({type,x,y,big,facing:p.facing,age:0,player:i,charId:p.charId,seed:p.combo%13});
    events.push({type,player:i});
  }
  function breakGrab(s,i,events){
    s.stats[i].tech++;
    for(const p of s.players){
      stop(p);p.y=GROUND;p.vy=0;p.guard=false;p.brace=0;p.vx=-p.facing*345;p.stun=.15;p.safe=.15;
      p.grabbed=p.throwPose=p.attackBuffer=p.techBuffer=p.guardBuffer=p.artBuffer=p.parryWindow=0;
    }
    cue(s.players[i],'拆投');
    spark(s,i,'parry',(s.players[0].x+s.players[1].x)/2,GROUND-68,true,events);
    s.freeze=.055;
  }
  function grapple(s,i,dt,events){
    const a=s.players[i],b=s.players[1-i];
    if(b.techBuffer && b.grabbed>.09){breakGrab(s,1-i,events);return;}
    b.grabbed=Math.max(0,b.grabbed-dt);
    const k=1-b.grabbed/.25;
    b.x=clamp(a.x+a.facing*(43-10*Math.sin(k*Math.PI)),27,973);
    b.y=GROUND-Math.sin(Math.PI*k*.76)*36;
    if(!b.grabbed){
      deal(s,i,Math.round(normal(a,'grab').damage*s.rules.damage),1);
      b.stun=.43;b.vx=a.facing*585;b.vy=-210;b.falling=true;b.juggle=2;
      b.flash=.16;b.reaction='launch';b.reel=.38;
      a.energy=Math.min(120,a.energy+16);a.throwPose=.16;
      spark(s,i,'slam',b.x,b.y-43,true,events);s.freeze=.064;
    }
  }
  // Snapshot both strikes before resolving a trade. A hit cannot change its opponent's move data.
  function clash(s,contacts,events){
    if(!contacts.every(h=>h&&!h.art&&!h.grab))return false;
    const [a,b]=s.players;
    if(a.airborneStrike||b.airborneStrike||a.kind==='sweep'||b.kind==='sweep'||Math.abs(contacts[0].y-contacts[1].y)>42)return false;
    if(a.kind==='charge' && b.kind!=='charge'){contacts[1]=null;return false;}
    if(b.kind==='charge' && a.kind!=='charge'){contacts[0]=null;return false;}
    for(const p of s.players){
      const heavy=isHeavy(p);
      stop(p);p.vx=-p.facing*(heavy?175:310);p.stun=heavy?.09:.15;p.reel=.09;
      p.reaction='parried';p.attackBuffer=0;p.energy=Math.min(120,p.energy+8);cue(p,'拼刀',.37);
    }
    s.freeze=.082;spark(s,0,'parry',(a.x+b.x)*.5,(contacts[0].y+contacts[1].y)*.5,true,events);
    return true;
  }
  function escape(s,i,input,dt,events){
    const p=s.players[i],enemy=s.players[1-i];
    if(p.blockTime && input.guard && p.dashBuffer && p.energy>=40 && !p.stun){
      p.energy-=40;p.dashBuffer=p.blockTime=p.guardBuffer=p.attackBuffer=0;
      p.safe=.17;p.stun=.10;p.vx=-p.facing*225;p.guard=false;
      if(Math.abs(p.x-enemy.x)<172 && !enemy.down && !enemy.grabbed){
        stop(enemy);enemy.stun=.26;enemy.reel=.19;enemy.vx=p.facing*730;enemy.reaction='body';
      }
      cue(p,'防御反击');spark(s,i,'parry',p.x+p.facing*27,p.y-65,true,events);s.freeze=.065;
    }
    if(p.falling && !p.knockdown && !p.airTech && p.y<GROUND-26 && p.vy>0 && (p.jumpBuffer||p.dashBuffer)){
      p.jumpBuffer=p.dashBuffer=p.stun=p.reel=0;p.falling=false;p.airTech=true;
      p.safe=.115;p.vy=-132;p.vx=(Number(!!input.right)-Number(!!input.left)||-p.facing)*340;
      cue(p,'空中受身',.35);spark(s,i,'dash',p.x,p.y-40,false,events);
    }
    if(p.down && input.crouch && p.down<.22 && p.waited<.32 && !p.jumpBuffer && !p.dashBuffer){
      p.waited+=dt;p.down+=dt;
    }
    if(p.y>=GROUND&&!p.down){p.waited=0;p.airTech=false;}
    p.pressure=Math.max(0,p.pressure-dt);
    if(!p.pressure)p.taken=0;
    if(p.dashTime>0 && p.dashTime>skills[p.skill].duration-skills[p.skill].evade &&
       !p.slipped && enemy.attackTime>=0 && !enemy.attackHit && !enemy.special && enemy.kind!=='grab'){
      const probe={...p,dashTime:0,safe:0};
      if(contact(enemy,probe)){
      p.slipped=true;p.echoX=p.x;p.echoY=p.y;p.echoTime=.26;
      p.counter=.36;p.energy=Math.min(120,p.energy+14);p.safe=.13;p.dashTime=Math.min(.055,p.dashTime);
        enemy.attackHit=true;enemy.follow=0;
        cue(p,'极限闪避');spark(s,i,'dash',p.x,p.y-56,false,events);s.freeze=.047;
      }
    }
  }
  // Cinematics advance on the same fixed tick as damage and networking.
  const cuts=[[.14,.42,.69,.96],[.22,.44,.66,1.04],[.13,.26,.39,.52,.65,1.09],[.21,.93]];
  function deal(s,i,amount,hits,chip=false){
    const victim=s.players[1-i], applied=Math.max(0,Math.min(amount,victim.hp-(chip?1:0)));
    victim.hp-=applied;s.stats[i].damage+=applied;
    s.stats[i].combo=Math.max(s.stats[i].combo,hits);
  }
  function startFilm(s,i,damage,combo){
    const a=s.players[i],b=s.players[1-i],id=a.charId;
    const dir=a.x<b.x?1:-1;
    s.film={i,id,dir,t:0,n:0,damage,combo,x:a.x,y:a.y,bx:b.x,by:b.y,center:clamp((a.x+b.x)*.5,155,845)};
    for(const p of [a,b]){
      stop(p);p.guard=false;p.vx=p.vy=p.speed=p.brace=p.duck=p.dashTime=p.stun=p.blockTime=p.reel=p.flash=p.down=0;
      p.falling=p.crouch=false;p.attackBuffer=p.artBuffer=p.jumpBuffer=p.dashBuffer=p.guardBuffer=0;
    }
    s.waves=[];a.facing=dir;b.facing=-dir;
  }
  function filmTick(s,dt,events){
    const f=s.film,{i,id,dir:d,center:c}=f;
    const a=s.players[i],b=s.players[1-i],beats=cuts[id],t=f.t+=dt;
    const u=clamp(t/beats.at(-1),0,1), enter=ease(clamp(t/.15,0,1)),arc=Math.sin(Math.PI*u);
    const target=(p,x,y,origin,base)=>{p.x=mix(origin,c+x*d,enter);p.y=mix(base,GROUND-y,enter);};
    if(id===0){
      target(a,-42+20*arc,Math.max(0,170*arc-14),f.x,f.y);target(b,37,143*arc,f.bx,f.by);
    }else if(id===1){
      target(a,-117,27*arc,f.x,f.y);target(b,66+8*Math.sin(t*26),87*arc,f.bx,f.by);
    }else if(id===2){
      const phase=Math.min(t/.65,1);
      const x=-111*Math.cos(phase*Math.PI*5);
      target(a,x,Math.abs(Math.sin(phase*Math.PI*5))*40,f.x,f.y);target(b,0,10*arc,f.bx,f.by);
      a.facing=x>0?-d:d;b.facing=-a.facing;
    }else{
      const h=183*Math.sin(Math.PI*u*u);
      target(a,-17,h,f.x,f.y);target(b,28,h+59*arc,f.bx,f.by);
    }
    a.attackTime=.17+((t*4)%1)*.16;a.special=true;a.superArt=true;a.kind='art';a.reverse=false;a.cut=u;
    b.reel=.18;b.reaction='body';
    if(f.n<beats.length && t>=beats[f.n]){
      const last=++f.n===beats.length;
      b.flash=.065;
      spark(s,i,last?'slam':'hit',b.x,b.y-61,last,events);s.freeze=last?.105:.023;
      if(last){
        deal(s,i,f.damage,f.combo);b.energy=Math.min(120,b.energy+f.damage);
        stop(a);a.cut=0;a.safe=.13;a.y=b.y=GROUND;a.stun=.15;b.stun=.46;b.falling=true;
        a.landing=b.landing=.17;
        b.vx=a.facing*(id===3?255:615);b.vy=id===3?-320:-220;b.juggle=2;b.reaction='launch';
        s.film=null;
        if(b.hp<=0)finishRound(s,events);
      }
    }else b.flash=Math.max(0,b.flash-dt);
  }
  function resolve(s,contacts,events){
    if(clash(s,contacts,events))return;
    const [a,b]=s.players;
    if(!contacts[0] && !contacts[1])return;
    if(contacts[0]?.grab && contacts[1]?.grab){
      breakGrab(s,0,events);
      s.stats[1].tech++;cue(s.players[1],'拆投');
      return;
    }
    if(contacts[0] && contacts[1]){
      if(contacts[0].grab)contacts[0]=null;
      else if(contacts[1].grab)contacts[1]=null;
    }
    const before=[{...a},{...b}];
    contacts.forEach((at,i)=>{
      if(!at)return;
      const p=s.players[i],target=s.players[1-i],src=before[i],victim=before[1-i];
      const trade=!!contacts[1-i];
      if(at.grab){
        if(target.techBuffer){breakGrab(s,1-i,events);return;}
        stop(p);stop(target);
        target.guard=false;target.parryWindow=target.dashTime=target.brace=target.attackBuffer=0;
        target.grabbed=.25;target.facing=-p.facing;target.vx=target.vy=0;
        p.throwPose=.41;p.stun=.41;p.vx=0;cue(p,'投技',.4);
        return;
      }
      const w=at.art?(at.reverse?reverseArts:arts)[src.charId]:normal(src);
      const facing=at.facing??src.facing;
      if(!at.wave && !trade){p.attackHit=true;p.follow=0;}
      const stance=victim.special && victim.reverse && victim.charId===3 && !victim.riposte &&
        victim.attackTime>=.04 && victim.attackTime<reverseArts[3].windup;
      const blocked=victim.guard && victim.facing===-facing &&
        (!at.low || victim.crouch) && (!at.overhead || !victim.crouch);
      if(stance || blocked && victim.parryWindow>0){
        s.stats[1-i].parry++;
        target.parryWindow=0;target.counter=.44;target.energy=Math.min(120,target.energy+20);
        target.poise=Math.min(100,target.poise+18);
        if(stance){
          target.riposte=true;target.attackTime=reverseArts[3].windup-.052;
          target.facing=src.x>target.x?1:-1;
        }
        if(!at.wave){stop(p);p.stun=.32;p.vx=-src.facing*135;p.reaction='parried';p.reel=.27;}
        cue(target,stance?'金钟反击':'精准格挡');
        spark(s,1-i,'parry',at.x,at.y,true,events);s.freeze=.079;
        return;
      }
      if(blocked){
        const loss=at.art?(src.charId===3?100:src.charId===2?10:27):w.pressure;
        target.poise=Math.max(0,target.poise-loss);target.guardDelay=1.15;
        if(target.poise>0){
          s.stats[1-i].guard++;
          if(at.art)deal(s,i,at.ex?3:1,0,true);
          target.blockTime=at.art? .185:w.block;target.flash=.085;
          target.vx=facing*(at.art?154:84);
          if(!at.wave)p.vx=-facing*(isHeavy(src)?90:45);
          const reply=!at.art && !trade && !s.waves.length && punishAfterBlock(p,target);
          if(reply)cue(target,reply+'反击',target.blockTime+.075);
          else if(target.call.endsWith('反击'))target.callTime=0;
          s.freeze=Math.max(s.freeze,.04);
          spark(s,i,'block',at.x,at.y,false,events);return;
        }
        stop(target);target.guard=false;target.blockTime=0;target.stun=.64;
        target.reaction='break';target.reel=.64;target.vx=facing*144;target.flash=.17;
        target.poise=36;target.guardDelay=1.6;
        cue(target,'破防',.64);s.freeze=.089;
        spark(s,i,'crush',at.x,at.y,true,events);return;
      }
      const punished=victim.landingLag>0 || victim.attackTime>=0 && victim.attackTime>=currentMove(victim).windup+currentMove(victim).active;
      const counter=victim.attackTime>=0 && victim.attackTime<currentMove(victim).windup;
      const combo=victim.stun>0 || victim.falling ? src.hits+1 : 1;
      const trip=!at.art && src.kind==='sweep' && src.chain>0 && victim.y===GROUND;
      const lift=!at.art && src.kind==='rise';
      const retaliation=src.retaliate && !at.art;
      const launch=at.art?w.lift>=240||at.superArt&&src.charId!==2:isHeavy(src)||lift||trip;
      const power=at.superArt&&!trade?[34,30,32,39][src.charId]:w.damage*(at.ex?1.25:1);
      const damage=Math.max(1,Math.round(s.rules.damage*power*(punished?1.22:retaliation?1.18:counter?1.12:1)*Math.max(.36,1-.15*(combo-1))));
      if(punished||retaliation)s.stats[i].punish++;
      if(at.superArt && !trade && !src.stun && !src.down && !src.grabbed){
        startFilm(s,i,damage,combo);return;
      }
      deal(s,i,damage,combo);
      target.flash=.15;target.stun=(at.art? .26:w.stun)+(counter||punished? .043:0);
      stop(target);target.dashTime=target.blockTime=target.parryWindow=0;
      target.guard=false;target.hits=0;target.streak=0;target.counter=0;
      target.chasing=false;target.landingLag=0;
      target.callTime=0;target.brace=0;target.throwPose=0;
      target.vx=facing*(trip?185:lift?130:launch?335:at.art?(src.charId===2?72:236):src.kind==='light'?80:121);
      if(victim.falling || victim.y<GROUND-1)target.juggle++;
      if(launch || victim.falling || victim.y<GROUND-1){
        target.falling=true;target.vy=-Math.max(155,(at.art?w.lift:lift?480:launch?330:185)-target.juggle*52);
        if(trip){target.vy=-112;target.knockdown=true;target.juggle=2;}
        target.stun=Math.max(target.stun,.44);
      }else if(at.art)target.vy=-w.lift;
      target.taken++;target.pressure=.54;
      if(target.taken>=4){
        target.stun=Math.min(target.stun,.17);target.vx=facing*530;
        if(target.taken>=5){target.safe=.27;target.taken=0;target.vy=-180;target.falling=true;cue(target,'脱离');}
      }
      target.reel=target.stun;
      target.reaction=target.falling?'launch':at.low?'leg':at.y<victim.y-74?'head':'body';
      if(!trade){
        if(src.airborneStrike && !at.art)p.vy=385;
        if(!at.art)p.follow=.25;
        p.hits=combo;p.streak=.66;
        if(trip)cue(p,'扫倒',.38);
        else if(retaliation)cue(p,'反击命中',.42);
        else if(at.antiAir)cue(p,'对空',.45);
        else if(punished||counter)cue(p,punished?'确反':'截击',.42);
        else if(victim.guard && (at.low||at.overhead))cue(p,at.low?'下段命中':'中段命中',.42);
      }
      if(!at.ex)p.energy=Math.min(120,p.energy+Math.min(24,damage*1.5));
      target.energy=Math.min(120,target.energy+Math.ceil(damage*1.15));
      s.freeze=Math.max(s.freeze,at.ex? .09:launch? .068:at.art? .052:.038);
      spark(s,i,launch?'slam':'hit',at.x,at.y,launch||at.art,events);
    });
  }
  function updateWaves(s,dt,events) {
    s.players.forEach((p,i)=>{
      if(p.special && p.charId===1 && !p.strikeIndex && p.attackTime>=artFor(p).windup) {
        p.strikeIndex=1;
        s.waves.push({x:p.x+p.facing*25,y:p.reverse ? GROUND-23 : p.y-67,player:i,facing:p.facing,ex:p.ex,superArt:p.superArt,low:p.reverse,reverse:p.reverse});
      }
    });
    const strikes=[null,null];
    s.waves=s.waves.filter(w=>{
      const speed=w.reverse ? 625 : 505;
      w.x+=dt*speed*(w.ex?1.32:1)*w.facing;
      const target=s.players[1-w.player];

      if(Math.abs(target.x-w.x)<(w.ex?41:26) && w.y>target.y-132 && w.y<target.y+3 &&
        !invulnerable(target) && !(target.falling && target.juggle>=2) && !strikes[w.player]) {
        strikes[w.player]={...w,art:true,wave:true};
        return false;
      }
      return w.x>=-45 && w.x<=1045;
    });
    return strikes;
  }

  function tick(s, inputs, dt, events) {
    if(s.freeze>0) {
      s.freeze=Math.max(0,s.freeze-dt);
      if(!s.film)s.players.forEach((p,i)=>bufferPresses(p,inputs[i]||{},0));
      return;
    }
    for (const e of s.effects) e.age += dt;
    s.effects = s.effects.filter(e => e.age < .31);
    if(s.film){filmTick(s,dt,events);return;}
    if (s.phase === 'matchover') return;
    if (s.phase !== 'fight') {
      if(s.phase==='roundover') {
        s.players.forEach((p,i)=>{
          p.finishTime+=dt;
          const fall=clamp(p.finishTime/.44,0,1);
          const defeated=s.winner>=0 && i!==s.winner;
          const recoil=defeated && p.hp===0 ? Math.sin(fall*Math.PI)*32 : 0;
          p.y=mix(p.finishY,GROUND,fall*fall)-recoil;
          if(defeated)p.x=clamp(p.finishX-p.facing*42*(1-(1-fall)**2),34,966);
        });
      }
      if (s.phase==='countdown' && s.phaseTime<=.14) {
        s.players.forEach((p,i)=>bufferPresses(p,inputs[i] || {},dt));
      }
      s.phaseTime = Math.max(0, s.phaseTime - dt);
      if (s.phaseTime === 0) {
        if (s.phase === 'roundover') {
          if(decided(s))s.phase='matchover';
          else newRound(s);
        }
        else {
          s.phase = 'fight';
          s.players.forEach(p=>{p.parryWindow=0;});
        }
      }
      return;
    }
    const [a, b] = s.players;
    const startA={x:a.x,y:a.y},startB={x:b.x,y:b.y};
    moveFighter(a,startB,inputs[0]||{},dt,0,events);
    moveFighter(b,startA,inputs[1]||{},dt,1,events);
    for(let i=0;i<2;i++){
      const p=s.players[i];
      if(p.echoTime>0)p.echoTime=Math.max(0,p.echoTime-dt);
      if(s.rules.regen)p.energy=Math.min(120,p.energy+dt*s.rules.regen);
      if(s.rules.mode==='rush'){
        p.artCool=Math.max(0,p.artCool-dt*3);p.dashCool=Math.max(0,p.dashCool-dt*1.5);
      }
      if(!a.grabbed && !b.grabbed)escape(s,i,inputs[i]||{},dt,events);
    }
    const grabbing=a.grabbed||b.grabbed;
    if(grabbing)grapple(s,b.grabbed?0:1,dt,events);
    else separate(a,b);
    const strikes=grabbing?[null,null]:updateWaves(s,dt,events);
    strikes[0] ||= contact(a,b);
    strikes[1] ||= contact(b,a);
    resolve(s,strikes,events);
    if(s.film)return;
    s.timeLeft = Math.max(0, s.timeLeft - dt);
    if (a.hp === 0 || b.hp === 0 || s.timeLeft === 0) finishRound(s, events);
  }

  function step(s, inputs = [{}, {}], dt = 1 / 60) {
    const events = [];
    if (!Number.isFinite(dt) || dt <= 0) return events;
    const elapsed = Math.min(.25, dt);
    s.clock=(s.clock||0)+elapsed;
    if(s.clock<1/120-1e-9 && s.phase==='fight'){
      s.players.forEach((p,i)=>bufferPresses(p,inputs[i]||{},0));
    }
    while(s.clock>=1/120-1e-9){
      tick(s,inputs,1/120,events);
      s.clock-=1/120;
    }
    return events;
  }

  function path(ctx, coords, color, width) {
    ctx.beginPath();
    ctx.moveTo(...coords[0]);
    for (let i = 1; i < coords.length; i++) ctx.lineTo(...coords[i]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function poly(ctx, coords, fill, border) {
    ctx.beginPath();
    ctx.moveTo(...coords[0]);
    for (let i = 1; i < coords.length; i++) ctx.lineTo(...coords[i]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function disk(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function halo(ctx, x, y, rx, ry, rgb, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, .03, 0, 0, 1);
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    g.addColorStop(.4, 'rgba(' + rgb + ',' + alpha * .55 + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    disk(ctx, 0, 0, 1, g);
    ctx.restore();
  }

  const vectorPaths = new Map();
  function shape(ctx, data, fill, edge, width = 1.2) {
    let path = vectorPaths.get(data);
    if (!path) {
      path = new Path2D(data);
      vectorPaths.set(data, path);
    }
    if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = width; ctx.stroke(path); }
  }

  function shade(ctx, x, y, x2, y2, start, end) {
    const gradient = ctx.createLinearGradient(x,y,x2,y2);
    gradient.addColorStop(0,start);
    gradient.addColorStop(1,end);
    return gradient;
  }

  // Shared cel artwork keeps the large portraits and moving silhouettes identifiable.
  // The mask is centered at the origin and always looks toward positive x.
  function drawMask(ctx, id) {
    const c = characters[id], ink = '#151424';
    const metal = shade(ctx,-29,-33,25,37,'#454653','#151525');
    const trim = shade(ctx,-30,-35,31,29,c.edge,c.plate);
    if (id === 3) {
      // Long angular cowl and cloth folds frame the deep-set eyes.
      shape(ctx,'M-40 29 Q-39 10 -38 -3 Q-38 -33 -9 -43 L7 -47 Q24 -44 36 -19 L42 -8 L32 -5 L30 18 L16 33 L-2 41 L-21 34 L-37 41 Z',shade(ctx,-24,-43,26,32,'#a14f57','#311f35'),ink,2.4);
      shape(ctx,'M-38 13 Q-31 -23 -4 -39 L7 -44 Q-2 -35 -9 -22 L-20 4 L-25 25 L-37 37 Z','#783844');
      shape(ctx,'M-9 -27 Q10 -41 23 -24 L37 -11 L30 -2 L27 17 L13 30 L-5 32 L-21 18 L-18 -2 Z','#201e2b',c.dark);
      shape(ctx,'M-17 -1 Q-7 -14 3 -16 L21 -20 L35 -11 L29 -5 L13 -4 L4 1 L-7 -2 Z','#522b39');
      shape(ctx,'M-10 -9 L6 -7 L11 -4 L-4 -5 Z M14 -5 L28 -11 L33 -10 L26 -5 L18 -2 Z',c.light);
      shape(ctx,'M-17 5 L-8 -1 L10 6 L17 4 L32 -5 L29 14 L13 30 L-6 30 L-19 18 Z',metal,ink,1.5);
      shape(ctx,'M-14 7 L8 11 L26 3 M-11 15 L7 19 L20 11',null,c.plate,1.5);
      shape(ctx,'M-38 11 Q-26 -19 -1 -37 M6 -43 Q24 -38 34 -16',null,c.edge,1.6);
      shape(ctx,'M-35 28 L-27 15 M-34 33 L-27 24 M-1 -27 L4 -31',null,c.light,1.2);
      return;
    }
    const skull='M-33 2 Q-38 -21 -17 -31 Q-2 -41 18 -33 Q34 -27 37 -11 L35 3 L39 10 L34 14 L30 26 L14 34 L-3 33 L-23 22 Z';
    shape(ctx,skull,metal,ink,2.2);
    shape(ctx,'M-29 -7 Q-28 -24 -10 -30 Q7 -37 24 -26 Q5 -30 -7 -20 L-18 -3 Z','#545461');
    shape(ctx,'M-30 -5 L-21 -12 L-15 9 L-3 25 L11 31 L-5 31 L-24 21 Z','#1e1e2b');
    if (id === 0) {
      // Torn headband, asymmetric brow and a painted slash under the lead eye.
      shape(ctx,'M-30 -13 L-39 -17 L-37 -23 L-45 -31 L-29 -26 L-35 -36 L-21 -32 L-19 -41 L-7 -35 L5 -40 L14 -35 L23 -36 L28 -29 Q6 -31 -5 -26 Z','#2d3034',ink,2);
      shape(ctx,'M-35 -12 Q-20 -21 -7 -17 L14 -10 L36 -15 L37 -7 L16 -1 L-8 -8 L-31 -3 Z',shade(ctx,-35,-15,34,-2,c.dark,c.light),ink,1.6);
      shape(ctx,'M-31 -12 Q-20 -17 -8 -15 L12 -9 L27 -11',null,c.bright,1.45);
      shape(ctx,'M-21 1 L-13 -5 L8 1 L13 7 L3 6 Z M17 3 L32 -2 L34 0 L25 5 L19 7 Z','#0e0f17');
      shape(ctx,'M-12 -1 L5 3 L8 5 L-6 3 Z M20 4 L30 0 L26 4 Z',c.bright);
      shape(ctx,'M-15 10 L-8 11 L6 24 L0 22 Z M-11 15 L-3 21 L-1 25 Z',c.light);
      shape(ctx,'M18 12 L23 13 L28 9 M10 26 L18 26',null,'#646670',1.3);
    } else if (id === 1) {
      // Aero-helmet, single glass visor, point-back cooling vanes.
      shape(ctx,'M-35 3 L-48 -14 L-36 -13 L-46 -28 L-27 -21 Q-16 -42 9 -42 Q30 -39 40 -18 L38 -11 L24 -16 L2 -17 L-17 -11 L-25 5 Z',trim,ink,2);
      shape(ctx,'M-40 -26 L-21 -17 L-13 -23 L4 -29 L24 -28 Q0 -39 -18 -24 L-26 -19 Z','#6890a2');
      shape(ctx,'M-28 -6 L-16 -13 L8 -15 L27 -13 L40 -17 L40 -7 L31 4 L11 10 L0 7 L-16 6 Z',shade(ctx,-17,-9,31,7,'#2997b8','#183351'),ink,2);
      shape(ctx,'M-21 -7 L-13 -11 L6 -13 L20 -11 L39 -15 L37 -11 L20 -7 L7 -9 L-12 -7 Z',c.light);
      shape(ctx,'M-9 -5 L-3 -6 L-9 2 L-14 2 Z M-1 -7 L2 -7 L-4 0 L-6 0 Z',c.bright);
      shape(ctx,'M-25 5 L-17 13 L1 12 L12 16 L33 5 L28 23 L13 32 L-3 27 L-19 22 Z',trim,ink,1.6);
      shape(ctx,'M-17 16 L1 17 L12 21 L25 15 M-13 21 L-1 22',null,'#476376',1.5);
      shape(ctx,'M-31 -2 L-21 -8 L-16 -1 L-20 9 L-28 7 Z','#253743',c.dark);
      shape(ctx,'M-26 0 L-21 -3 L-21 3 L-25 4 Z',c.light);
    } else {
      // Asymmetric horned oni helm. Its broken brow forms a continuous electric zigzag.
      shape(ctx,'M-28 -5 L-42 -19 L-43 -38 L-32 -28 L-35 -48 L-19 -32 Q-10 -41 7 -40 L17 -36 L31 -49 L29 -34 L42 -43 L37 -19 L32 -8 L17 -14 L4 -6 L-14 -12 Z',shade(ctx,-37,-42,26,-6,'#9983bc','#3b334f'),ink,2.2);
      shape(ctx,'M-39 -32 L-28 -22 L-32 -40 L-22 -29 L-20 -21 L-26 -14 Z M30 -36 L37 -39 L33 -24 L27 -20 Z',c.light);
      shape(ctx,'M-21 -15 L4 -10 L14 -17 L32 -18 L38 -9 L31 -4 L18 -1 L11 5 L6 0 L-12 -3 Z','#211c31',ink,1.3);
      shape(ctx,'M-16 -9 L3 -5 L8 -7 L12 -1 L18 -7 L32 -10 L28 -5 L18 -2 L11 6 L5 -1 L-9 -4 Z',c.light);
      shape(ctx,'M-26 -1 L-12 2 L-3 14 L5 10 L13 18 L19 12 L34 1 L28 20 L15 34 L2 35 L-12 27 L-25 16 Z',shade(ctx,-26,-3,24,33,'#70647e','#302a44'),ink,1.7);
      shape(ctx,'M-18 6 L-6 10 L1 21 L-9 15 Z M8 16 L12 21 L17 17 L13 28 Z M21 13 L29 6 L25 16 Z',c.plate);
      shape(ctx,'M-22 -25 L-12 -32 L2 -33 M4 31 L13 33 L23 23',null,c.edge,1.3);
    }
  }

  function drawPortrait(ctx, charId, width, height, mirrored = false) {
    if (!(width > 0 && height > 0)) return;
    const id = Number.isInteger(charId) && characters[charId] ? charId : 0;
    const c = characters[id], ink='#171624';
    ctx.save();
    ctx.beginPath(); ctx.rect(0,0,width,height); ctx.clip();
    ctx.translate(width*.5,height);
    const scale = Math.min(width / 142, height / 181);
    ctx.scale(mirrored ? -scale : scale,scale);
    ctx.lineJoin='round'; ctx.lineCap='round';
    // Weapon grips and scarf ends frame the silhouette behind the nearer shoulder.
    if (id===0 || id===3) {
      ctx.save(); ctx.translate(-38,-79); ctx.rotate(-1.99);
      blade(ctx,[0,0],0,48,c); ctx.restore();
    } else if(id===1) {
      shape(ctx,'M-16 -94 C-46 -103 -57 -66 -98 -83 L-76 -69 L-94 -61 Q-57 -47 -31 -73 L-13 -82 Z',c.plate,ink,2);
      shape(ctx,'M-92 -80 Q-65 -69 -49 -82 L-26 -93 Q-46 -75 -56 -70 L-73 -65 Z',c.light);
    } else {
      shape(ctx,'M-40 -62 L-72 -118 L-50 -106 L-57 -130 L-27 -101 L-24 -77 Z',c.plate,ink,2);
      shape(ctx,'M-57 -124 L-35 -99 L-33 -91 L-46 -102 Z',c.light);
    }
    const body=shade(ctx,-69,-104,56,-6,'#484653','#191a28');
    shape(ctx,'M-2 -105 L24 -102 L28 -82 Q38 -71 57 -66 L76 -49 L88 -12 L88 8 L-87 8 L-82 -25 Q-76 -65 -49 -76 L-17 -85 Z',body,ink,2.6);
    shape(ctx,'M-50 -71 L-31 -77 L-13 -55 L-2 -36 L4 4 L-29 4 L-44 -24 Z','#272734');
    shape(ctx,'M25 -78 L42 -70 L62 -52 L73 -13 L49 -23 L30 -49 Z','#4f4e5a');
    shape(ctx,'M-59 -61 L-39 -72 L-25 -58 L-32 -45 L-49 -39 L-68 -46 Z','#3e3e4a',ink,1.4);
    shape(ctx,'M-68 -40 L-51 -34 L-30 -44 L-33 -31 L-58 -20 L-75 -24 Z','#262735',ink,1.2);
    shape(ctx,'M-78 -7 L-57 -6 L-35 -17 M45 -36 L63 -26 M49 -30 L66 -19',null,'#62606b',1.2);
    if(id===0){
      shape(ctx,'M-21 -96 L3 -101 L28 -91 L32 -80 L18 -68 L3 -61 L-25 -71 L-36 -81 Z',c.light,ink,2.2);
      shape(ctx,'M-29 -84 L-9 -80 L22 -85 L9 -76 L-5 -71 L17 -70 L5 -64 L-22 -73 Z',c.dark);
      shape(ctx,'M-25 -78 Q-47 -79 -59 -59 L-82 -25 L-62 -38 L-69 -21 L-43 -45 L-18 -67 Z',c.light,ink,2);
      shape(ctx,'M-68 -39 L-49 -60 L-29 -72 L-43 -58 L-55 -46 Z',c.dark);
      shape(ctx,'M30 -66 L40 -60 L-12 2 L-24 4 Z','#595a60',ink,2);
      shape(ctx,'M-3 -21 L6 -30 L12 -25 L3 -16 Z',c.edge,ink);
    } else if(id===1){
      shape(ctx,'M-33 -90 L-25 -105 L-9 -96 L17 -95 L28 -105 L41 -92 L35 -73 L18 -66 L-5 -68 L-26 -77 Z',trimArmor(),ink,2.2);
      shape(ctx,'M-27 -93 L-8 -77 L13 -74 L32 -83 L27 -73 L16 -69 L-7 -73 Z',c.dark);
      shape(ctx,'M-62 -67 L-44 -78 L-33 -70 L-29 -55 L-49 -49 L-69 -56 Z',trimArmor(),ink,2);
      shape(ctx,'M-61 -66 L-44 -73 L-37 -69 M-60 -58 L-50 -54 L-36 -60 M40 -61 L54 -53 L62 -38',null,c.light,2);
      shape(ctx,'M-12 -55 L1 -53 L16 -40 L32 -47 L40 -42 L16 -29 Z',c.plate,ink);
    } else if(id===2){
      shape(ctx,'M-32 -91 L-27 -103 L-12 -93 L6 -91 L27 -98 L40 -87 L31 -70 L16 -62 L-6 -67 Z',trimArmor(),ink,2.2);
      shape(ctx,'M-71 -62 L-68 -82 L-57 -74 L-60 -94 L-41 -83 L-33 -88 L-20 -67 L-36 -48 L-55 -44 Z',trimArmor(),ink,2.4);
      shape(ctx,'M-61 -82 L-46 -73 L-39 -74 L-27 -66 L-38 -62 L-46 -68 L-55 -68 Z',c.light);
      shape(ctx,'M-19 -59 L-7 -58 L8 -44 L19 -46 L34 -58 L30 -46 L17 -33 L6 -37 L-5 -36 Z',c.plate,ink,1.6);
      shape(ctx,'M-13 -55 L3 -47 L9 -40 L18 -42 L32 -52',null,c.light,1.7);
    } else {
      shape(ctx,'M-28 -104 L-8 -102 L16 -101 L31 -111 L44 -95 L40 -79 L56 -65 L34 -52 L23 -25 L4 -48 L-27 -61 L-48 -77 Z',shade(ctx,-35,-99,29,-41,'#a25a61','#572d40'),ink,2.4);
      shape(ctx,'M-32 -94 L-8 -77 L15 -75 L37 -88 L23 -69 L0 -62 L18 -51 L23 -31 L6 -48 L-20 -66 L-43 -78 Z','#663342');
      shape(ctx,'M-33 -91 Q-6 -68 18 -75 M27 -64 L39 -72 M14 -54 L22 -42',null,c.edge,1.45);
      shape(ctx,'M-62 -68 L-42 -72 L-31 -65 L-43 -50 L-61 -46 L-70 -53 Z',c.low,ink,2);
      shape(ctx,'M-56 -62 L-42 -65 L-49 -56 L-63 -51 Z',c.light);
    }
    ctx.save(); ctx.translate(3,-126); ctx.rotate(id===2 ? -.055 : id===3 ? .03 : -.07);
    drawMask(ctx,id); ctx.restore();
    if(id===0){
      shape(ctx,'M-24 -133 Q-38 -136 -50 -126 L-70 -123 L-53 -117 L-66 -110 L-48 -112 L-33 -124 Z',c.light,ink,1.6);
      shape(ctx,'M-63 -121 L-48 -121 L-36 -128',null,c.bright,1.1);
    }
    ctx.restore();
    function trimArmor(){return shade(ctx,-45,-94,20,-50,c.edge,c.plate);}
  }

  const battleMasks = [];
  function battleMask(ctx,id) {
    if (!battleMasks[id]) {
      const surface = typeof OffscreenCanvas==='function' ? new OffscreenCanvas(168,168)
        : ctx.canvas?.ownerDocument?.createElement('canvas');
      if (!surface) { drawMask(ctx,id); return; }
      surface.width=168; surface.height=168;
      const g=surface.getContext('2d');
      if (!g) { drawMask(ctx,id); return; }
      g.translate(84,84); g.scale(1.5,1.5); g.lineJoin='round'; g.lineCap='round';
      const c=characters[id];
      if(id===3) shape(g,'M-45 26 Q-57 -23 -27 -44 Q3 -64 45 -17 L36 31 L-29 36 Z',c.dark,c.light,5);
      disk(g,0,0,39,c.light);
      disk(g,0,1,37,'#0b0a10');
      shape(g,'M-31 -15 Q-20 -39 14 -32 Q-12 -30 -31 -15 Z',c.plate);
      if(id===1)shape(g,'M-39 -13 Q-5 -28 37 -15 L39 -7 Q-16 -16 -39 -3 Z',c.light);
      if(id===2){
        shape(g,'M-28 3 L-59 -33 L-39 -24 L-54 -46 L-15 -18 Z',c.dark,c.light,2);
        disk(g,-33,4,14,c.light);disk(g,-33,4,10,'#181027');
      }
      g.shadowBlur=10;g.shadowColor=c.light;
      shape(g,'M-12 -5 L19 12 L7 11 Z M24 11 L37 0 L33 9 Z',c.light);
      shape(g,'M1 3 L17 11 L9 10 Z M27 10 L35 4 L32 9 Z','#fff');
      g.shadowBlur=0;
      battleMasks[id]=surface;
    }
    ctx.drawImage(battleMasks[id],-56,-56,112,112);
  }

  // Place elbows and knees with fixed bone lengths, including a straightened limb at full reach.
  function joint(root,end,upper,lower,bend) {
    const dx=end[0]-root[0],dy=end[1]-root[1];
    const distance=Math.max(.01,Math.hypot(dx,dy));
    const axis=clamp((distance*distance+upper*upper-lower*lower)/(2*distance),0,upper);
    const side=Math.sqrt(Math.max(0,upper*upper-axis*axis))*bend;
    return [root[0]+(dx*axis-dy*side)/distance,root[1]+(dy*axis+dx*side)/distance];
  }

  function jointLimb(ctx, coords, width, c, rear = false) {
        width *= 1.18;
    const rim = rear ? '#71667b' : c.plate;
    path(ctx, coords, rim, width + 2.4);
    path(ctx, coords, rear ? '#1b1928' : '#171625', width);
    const a = coords[0], b = coords[1];
    const edgeA = point(a, b, .72), edgeB = point(a, b, .93);
    path(ctx, [[edgeA[0] + 1.7, edgeA[1]], [edgeB[0] + 1.7, edgeB[1]]], rim, 2.1);
  }

  function band(ctx, a, b, start, end, width, c) {
    path(ctx, [point(a, b, start), point(a, b, end)], c, width);
  }

  function blade(ctx, hand, theta, length, c, staff = false) {
    ctx.save();
    ctx.translate(...hand);
    ctx.rotate(theta);
    ctx.lineCap = 'round';
    if (staff) {
      path(ctx, [[-42, 0], [length, 0]], '#252533', 7);
      path(ctx, [[-44, -1], [length + 2, -1]], c.dark, 3.5);
      path(ctx, [[-45,-1],[-31,-1]], 'rgba('+c.tint+',.22)', 9);
      path(ctx, [[length-17,-1],[length+2,-1]], 'rgba('+c.tint+',.22)', 10);
      path(ctx, [[-45, -1], [-31, -1]], c.light, 4.5);
      path(ctx, [[length - 17, -1], [length + 2, -1]], c.light, 4.5);
      path(ctx, [[length-14,-2],[length+1,-2]], c.bright, 1.6);
      for (const x of [-12, -6, 0, 6, 12]) path(ctx, [[x, -3], [x + 2, 2]], '#777585', 1.5);
    } else {
      const tip = length;
      path(ctx, [[11,.2],[tip-12,-1.8],[tip,-6]], 'rgba('+c.tint+',.17)', 10);
      poly(ctx, [[10, -2], [tip - 13, -4.1], [tip + 3, -7.2], [tip - 11, 1.8], [9, 3]], c.light);
      path(ctx, [[12, -1.6], [tip - 13, -3.6], [tip, -6.1]], c.bright, 1.75);
      path(ctx, [[11, -2.7], [tip - 19, -4.7]], 'rgba(255,255,255,.6)', 1);
      path(ctx, [[-11, 0], [8, 0]], '#272437', 5.5);
      path(ctx, [[7, -5.5], [10, 5]], c.light, 2.7);
      for (const x of [-9, -5, -1, 3]) path(ctx, [[x, -1.6], [x + 2, 1.6]], c.dark, 1.2);
      disk(ctx, -12, 0, 2.45, c.light);
    }
    ctx.restore();
  }

  function drawScarf(ctx, neck, bob, clock, c, movement) {
    const [x, y] = neck, gust = Math.sin(clock * 3.2) * 3;
    poly(ctx, [[x-1,y+1],[x-11,y+5],[x-27,y+5+gust],[x-42-movement,y+14+gust],
      [x-23,y+11+gust],[x-10,y+11],[x+1,y+6]], c.dark);
    poly(ctx, [[x,y+1],[x-14,y+3],[x-31,y-1-gust],[x-54-movement,y+3+gust],
      [x-32,y-7-gust],[x-15,y-3],[x,y-4]], c.light);
    path(ctx, [[x-8,y-1],[x-19,y-1],[x-31,y-4-gust]], c.bright, 1);
  }

  function weaponPoint(pose,length,offset) {
    const cs=Math.cos(pose.angle), sn=Math.sin(pose.angle);
    return [pose.grip[0]+length*cs-offset*sn,pose.grip[1]+length*sn+offset*cs];
  }

  function strokeTrail(ctx,p,t,rest,c) {
    const w=normal(p);
    const start=w.windup*.6, end=w.windup+w.active+.07;
    if (t<start || t>end) return;
    const fade=clamp((end-t)/.07,0,1);
    const len=bladeLengths[p.weapon], staff=p.weapon==='staff';
    const span = staff ? .073 : p.weapon==='twin' ? .047 : .083;
    const past=Math.max(start,t-span);
    const outer=[], inner=[];
    for(let i=0;i<6;i++){
      const sample=attackPose(p,mix(past,t,i/5),rest);
      outer.push(weaponPoint(sample,len+2,staff?-1:-6));
      inner.push(weaponPoint(sample,staff?len-14:len*.45,staff?3:0));
    }
    ctx.save(); ctx.globalAlpha=fade;
    poly(ctx,outer.concat(inner.reverse()),'rgba('+c.tint+',.23)');
    path(ctx,outer,'rgba('+c.tint+',.78)',staff?2.5:2);
    if(staff){
      const tip=outer[5];
      path(ctx,[[outer[1][0]-6,outer[1][1]+4],[tip[0]-3,tip[1]+4]],'rgba('+c.tint+',.46)',1.4);
    }
    ctx.restore();
  }

  function impactPoseTime(p,fx) {
    if (!fx || fx.age>=.12) return p.attackTime;
    // Hold the drawn point of contact briefly, then catch up. The match clock, inputs,
    // hit windows and movement all keep running during this visual emphasis.
    const hold = fx.type==='block' ? .018 : p.weapon==='staff' ? .042 : p.weapon==='twin' ? .022 : .032;
    const lag = fx.age<hold ? fx.age : hold*(1-ease((fx.age-hold)/(.12-hold)));
    return Math.max(0,p.attackTime-lag);
  }

  function artPose(p,rest) {
    const art=artFor(p), t=p.attackTime;
    if(p.cut){
      const k=p.cut;
      if(p.charId===0){
        const slash=k<.66?Math.sin(k*Math.PI*6):mix(-1.95,1.21,ease((k-.66)/.34));
        return key(35+9*Math.cos(slash),-72+26*Math.sin(slash),slash,8+14*slash,3+6*slash,9);
      }
      if(p.charId===1)return key(29+14*Math.sin(k*Math.PI),-71-10*Math.cos(k*Math.PI*4),-1.6+k*1.7,10*k-5,4,7);
      if(p.charId===2)return key(49,-61+13*Math.sin(k*34),Math.sin(k*29)*.78,28,14,13);
      const lift=Math.sin(k*Math.PI);
      return key(31,-71-lift*39,-1.6*lift,14-24*lift,7+12*k**8,12);
    }
    const load=key(-9,-105,-2.45,-15,12,-7);
    if(p.reverse) {
      const windups=[
        key(20,-32,.65,-6,20,-6),
        key(-10,-60,-1.45,-16,7,-4),
        key(-14,-63,-2.92,12,17,11),
        key(21,-54,-1.42,-8,11,6)
      ];
      const start=windups[p.charId];
      const arc=clamp((t-art.windup)/art.active,0,1);
      const end=[
        key(42-24*arc,-65-53*arc,-.25-1.4*arc,12-14*arc,2-6*arc,13),
        key(43,-34,.24,9,16,11),
        key(54,-82+38*arc,-.58+arc,22,14,18),
        key(50,-77,-.02,17,10,16)
      ][p.charId];
      const hold=p.charId===3 ? .28 : art.windup*.58;
      if(t<hold)return blendKey(rest,start,ease(clamp(t/Math.min(.085,hold),0,1)));
      if(p.charId===3 && !p.riposte) return blendKey(start,rest,ease(clamp((t-art.windup)/.22,0,1)));
      if(t<art.windup)return blendKey(start,end,ease((t-hold)/(art.windup-hold)));
      return blendKey(end,rest,ease(clamp((t-art.windup-art.active)/art.recovery,0,1)));
    }
    const arc=clamp((t-art.windup)/art.active,0,1);
    const turns=[.48-1.66*arc,-.08,Math.sin(arc*Math.PI*6)*.68,-1.15+1.56*arc];
    const strike=key(46,-66+turns[p.charId]*28,turns[p.charId],21,8,14);
    if(t<art.windup*.65)return blendKey(rest,load,t/(art.windup*.65));
    if(t<art.windup)return blendKey(load,strike,(t/art.windup-.65)/.35);
    return blendKey(strike,rest,ease(clamp((t-art.windup-art.active)/art.recovery,0,1)));
  }

  function drawArt(ctx,p,c) {
    const art=artFor(p), t=p.attackTime-art.windup;
    if(p.reverse && p.charId===3){
      ctx.save();
      ctx.translate(2,-63);
      ctx.globalAlpha=clamp(1-Math.max(0,t)*5,0,1);
      ctx.shadowColor=c.light;ctx.shadowBlur=13;
      if(!p.riposte) {
        for(const r of [51,58]){
          ctx.beginPath();ctx.arc(0,0,r,-1.34,1.34);
          ctx.strokeStyle=r===51?c.bright:c.light;ctx.lineWidth=r===51?3:1.5;ctx.stroke();
        }
        for(let j=-2;j<=2;j++){
          const x=58*Math.cos(j*.48),y=58*Math.sin(j*.48);
          poly(ctx,[[x-4,y],[x,y-7],[x+4,y],[x,y+7]],c.bright);
        }
      } else {
        for(let j=-2;j<=2;j++){
          const y=j*21;
          poly(ctx,[[8,y*.28],[68,y-8],[165-Math.abs(y),y*1.25],[68,y+7]],j%2?c.light:c.bright);
        }
      }
      ctx.restore();return;
    }
    ctx.save();
    if(t<0) {
      halo(ctx,0,-65,82,101,c.tint,.72);
      for(let n=0;n<10;n++){
        const a=n*.628+t*3, r=29-155*t;
        path(ctx,[[Math.cos(a)*r,Math.sin(a)*r-65],[Math.cos(a)*(r+18),Math.sin(a)*(r+18)-65]],c.bright,1.6);
      }
    } else if(t<art.active+.14) {
      ctx.globalAlpha=clamp(1-(t-art.active)/.14,0,1);
      ctx.shadowColor=c.light;ctx.shadowBlur=p.ex?24:11;
      if(p.reverse && p.charId===0) {
        for(let j=0;j<4;j++) {
          ctx.save();ctx.translate(9*j,6*j);
          shape(ctx,'M-24 15 Q124 -62 11 -164 Q57 -75 -24 15 Z',j%2?c.bright:c.light);
          ctx.restore();
        }
      } else if(p.charId===2) {
        for(let j=0;j<3;j++){
          const z=Math.sin(t*55+j)*26;
          path(ctx,[[-40,-32-j*23],[36,-58+z],[59,-51-z],[111,-93+z]],c.light,5);
          path(ctx,[[-40,-32-j*23],[36,-58+z],[59,-51-z],[111,-93+z]],'#fff',1.6);
        }
      } else if(p.charId!==1) {
        const r=art.reach*.92;
        ctx.scale(1,p.charId===3?1:-1);
        ctx.translate(0,p.charId===3?-62:62);
        for(let j=0;j<3;j++){
          ctx.beginPath();
          ctx.moveTo(-60,-85+j*9);
          ctx.bezierCurveTo(r,-148,r+51,8,r*.46,56);
          ctx.quadraticCurveTo(r+59,-31-j*9,-60,-85+j*9);
          ctx.fillStyle=[c.light,c.bright,'#fff'][j];ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function skeleton(p, i, time, attract, phase, winner, impactFx) {
    const id = Number.isInteger(p.charId) && characters[p.charId] ? p.charId : i;
    const c = characters[id];
    const fighting = phase === 'fight' && !attract;
    const ended = !attract && (phase==='matchover' || phase==='roundover');
    const losing = ended && (p.hp===0 || (winner>=0 && winner!==i));
    const won = ended && winner===i;
    const airborne = !ended && p.y < GROUND-1;
    const motion = fighting ? (p.motion ?? clamp(p.speed*p.facing/SPEED,-1,1)) : 0;
    const moved = Math.abs(motion)>.14;
    const breath = Math.sin(time * 2.55 + i * 2.6);
    const weight = attract ? 1.20 : FIGHTER_SCALE;
    const guard = fighting && p.guard, brace = fighting ? (p.brace ?? Number(guard)) : 0;
    const dashing = fighting && p.dashTime > 0;
    const x = p.x, footY = p.y;
    const settle=ended ? ease(clamp(((p.finishTime||0)-.24)/.33,0,1)) : 0;
    const height = GROUND - footY;
    const stride = !airborne && !dashing ? Math.abs(motion) : 0;
    const strideX = Math.sin(p.walk)*stride, lift = Math.cos(p.walk)*motion;
    const land = fighting ? clamp((p.landing || 0)/.17,0,1) : 0;
    const sink = Math.sin(Math.PI*land)*8;
    const bob = ended ? 0 : breath*1.20 + Math.abs(Math.sin(p.walk*2))*stride*2.2;
    const recoil = fighting && p.reel>0 ? clamp(p.reel/.14,0,1) : 0;
    const guardHit = guard ? clamp(p.flash/.07,0,1) : 0;
    const dashLean = dashing ? p.dashDir*p.facing : 0;
    const rising = airborne ? clamp(-p.vy/500,-1,1) : 0;
    const twin = p.weapon==='twin', staff = p.weapon==='staff';
    const active = !attract && !losing && p.attackTime>=0;
    const rearStrike = active && !p.special && twin && p.combo%2===0;
    const stance=[4,-5,7,-2][id]+Math.sin(time*2.55+i*2.6)*1.25;
    const duck=fighting?p.duck:0;
    const idleLean = stance+7*motion + 15*dashLean - 18*recoil - brace*(3+9*guardHit)+duck*8;
    const idleDrop = [2,0,7,4][id]+sink + 8*brace + 10*Math.abs(dashLean) + recoil*2 + bob + duck*23;
    const raised = (id===1 || id===3) && !staff;
    const leadRest = key((raised?26:33)+idleLean, (raised?-74:-58)+idleDrop,
      staff ? -.56 : raised ? -1.04 : -.53, idleLean,idleDrop);
    const rearRest = key((twin?3:-14)+idleLean, (twin?-69:-57)+idleDrop, -2.04,idleLean,idleDrop);
    const rest = rearStrike ? rearRest : leadRest;
    const poseTime = active && !p.special ? impactPoseTime(p,impactFx) : 0;
    const pose = active && p.special ? artPose(p,rest) : active ? attackPose(p,poseTime,rest) : rest;
    if(active && !p.special) {
      const w=normal(p);
      const drive=Math.sin(Math.PI*clamp(p.attackTime/(w.windup+w.active+.13),0,1));
      if(p.airborneStrike) {
        pose.lean+=drive*13;
        pose.drop+=drive*5;
      } else if(p.chain===2) {
        pose.lean+=drive*7;
        pose.drop-=drive*8;
        pose.plant+=drive*8;
      }
    }
    const hurt=fighting?clamp(p.reel/.16,0,1):0;
    const folded=p.reaction==='body'||p.reaction==='break';
    const caught=fighting && p.grabbed>0, throwing=fighting && p.throwPose>0;
    const down=fighting?ease(clamp(p.down/.19,0,1)):0;
    const drive=throwing?Math.sin(Math.PI*p.throwPose/.41):0;
    const lean=losing?mix(-22,-10,settle):down?-44*down:caught?17:
      pose.lean+drive*15+hurt*(folded?29:p.reaction==='launch'?-16:-10);
    const drop=losing?mix(0,28,settle):down?40*down:
      pose.drop+hurt*(p.reaction==='break'?30:p.reaction==='leg'?19:folded?12:0)+drive*13;
    const load = pose.plant;
    const hip = [-1+lean*.30+strideX*2+load*.28-duck*7,-47+drop];
    const shoulder = [6+lean,-85+drop+Math.abs(lean)*.13];
    const neck = [shoulder[0]+.5,shoulder[1]-3];
    const head = [neck[0]+2-recoil*4+(losing?5:0),neck[1]-16+(losing?5:0)];
    if(down){
      shoulder.splice(0,2,...point(shoulder,[-37,-10],down));
      neck.splice(0,2,...point(neck,[-41,-11],down));
      head.splice(0,2,...point(head,[-57,-15],down));
    }
    let backFoot = [-40-strideX*25-load*.38,-2-Math.max(0,-lift)*14];
    let frontFoot = [34+strideX*23+load,-2-Math.max(0,lift)*15];
    if(airborne) {
      if(active && p.special && p.reverse && id===0) {
        backFoot=[-18,-4];frontFoot=[12,-41];
      } else if(active && p.airborneStrike) {
        backFoot=[-43,-26];frontFoot=[43,-10];
      } else {
        backFoot=[-38-rising*5,-14-rising*9];
        frontFoot=[29+rising*3,-21-rising*16];
      }
    } else if(dashing) {
      backFoot=[-46,-4]; frontFoot=[38,-5];
    } else if(losing) {
      backFoot=point([-26,-19],[-41,-2],settle);
      frontFoot=point([39,-13],[29,-2],settle);
    }
    if(!airborne && !down){
      backFoot=point(backFoot,[-42,-2],duck);
      frontFoot=point(frontFoot,[40,-2],duck);
      if(p.reaction==='leg')frontFoot=point(frontFoot,[15,-23],hurt);
    }
    if(down){backFoot=point(backFoot,[24,-3],down);frontFoot=point(frontFoot,[46,-4],down);}
    if(fighting && p.falling){frontFoot=[45,-39];backFoot=[16,-14];}
    const backKnee = point(joint(hip,backFoot,33,33,-1),[-19,-4],losing ? settle : 0);
    const frontKnee = joint(hip,frontFoot,32,32,-1);
    let frontPalm=rearStrike ? point(leadRest.grip,[13+lean,-69+drop],Math.min(1,Math.abs(load)*.08)) : pose.grip;
    let theta=rearStrike ? leadRest.angle-.8*Math.min(1,Math.abs(load)*.08) : pose.angle;
    let backPalm=rearStrike ? pose.grip : [rearRest.grip[0] - load*.42, rearRest.grip[1]+load*.2];
    let backTheta=rearStrike ? pose.angle : rearRest.angle+breath*.05;
    if (!active) {
      frontPalm=point(frontPalm,[25-guardHit*9,-64+sink+bob+29*duck],brace);
      theta=mix(theta,-1.34+duck*.45,brace);
      backPalm=point(backPalm,[16,-72+sink+bob+23*duck],brace);
      backTheta=mix(backTheta,-.75,brace);
      if(losing) {
        frontPalm=point([15,-73],[18,-22],settle);theta=mix(-.72,.27,settle);
        backPalm=point([-49,-80],[-28,-23],settle);backTheta=-2.87;
      } else if(won) {
        const victory=ease(clamp(((p.finishTime||0)-.38)/.42,0,1));
        frontPalm=point(frontPalm,[[32,-112],[44,-81],[34,-96],[5,-119]][id],victory);
        theta=mix(theta,[-1.12,-.18,-.82,-1.47][id],victory);
      }
    }
    if(throwing||caught){
      frontPalm=[35+drive*7,-74-drive*18];backPalm=[34,-57-drive*23];theta=-1.85;
    }else if(down){
      frontPalm=point(frontPalm,[-29,-7],down);backPalm=point(backPalm,[-63,-4],down);theta=mix(theta,-.15,down);
    }else if(hurt){
      frontPalm=point(frontPalm,folded?[16,-48]:[-24,-53],hurt);
      backPalm=point(backPalm,folded?[8,-62]:[-43,-67],hurt);theta=mix(theta,folded ? .3:-2.4,hurt);
    }
    if(staff) backPalm=[frontPalm[0]-Math.cos(theta)*27,frontPalm[1]-Math.sin(theta)*27];
    if(p.cut && id===3)backPalm=[frontPalm[0]-11,frontPalm[1]+13];
    if(p.cut && id===1)backPalm=[28,-91+19*Math.cos(p.cut*Math.PI*4)];
    const foreElbow=joint(shoulder,frontPalm,23,24,1);
    const backElbow=joint(shoulder,backPalm,22,23,1);
    return {id,c,fighting,ended,losing,won,airborne,moved,bob,weight,guard,brace,dashing,x,footY,height,land,sink,guardHit,twin,staff,active,rest,poseTime,lean,hip,shoulder,neck,head,backFoot,frontFoot,backKnee,frontKnee,frontPalm,theta,backPalm,backTheta,foreElbow,backElbow,recoil};
  }

  function renderFighter(ctx,p,i,time,attract,phase,winner,impactFx) {
    const {id,c,fighting,ended,losing,won,airborne,moved,bob,weight,guard,brace,dashing,x,footY,height,land,sink,guardHit,twin,staff,active,rest,poseTime,lean,hip,shoulder,neck,head,backFoot,frontFoot,backKnee,frontKnee,frontPalm,theta,backPalm,backTheta,foreElbow,backElbow,recoil}=skeleton(p,i,time,attract,phase,winner,impactFx);
    halo(ctx, x, GROUND + 2.5, 80 - Math.min(height * .22, 30), 11, c.tint, .23);
    ctx.save();
    ctx.translate(x, GROUND + 2);
    ctx.scale(1, .13);
    disk(ctx, 0, 0, 43, 'rgba(10,7,23,.64)');
    ctx.restore();
    if (dashing) {
      for (let n = 0; n < 5; n++) {
        const y = footY - 26 - n * 18;
        path(ctx, [[x-p.dashDir*(16+n*3),y],[x-p.dashDir*(50+(n%2)*15),y+1]], 'rgba('+c.tint+',.42)', 1.4);
      }
    }
    ctx.save();
    ctx.translate(x, footY);
    ctx.scale(weight * p.facing, weight);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if(land>0 && !airborne) {
      for (const direction of [-1,1]) {
        const drift = 29 + (1-land)*28;
        path(ctx,[[direction*drift,-2],[direction*(drift+land*13),-3-land*2]],
          'rgba('+c.tint+','+(land*.55)+')',1.9);
      }
    }
    if(active && !ended) {
      if(p.special) drawArt(ctx,p,c);
      else strokeTrail(ctx,p,poseTime,rest,c);
    }
    // Far limbs, cloth, and near limbs overlap in the order of a side-on fighting stance.
    jointLimb(ctx, [hip, backKnee, backFoot], 8.2, c, true);
    path(ctx, [backFoot, [backFoot[0]-7, backFoot[1]+1]], '#282637', 6.6);
    jointLimb(ctx, [shoulder, backElbow, backPalm], 6.8, c, true);
    band(ctx, backElbow, backPalm, .65, .79, 7.1, c.dark);
    if (twin) blade(ctx,backPalm,backTheta,bladeLengths.twin,c);
    if (id===0 || id===1) {
      ctx.save();
      if(id===1){ctx.translate(neck[0],neck[1]);ctx.rotate(-.30);ctx.scale(1.16,.78);ctx.translate(-neck[0],-neck[1]);}
      drawScarf(ctx, neck, bob, time + i * 1.4, c, moved || dashing ? 9 : 0);
      ctx.restore();
    } else if(id===3) {
      const wave=Math.sin(time*3)*2+ (moved ? 5 : 0);
      poly(ctx,[[neck[0]-6,neck[1]],[neck[0]-14,neck[1]+12],[hip[0]-23-wave,hip[1]+8],
        [hip[0]-13,hip[1]+5],[hip[0]-14,hip[1]+10],[hip[0]+3,hip[1]-4],[neck[0]+7,neck[1]+11]],c.low,c.dark);
    }
    jointLimb(ctx, [hip, frontKnee, frontFoot], 9.6, c);
    band(ctx, frontKnee, frontFoot, .62, .69, 9.1, c.dark);
    path(ctx, [frontFoot, [frontFoot[0]+7,frontFoot[1]+.6]], '#302d3c', 7.1);
    path(ctx, [[frontFoot[0]-2,frontFoot[1]+3.6],[frontFoot[0]+9,frontFoot[1]+3.6]], c.dark, 1.15);
    jointLimb(ctx, [hip, [(hip[0]+shoulder[0])/2, hip[1]-17], shoulder], 11.4, c);
    band(ctx, hip, shoulder, .16, .22, 12.8, c.dark);
    path(ctx, [[shoulder[0]-3,shoulder[1]+8],[shoulder[0]+3,shoulder[1]+16]], c.dark, 2.2);
    ctx.save(); ctx.translate(...shoulder);
    if(id===0) {
      shape(ctx,'M-7 -5 L4 -5 L9 -1 L1 6 L-5 9 L-12 3 Z',c.light,c.dark);
      shape(ctx,'M-7 1 L1 2 L5 -1 M-3 10 L5 15',null,c.plate,1.3);
    } else if(id===1) {
      shape(ctx,'M-9 -6 L-6 -12 L0 -7 L6 -6 L12 -10 L13 -1 L6 5 L-3 4 Z',c.plate,c.dark);
      shape(ctx,'M-9 1 L-3 0 L2 5 L-3 10 L-12 8 Z',c.edge,c.dark);
      shape(ctx,'M-10 6 L-4 7 L-1 5',null,c.light,1.4);
    } else if(id===2) {
      shape(ctx,'M-15 2 L-18 -7 L-13 -5 L-17 -15 L-7 -8 L-6 -13 L5 -3 L7 3 L-4 10 L-13 8 Z',c.plate,c.low);
      shape(ctx,'M-13 -8 L-6 -4 L-4 -7 L2 0 L-4 -1 L-6 1 Z',c.light);
      shape(ctx,'M2 7 L9 4 L7 11 L1 16 L-4 12 Z',c.dark,c.low);
    } else {
      shape(ctx,'M-13 -7 L-2 -8 L9 -10 L14 -2 L10 7 L4 19 L-1 9 L-13 6 L-18 1 Z',c.plate,c.low);
      shape(ctx,'M-13 -2 L0 3 L9 0 L4 6 L-2 8 L-8 5 Z',c.dark);
    }
    ctx.restore();
    ctx.save(); ctx.translate(...head);
    ctx.rotate(losing ? .44 : .008*lean - .19*recoil);
    ctx.scale(.38,.38);
    battleMask(ctx,id); ctx.restore();
    blade(ctx,frontPalm,theta,bladeLengths[p.weapon],c,staff);
    jointLimb(ctx, [shoulder, foreElbow, frontPalm], 7.65, c);
    band(ctx, foreElbow,frontPalm,.45,.57,8.1,c.dark);
    band(ctx, foreElbow,frontPalm,.70,.79,8.0,c.light);
    disk(ctx, frontPalm[0],frontPalm[1],4.4,'#222033');
    if (brace>.06) {
      const arcX=10-guardHit*4, arcY=-62+sink+p.duck*24;
      ctx.beginPath(); ctx.arc(arcX,arcY,41,-.99,.91);
      ctx.strokeStyle='rgba('+c.tint+','+(brace*.68)+')'; ctx.lineWidth=2.4+guardHit*2; ctx.stroke();
      if(guardHit>0){
        ctx.beginPath();ctx.arc(arcX,arcY,45,-.78,.70);
        ctx.strokeStyle='rgba(239,255,255,'+guardHit+')';ctx.lineWidth=1.8;ctx.stroke();
      }
    }
    if (fighting && p.flash > 0) halo(ctx, shoulder[0], shoulder[1]+15, 34, 40, '255,244,217', .38 * p.flash/.16);
    ctx.restore();
  }

  function sparks(ctx, effect) {
    const k = effect.age / .31, c = characters[effect.charId] || colors[effect.player];
    const blocked = effect.type==='block'||effect.type==='parry';
    ctx.save();
    ctx.translate(effect.x, effect.y);
    const size=effect.big?1.65:1;
    if(effect.type==='parry'){
      ctx.beginPath();ctx.arc(0,0,16+64*k,0,Math.PI*2);
      ctx.lineWidth=4*(1-k);ctx.strokeStyle='rgba(255,246,153,'+(1-k)+')';ctx.stroke();
      path(ctx,[[-9,46*(1-k)],[9,-46*(1-k)]],'#fffbd6',2.8);
    }
    ctx.scale(effect.facing*size,size);
    ctx.globalAlpha = 1 - k;
    halo(ctx, 0, 0, (1 - k) * 28 + 1, (1 - k) * 22 + 1, c.tint, .61);
    if(!blocked && k < .36) {
      const spike=1-k/.36;
      poly(ctx,[[-26*spike,-3*spike],[-5,-4],[-9*spike,-20*spike],[1,-5],
        [12*spike,-13*spike],[5,0],[28*spike,3*spike],[4,5],[8*spike,19*spike],[-2,6]],'#fffbdf');
    }
    for (let n = 0; n < (blocked ? 6 : 10); n++) {
      const a = n * 2.39996 + effect.seed * .53;
      const r = (8 + k * 62) * (.51 + (n%4)*.16);
      const tail = r * Math.min(1, .44 + k * .6);
      path(ctx, [[Math.cos(a)*tail, Math.sin(a)*tail + k*k*6],
        [Math.cos(a)*r,Math.sin(a)*r + k*k*10]], n%3 === 0 ? '#fffbd6' : c.light, 1.1 + (1-k)*1.4);
    }
    if (blocked) {
      ctx.beginPath(); ctx.arc(0,0,7+k*20,0,2*Math.PI);
      ctx.strokeStyle=c.light; ctx.lineWidth=1.3; ctx.stroke();
    }
    ctx.restore();
  }

  function impacts(ctx,s,project,scale){
    const wet=s.arena===1||s.arena===5;
    const color=['#ffc068','#83f6ff','#c0a4ff','#e6f8ff','#ff8a42','#88efff'][s.arena];
    ctx.save();ctx.lineCap='round';
    for(const p of s.players){
      const [x,y]=project(p.x,GROUND);
      if(p.echoTime>0){
        const [ex,ey]=project(p.echoX,p.echoY);
        ctx.save();ctx.translate(ex,ey);ctx.scale(p.facing*scale,scale);
        ctx.globalAlpha=p.echoTime*1.65;ctx.strokeStyle=characters[p.charId].light;
        ctx.lineJoin='round';ctx.lineWidth=13;
        ctx.beginPath();ctx.moveTo(-41,0);ctx.lineTo(-21,-20);ctx.lineTo(0,-44);ctx.lineTo(28,-30);ctx.lineTo(42,-1);
        ctx.moveTo(-33,-69);ctx.lineTo(14,-77);ctx.lineTo(39,-68);ctx.moveTo(0,-44);ctx.lineTo(14,-77);ctx.stroke();
        ctx.beginPath();ctx.arc(21,-96,12,0,Math.PI*2);ctx.stroke();ctx.restore();
      }
      if(p.landing>0 && p.y>=GROUND){
        const u=1-p.landing/.17;
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.globalAlpha=1-u;
        ctx.fillStyle=ctx.strokeStyle=color;
        for(let i=-10;i<=10;i++){
          const k=11-Math.abs(i);
          ctx.beginPath();ctx.arc(i*(1+u)*4,-u*(1-u)*(40+k*9)*(i%2?.57:1),wet?1.8:2+u*2,0,Math.PI*2);ctx.fill();
        }
        if(wet){ctx.beginPath();ctx.ellipse(0,0,60*u,8*u,0,0,Math.PI*2);ctx.stroke();}
        ctx.restore();
      }
      if(p.wall>0){
        const [u,v]=project(p.x,p.y-64);
        ctx.save();ctx.translate(u,v);ctx.scale(scale,scale);ctx.strokeStyle=color;ctx.globalAlpha=p.wall/.18;
        for(let n=0;n<9;n++){
          ctx.rotate(2.4);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(21,5);ctx.lineTo(36,-3);ctx.lineTo(54+6*(n%3),10);ctx.stroke();
        }
        ctx.restore();
      }
    }
    if(s.phase==='roundover'&&s.winner>=0&&(wet||s.arena===2)){
      const p=s.players[1-s.winner],u=Math.min(1,p.finishTime/.88);
      const [x,y]=project(p.x,p.finishY-72);ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
      for(let n=0;n<27;n++){
        ctx.save();ctx.translate(Math.cos(n*2.4)*u*(120+n*6),u*(u*330-200-n%5*26));
        ctx.rotate(n+u*11);ctx.globalAlpha=.85*(1-u);ctx.fillStyle=n%2?'#e1fcff':color;
        ctx.beginPath();ctx.moveTo(-2,-3);ctx.lineTo(n%4+2,1);ctx.lineTo(1,8+n%7);ctx.fill();ctx.restore();
      }
      ctx.restore();
    }
    if(s.film){
      const {id,t,i,dir}=s.film,b=s.players[1-i],u=Math.min(1,t/[.96,1.04,1.09,.93][id]);
      const [x,y]=project(b.x,b.y-66);
      ctx.translate(x,y);ctx.scale(scale*dir,scale);
      const ink=['#ff6521','#35dfff','#bc64ff','#ffc43f'][id];
      ctx.globalCompositeOperation='lighter';ctx.shadowColor=ink;ctx.shadowBlur=11;
      if(id===0){
        for(let n=0;n<4;n++){
          const k=clamp((t-n*.24)*4,0,1);
          ctx.save();ctx.rotate(-1.1+n*1.64);ctx.strokeStyle=ink;ctx.globalAlpha=1-k;
          ctx.lineWidth=10;ctx.beginPath();ctx.arc(-65,0,88+k*27,-1.62,-1.62+k*3.1);ctx.stroke();
          ctx.strokeStyle='#fff6b3';ctx.lineWidth=2;ctx.stroke();ctx.restore();
        }
      }else if(id===1){
        for(let n=0;n<10;n++){
          ctx.save();ctx.rotate(n*.628+t*4);
          const v=(u*2+n*.2)%1;
          ctx.globalAlpha=Math.sin(Math.PI*v);ctx.strokeStyle=ink;ctx.lineWidth=3+v*6;
          ctx.beginPath();ctx.moveTo(170-v*140,50);ctx.quadraticCurveTo(65,72,11,2);ctx.stroke();
          ctx.lineWidth=1.2;ctx.strokeStyle='white';ctx.stroke();ctx.restore();
        }
      }else if(id===2){
        for(let n=0;n<6;n++){
          const v=clamp((t-n*.125)*3,0,1);
          ctx.save();ctx.globalAlpha=Math.sin(Math.PI*v);
          ctx.rotate(n*1.92);ctx.strokeStyle=ink;ctx.lineWidth=5;
          ctx.beginPath();ctx.moveTo(-175,6);ctx.lineTo(171,0);ctx.stroke();ctx.lineWidth=1;ctx.strokeStyle='white';ctx.stroke();ctx.restore();
        }
      }else{
        ctx.strokeStyle=ink;
        for(let j=1;j<=3;j++){
          const radius=32+j*20+Math.sin(8*t)*11;
          ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,12,radius,radius*.34,t+j,0,Math.PI*2);ctx.stroke();
        }
        if(u>.72)for(let j=-5;j<=5;j++){ctx.fillStyle=ink;ctx.fillRect(j*12,-208,1.6,195);}
      }
    }
    ctx.restore();
  }
  function draw(ctx, s, time = 0, attract = false) {
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const p=s.players[i];
      const fx=p.attackHit ? s.effects.find(e=>e.player===i && e.seed===p.combo%13) : null;
      const blink=p.special && p.reverse && p.charId===2 && p.shifted && p.attackTime<.36;
      if(blink || p.dashTime>0) {
        ctx.save();
        const start=blink ? p.originX : p.x-p.dashDir*48;
        for(let n=1;n<=3;n++){
          ctx.globalAlpha=(4-n)*.09;
          renderFighter(ctx,{...p,x:mix(p.x,start,n/3),special:false,attackTime:-1,dashTime:0},i,time,attract,s.phase,s.winner,null);
        }
        ctx.restore();
      }
      renderFighter(ctx,p,i,time,attract,s.phase,s.winner,fx);
    }
    if (attract || s.phase === 'countdown' || s.phase === 'fight') {
      for (let i = 0; i < 2; i++) {
        const p = s.players[i], c = colors[i];
        const x = Math.round(p.x + p.facing * 7);
        const y = Math.round(p.y - (attract ? 171 : 150));
        ctx.save();
        ctx.translate(x, y);
        poly(ctx, [[-14,-7],[12,-7],[15,-4],[15,7],[-12,7],[-14,5]], '#1b192b', c.dark);
        poly(ctx, [[-3,10],[3,10],[0,13.3]], c.light);
        ctx.font = 'bold 10px "Consolas", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = c.light;
        ctx.fillText('P' + (i + 1), .5, .5);
        ctx.restore();
      }
    }
    if(s.phase==='fight')for(const wave of s.waves) {
      ctx.save();ctx.translate(wave.x,wave.y);
      const size=wave.ex?1.45:1;
      ctx.scale(wave.facing*size,wave.reverse ? size*.72 : size);
      if(wave.reverse){
        for(let n=0;n<4;n++){
          const dx=-20-n*18;
          path(ctx,[[dx,22],[dx-13,12+Math.sin(time*25+n)*6]],'#97efff',2);
        }
      }
      halo(ctx,0,0,61,42,'31,218,255',.9);
      shape(ctx,'M-65 -14 Q21 -45 24 1 Q17 39 -63 14 L-22 4 L-50 -2 L-10 -5 Z','#0dd9ff','#cffaff',2);
      shape(ctx,'M-45 -8 Q24 -18 15 3 Q9 14 -30 8 L-6 1 Z','#fff');
      ctx.restore();
    }
    if(s.phase!=='matchover') for (const e of s.effects) sparks(ctx,e);
    if(!attract)impacts(ctx,s,(x,y)=>[x,y],1);
    if(s.boxes)drawVolumes(ctx,s,(x,y)=>[x,y]);
    ctx.restore();
  }

  window.ArenaCombat = { impacts,formats,cleanRules,lineup,currentMove, normal, create, step, draw, skeleton, weapons, skills, arts, reverseArts, drawPortrait, drawVolumes };
})();
