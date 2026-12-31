(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const layout=[
    ['left','左移','KeyA','ArrowLeft','←',14],
    ['right','右移','KeyD','ArrowRight','→',15],
    ['jump','跳跃','KeyW','ArrowUp','↑ / A',12],
    ['crouch','下蹲','KeyS','ArrowDown','↓',13],
    ['attack','轻击','KeyJ','Digit1','X',2],
    ['medium','中击','KeyI','Digit5','Y',3],
    ['heavy','重击','KeyO','Digit6','B',1],
    ['guard','防御','KeyK','Digit2','LT',6],
    ['grab','投技','KeyH','Digit0','LB',4],
    ['dash','身法','KeyL','Digit3','RT',7],
    ['special','必杀','KeyU','Digit4','RB',5]
  ];
  const defaults=()=>[0,1].map(i=>layout.map(row=>row[2+i]));
  const label=code=>({ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Space:'空格',ShiftLeft:'左 Shift',ShiftRight:'右 Shift'}[code]||code.replace(/^(Key|Digit)/,'').replace('Numpad','Num '));
  const allowed=code=>typeof code==='string' && /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Left|Right|Up|Down)|Space|Shift(Left|Right)|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|Minus|Equal)$/.test(code);
  const storage='neon-clash-input-v1';
  let binds=defaults(),first=0;
  try{
    const data=JSON.parse(localStorage.getItem(storage));
    if(data?.binds?.length===2 && data.binds.every(row=>Array.isArray(row)&&row.length===layout.length&&row.every(allowed)) && new Set(data.binds.flat()).size===layout.length*2){
      binds=data.binds;first=data.first===1?1:0;
    }
  }catch{}
  const keys=[Object.create(null),Object.create(null)];
  function rebuild(){
    const used=new Set(binds.flat());
    for(let i=0;i<2;i++){
      keys[i]=Object.create(null);
      binds[i].forEach((code,j)=>{
        const action=layout[j][0];
        keys[i][code]=action;
        const alt=code.replace('Digit','Numpad');
        if(!used.has(alt))keys[i][alt]=action;
      });
    }
  }
  function groups(){
    return binds.map(row=>{
      const codes=Object.fromEntries(layout.map(([a],j)=>[a,label(row[j])]));
      return [[codes.left,codes.right],...['jump','crouch','attack','medium','heavy','grab','guard','dash','special'].map(a=>[codes[a]])];
    });
  }
  rebuild();
  const ui=document.createElement('dialog');
  ui.id='input-panel';
  ui.innerHTML='<header><strong>键位与手柄</strong><button id="input-cancel" aria-label="取消">×</button></header>'+
    '<div id="key-grid"></div><label>同屏首支手柄<select id="pad-seat"><option value="0">P1</option><option value="1">P2</option></select></label>'+
    '<p id="key-notice" aria-live="polite"></p><footer><button id="key-default">恢复默认</button><button id="key-save">保存</button></footer>';
  document.body.append(ui);
  const notice=$('key-notice');
  let draft,selected=null;
  function render(){
    const grid=$('key-grid');grid.innerHTML='<b>动作</b><b>P1</b><b>P2</b><b>手柄</b>';
    layout.forEach((item,j)=>{
      const name=document.createElement('span');name.textContent=item[1];grid.append(name);
      for(let i=0;i<2;i++){
        const btn=document.createElement('button');
        btn.textContent=label(draft[i][j]);
        btn.setAttribute('aria-label','P'+(i+1)+' '+item[1]+' '+btn.textContent);
        btn.onclick=()=>{
          selected?.btn.removeAttribute('aria-pressed');
          selected={i,j,btn};btn.setAttribute('aria-pressed','true');
          notice.textContent='按下新键，重复键位会互换。Esc 取消。';
        };grid.append(btn);
      }
      const pad=document.createElement('small');pad.textContent=item[4];grid.append(pad);
    });
  }
  function open(){
    selected=null;draft=binds.map(row=>row.slice());
    $('pad-seat').value=String(first);notice.textContent='选择键位修改 · 手柄可用方向键或左摇杆';
    render();ui.showModal();
  }
  $('input-open').onclick=open;
  $('input-cancel').onclick=()=>ui.close();
  $('key-default').onclick=()=>{draft=defaults();selected=null;$('pad-seat').value='0';notice.textContent='保存后生效';render();};
  $('key-save').onclick=()=>{
    binds=draft;first=Number($('pad-seat').value);selected=null;rebuild();
    try{localStorage.setItem(storage,JSON.stringify({binds,first}));}catch{}
    window.ArcadeGame?.bindingsChanged();ui.close();
  };
  document.addEventListener('keydown',e=>{
    if(!ui.open)return;
    e.stopImmediatePropagation();
    if(!selected)return;
    e.preventDefault();
    if(e.repeat)return;
    const {i,j}=selected;
    if(e.code!=='Escape'){
      if(!allowed(e.code)||e.ctrlKey||e.metaKey||e.altKey){notice.textContent='请选择字母、数字、方向键、空格、标点或 Shift';return;}
      for(const row of draft){
        const k=row.indexOf(e.code);if(k!==-1)row[k]=draft[i][j];
      }
      draft[i][j]=e.code;
    }
    selected=null;notice.textContent='保存后生效';render();
  },true);
  let pads=[{},{}],blocked=[true,true];
  const assigned=new Map();
  function reset(){pads=[{},{}];blocked=[true,true];}
  function sample(solo){
    if(!navigator.getGamepads)return;
    let devices;
    try{devices=Array.from(navigator.getGamepads()).filter(p=>p?.connected&&p.mapping==='standard');}catch{reset();return;}
    const next=[{},{}];
    for(const id of assigned.keys())if(!devices.some(p=>p.index===id))assigned.delete(id);
    const order=solo?[0]:[first,1-first];
    for(const pad of devices){
      if(!assigned.has(pad.index)){
        const free=order.find(s=>![...assigned.values()].includes(s));
        if(free===undefined)continue;
        assigned.set(pad.index,free);
      }
      const seat=assigned.get(pad.index),held=next[seat];
      for(const [action,,,,,index] of layout)if(pad.buttons[index]?.pressed)held[action]=true;
      // A wider release threshold keeps a resting stick from chattering.
      const [x,y]=pad.axes;
      for(const [action,value] of [['left',-x],['right',x],['crouch',y],['jump',-y]]){
        if(value>(pads[seat][action]?.34:.58))held[action]=true;
      }
      if(pad.buttons[0]?.pressed)held.jump=true;
    }
    next.forEach((held,i)=>{
      if(!blocked[i])return;
      blocked[i]=Object.keys(held).length>0;
      next[i]={};
    });
    pads=next;
  }
  window.ArenaInput={keys,groups,sample,reset,held:i=>pads[i],newSeats(){assigned.clear();reset();},isOpen:()=>ui.open};
})();
