'use strict';

// The filament image supplies the detail. A small GPU displacement field bends
// it locally where the pointer moves and releases it when the pointer leaves.
(() => {
  const hero = document.querySelector('.hero');
  const plane = document.querySelector('.art-plane');
  const canvas = document.querySelector('#field');
  const image = document.querySelector('#field-image');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const target = { x: .5, y: .5, pitch: 0, yaw: 0, strength: 0 };
  const current = { ...target };
  let renderField, frame = 0, last = 0, pulse = -2000, pulseX = .5, pulseY = .5;
  let inView = true;
  let gpuReady = false;

  function prepareField() {
    if (reduced.matches || gpuReady || !image.naturalWidth) return;
    const gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:false, powerPreference:'low-power'});
    if (!gl) return;
    const program = gl.createProgram();
    const vertex = 'attribute vec2 position; varying vec2 uv; void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}';
    const fragment = `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D sculpture;
      uniform vec2 pointer;
      uniform vec2 origin;
      uniform float strength;
      uniform float elapsed;
      void main(){
        vec2 delta=uv-pointer;
        float radius=length(delta);
        float weight=exp(-15.0*dot(delta,delta))*strength;
        vec2 warp=vec2(-delta.y,delta.x)*weight*.32+delta*weight*.15;
        vec2 fromTap=uv-origin;
        float ring=length(fromTap)-elapsed*.52;
        float ripple=exp(-180.0*ring*ring)*max(0.0,1.0-elapsed)*sin(ring*38.0);
        vec2 sampleUV=clamp(uv+warp+fromTap*ripple*.095,.001,.999);
        vec3 c=texture2D(sculpture,sampleUV).rgb;
        c.b+=weight*.065*max(c.r,c.b);
        c+=weight*vec3(.055,.035,.065)*smoothstep(.13,.75,c.r);
        gl_FragColor=vec4(c,1.);
      }`;
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))return;
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
    gl.useProgram(program);
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'position');
    gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    const uniforms=Object.fromEntries(['pointer','strength','origin','elapsed'].map(name=>[name,gl.getUniformLocation(program,name)]));
    renderField = now => {
      gl.uniform2f(uniforms.pointer,current.x,1-current.y);
      gl.uniform1f(uniforms.strength,current.strength);
      gl.uniform2f(uniforms.origin,pulseX,1-pulseY);
      gl.uniform1f(uniforms.elapsed,Math.min(2,(now-pulse)/1000));
      gl.drawArrays(gl.TRIANGLES,0,6);
    };
    const resize=()=>{
      const scale=Math.min(devicePixelRatio,2);
      canvas.width=Math.max(1,Math.round(canvas.clientWidth*scale));
      canvas.height=Math.max(1,Math.round(canvas.clientHeight*scale));
      gl.viewport(0,0,canvas.width,canvas.height);renderField(performance.now());
    };
    new ResizeObserver(resize).observe(canvas);resize();
    gpuReady=true;plane.classList.add('has-field');
  }
  function animate(now) {
    frame=0;
    if(reduced.matches || !inView || document.hidden)return;
    const gain=1-Math.exp(-Math.min(50,now-last)/85);
    last=now;
    let settling=false;
    for(const key of Object.keys(target)){
      const diff=target[key]-current[key];
      current[key]+=diff*gain;
      if(Math.abs(diff)>.0004)settling=true;
    }
    plane.style.transform='rotateX('+current.pitch*10+'deg) rotateY('+current.yaw*15+'deg) translate('+current.yaw*12+'px,'+current.pitch*-7+'px)';
    renderField?.(now);
    if(settling || now-pulse<1020)frame=requestAnimationFrame(animate);
  }
  function wake(){
    if(!frame && !reduced.matches && inView && !document.hidden){
      last=performance.now()-16;frame=requestAnimationFrame(animate);
    }
  }
  function track(event){
    if(reduced.matches)return;
    const rect=document.querySelector('.sculpture').getBoundingClientRect();
    const box=hero.getBoundingClientRect();
    const art=image.getBoundingClientRect();
    const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
    target.x=clamp((event.clientX-art.left)/Math.max(1,art.width),-.25,1.25);
    target.y=clamp((event.clientY-art.top)/Math.max(1,art.height),-.25,1.25);
    target.yaw=clamp((event.clientX-box.left)/box.width*2-1,-1,1);
    target.pitch=clamp(1-(event.clientY-box.top)/box.height*2,-1,1);
    target.strength=event.clientX>=rect.left&&event.clientX<=rect.right?1:.1;
    wake();
  }
  function release(){Object.assign(target,{x:.5,y:.5,pitch:0,yaw:0,strength:0});wake();}
  hero.addEventListener('pointermove',track,{passive:true});
  hero.addEventListener('pointerleave',release);
  hero.addEventListener('pointercancel',release);
  hero.addEventListener('pointerup',event=>{if(event.pointerType==='touch')release();});
  document.querySelector('.sculpture').addEventListener('pointerdown',event=>{
    if(reduced.matches)return;
    track(event);pulseX=target.x;pulseY=target.y;pulse=performance.now();wake();
  });
  new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;if(inView)wake();}).observe(hero);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();});
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();plane.classList.remove('has-field');renderField=null;gpuReady=false;
  });
  canvas.addEventListener('webglcontextrestored',prepareField);
  reduced.addEventListener('change',()=>{
    if(reduced.matches){
      cancelAnimationFrame(frame);frame=0;plane.style.transform='';
      plane.classList.remove('has-field');Object.assign(current,{x:.5,y:.5,pitch:0,yaw:0,strength:0});Object.assign(target,current);
    }else{prepareField();plane.classList.toggle('has-field',gpuReady);wake();}
  });
  image.complete?prepareField():image.addEventListener('load',prepareField,{once:true});
})();

