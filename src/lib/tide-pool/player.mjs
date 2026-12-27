// No user-provided code. Only the bundled shaders can be compiled.
export function startPool(root, sources, renderLoop) {
  const get = id => root.querySelector('#pool-'+id);
  const canvas = get('view'), status = get('status'), play = get('play');
  const seed = get('seed'), time = get('time'), light = get('light');
  const buttons = root.querySelectorAll('[data-pool]');
  const gl = canvas.getContext('webgl2',{preserveDrawingBuffer:true,antialias:false,alpha:false});
  let scene='reef',program,raf,last=0,playing=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function pause(){
    playing=false;
    cancelAnimationFrame(raf);
    play.textContent='Play loop';
  }
  let job;
  const loop = get('loop');
  loop.hidden = typeof CompressionStream !== 'function';
  function fallback(){
    job?.abort();
    pause();
    program=null;
    get('poster').hidden=true;
    canvas.hidden=true;
    get('still').hidden=false;
    for(const el of root.querySelectorAll('button,input'))el.disabled=true;
    status.textContent='Showing a still. Live editing needs WebGL 2. You can still download the source.';
  }
  function draw(at = Number(time.value)){
    if (!program || gl.isContextLost())return;
    const uniform=name=>gl.getUniformLocation(program,name);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(uniform('uSize'),canvas.width,canvas.height);
    gl.uniform2f(uniform('uPointer'),Number(light.value)/100,.73);
    gl.uniform1f(uniform('uTime'),at);
    gl.uniform1f(uniform('uSeed'),Number(seed.value));
    gl.drawArrays(gl.TRIANGLES,0,3);
    get('frame').textContent=Number(time.value).toFixed(2)+' s';
    get('number').textContent=seed.value;
  }
  function tick(now){
    if(!playing)return;
    if(now-last>=1000/30){
      time.value=String((Number(time.value)+(now-last)/1000)%6);
      last=now;draw();
    }
    raf=requestAnimationFrame(tick);
  }
  function choose(key){
    if(!gl)return fallback();
    const next=gl.createProgram();
    try {
      for(const [kind,code] of [[gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}'],[gl.FRAGMENT_SHADER,sources[key]]]){
        const part=gl.createShader(kind);
        gl.shaderSource(part,code);gl.compileShader(part);
        if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error('compile');
        gl.attachShader(next,part);gl.deleteShader(part);
      }
      gl.linkProgram(next);
      if(!gl.getProgramParameter(next,gl.LINK_STATUS))throw Error('link');
    }catch{gl.deleteProgram(next);fallback();return;}
    if(program)gl.deleteProgram(program);
    gl.useProgram(next);program=next;scene=key;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.pool===key));
    canvas.hidden=false;get('still').hidden=true;
    status.textContent='';
    canvas.setAttribute('aria-label',buttons.length ? [...buttons].find(b=>b.dataset.pool===key).title : key);
    draw();
  }
  for(const b of buttons)b.onclick=()=>choose(b.dataset.pool);
  play.onclick=()=>{
    if(playing)return pause();
    last=performance.now();playing=true;play.textContent='Pause';raf=requestAnimationFrame(tick);
  };
  time.oninput=()=>{pause();draw()};
  seed.oninput=light.oninput=()=>draw();
  get('reset').onclick=()=>{pause();seed.value='23';light.value='42';time.value='0';draw()};
  get('save').onclick=()=>{
    pause();draw();
    const name=[scene,seed.value,light.value,time.value].join('-')+'.png';
    canvas.toBlob(blob=>{
      if(!blob){status.textContent='Could not save this frame. Try again.';return;}
      const link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      status.textContent='PNG ready. The filename includes the scene, seed, light and time.';
    });
  };
  loop.onclick=async()=>{
    if (job) { job.abort(); return; }
    pause();
    const start = Number(time.value);
    const name = [scene,seed.value,light.value,start,'loop'].join('-')+'.png';
    const poster = get('poster');
    const still = poster.getContext('2d');
    if (!still) {status.textContent='Could not prepare a preview. Try saving a still.';return;}
    still.drawImage(canvas,0,0);
    poster.hidden=false;
    canvas.hidden=true;
    const work = job = new AbortController();
    const controls = root.querySelectorAll('input,button:not(#pool-loop)');
    for (const el of controls) el.disabled=true;
    loop.textContent='Cancel export';
    try {
      const blob = await renderLoop(canvas, (offset,frame,count)=>{
        work.signal.throwIfAborted();
        if (gl.isContextLost()) throw Error('context');
        status.textContent='Making frame '+frame+' of '+count+'…';
        draw((start+offset)%6);
      });
      work.signal.throwIfAborted();
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=name;
      link.textContent='Download the six-second loop';
      const release=()=>{ URL.revokeObjectURL(link.href); link.remove(); };
      loop.addEventListener('click',release,{once:true});
      status.replaceChildren(link);
    } catch {
      if (!gl.isContextLost()) status.textContent=work.signal.aborted?'Export cancelled. Your frame is unchanged.':'Could not make the loop. Try saving a still.';
    } finally {
      job=undefined;
      loop.textContent='Make animated PNG';
      poster.hidden=true;
      if (!gl.isContextLost() && program) {
        canvas.hidden=false;
        for (const el of controls) el.disabled=false;
        draw();
      }
    }
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  motion.addEventListener('change',pause);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
  canvas.addEventListener('webglcontextrestored',()=>{
    for(const el of root.querySelectorAll('input,button'))el.disabled=false;
    program=null;choose(scene);
  });
  choose(scene);
}
