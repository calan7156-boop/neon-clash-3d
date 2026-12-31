(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const fighter=['烬刃','青岚','紫电','曜影'];
  const {formats}=window.ArenaCombat;
  const menu=document.createElement('dialog');
  menu.id='rulebook';document.body.append(menu);
  const options=(values,value)=>values.map(([key,label])=>'<option value="'+key+'" '+(key===value?'selected':'')+'>'+label+'</option>').join('');
  function configure(){
    const g=window.ArcadeGame,v=g.view();
    const host=v.role!=='guest',solo=v.cpu;
    const r={...v.rules}, teams=v.teams.map(a=>a.slice());
    let delay=v.delay;
    function body(){
      const choices=Object.entries(formats).filter(([k])=>k!=='survival'||solo);
      const text={classic:'60 秒 · 先胜两局',relay:'胜者保留能量，回复 12 HP',blitz:'30 秒 · 三倍伤害',rush:'四倍必杀冷却速度 · 自动回能',survival:'每胜一场回复 22 HP · 失败即止',custom:'自由设定双方规则'};
      const lock=host?'':'disabled';
      menu.innerHTML='<form method="dialog"><header><strong>对战规则</strong><button value="cancel" aria-label="关闭">×</button></header>'+
        '<div class="v-modes">'+choices.map(([k,label])=>'<button type="button" '+lock+' data-mode="'+k+'" aria-pressed="'+(r.mode===k)+'">'+label+'</button>').join('')+'</div>'+
        '<p>'+text[r.mode]+'</p><div id="v-config"></div>'+
        (v.online?'<label>本机输入延迟<select id="v-lag">'+options([0,1,2,3,4].map(n=>[n,n+' 帧']),delay)+'</select></label>':'')+
        '<button class="ak-confirm" value="ok">确认</button></form>';
      const config=$('v-config');
      if(r.mode==='relay')menu.querySelector('p').textContent+=' · 首发在选人页更换';
      if(r.mode==='custom'){
        for(const [k,label,values,unit] of [['hp','体力',[60,80,100,150,200],' HP'],['time','时间',[30,60,90,120],' 秒'],['damage','伤害',[.5,1,1.5,2,3],' 倍'],['regen','能量恢复',[0,2,5,10,20],' / 秒']]){
          config.insertAdjacentHTML('beforeend','<label>'+label+'<select '+lock+' data-rule="'+k+'">'+options(values.map(n=>[n,n+unit]),r[k])+'</select></label>');
        }
        config.querySelectorAll('select').forEach(el=>el.onchange=()=>r[el.dataset.rule]=+el.value);
      }
      if(r.mode==='relay'){
        for(let i=0;i<2;i++){
          const allow=!v.online||i===(host?0:1);
          const row=document.createElement('div');row.className='v-team';row.innerHTML='<b>P'+(i+1)+'</b>';
          teams[i].forEach((id,j)=>{
            const sel=document.createElement('select');sel.disabled=!allow||!j;
            sel.setAttribute('aria-label','P'+(i+1)+' 第'+(j+1)+'位');
            sel.innerHTML=options(fighter.map((name,n)=>[n,name]).filter(([n])=>!j||n!==teams[i][0]),id);
            sel.onchange=()=>{
              const k=teams[i].indexOf(+sel.value);if(k>=0)teams[i][k]=id;
              teams[i][j]=+sel.value;body();
            };
            row.append(sel);
          });config.append(row);
        }
      }
      menu.querySelectorAll('[data-mode]').forEach(el=>el.onclick=()=>{
        Object.assign(r,window.ArenaCombat.cleanRules({mode:el.dataset.mode},solo));body();
      });
      if($('v-lag'))$('v-lag').onchange=e=>delay=+e.target.value;
    }
    body();menu.returnValue='';
    menu.onclose=()=>{if(menu.returnValue==='ok')g.configure(r,teams,delay);};menu.showModal();
  }
  const tape=[],bar=document.createElement('div');
  bar.id='v-film';bar.hidden=true;
  bar.innerHTML='<button>暂停</button><input type="range" aria-label="回放进度" min="0" step="1"><button>1×</button><button>结束回放</button>';
  $('screen').append(bar);
  let played=0,last=-Infinity,rate=1,paused=false,cursor=0;
  const seek=bar.children[1];
  function clear(){end();tape.length=0;last=-Infinity;}
  function record(s,now){
    if(now-last<49 && s.phase!=='matchover')return;
    if(tape.at(-1)?.s.phase==='matchover')return;
    const ms=(tape.at(-1)?.ms||0)+(last<0?0:Math.min(125,now-last));last=now;
    tape.push({ms,s:structuredClone(s)});
    if(tape.length>10000)tape.splice(0,300);
  }
  function end(){
    if(bar.hidden)return;
    bar.hidden=true;$('screen').classList.remove('v-replaying');
    window.ArcadeGame?.refreshHud();
  }
  function play(highlight){
    if(tape.length<2)return;
    seek.max=tape.length-1;cursor=0;
    if(highlight){
      let i=tape.length-1;
      while(i>0 && tape[i].s.phase!=='fight')i--;
      while(cursor<i && tape[cursor].ms<tape[i].ms-4100)cursor++;
    }
    rate=highlight?.5:1;paused=false;played=tape[cursor].ms;
    bar.children[0].textContent='暂停';bar.children[2].textContent=rate+'×';
    bar.hidden=false;$('screen').classList.add('v-replaying');
  }
  bar.children[0].onclick=e=>{paused=!paused;e.target.textContent=paused?'继续':'暂停';};
  seek.oninput=()=>{cursor=+seek.value;played=tape[cursor].ms;};
  bar.children[2].onclick=e=>{rate=rate===2?.5:rate*2;e.target.textContent=rate+'×';};
  bar.children[3].onclick=end;
  function playback(dt){
    if(bar.hidden)return null;
    if(!paused)played+=dt*1000*rate;
    while(cursor+1<tape.length&&tape[cursor+1].ms<=played)cursor++;
    if(played>tape.at(-1).ms+230){end();return null;}
    seek.value=cursor;return tape[cursor].s;
  }
  const badge=document.createElement('div');badge.id='v-badge';badge.hidden=true;$('screen').append(badge);
  const status=document.createElement('div');status.id='v-link';status.hidden=true;$('screen').append(status);
  function banner(txt){status.textContent=txt;status.hidden=!txt;}
  function tag(s,score,watch){
    const mode=s.rules.mode;
    let label=mode==='survival'?'生存 · '+s.scores[0]+' 连胜':mode==='relay'?'P1  ×'+(3-s.scores[1])+'   /   P2  ×'+(3-s.scores[0]):mode==='classic'?'':formats[mode];
    if(watch)label='观战  '+label;
    if(mode!=='survival'&&score[0]+score[1])label+='   '+score[0]+' : '+score[1];
    if(!bar.hidden)label='回放  '+label;
    badge.hidden=!label || s.boxes;
    if(badge.textContent!==label)badge.textContent=label;
  }
  window.ArenaSeries={configure,clear,record,play,playback,end,tag,banner,active:()=>!bar.hidden};
})();
