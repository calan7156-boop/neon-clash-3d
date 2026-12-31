(() => {
  'use strict';
  const maps=new Map(),TAU=Math.PI*2;
  function painting(id){
    if(maps.has(id))return maps.get(id);
    const canvas=document.createElement('canvas');canvas.width=2000;canvas.height=900;
    const g=canvas.getContext('2d');g.scale(2,2);
    let seed=id*1177;
    const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const box=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    const disc=(c,x,y,r)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();};
    function poly(c,...v){g.fillStyle=c;g.beginPath();g.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)g.lineTo(v[i],v[i+1]);g.closePath();g.fill();}
    function line(c,w,...v){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)g.lineTo(v[i],v[i+1]);g.stroke();}
    function fog(c,x,y,size,a=1){
      const f=g.createRadialGradient(x,y,0,x,y,size);
      f.addColorStop(0,c);f.addColorStop(1,c.slice(0,7)+'00');
      g.save();g.translate(x,y);g.scale(1,a);g.translate(-x,-y);box(f,x-size,y-size,2*size,2*size);g.restore();
    }
    function grad(y,h,...stops){
      const f=g.createLinearGradient(0,y,0,y+h);
      stops.forEach((c,i)=>f.addColorStop(i/(stops.length-1),c));return f;
    }
    const snow=id===3,forge=id===4;
    const sky=snow?['#060f2d','#57548c','#8da7ce','#caacd5']:forge?['#150e23','#7b222a','#f26523','#ffb634']:['#0a1138','#4b226c','#ce3581','#5eaff7'];
    box(grad(0,360,...sky),0,0,1000,450);
    for(let i=0;i<900;i++)disc(i%8?'#fff4':'#fffa',r()*1000,r()*285,r()*.85);
    if(snow){
      fog('#a4dfffbb',639,112,212);disc('#d8edff',639,112,53);
      for(let i=0;i<208;i++){const angle=r()*TAU,len=45*r();disc('#a9b2de21',639+Math.sin(angle)*len,112+Math.cos(angle)*len,r()*7);}
      for(let i=0;i<76;i++)fog('#b1d7ed2a',r()*1000,95+r()*154,50+r()*160,.055);
      for(let n=0;n<3;n++){
        let prev=130;
        for(let x=-80;x<1050;x+=54){
          const y=139+42*n+r()*81;
          poly(['#525d8b','#364575','#1b3057'][n],x,prev,x+55,y,x+55,402,x,402);
          if(y<prev)poly('#bdeeff70',x,prev,x+54,y,x+39,y+23,x+37,y+16);
          prev=y;
        }
      }
      for(const [x,y,s] of [[180,217,.76],[850,199,.91],[331,247,.5]]){
        g.save();g.translate(x,y);g.scale(s,s);
        box('#182042',-2,-168,4,210);
        for(let i=0;i<5;i++){
          const w=43+10*i,h=-96+i*37;
          box('#162045',-w*.54,h,w*1.08,50);
          for(let j=-3;j<=3;j++)box(j%2?'#ffd2a6':'#ff9064',j*w*.128-2,h+7,w*.083,11);
          poly('#101d3c',-w,h+4,0,h-27,w,h+4,w-5,h+10,-w+5,h+10);
          line('#d0e1fe',3,-w-6,h-2,-w,h+3,-w*.54,h-8,0,h-28,w*.55,h-8,w,h+3,w+6,h-2);
        }
        g.restore();
      }
      for(let i=0;i<108;i++){
        const x=r()*1000,y=198+r()*108,h=42+r()*96;
        for(let k=0;k<5;k++){
          const w=(k+1)*h*.048,yy=y+h*.138*k;
          poly('#0a1b34',x,yy,x-w,yy+h*.32,x+w,yy+h*.32);
          line('#97bbdd99',1.6,x-w,yy+h*.315,x-2,yy+3);
        }
      }
      for(const side of [0,1]){
        g.save();if(side){g.translate(1000,0);g.scale(-1,1);}
        function branch(x,y,ang,l,n){
          const a=x+l*Math.cos(ang),b=y+l*Math.sin(ang);
          line('#08182f',n*n*.53,x,y,a,b);
          if(n>3)line('#d1e8ff',1.5,x,y-n,a,b-n);
          if(n<=1){for(let j=0;j<8;j++)disc('#ffd3e3ba',a+r()*22-11,b+r()*14-7,r()*2.6);return;}
          branch(a,b,ang+.47*r(),l*.82,n-1);branch(a,b,ang-.73*r(),l*.67,n-1);
        }
        branch(-10,262,-1.03,101,7);branch(-23,26,.16,82,7);g.restore();
      }
    }else if(forge){
      for(let i=0;i<45;i++){
        const x=i*26,y=r()*146+89;box('#43182c',x,y,23,370-y);
        box('#d94721',x+2,y+2,3,229);box('#fa9e44',x+3,y+14,11,2);
        fog('#dc704644',x,y,100,.61);
      }
      for(const x of [39,235,510,776,970]){
        const w=x===510?115:65;
        box('#190f20',x-w*.5,-10,w,280);
        for(let y=15;y<266;y+=28){
          box('#37172a',x-w*.58,y,w*1.16,13);box('#763228',x-w*.58,y+11,w*1.16,2);
          box('#ff731d',x-w*.38,y+13,w*.76,1.5);
        }
        box(grad(195,134,'#9f230b','#ff9e11','#fff9a4'),x-w*.29,195,w*.58,163);
        for(let i=0;i<40;i++)box('#fffbaa55',x+(r()-.5)*w*.58,205+r()*60,1,50+r()*40);
        fog('#ff6416db',x,284,w*1.8);
      }
      for(let j=0;j<3;j++){
        const y=14+110*j;
        for(let i=0;i<19;i++){
          const x=i*56;
          line('#261528',7,x,y,x+28,y+39,x+56,y);
          line('#ec6a2a',1,x,y+4,x+28,y+43,x+56,y+4);
        }
        box('#190f1e',0,y,1000,8);box('#180e1b',0,y+35,1000,10);
        box('#ff9358',0,y+45,1000,1);
      }
      for(const x of [82,159,374,684,839,927]){
        const len=90+r()*114;
        for(let i=0;i<len;i+=11){
          g.strokeStyle='#160e19';g.lineWidth=4;g.beginPath();g.ellipse(x,i,i%2?2:5,9,0,0,TAU);g.stroke();
        }
        box('#171120',x-12,len,24,17);box('#ff7028',x-9,len+7,18,3);
      }
      box(grad(293,90,'#ff4e0900','#ffa720','#fff3a2'),0,293,1000,90);
      for(let i=0;i<840;i++)box('#ffcc60',r()*1000,r()*356,.67,r()*3.3);
    }else{
      fog('#c83bf599',429,151,251);
      for(let n=0;n<4;n++){
        for(let x=-26;x<1010;){
          const w=18+r()*54,y=16+r()*164+n*40;
          const tint=['#5c2b77','#351d65','#181c49','#121330'][n];
          const led=['#fb59c3','#4ffbff','#ffa46c','#966aff'][Math.floor(r()*4)];
          box(tint,x,y,w,403-y);box('#130f2d77',x+w*.69,y,w*.31,400-y);
          box(led,x+w-2,y,1.5,r()*155);box(led,x,y,w,.8);
          for(let j=y+6;j<325;j+=6)for(let k=x+3;k<x+w-4;k+=5)if(r()>.59)box(led+'91',k,j,2.5,1.7);
          if(r()>.5){box(tint,x+w/2,y-23,1,23);disc('#ff3569',x+w/2,y-23,1.3);}
          x+=w+1;
        }
      }
      for(const [x,y,c,word] of [[93,63,'#ff3fbc','夜市'],[294,153,'#24eeff','電光'],[753,82,'#ff68d8','霓虹'],[904,145,'#ff9144','対決']]){
        box('#090c27',x-4,y-5,56,125);box(c,x-2,y-3,52,121);box('#171533',x,y,48,115);
        g.save();g.shadowBlur=20;g.shadowColor=c;g.fillStyle=c;g.font='900 38px sans-serif';g.textAlign='center';
        [...word].forEach((k,i)=>g.fillText(k,x+24,y+48+45*i));g.restore();fog(c+'44',x+20,y+60,83);
      }
      for(let i=0;i<9;i++){g.beginPath();g.moveTo(0,9+i*6);g.quadraticCurveTo(340,245+i*6,1000,20+i*2);g.strokeStyle='#0b0c2370';g.lineWidth=i%3?1:4;g.stroke();}
    }
    const accent=snow?'#9bceff':forge?'#ff9236':'#4ff1ff';
    fog(accent+'80',500,329,579,.14);
    box(grad(346,104,'#101730','#273251','#0c1424'),0,346,1000,104);
    box(accent,0,347,1000,2);
    for(let i=-10;i<=10;i++)line('#0a102b',1,500+i*60,348,500+i*94,450);
    for(let i=0;i<2300;i++)box((i%2?accent:'#ffa98c')+'26',r()*1000,349+r()*101,r()*12,1);
    for(let j=0;j<25000;j++)box('#c6ddff0d',r()*1000,r()*450,.65,.7);
    maps.set(id,canvas);return canvas;
  }
  function draw(g,id,t){
    g.save();g.drawImage(painting(id),0,0,1000,450);
    for(let n=0;n<150;n++){
      const x=(n*293+Math.sin(t+n)*14+1000)%1000,y=(n*47+t*(id===5?360:24+n%28))%400;
      g.fillStyle=id===4?'#ffaf54aa':'#cceeff99';g.fillRect(x,id===4?390-y:y,id===3?2:1,id===5?13:2);
    }
    g.restore();
  }
  window.ArenaArt={painting,draw};
})();
