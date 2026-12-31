/* Real-time arena. Game state stays in the same units on every client. */
(() => {
  'use strict';
  const T=window.THREE;
  if(!T)return;
  const combat=window.ArenaCombat;
  const colors=[0xff4922,0x10eafa,0xc06aff,0xffc02d];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=T.MathUtils.clamp;
  const Y=new T.Vector3(0,1,0);
  const vector=(x,y,z)=>new T.Vector3(x,y,z);
  const ball=new T.SphereGeometry(1,24,16);
  const cylinder=new T.CylinderGeometry(1,1,1,12);
  const taper=new T.CylinderGeometry(.77,1,1,12);
  const cube=new T.BoxGeometry(1,1,1);
  const plane=new T.PlaneGeometry();
  const torus=new T.TorusGeometry(1,.027,6,48);
  const metal=(color,shine=25)=>new T.MeshPhongMaterial({color,specular:0x35384e,shininess:shine});
  const flat=color=>new T.MeshBasicMaterial({color});
  const graphite=metal(0x242737),black=metal(0x111320,14),steel=metal(0x393e52);
  const white=flat(0xfffbed);
  const group=parent=>{
    const obj=new T.Group();
    parent.add(obj);
    return obj;
  };
  function part(parent,geo,material,x=0,y=0,z=0,w=1,h=w,d=w){
    const mesh=new T.Mesh(geo,material);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);
    parent.add(mesh);
    return mesh;
  }
  function texture(width,height,draw) {
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    draw(canvas.getContext('2d'),width,height);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    return map;
  }
  const soft=texture(128,128,ctx=>{
    const g=ctx.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'white');g.addColorStop(.21,'#ffffff95');g.addColorStop(.6,'#ffffff24');g.addColorStop(1,'#ffffff00');
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  });
  function glow(parent,color,x,y,z,size,opacity) {
    const mat=new T.SpriteMaterial({map:soft,color,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false});
    const sprite=new T.Sprite(mat);
    sprite.position.set(x,y,z);sprite.scale.setScalar(size);parent.add(sprite);
    return sprite;
  }
  function rod(mesh,a,b,r) {
    const axis=new T.Vector3().subVectors(b,a);
    mesh.position.lerpVectors(a,b,.5);
    mesh.scale.set(r,Math.max(.01,axis.length()),r);
    mesh.quaternion.setFromUnitVectors(Y,axis.normalize());
  }
  function ribbon(parent,segments,material) {
    const geometry=new T.BufferGeometry();
    const coords=new T.BufferAttribute(new Float32Array((segments+1)*6),3);
    geometry.setAttribute('position',coords);
    const indices=[];
    for(let i=0;i<segments;i++){
      const j=2*i;
      indices.push(j,j+1,j+2,j+2,j+1,j+3);
    }
    geometry.setIndex(indices);
    const mesh=part(parent,geometry,material);
    mesh.frustumCulled=false;
    return {mesh,coords,segments};
  }
  // Closed cross-sections along the local Y axis. X faces the opponent.
  function profile(rows,n=10){
    const pts=[],idx=[];
    rows.forEach(([y,rx,rz,cx=0],j)=>{
      for(let k=0;k<n;k++){
        const a=(k+.5)*Math.PI*2/n;
        pts.push(cx+rx*Math.cos(a),y,rz*Math.sin(a));
        if(j){
          const u=(j-1)*n+k,v=(j-1)*n+(k+1)%n;
          idx.push(u,u+n,v,v,u+n,v+n);
        }
      }
    });
    for(let k=1;k<n-1;k++){
      const end=(rows.length-1)*n;
      idx.push(0,k,k+1,end,end+k+1,end+k);
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));geom.setIndex(idx);
    geom.computeVertexNormals();
    return geom;
  }
  const helmet=profile([[-15,7,7,4],[-11,12,12,2],[-5,15.7,15.4,1],[3,16,16],[9,14.7,15,-1],[14,10,10,-2],[16,5,4,-2]],16);
  const suit=profile([[-.51,.78,.84],[-.27,.72,.79],[-.13,.84,.94],[.24,1,1.2],[.41,.93,1.12],[.55,.62,.65]]);
  const cuirass=profile([[-15,7,9,3],[-10,11,14,2],[1,13,17,1],[6,11,16],[9,7,9]]);
  const pauldron=profile([[-7,8,8],[-4,10,10],[4,9.1,9.5],[8,6.4,6.4],[9,4,4]]);
  const muscle=profile([[-.5,.64,.72],[-.32,.95,.98],[0,1.03,1.04],[.34,.8,.88],[.5,.67,.68]]);
  const bracer=profile([[-.5,.97,1],[-.35,1.08,1.08],[.12,1,1],[.5,.74,.73]]);
  const boot=profile([[-5,12,6.9,3],[-2,12.2,7,3],[1.5,11,7,2],[5,7,6,0],[8,5,5,-1]]);
  const gauntlet=profile([[-6,4.8,5],[-2,7.6,6.7],[3,7.2,6.6],[6,4.6,5.3]]);
  const clothMat=()=>new T.MeshPhongMaterial({color:colors[0],specular:0x08080b,shininess:6,side:T.DoubleSide});
  const edgeMetal=metal(0x49516a,28);
  function insignia(parent,mat,points,z){
    const shape=new T.Shape();
    points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));
    shape.closePath();
    const geo=new T.ExtrudeGeometry(shape,{depth:1.1,bevelSegments:1,bevelThickness:.24,bevelSize:.29});
    return part(parent,geo,mat,0,0,z);
  }
  function limb(parent,leg,trim) {
    const upper=part(parent,muscle,black);
    const lower=part(parent,muscle,black);
    const cap=part(parent,gauntlet,graphite);
    const band=part(parent,cylinder,trim);
    const wrap=part(parent,bracer,leg?graphite:edgeMetal);
    const cuff=part(parent,cylinder,steel);
    const end=part(parent,leg?boot:gauntlet,black);
    const sole=part(parent,cube,trim);
    return (a,b,c)=>{
      const r=leg?8.2:6.9;
      rod(upper,a,b,r);rod(lower,b,c,r*.93);
      cap.position.copy(b);cap.scale.setScalar(leg?1.01:.84);
      const point=t=>b.clone().lerp(c,t);
      rod(wrap,point(.1),point(.76),r*1.12);
      rod(cuff,point(.12),point(.21),r*1.19);
      rod(band,point(.60),point(.68),r*1.02);
      end.position.copy(c);
      end.rotation.z=leg?0:Math.atan2(c.y-b.y,c.x-b.x);
      sole.position.copy(end.position);sole.position.y-=leg?4:1;
      sole.scale.set(leg?21:10,1.55,leg?11:13);if(leg)sole.position.x+=3;
    };
  }
  function equipment(parent,trim) {
    const root=group(parent);
    part(root,cylinder,black,0,0,0,2.7,32,2.7).rotation.z=Math.PI/2;
    const hilt=part(root,cube,steel,8,0,0,4,14,6);
    const edge=part(root,cube,trim);
    const strip=part(root,cube,white);
    const tip=part(root,new T.ConeGeometry(3.6,11,5),trim);
    tip.rotation.z=-Math.PI/2;
    const tail=part(root,cylinder,steel,-34,0,0,3,61,3);
    tail.rotation.z=Math.PI/2;
    const jewel=part(root,ball,trim,-65,0,0,4);
    return (visible,hand,angle,weapon)=>{
      root.visible=visible;
      if(!visible)return;
      const staff=weapon==='staff';
      const length=staff?92:weapon==='twin'?43:76;
      root.position.copy(hand);
      root.rotation.z=-angle;
      hilt.visible=!staff;tip.visible=!staff;tail.visible=staff;jewel.visible=staff;
      edge.position.set((length+8)/2,staff?0:3,0);edge.scale.set(length-8,staff?5:6,3);
      strip.position.copy(edge.position);strip.position.z=1.7;strip.scale.set(length-9,1.8,1);
      tip.position.set(length+3,4,0);
    };
  }
  function makeFighter(parent) {
    const root=group(parent);
    const trim=flat(colors[0]),cloth=clothMat();
    const armor=part(root,suit,black);
    const chest=group(root);
    part(chest,cuirass,graphite);
    const crest=group(chest);
    insignia(crest,steel,[[-9,2],[-5,-6],[4,-10],[10,4],[1,0]],14);
    insignia(crest,trim,[[-8,3],[-3,-.5],[1,-6],[9,4],[1,-1]],15.4);
    const belt=part(root,bracer,graphite);
    const clasp=part(root,cube,trim);
    const shoulders=[-1,1].map(side=>{
      const pad=group(root);
      part(pad,pauldron,steel);
      part(pad,pauldron,graphite,0,1.7,0,1.02,.83,1.02);
      part(pad,cylinder,trim,0,-3.5,0,9.9,1.54,10.12);
      return pad;
    });
    const head=group(root);
    part(head,helmet,black);
    part(head,helmet,graphite,1,-5,0,1.015,.72,1.02);
    part(head,helmet,black,1.1,1,0,1,.48,1.055);
    const ears=group(head);
    for(const side of [-1,1]){
      part(ears,cylinder,edgeMetal,-6,0,side*14.2,5.6,2.5,5.6).rotation.x=1.57;
      part(ears,cylinder,black,-6,0,side*15.6,4.1,2,4.1).rotation.x=1.57;
      part(ears,cube,trim,-6,0,side*16.8,5.2,1.4,.8).rotation.z=-.48;
    }
    const ember=group(head);
    insignia(ember,graphite,[[-8,3],[-24,18],[-12,14],[-18,23],[-1,15],[9,9]],8);
    insignia(ember,trim,[[-15,11],[-22,16],[-8,11],[-1,6]],9.6);
    const eyes=[];
    for(const side of [-1,1]){
      const eye=group(head);
      eye.position.set(15.7,-.8,side*6.4);
      eye.rotation.y=-side*.4;
      eye.rotation.x=-side*.34;
      part(eye,ball,trim,0,0,0,1.8,1.65,6.4);
      part(eye,ball,white,1,0,0,1.1,.72,5);
      eyes.push(glow(eye,colors[0],2,0,0,14,.8));
    }
    const visor=part(head,cylinder,cloth,0,6,0,16.6,3.3,16.6);
    visor.rotation.z=.13;
    const wing=group(head);
    for(const side of [-1,1]){
      part(wing,ball,trim,-4,0,16*side,6,6,2.6);
      part(wing,ball,black,-4,0,18*side,4,4,2);
      for(let n=0;n<2;n++){
        const fin=part(wing,new T.ConeGeometry(3.6,21,4),n?trim:steel,-13,7+n*5,14*side);
        fin.rotation.z=1.08-n*.28;
      }
    }
    const hood=group(head);
    part(hood,helmet,graphite,-5,3,0,1.12,1.2,1.17);
    insignia(hood,cloth,[[-16,4],[-7,18],[8,14],[10,9],[-3,12],[-12,2]],14);
    const halo=group(root);
    const gliders=[-1,1].map(side=>{
      const ring=group(halo);ring.position.set(-30,79,side*15);ring.rotation.y=side*.58;
      part(ring,torus,trim,0,0,0,14,26,14);
      for(let j=0;j<3;j++){
        const a=j*2.094;
        part(ring,cube,white,Math.cos(a)*14,Math.sin(a)*26,0,2,6,2).rotation.z=a;
      }
      return ring;
    });
    const fists=[-1,1].map(side=>{
      const fist=group(root);
      part(fist,cylinder,steel,0,0,0,12,18,13).rotation.z=1.57;
      for(let n=-1;n<=1;n++)part(fist,cube,n===0?trim:graphite,9,n*6,0,10,5.4,20);
      part(fist,cylinder,trim,-6,0,0,13,2,13).rotation.z=1.57;
      return fist;
    });
    const mantle=group(chest);
    for(let n=0;n<4;n++){
      const plate=part(mantle,cube,graphite,-10-n*2,6-n*5,10,25-n*1.4,7,6);
      plate.rotation.z=.21;
      part(mantle,cube,trim,-11-n*2,3-n*5,13.4,19,1,1).rotation.z=.21;
    }
    const shivs=group(root);
    for(const side of [-1,1]){
      const shiv=part(shivs,new T.ConeGeometry(3.7,34,4),steel,0,0,0);
      shiv.rotation.z=1.1+side*.34;shiv.position.set(-20,66+side*9,side*7);
      part(shiv,cube,trim,0,0,2,1,20,1);
    }
    const cape=part(root,bracer,cloth,0,0,0,6,42,10);
    const collar=part(root,ball,cloth,0,0,0,15,7,15);
    const legA=limb(root,true,trim),legB=limb(root,true,trim);
    const armA=limb(root,false,trim),armB=limb(root,false,trim);
    const main=equipment(root,trim),off=equipment(root,trim);
    const silk=cloth.clone();silk.side=T.DoubleSide;
    const tails=[ribbon(root,14,silk),ribbon(root,14,silk)];
    const aura=glow(root,colors[0],0,65,-13,160,.3);
    const shield=part(root,new T.SphereGeometry(1,20,15,-.58,1.16),new T.MeshBasicMaterial({
      side:T.DoubleSide,transparent:true,opacity:.27,depthWrite:false,blending:T.AdditiveBlending
    }),-5,65,0,53,57,39);
    shield.rotation.y=Math.PI-.58;
    const guardRing=part(root,torus,trim,42,65,0,17,44,15);
    guardRing.rotation.y=.75;
    const shade=part(parent,plane,new T.MeshBasicMaterial({map:soft,color:0x01020a,transparent:true,opacity:.95,depthWrite:false}));
    shade.rotation.x=-Math.PI/2;
    const spot=part(parent,plane,new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    spot.rotation.x=-Math.PI/2;
    const pulse=part(parent,torus,new T.MeshBasicMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    }));
    pulse.rotation.x=-Math.PI/2;
    const trail=ribbon(parent,9,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.65,blending:T.AdditiveBlending,depthWrite:false}));
    const light=new T.PointLight(colors[0],0,210,2);
    // A narrow stage-coloured rim separates overlapping limbs without a full-screen pass.
    const stageTint={value:new T.Color(0xff7848)};
    const stageImage={value:soft};
    const coated=new Map();
    function coat(source) {
      if(coated.has(source))return coated.get(source);
      const mat=source.clone();
      mat.onBeforeCompile=program=>{
        program.uniforms.stageTint=stageTint;
        program.uniforms.stageImage=stageImage;
        program.fragmentShader='uniform sampler2D stageImage; uniform vec3 stageTint;\n'+program.fragmentShader.replace(
          '#include <opaque_fragment>',
          [
            'float facingDot = clamp(dot(normal, normalize(vViewPosition)),0.0,1.0);',
            'float rimStrength = 1.0-smoothstep(0.08,0.53,facingDot);',
            'float intensity = clamp(normal.y*.65-normal.x*.32+.34,.06,1.0);',
            'vec3 reflectedRay = reflect(-normalize(vViewPosition),normal);',
            'vec3 reflectedSky = texture2D(stageImage,vec2(.5)+reflectedRay.xy*vec2(.46,.43)).rgb;',
            'outgoingLight += reflectedSky*(.042+.15*rimStrength)*intensity;',
            'outgoingLight += (.025 + .38 * rimStrength) * intensity * stageTint;',
            'outgoingLight += vec3(.025,.051,.10) * smoothstep(.32,.43,normal.x+.42*normal.y);',
            '#include <opaque_fragment>'
          ].join('\n'));
      };
      coated.set(source,mat);
      return mat;
    }
    parent.add(light);
    root.traverse(obj=>{
      if(obj.isMesh && !obj.material.transparent && !obj.material.isMeshBasicMaterial){
        obj.castShadow=true;
        if(obj.material!==cloth && obj.material!==silk)obj.material=coat(obj.material);
      }
    });
    let lastMove=-1, lastTime=0, char=-1;
    const history=[];
    const labelAnchor=vector(0,0,0);
    function pose(p,seat,time,state,preview=false,skyMap=null) {
      stageImage.value=skyMap||soft;
      const id=p.charId;
      const fx=state.effects.find(e=>e.player===seat && e.seed===p.combo%13);
      const bones=combat.skeleton(p,seat,time,preview,state.phase,state.winner,fx);
      if(char!==id){
        char=id;
        for(const material of [trim,cloth,silk,pulse.material,shield.material,trail.mesh.material,spot.material,aura.material,...eyes.map(e=>e.material)])material.color.setHex(colors[id]);
        cloth.emissive.copy(cloth.color).multiplyScalar(.19);
        silk.emissive.copy(cloth.emissive);
        light.color.setHex(colors[id]);
        ember.visible=id===0;visor.visible=id===1;wing.visible=id===2;hood.visible=cape.visible=id===3;
        ears.visible=id!==2;
        halo.visible=id===1;mantle.visible=id===0;shivs.visible=id===2;
        fists.forEach(m=>m.visible=id===3);
        chest.scale.setScalar([1,.94,.91,1.17][id]);
        crest.rotation.z=[-.24,.12,-.43,0][id];
      }
      stageTint.value.setHex(preview?colors[id]:palettes[state.arena].light);
      const height=374-p.y;
      if(id===1)gliders.forEach((ring,j)=>{
        ring.rotation.z=Math.sin(time*1.8+j)*.23;ring.position.y=77+Math.sin(time*3+j)*4;
        ring.position.x=-32+Math.sin(time*2+j)*6;
      });
      const z=preview?0:seat? -6:6;
      const tell=p.kind==='charge' && p.attackTime<.5;
      const burst=p.flash>0 || p.special || tell;
      light.position.set(p.x+p.facing*34,height+76,42);
      light.intensity=preview?0:p.flash>0?13200:p.special?(p.ex?16400:7300):tell?6500:0;
      root.position.set(p.x,height+4,z);
      root.scale.set(p.facing*bones.weight,bones.weight,bones.weight*[1,.96,.89,1.14][id]);
      const point=(a,z)=>vector(a[0],-a[1],z);
      const swing=bones.active && !p.special ? combat.normal(p):null;
      const coil=swing ? Math.sin(Math.PI*clamp(p.attackTime/swing.windup,0,1)) : 0;
      const follow=swing ? Math.sin(Math.PI*clamp((p.attackTime-swing.windup)/(swing.active+swing.recovery),0,1)):0;
      const torque=p.cut?Math.sin(p.cut*18)*.52:(p.kind==='light'?.32:1)*(follow*.45-coil*.48);
      const twist=clamp(bones.lean*.025+torque,-.76,.92);
      const hip=point(bones.hip,0),top=point(bones.shoulder,0);
      const left=point(bones.shoulder,-9),right=point(bones.shoulder,9);
      right.x+=twist*9;left.x-=twist*9;
      rod(armor,hip,top,id===3?13:11.6);
      chest.position.lerpVectors(top,hip,.24);
      chest.rotation.set(-.04,twist*.63+.23,Math.atan2(hip.x-top.x,top.y-hip.y));
      belt.position.copy(hip);belt.scale.set(11.4,8.4,12);
      belt.rotation.y=torque*.58;
      if(cape.visible){
        cape.position.copy(top);cape.position.x-=18;cape.position.y-=16;
        cape.rotation.z=-.37-.08*Math.sin(time*4)-Math.abs(p.motion)*.38;
        cape.scale.y=p.down?17:43;
      }
      clasp.position.copy(hip);clasp.position.z=11;clasp.scale.set(7,4,2);
      shoulders[0].position.copy(left);shoulders[1].position.copy(right);
      shoulders.forEach((pad,i)=>{
        pad.scale.setScalar(id===3?1.24:id===2 ? .8:i===1&&id===0?1.08:.93);
        pad.rotation.z=i?-.3+twist:.4-twist;
      });
      const hand=point(bones.frontPalm,13),back=point(bones.backPalm,bones.staff?6:-12);
      if(id===3)fists.forEach((f,j)=>{
        f.position.copy(j?hand:back);f.rotation.z=j?-bones.theta*.41:-bones.backTheta*.41;
      });
      legA(point(bones.hip,5),point(bones.frontKnee,10),point(bones.frontFoot,13));
      legB(point(bones.hip,-5),point(bones.backKnee,-10),point(bones.backFoot,-13));
      armA(right,point(bones.foreElbow,17),hand);
      armB(left,point(bones.backElbow,-15),back);
      main(!p.throwPose&&!p.grabbed&&p.kind!=='grab',hand,bones.theta,p.weapon);
      off(bones.twin&&!p.throwPose&&!p.grabbed,back,bones.backTheta,p.weapon);
      collar.position.copy(point(bones.neck,0));
      head.position.copy(point(bones.head,0));head.position.y+=2;
      head.rotation.set(0,preview?-.88:-.50,bones.losing?-.55:-bones.lean*.009);
      if(p.down)head.rotation.z+=.94*clamp(p.down/.19,0,1);
      for(let n=0;n<tails.length;n++){
        const tail=tails[n];
        const length=(id===2?(n?61:79):id===0?(n?50:67):(n?34:47))+(bones.dashing?29:0);
        for(let j=0;j<=tail.segments;j++){
          const u=j/tail.segments;
          const flutter=Math.sin(u*7-time*6+n*1.6);
          const x=collar.position.x-u*length;
          const y=collar.position.y+u*((bones.dashing?4:14)-n*16+flutter*8);
          const z=u*10*Math.cos(u*5-time*3+n)+n*5;
          const half=(id===3?10:id===0?13:6)*(1-u*.78)*(id===0&&u>.69&&j%2?.61:1);
          tail.coords.setXYZ(j*2,x,y+half,z+2);
          tail.coords.setXYZ(j*2+1,x+u*5,y-half,z-2);
        }
        tail.coords.needsUpdate=true;
        tail.mesh.geometry.computeVertexNormals();
      }
      const guarding=bones.brace>.1 || (p.special && p.reverse && id===3 && !p.riposte);
      shield.visible=guardRing.visible=guarding;
      shield.position.y=guardRing.position.y=65-p.duck*28;
      shield.scale.y=57-18*p.duck;guardRing.scale.y=44-13*p.duck;
      shield.position.x=-5-bones.guardHit*7;guardRing.position.x=42-bones.guardHit*7;
      shield.material.opacity=p.flash>.01 ? .62 : .22;
      aura.material.opacity=p.superArt?.98:p.flash>0 ? .79 : burst ? .47 : p.energy===120 ? .32 : .06;
      spot.position.set(p.x,.38,z);spot.scale.set(145,86,1);
      spot.material.opacity=(burst ? .49 : .14)*clamp(1-height/180,.2,1);
      shade.position.set(p.x,.55,z);shade.scale.set(149-height*.36,60,1);
      labelAnchor.set(p.x,height+(p.down?75:164-26*p.duck),z);
      const landing=clamp((p.landing||0)/.17,0,1);
      const art=p.special||tell ? combat.currentMove(p) : null;
      const charging=art && p.attackTime<art.windup;
      const shock=art && id===3 && (!p.reverse || p.riposte) && p.attackTime>=art.windup;
      pulse.visible=!preview && !!(landing || charging || shock);
      if(pulse.visible) {
        const k=shock ? clamp((p.attackTime-art.windup)/.29,0,1) :
          charging ? clamp(p.attackTime/art.windup,0,1) : 1-landing;
        const size=shock ? 24+131*k : charging ? 84-52*k : 26+56*k;
        pulse.position.set(p.x+(shock?p.facing*48:0),1.2,z);
        pulse.scale.set(size,size*.72,22);
        pulse.material.opacity=charging ? .4+.55*k : (1-k)*.86;
      }
      if(p.combo!==lastMove || time-lastTime>.1 || !bones.active || (swing && (p.attackTime<swing.windup*.55 || p.attackTime>swing.windup+swing.active+.09)))history.length=0;
      lastTime=time;lastMove=p.combo;
      if(bones.active && !state.freeze){
        const rear=bones.twin && !p.special && p.combo%2===0;
        const angle=rear?bones.backTheta:bones.theta;
        const grip=rear?back:hand;
        const length=bones.staff?92:bones.twin?43:76;
        const reach=p.special?Math.max(length,74):length;
        const end=grip.clone().add(vector(Math.cos(angle)*reach,-Math.sin(angle)*reach,0));
        const base=grip.clone().lerp(end,.35);
        history.unshift([root.localToWorld(base),root.localToWorld(end)]);
        if(history.length>7)history.pop();
      }
      trail.mesh.visible=history.length>1 && !preview;
      if(trail.mesh.visible){
        for(let j=0;j<=trail.segments;j++){
          const [a,b]=history[Math.min(j,history.length-1)];
          trail.coords.setXYZ(j*2,a.x,a.y,a.z);
          trail.coords.setXYZ(j*2+1,b.x,b.y,b.z);
        }
        trail.coords.needsUpdate=true;
      }
    }
    return {root,pose,labelAnchor,hide(value){
      root.visible=shade.visible=spot.visible=!value;
      light.visible=!value;
      if(value)pulse.visible=trail.mesh.visible=false;
    }};
  }
  const palettes=[
    {haze:0xbd594a,sky:0xffd2ba,light:0xff7729,line:'#f5af66',base:'#302432',seam:'#150f19'},
    {haze:0x105377,sky:0x83d5ff,light:0x08ffff,line:'#5be7ff',base:'#142239',seam:'#060d1e'},
    {haze:0x544999,sky:0xb7b3ff,light:0xbb86ff,line:'#dbb0ff',base:'#35344e',seam:'#131228'},
    {haze:0x49639a,sky:0xa0d3ff,light:0xa3e2ff,line:'#acdfff',base:'#223251',seam:'#121932'},
    {haze:0x842819,sky:0xffad6c,light:0xff720b,line:'#ff8b2c',base:'#271d23',seam:'#0f0a14'},
    {haze:0x681d83,sky:0xb395ff,light:0x41d8ff,line:'#43cfff',base:'#201634',seam:'#090d21'}
  ];
  function deckTexture(id) {
    const theme=palettes[id];
    return texture(2048,768,(ctx,w,h)=>{
      let seed=1817;
      const random=()=> (seed=seed*16807%2147483647)/2147483647;
      ctx.fillStyle=theme.base;ctx.fillRect(0,0,w,h);
      for(let y=0;y<h;y+=96)for(let x=-128;x<w;x+=192){
        ctx.fillStyle='rgba(200,210,255,'+random()*.105+')';
        ctx.fillRect(x,y,192,96);
        ctx.strokeStyle=theme.seam;ctx.lineWidth=3;ctx.strokeRect(x,y,192,96);
        ctx.fillStyle='#e4edff4a';ctx.fillRect(x,y+2,191,1.4);
        for(const dx of [7,185])for(const dy of [7,89]){
          ctx.fillStyle=theme.seam;ctx.fillRect(x+dx,y+dy,3,3);
        }
      }
      for(let i=0;i<3100;i++) {
        ctx.fillStyle=random()>.5?'#fff3cb0d':'#00041b22';
        ctx.fillRect(random()*w,random()*h,random()*30,random()*3);
      }
      ctx.save();ctx.translate(w/2,h/2);
      ctx.strokeStyle=theme.line;
      ctx.globalAlpha=.64;
      for(const r of [161,170,200]){
        ctx.lineWidth=r===170?5:2;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
      }
      ctx.fillStyle=theme.line;
      for(let n=0;n<48;n++){
        ctx.rotate(Math.PI/24);
        ctx.fillRect(178,-2,n%6?9:20,4);
      }
      for(const direction of [-1,1]){
        ctx.save();ctx.scale(direction,1);
        for(let j=0;j<4;j++){
          ctx.beginPath();ctx.moveTo(238+j*29,-26);ctx.lineTo(216+j*29,0);
          ctx.lineTo(238+j*29,26);ctx.stroke();
        }
        ctx.fillRect(330,-2,590,4);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalCompositeOperation='lighter';
      for(let j=0;j<23;j++){
        const x=random()*w;
        const tint=(id===1||id===5) && j%2?'#fe2679':theme.line;
        const grad=ctx.createLinearGradient(0,0,0,h*.85);
        grad.addColorStop(0,tint+'76');grad.addColorStop(1,tint+'00');
        ctx.fillStyle=grad;
        for(let i=0;i<220;i++)ctx.fillRect(x+(random()-.5)*65,random()*h*.85,random()*42,1+random()*2);
      }
    });
  }

  function arena(parent,id){
    const root=group(parent),theme=palettes[id];
    const glowMat=flat(theme.light),rail=metal(0x211f32),gold=metal(0xb47132);
    const floorMap=deckTexture(id);
    floorMap.anisotropy=4;
    const floor=part(root,plane,new T.MeshPhongMaterial({map:floorMap,specular:id===1||id===5?0x777694:0x423b48,shininess:id===1||id===5?52:21}),500,0,0,1800,675,1);
    floor.receiveShadow=true;floor.rotation.x=-Math.PI/2;
    const batches=new Map();
    function box(mat,x,y,z,w,h,d,rotation=0) {
      if(!batches.has(mat))batches.set(mat,[]);
      const transform=new T.Object3D();
      transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.z=rotation;
      transform.updateMatrix();batches.get(mat).push(transform.matrix);
    }
    for(const z of [-195,185]){
      box(rail,500,1,z,1800,3,18);
      box(glowMat,500,3,z,1800,1,2);
      for(let i=-2;i<=12;i++)box(steel,i*100,3,z,20,3,12);
    }
    const hanging=[];
    const red=flat(0xff471c),pink=flat(0xff3293);
    const machines=[],steam=[];
    if(id===3){
      const vermilion=metal(0xb32a21),ice=flat(0xc5e9ff);
      for(const x of [356,644]){
        box(vermilion,x,130,-370,21,260,23);box(rail,x,24,-370,25,48,28);
        for(const y of [58,188,227])box(gold,x,y,-370,23,5,25);
      }
      for(const y of [194,238])box(vermilion,500,y,-370,410,13,24);
      for(let j=-12;j<=12;j++){
        const y=253+19*(j/12)**4;
        box(rail,500+j*19,y,-370,21,13,38,.30*(j/12)**3);
        box(ice,500+j*19,y+8,-370,21,4,38,.30*(j/12)**3);
      }
      for(const x of [64,207,399,601,793,936]){
        const h=x===399||x===601?190:146;
        const obj=group(root);obj.position.set(x,h,-339);
        part(obj,cylinder,black,0,-22,0,1,44,1);
        part(obj,ball,flat(0xff7a36),0,-61,0,13,20,13);
        for(const y of [-80,-42])part(obj,cylinder,gold,0,y,0,8,4,8);
        glow(obj,0xff8130,0,-60,8,100,.85);hanging.push(obj);
      }
      for(let j=0;j<48;j++){
        const x=(j%2?980:20)+Math.sin(j*18)*132,y=80+Math.cos(j*33)*51;
        box(rail,x,y,-290-j*2,4,310,5,.22*Math.sin(j));
      }
    }
    if(id===4){
      for(const x of [76,313,682,922]){
        const rotor=group(root);rotor.position.set(x,144,-340);machines.push(rotor);
        part(rotor,torus,glowMat,0,0,0,61,61,60);
        part(rotor,cylinder,steel,0,0,0,20,17,20).rotation.x=1.57;
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5;
          part(rotor,cube,rail,Math.cos(a)*38,Math.sin(a)*38,0,48,13,12).rotation.z=a+.36;
        }
        for(let i=-4;i<=4;i++)box(steel,x+i*15,144,-313,2,132,4);
        box(rail,x,72,-290,162,13,13);
        for(let i=-6;i<=6;i++)box(gold,x+i*12,72,-281,6,12,2,-.48);
        glow(root,0xff560d,x,51,-248,231,.71);
        for(let n=0;n<5;n++)steam.push(glow(root,0xe1b2a0,x+57,36,-198,64,.2));
      }
    }
    if(id===5){
      for(const x of [127,515,888]){
        const car=group(root);machines.push(car);
        car.position.set(x,176+x%73,-386);
        part(car,cube,black,0,0,0,81,13,20);part(car,cube,steel,-7,9,0,41,8,17);
        part(car,cube,glowMat,0,-4,11,68,1.7,2);glow(car,0xff2066,-42,0,0,27,.96);
        part(car,cube,pink,-57,-3,1,37,2,2);
      }
      for(const x of [158,817]){
        box(rail,x,110,-302,95,164,9);box(pink,x,113,-295,80,146,3);
        box(rail,x,113,-292,76,142,3);
        for(let n=0;n<5;n++){
          box(glowMat,x-12,67+n*22,-289,30,6,3,.64);
          box(glowMat,x+12,67+n*22,-289,30,6,3,-.64);
        }
        glow(root,0xd00df8,x,130,-282,175,.51);
      }
    }

    if(id!==2) {
      for(const y of [12,43,49])box(rail,500,y,-194,1700,y===43?6:3,5);
      for(let x=-300;x<=1300;x+=80){
        box(rail,x,25,-194,7,50,8);
        box(id?glowMat:gold,x,51,-194,9,3,9);
      }
    }
    if(id<3)for(let side=0;side<2;side++){
      const sign=side?1:-1;
      for(let n=0;n<3;n++){
        const x=500+sign*(245+n*241),z=-252-38*n;
        if(id===0) {
          box(rail,x,98,z,13,196,14);
          box(gold,x,172,z,15,6,16);
          box(rail,x-sign*22,197,z,94,9,18);
          box(rail,x-sign*14,178,z,43,6,10,sign*.71);
          const lantern=group(root);
          lantern.position.set(x-sign*48,195,z);
          part(lantern,cylinder,black,0,-12,0,1,24,1);
          part(lantern,ball,red,0,-44,0,16,23,16);
          for(const y of [-24,-64])part(lantern,cylinder,gold,0,y,0,10,5,10);
          part(lantern,cylinder,red,0,-78,0,1.9,23,1.9);
          glow(lantern,0xff4919,0,-44,15,106,.79);
          hanging.push(lantern);
        } else if(id===1) {
          const mat=side===n%2?glowMat:pink;
          box(rail,x,104,z,9,208,12);
          box(rail,x,161,z,35,115,14);
          for(const offset of [-15,15])box(mat,x+offset,161,z+8,2,107,2);
          for(let j=0;j<7;j++)box(mat,x,121+j*13,z+9,18,4,2,j%2 ? .4 : -.4);
          glow(root,mat.color,x,166,z+10,125,.44);
        } else {
          box(rail,x,61,z,19,122,18);
          box(steel,x+sign*25,142,z,15,83,20,-sign*.71);
          box(glowMat,x+sign*25,142,z+11,4,77,2,-sign*.71);
          for(let j=0;j<4;j++)box(glowMat,x,32+j*13,z+10,15,4,3);
          glow(root,theme.light,x,63,z+12,91,.52);
        }
      }
    }
    if(id===2)for(let x=-200;x<1300;x+=67){
      box(rail,x,6,-182,54,14,30);
      box(glowMat,x,14,-175,36,2,3);
    }
    for(const [material,matrices] of batches){
      const mesh=new T.InstancedMesh(cube,material,matrices.length);
      matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      root.add(mesh);
    }
    const storm=id===1||id===5;
    const count=storm?360:id===3?450:id===4?250:120;
    const geo=new T.BufferGeometry();
    const pos=new T.BufferAttribute(new Float32Array(count*(storm?6:3)),3);
    geo.setAttribute('position',pos);
    const dust=storm ? new T.LineSegments(geo,new T.LineBasicMaterial({color:0xa2ddff,transparent:true,opacity:.34,depthWrite:false}))
      : new T.Points(geo,new T.PointsMaterial({size:id===0||id===3?3.4:2,color:id===3?0xffffff:theme.light,transparent:true,opacity:.86,depthWrite:false,blending:T.AdditiveBlending}));
    dust.frustumCulled=false;root.add(dust);
    const backdrop=['./sunset.jpg','./rain.jpg','./orbit.jpg'][id];
    const background=id>=3?new T.CanvasTexture(window.ArenaArt.painting(id)):location.protocol==='file:' ? null : new T.TextureLoader().load(backdrop);
    if(background)background.colorSpace=T.SRGBColorSpace;
    function update(t,aspect,pan) {
      steam.forEach((cloud,i)=>{
        const k=(t*.33+i*.21)%1;
        cloud.position.y=28+157*k;
        cloud.scale.set(29+k*63,52+67*k,1);
        cloud.material.opacity=.31*Math.sin(Math.PI*k);
      });
      machines.forEach((obj,i)=>{
        if(id===4)obj.rotation.z=(i%2?-1:1)*t*.8;
        else obj.position.x=(t*(127+i*21)+i*455)%1450-210;
      });
      const source=2.22;
      const height=Math.min(.82,source/aspect);
      const width=Math.min(1,height*aspect/source);
      background?.repeat.set(width,height);
      background?.offset.set((1-width)*clamp(.5+pan*.6,0,1),.18+(.82-height)*.38);
      hanging.forEach((lantern,i)=>lantern.rotation.z=.11*Math.sin(1.7*t+i));
      for(let i=0;i<count;i++){
        const x=(i*313+Math.sin(t+i)*17)%1430-196;
        const z=i*139%510-389;
        const y=id===3?390-(t*(27+i%27)+i*87)%390:storm ? 445-((t*(393+i%7*18)+i*91)%445) : (t*(13+i%21)+i*53)%390;
        if(storm){
          pos.setXYZ(2*i,x+y*.23,y,z);
          pos.setXYZ(2*i+1,x+y*.23+3,y+14,z);
        }else pos.setXYZ(i,x,y,z);
      }
      pos.needsUpdate=true;
    }
    return {root,background,backdrop,update};
  }
  function create(canvas) {
    const surface=document.createElement('canvas');
    surface.setAttribute('aria-hidden','true');
    surface.className='arena-depth';
    const mobile=matchMedia('(pointer:coarse)').matches;
    const renderer=new T.WebGLRenderer({canvas:surface,alpha:true,antialias:!mobile,powerPreference:'high-performance'});
    renderer.setClearColor(0,0);
    renderer.shadowMap.enabled=!mobile;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    const scene=new T.Scene();
    const camera=new T.PerspectiveCamera(33,1,2,5200);
    const hemi=new T.HemisphereLight(0xfff3e4,0x60709a,1.32);
    scene.add(hemi);
    const key=new T.DirectionalLight(0xffeed5,2.15);
    key.position.set(420,690,330);scene.add(key,key.target);
    key.castShadow=!mobile;
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-560,right:560,bottom:-305,top:305,near:20,far:1700});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias=-.00026;key.shadow.normalBias=1.4;key.shadow.radius=3;
    const rim=new T.DirectionalLight(0xff7a48,7.3);
    rim.position.set(-2,2,-5);scene.add(rim);
    const back=new T.DirectionalLight(0x729afa,1.35);
    back.position.set(-6,1,3);scene.add(back);
    const fighters=[makeFighter(scene),makeFighter(scene)];
    const stages=[];
    const wavePool=Array.from({length:4},()=>{
      const obj=group(scene);
      part(obj,ball,flat(0x00ddfe),0,0,0,24,15,16);
      part(obj,ball,white,5,0,8,18,10,10);
      part(obj,new T.ConeGeometry(14,62,9),flat(0x0aaaff),-40,0,0).rotation.z=Math.PI/2;
      const ring=part(obj,torus,white,0,0,0,22,24,22);
      glow(obj,0x02caff,0,0,23,113,.95);
      return {obj,ring};
    });
    const ctx=canvas.getContext('2d');
    const projected=vector(0,0,0);
    function project(point) {
      projected.copy(point).project(camera);
      return [(projected.x+1)*canvas.width/2,(1-projected.y)*canvas.height/2];
    }
    function overlay(state,scale,t){
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.save();
      ctx.lineCap='round';
      for(const p of state.players){
        if(!p.superArt || reduced.matches || p.attackTime>.42)continue;
        const [x,y]=project(vector(p.x,374-p.y+72,0)), u=p.attackTime/.42;
        ctx.save();
        ctx.globalAlpha=Math.sin(Math.PI*u);
        const g=ctx.createRadialGradient(x,y,30*scale,x,y,400*scale);
        g.addColorStop(0,'#130d2800');g.addColorStop(1,'#0501149c');
        ctx.fillStyle=g;ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.translate(x,y);ctx.strokeStyle='#ffe6a2';ctx.lineWidth=2*scale;
        for(let k=0;k<24;k++){
          ctx.rotate(Math.PI/12);
          ctx.beginPath();ctx.moveTo((68+u*130)*scale,0);ctx.lineTo((100+u*190+k%3*28)*scale,0);ctx.stroke();
        }
        ctx.restore();
      }
      if(!reduced.matches)combat.impacts(ctx,state,(x,y)=>project(vector(x,374-y,0)),scale);
      if(state.boxes)combat.drawVolumes(ctx,state,(x,y)=>project(vector(x,374-y,0)));
      if(state.phase==='fight'||state.phase==='countdown'){
        fighters.forEach((model,i)=>{
          const [x,y]=project(model.labelAnchor);
          ctx.save();
          ctx.translate(x,y);
          const k=clamp(scale,.83,2.1);
          ctx.scale(k,k);
          ctx.fillStyle='#070916e8';
          ctx.fillRect(-13,-8,26,15);
          ctx.fillStyle=i?'#69eaff':'#ff975f';
          ctx.font='italic 900 11px Arial';
          ctx.textAlign='center';ctx.fillText('P'+(i+1),0,3);
          ctx.beginPath();ctx.moveTo(-4,8);ctx.lineTo(4,8);ctx.lineTo(0,12);ctx.fill();
          ctx.restore();
        });
      }
      for(const p of state.players){
        if(!p.special && !p.dashTime && !p.landing && !p.wall)continue;
        const [x,y]=project(vector(p.x,374-p.y+62,15));
        const color='#'+colors[p.charId].toString(16).padStart(6,'0');
        ctx.save();ctx.translate(x,y);ctx.scale(scale*p.facing,scale);
        ctx.shadowColor=color;ctx.shadowBlur=10;
        if(p.landing>0 && p.y>=373) {
          ctx.globalAlpha=p.landing/.17;
          ctx.beginPath();ctx.ellipse(0,62,76-220*p.landing,7,0,0,Math.PI*2);
          ctx.strokeStyle=state.arena===1?'#d7fbff':color;ctx.lineWidth=2;ctx.stroke();
        }
        if(p.wall>0){
          ctx.save();ctx.globalAlpha=clamp(p.wall/.18,0,1);
          for(let i=0;i<9;i++){
            ctx.beginPath();ctx.moveTo(-20,0);ctx.lineTo(25+(i%2)*35,i*23-92);
            ctx.strokeStyle=i%2?'white':color;ctx.lineWidth=2;ctx.stroke();
          }
          ctx.restore();
        }
        if(p.dashTime>0){
          ctx.strokeStyle=color;ctx.lineWidth=1.7;
          for(let i=0;i<6;i++) {
            const d=p.dashDir*p.facing;
            ctx.beginPath();ctx.moveTo(-d*22,i*13-17);ctx.lineTo(-d*(65+i%3*16),i*13-13);ctx.stroke();
          }
        }
        if(p.special){
          const art=(p.reverse?combat.reverseArts:combat.arts)[p.charId];
          const elapsed=p.attackTime-art.windup;
          const phase=clamp(elapsed/art.active,0,1);
          ctx.globalAlpha=clamp(1-(elapsed-art.active)/.14,0,1);
          if(p.reverse && p.charId===2 && p.shifted && p.attackTime<.36) {
            const [from]=project(vector(p.originX,62,15));
            const offset=(from-x)*p.facing/scale;
            ctx.save();ctx.globalAlpha=clamp((.36-p.attackTime)/.22,0,1);
            for(let j=0;j<8;j++){
              ctx.strokeStyle=j%3 ? color : '#ffebff';ctx.lineWidth=1+(j%3);
              ctx.beginPath();ctx.moveTo(offset*(.72+j%4*.09),j*14-50);
              ctx.lineTo(0,j*6-17);ctx.stroke();
            }
            ctx.restore();
          }
          if(elapsed<0){
            ctx.strokeStyle=color;ctx.lineWidth=2;
            for(let j=0;j<10;j++){
              const a=t*4+j*.628;
              const r=24-125*elapsed;
              ctx.beginPath();ctx.moveTo(r*Math.cos(a),r*Math.sin(a));
              ctx.lineTo((r+15)*Math.cos(a),(r+15)*Math.sin(a));ctx.stroke();
            }
          }else if(p.reverse && p.charId===0) {
            ctx.rotate((phase-.5)*-.55);
            ctx.beginPath();ctx.moveTo(-24,64);
            ctx.bezierCurveTo(108,60,140,-113,33,-138);
            ctx.bezierCurveTo(91,-80,56,13,-24,64);
            ctx.fillStyle=color;ctx.fill();
            ctx.strokeStyle='#fff1b1';ctx.lineWidth=2.6;ctx.stroke();
          }else if(p.charId===2) {
            for(let j=0;j<3;j++) {
              const dy=27*Math.sin(46*t+j);
              ctx.beginPath();ctx.moveTo(-34,j*22-28);ctx.lineTo(41,dy);ctx.lineTo(68,-dy);
              ctx.lineTo(120,dy-16);ctx.strokeStyle=color;ctx.lineWidth=4;ctx.stroke();
              ctx.strokeStyle='#fff';ctx.lineWidth=1.25;ctx.stroke();
            }
          }else if(p.charId===0 || p.charId===3 && (!p.reverse || p.riposte)){
            if(p.charId===0)ctx.scale(1,-1);
            const r=art.reach*.93;
            ctx.rotate((phase-.5)*.7);
            ctx.beginPath();ctx.moveTo(-28,-80);
            ctx.bezierCurveTo(r,-127,r+38,27,r*.32,63);
            ctx.quadraticCurveTo(r+34,-42,-28,-80);
            ctx.fillStyle=color;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#fff9d8';ctx.stroke();
          }
        }
        ctx.restore();
      }
      for(const fx of state.effects){
        const [x,y]=project(vector(fx.x,374-fx.y,20));
        const k=clamp(fx.age/.31,0,1);
        ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
        ctx.globalAlpha=1-k;
        ctx.shadowColor='#'+colors[fx.charId].toString(16).padStart(6,'0');ctx.shadowBlur=8;
        if(fx.big && k<.5){
          ctx.save();ctx.scale(fx.facing,1);
          ctx.globalAlpha=1-k*2;ctx.fillStyle=fx.type==='crush'?'#ff8d31':'#fffbdf';
          for(let n=0;n<9;n++){
            ctx.rotate(2.399);
            ctx.beginPath();ctx.moveTo(4,-3);ctx.lineTo(23+k*(74+n%3*52),0);
            ctx.lineTo(5,3);ctx.closePath();ctx.fill();
          }
          ctx.restore();
        }
        if(fx.type!=='hit'){
          ctx.beginPath();ctx.arc(0,0,10+45*k,0,Math.PI*2);
          ctx.strokeStyle=fx.type==='parry'?'#ffe987':'#acfaff';ctx.lineWidth=3;ctx.stroke();
        }
        for(let i=0;i<16;i++){
          const angle=i*2.399+fx.seed;
          const r=(fx.big?1.4:1)*(11+69*k)*(.62+i%4*.18);
          ctx.beginPath();ctx.moveTo(Math.cos(angle)*r*k,Math.sin(angle)*r*k);
          ctx.lineTo(Math.cos(angle)*r,Math.sin(angle)*r+12*k*k);
          ctx.lineWidth=(1-k)*3+.2;ctx.strokeStyle=i%2?'#fffadb':ctx.shadowColor;ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    let focus=500, span=340, lastPhase='',lastPreview=0, lastStage=-1;
    let renderScale=1, sampleTime=0, sampleFrames=0;
    function resolution(dt) {
      if(dt>0 && dt<.1){sampleTime+=dt;sampleFrames++;}
      if(sampleTime>=1.6){
        const fps=sampleFrames/sampleTime;
        if(fps<46)renderScale=Math.max(mobile ? .62 : .7,renderScale-.15);
        else if(fps>57)renderScale=Math.min(1,renderScale+.075);
        sampleTime=sampleFrames=0;
      }
      return renderScale;
    }
    let lost=false;
    surface.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;surface.hidden=true;});
    surface.addEventListener('webglcontextrestored',()=>{lost=false;lastPhase='';});
    canvas.before(surface);
    function resize(width,height) {
      if(surface.width!==width || surface.height!==height)renderer.setSize(width,height,false);
      camera.aspect=width/height;
      camera.updateProjectionMatrix();
    }
    function hideWorld(){
      for(const stage of stages)if(stage)stage.root.visible=false;
      for(const wave of wavePool)wave.obj.visible=false;
      scene.background=null;scene.fog=null;
    }
    function preview(state,time) {
      if(lost || time-lastPreview<(reduced.matches?1:.05) && lastPhase==='preview' && lastStage===state.players.map(p=>p.charId).join())return;
      lastPreview=time;
      lastStage=state.players.map(p=>p.charId).join();
      lastPhase='preview';hideWorld();
      surface.hidden=true;
      resize(468,450);
      renderer.shadowMap.enabled=false;
      const t=reduced.matches?0:time;
      for(let seat=0;seat<2;seat++){
        const target=document.querySelector('#ak-fighter-'+seat+' canvas');
        if(!target)continue;
        const p=state.players[seat], model=fighters[seat];
        fighters[1-seat].hide(true);
        model.hide(false);
        model.pose(p,seat,t,state,true);
        rim.color.setHex(colors[p.charId]);
        const angle=(.29+.16*Math.sin(t*.8))*p.facing;
        camera.position.set(p.x+Math.sin(angle)*320,103,Math.cos(angle)*320);
        camera.lookAt(p.x+p.facing*9,82,0);
        renderer.render(scene,camera);
        const port=target.getContext('2d');
        port.clearRect(0,0,target.width,target.height);
        port.drawImage(surface,0,0,target.width,target.height);
      }
    }
    function paint(state,time,dt) {
      if(lost || !canvas.width || !canvas.height)return false;
      surface.hidden=false;
      const index=state.arena;
      const theme=palettes[index];
      if(lastPhase==='preview' || lastStage!==index){
        hideWorld();
        const stage=stages[index] ||= arena(scene,index);
        stage.root.visible=true;
        scene.background=stage.background;
        surface.style.background=index>=3?'#100f23':'center / cover url("'+stage.backdrop+'")';
        scene.fog=new T.Fog(theme.haze,1250,3150);
        hemi.color.setHex(theme.sky);rim.color.setHex(theme.light);
        lastStage=index;
      }
      const w=canvas.width,h=canvas.height;
      const quality=resolution(dt);
      resize(Math.max(1,Math.round(w*quality)),Math.max(1,Math.round(h*quality)));
      const [a,b]=state.players;
      const middle=(a.x+b.x)*.5;
      renderer.shadowMap.enabled=!mobile && quality>.76;
      key.position.set(middle+(index===1?-355:355),590,285);
      key.target.position.set(middle,0,0);
      const gap=Math.abs(a.x-b.x);
      const high=374-Math.min(a.y,b.y);
      const compact=camera.aspect<1;
      const wanted=Math.max(319, (gap+190)/camera.aspect, (high+181)/.565);
      const snap=!lastPhase || lastPhase==='preview' || lastPhase!=='countdown' && state.phase==='countdown';
      const follow=snap?1:1-Math.exp(-dt*9);
      focus+=(middle-focus)*follow;
      span+=(wanted-span)*follow;
      span=Math.max(span,(gap+147+2*Math.abs(focus-middle))/camera.aspect,(high+172)/.587);
      let angle=0, elevation=.112;
      if(!reduced.matches) {
        if(state.phase==='countdown'){
          const intro=clamp((state.phaseTime-.35)/1.7,0,1);
          angle=intro*intro*.48*(state.round%2?1:-1);
          elevation+=intro*.17;
        }else if(state.phase==='roundover' || state.phase==='matchover'){
          const end=clamp((a.finishTime||0)/1.25,0,1);
          angle=.32*end*(state.winner===0?1:-1);elevation+=.07*end;
        }else angle=(focus-500)*.00021;
      }
      const ex=state.players.find(p=>p.special&&p.ex);
      if(!reduced.matches && ex && state.phase==='fight'){
        const arc=clamp(ex.attackTime/.48,0,1);
        angle+=ex.facing*.105*Math.sin(arc*Math.PI);
      }
      if(state.film && !reduced.matches){
        const f=state.film;
        const arc=Math.sin(Math.PI*Math.min(1,f.t/1.04));
        angle+=f.dir*arc*[.29,-.23,.45,-.32][f.id];
        elevation+=arc*[.032,.08,.025,.13][f.id];
      }
      const distance=span/(2*Math.tan(camera.fov*Math.PI/360));
      const targetY=span*(compact ? .21 : .265);
      camera.position.set(focus+Math.sin(angle)*distance,targetY+distance*elevation,Math.cos(angle)*distance);
      const shake=reduced.matches?0:Math.min(3.5,state.freeze*53);
      camera.lookAt(focus+Math.sin(time*163)*shake,targetY+Math.cos(time*120)*shake*.5,0);
      scene.fog.near=distance+120;scene.fog.far=distance+870;
      stages[index].update(reduced.matches?0:time,camera.aspect,(focus-500)/1000+angle*.36);
      for(let i=0;i<2;i++){
        fighters[i].hide(false);
        fighters[i].pose(state.players[i],i,time,state,false,stages[index].background);
      }
      wavePool.forEach(({obj,ring},i)=>{
        const wave=state.waves[i];
        obj.visible=!!wave && state.phase==='fight';
        if(!obj.visible)return;
        obj.position.set(wave.x,374-wave.y,12);
        const r=wave.ex?1.42:1;
        obj.scale.set(r*wave.facing,wave.reverse ? r*.68 : r,r);ring.rotation.y=time*9;
      });
      lastPhase=state.phase;
      renderer.render(scene,camera);
      overlay(state,h/span,time);
      return true;
    }
    return {preview,paint,surface,dispose(){surface.remove();renderer.dispose();}};
  }

  let engine=null,disabled=false;
  function draw(canvas,state,t,dt,preview=false) {
    if(disabled)return false;
    try{
      engine ||= create(canvas);
      if(preview){engine.preview(state,t);return true;}
      return engine.paint(state,t,dt);
    }catch(error){
      disabled=true;
      engine?.dispose();
      console.warn('3D 渲染不可用，已切换兼容画面。',error);
      return false;
    }
  }
  window.Arena3D={draw,available:()=>!disabled};
})();
