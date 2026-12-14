(() => {
  'use strict';
  const worldWidth = 1000, worldHeight = 450;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const sky = ['#101329', '#081528', '#0a1029'];

  function upperSky(ctx,arena,depth) {
    const gradient=ctx.createLinearGradient(0,-depth,0,0);
    gradient.addColorStop(0,'#080d1b');
    gradient.addColorStop(1,sky[arena]||sky[0]);
    ctx.fillStyle=gradient;
    ctx.fillRect(0,-depth,worldWidth,depth);
    // World-space stars retain their shape and position when the players move apart.
    for(let row=0;row<Math.ceil(depth/80);row++) {
      for(let i=0;i<12;i++) {
        const seed=(row+1)*673+i*137+arena*29;
        const x=((seed*73)%997), y=-(row*80+(seed*43)%79);
        if(y < -depth)continue;
        ctx.fillStyle=seed%4?'#53536e':'#9991ac';
        ctx.fillRect(x,y,seed%4?1.4:2.4,1.6);
      }
    }
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let framing = null;
    let panorama;
    {
      const resize = () => {
        const width = canvas.clientWidth, height = canvas.clientHeight;
        if (width < 1 || height < 1) return;
        const density = Math.min(window.devicePixelRatio || 1, 2, 1600 / width);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        framing = null;
      };
      new ResizeObserver(resize).observe(canvas);
    }

    return function paint(state, time, attract, dt, arena) {
      const [a,b] = state.players;
      let extension = 0;
      ctx.save();
      {
        const width = canvas.width, height = canvas.height;
        const left = Math.min(a.x,b.x), right = Math.max(a.x,b.x);
        const center = (left+right)/2;
        // Reserve space above a jumping fighter for the life meters and player marker.
        const highest = Math.min(a.y,b.y) - 158;
        const neededHeight = (407 - highest) / .76;
        const neededWidth = clamp(right - left + 186, 540, worldWidth);
        const targetScale = Math.min(width / neededWidth, height / Math.max(neededHeight,355));
        if (!framing || framing.round !== state.round || state.phase === 'countdown') {
          framing = {x:center, scale:targetScale, round:state.round};
        } else {
          const follow = 1 - Math.exp(-dt * 8);
          framing.x += (center - framing.x)*follow;
          framing.scale += (targetScale - framing.scale)*follow;
        }
        // Keep both fighters in view immediately when they dash apart.
        const scale = reduced.matches ? Math.min(width/worldWidth,height/worldHeight)
          : Math.min(framing.scale, width / Math.min(worldWidth,right-left+120), height / neededHeight);
        const visible = width / scale;
        let origin = visible >= worldWidth ? (worldWidth-visible)/2 : clamp(framing.x-visible/2,0,worldWidth-visible);
        if (visible < worldWidth) {
          origin = clamp(origin, Math.max(0,Math.min(worldWidth,right+52)-visible), Math.min(worldWidth-visible,Math.max(0,left-52)));
        }
        extension = Math.max(0, height / scale - worldHeight);
        const top = extension ? -.69 * extension : clamp(407-height/scale,0,worldHeight-height/scale);
        ctx.fillStyle = sky[arena] || sky[0];
        ctx.fillRect(0,0,width,height);
        ctx.setTransform(scale,0,0,scale,-origin*scale,-top*scale);
      }
      if (extension > 0) {
        if (!panorama) {
          const layer=document.createElement('canvas');
          layer.width=worldWidth; layer.height=worldHeight;
          panorama=layer.getContext('2d');
        }
        window.ArenaScenery.draw(panorama,arena,time);
        const scene=panorama.canvas, extraSky=.69*extension;
        // Extend the sky above the skyline while keeping the sun and figures in world coordinates.
        ctx.imageSmoothingEnabled=true;
        upperSky(ctx,arena,extraSky);
        ctx.drawImage(scene,0,0,1000,396,0,0,1000,396);
        ctx.drawImage(scene,0,396,1000,54,0,396,1000,54+extension-extraSky);
      } else {
        window.ArenaScenery.draw(ctx,arena,time);
      }
      if(state.freeze>0 && !reduced.matches) {
        const shake=Math.min(4,state.freeze*70);
        ctx.translate(shake*Math.sin(time*231),shake*Math.cos(time*187)*.5);
      }
      if(state.players.some(p=>p.ex && p.special && p.attackTime<.16)){
        ctx.fillStyle='rgba(9,6,24,.42)';
        ctx.fillRect(-500,-1500,2000,3000);
      }
      window.ArenaScenery.footprints(ctx,state,time);
      window.ArenaCombat.draw(ctx,state,time,attract);
      ctx.restore();
    };
  }
  window.ArenaCamera = {create};
})();
