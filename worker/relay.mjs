const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const leaseMs = 90000;
const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const closed = () => json({connected:false,closed:true,items:[]});
const codePattern = /^R[A-HJ-NP-Z2-9]{5}$/;
function secret(seat) { return seat+crypto.randomUUID().replaceAll('-',''); }
async function digest(token) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function createRoom(db,now) {
  const token=secret('h'), hash=await digest(token);
  await db.prepare('DELETE FROM rooms WHERE host_seen < ? OR (guest IS NOT NULL AND guest_seen < ?)').bind(now-leaseMs,now-leaseMs).run();
  for(let i=0;i<4;i++) {
    const code='R'+Array.from(crypto.getRandomValues(new Uint8Array(5)),v=>alphabet[v%32]).join('');
    const result=await db.prepare('INSERT OR IGNORE INTO rooms(code,host,host_seen,guest_seen,created) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM rooms) < 2048')
      .bind(code,hash,now,now,now).run();
    if(result.meta.changes) return json({code,token},201);
  }
  return json({error:'房间已满，请稍后重试'},503);
}
async function joinRoom(db,code,now) {
  const token=secret('g'),hash=await digest(token);
  const result=await db.prepare('UPDATE rooms SET guest=?,guest_seen=? WHERE code=? AND guest IS NULL AND host_seen>=?')
    .bind(hash,now,code,now-leaseMs).run();
  if(!result.meta.changes) return json({error:'房间已满或已关闭'},409);
  return json({code,token});
}
async function relay(request,env,op) {
  if(request.method!=='POST') return json({error:'请使用 POST'},405);
  const origin=request.headers.get('Origin');
  if(origin && origin!==new URL(request.url).origin) return json({error:'访问来源无效'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'需要 JSON 请求'},415);
  if(+request.headers.get('content-length')>131072) return json({error:'数据过大'},413);
  const raw=await request.text();
  if(raw.length>131072) return json({error:'数据过大'},413);
  let data;
  try{data=JSON.parse(raw);}catch{return json({error:'无效请求'},400);}
  if(!data || typeof data!=='object')return json({error:'无效请求'},400);
  const db=env.DB,now=Date.now();
  if(op==='create')return createRoom(db,now);
  const {code,token}=data;
  if(typeof code!=='string'||!codePattern.test(code))return json({error:'房间码无效'},400);
  if(op==='join')return joinRoom(db,code,now);
  if(typeof token!=='string'||! /^[hg][0-9a-f]{32}$/.test(token))return json({error:'房间凭证无效'},403);
  const seat=token[0]==='h'?0:1, owner=seat?'guest':'host', hash=await digest(token);
  if(op==='leave'){
    await db.prepare('DELETE FROM rooms WHERE code=? AND '+owner+'=?').bind(code,hash).run();
    return json({closed:true});
  }
  if(op!=='sync')return json({error:'房间操作不存在'},404);
  const {ack,items}=data;
  if(!Number.isSafeInteger(ack)||ack<0||!Array.isArray(items)||items.length>32||
    items.some(p=>!p || !Number.isSafeInteger(p.seq)||p.seq<=0 || !p.msg || typeof p.msg!=='object' || JSON.stringify(p.msg).length>24576))
    return json({error:'数据帧无效'},400);
  const valid='SELECT 1 FROM rooms WHERE code=? AND '+owner+'=? AND host_seen>=? AND (guest IS NULL OR guest_seen>=?)';
  const args=[code,hash,now-leaseMs,now-leaseMs];
  const statements=[
    db.prepare('UPDATE rooms SET '+owner+'_seen=? WHERE code=? AND EXISTS('+valid+')').bind(now,code,...args),
    db.prepare('SELECT guest IS NOT NULL AS connected FROM rooms WHERE code=? AND EXISTS('+valid+')').bind(code,...args),
  ];
  if(ack)statements.push(db.prepare('DELETE FROM packets WHERE code=? AND seat=? AND seq<=? AND EXISTS('+valid+')').bind(code,1-seat,ack,...args));
  if(items.length){
    statements.push(db.prepare("INSERT OR IGNORE INTO packets(code,seat,seq,body) SELECT ?,?,json_extract(value,'$.seq'),json_extract(value,'$.msg') FROM json_each(?) WHERE EXISTS("+valid+') AND (SELECT COUNT(*) FROM packets WHERE code=? AND seat=?)<512')
      .bind(code,seat,JSON.stringify(items),...args,code,seat));
  }
  statements.push(db.prepare('SELECT seq,body FROM packets WHERE code=? AND seat=? AND seq>? AND EXISTS('+valid+') ORDER BY seq LIMIT 64')
    .bind(code,1-seat,ack,...args));
  if(items.length)statements.push(db.prepare('SELECT COUNT(*) AS backlog FROM packets WHERE code=? AND seat=? AND EXISTS('+valid+')').bind(code,seat,...args));
  const result=await db.batch(statements);
  const room=result[1].results[0];
  if(!room)return closed();
  if(items.length&&result.at(-1).results[0]?.backlog>=512){
    await db.prepare('DELETE FROM rooms WHERE code=? AND '+owner+'=?').bind(code,hash).run();
    return closed();
  }
  const received=result.at(items.length?-2:-1).results.map(row=>({seq:row.seq,msg:JSON.parse(row.body)}));
  return json({connected:!!room.connected,items:received});
}
export default {
  async fetch(request,env){
    const pathname=new URL(request.url).pathname;
    if(pathname.startsWith('/relay/')){
      try{return await relay(request,env,pathname.slice(7));}
      catch{return json({error:'中继暂时繁忙，请重试'},503);}
    }
    const key=pathname==='/'?'/index.html':pathname;
    if(!['HEAD','GET'].includes(request.method)||!Object.hasOwn(assets,key))return new Response('Not found',{status:404});
    if(key.endsWith('.jpg')){
      const bytes = request.method==='HEAD' ? null : Uint8Array.from(atob(assets[key]), c=>c.charCodeAt(0));
      return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400'}});
    }
    const type=key.endsWith('.html')?'text/html':key.endsWith('.js')?'application/javascript':key.endsWith('.css')?'text/css':'text/plain';
    return new Response(request.method==='HEAD'?null:assets[key],{headers:{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