// Coalesce hover positions and yield between gestures. Each surface owns its
// coordinates so scrolling one panel does not displace another panel's effect.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function follow(surface, move, reset) {
    let frame = 0, x = 0, y = 0;
    const release = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      reset();
    };
    surface.addEventListener('pointermove', event => {
      if (reduced.matches || event.pointerType !== 'mouse') return;
      x = event.clientX;
      y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = surface.getBoundingClientRect();
        move(x - rect.left, y - rect.top, rect);
      });
    }, {passive:true});
    surface.addEventListener('pointerleave', release);
    surface.addEventListener('pointercancel', release);
    reduced.addEventListener('change', release);
  }

  for (const panel of document.querySelectorAll('.bench,.mini-chart,.agent-art')) {
    follow(panel, (x,y) => {
      panel.style.setProperty('--px', x+'px');
      panel.style.setProperty('--py', y+'px');
    }, () => {
      panel.style.removeProperty('--px');
      panel.style.removeProperty('--py');
    });
  }

  const grid = document.querySelector('.cells');
  const tiles = Array.from(grid.children);
  follow(grid, (x,y,rect) => {
    const col = x / rect.width * 15 - .5;
    const row = y / rect.height * 3 - .5;
    tiles.forEach((tile,index) => {
      const distance = (col-index%15)**2 + (row-Math.floor(index/15))**2;
      tile.style.setProperty('--lift', Math.exp(-distance*.55).toFixed(3));
    });
  }, () => tiles.forEach(tile => tile.style.removeProperty('--lift')));

  const nav = document.querySelector('.mast nav');
  const marker = document.createElement('span');
  marker.className = 'nav-marker';
  marker.setAttribute('aria-hidden','true');
  nav.prepend(marker);
  const showLink = link => {
    marker.style.width = (link.offsetWidth+16)+'px';
    marker.style.height = (link.offsetHeight+8)+'px';
    marker.style.transform = 'translate('+(link.offsetLeft-8)+'px,'+(link.offsetTop-4)+'px)';
    marker.style.opacity = '1';
  };
  for (const link of nav.querySelectorAll('a')) {
    link.addEventListener('pointerenter', () => showLink(link));
    link.addEventListener('focus', () => showLink(link));
  }
  nav.addEventListener('pointerleave', () => {marker.style.opacity='0';});
  nav.addEventListener('focusout', event => {
    if (!nav.contains(event.relatedTarget)) marker.style.opacity='0';
  });

  // Flow lines echo the hero's filaments. The drawing is static until touched
  // by the mouse, and eases back to rest after it leaves the contact section.
  const contact = document.querySelector('.contact');
  const canvas = document.querySelector('#contact-field');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let bend = 0, centre = .63, targetBend = 0, targetCentre = .63, raf = 0;
  function draw() {
    const w=canvas.clientWidth, h=canvas.clientHeight;
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<26;i++) {
      const layer=i/25;
      ctx.beginPath();
      for(let j=0;j<=105;j++) {
        const u=j/105;
        const influence=Math.exp(-19*(u-centre)**2);
        const height=h*(.86 + .14*Math.sin(u*6+layer*1.8) + .10*layer - .66*u**3 + bend*influence);
        if(j===0)ctx.moveTo(0,height);else ctx.lineTo(u*w,height);
      }
      ctx.strokeStyle=i%7===0?'rgba(255,161,102,.24)':'rgba(147,194,224,.16)';
      ctx.lineWidth=.8;ctx.stroke();
    }
  }
  function settle() {
    raf=0;bend+=(targetBend-bend)*.15;centre+=(targetCentre-centre)*.15;draw();
    if(Math.abs(targetBend-bend)+Math.abs(targetCentre-centre)>.001)raf=requestAnimationFrame(settle);
  }
  function wake(){if(!raf)raf=requestAnimationFrame(settle);}
  new ResizeObserver(() => {
    const scale=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(canvas.clientWidth*scale);canvas.height=Math.round(canvas.clientHeight*scale);
    ctx.setTransform(scale,0,0,scale,0,0);draw();
  }).observe(canvas);
  follow(contact,(x,y,rect)=>{
    targetCentre=x/rect.width;targetBend=(y/rect.height-.65)*.38;wake();
  },()=>{
    targetBend=0;targetCentre=.63;
    if(reduced.matches){cancelAnimationFrame(raf);raf=0;bend=0;centre=.63;draw();}else wake();
  });
})();
