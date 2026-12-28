// The mark is cut from the same vector as the launcher tile. Reflections come
// from analytic strips of light so the scene needs no environment downloads.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import tile from "../assets/maestro-tile.svg?raw";

const vertexShader = `
varying vec3 n;
varying vec3 p;
void main(){
  n = normalMatrix * normal;
  vec4 local = vec4(position,1.);
  #ifdef USE_INSTANCING
    local = instanceMatrix * local;
  #endif
  vec4 pos = modelViewMatrix * local;
  p = pos.xyz;
  gl_Position = projectionMatrix * pos;
}`;
const fragmentShader = `
varying vec3 n;
varying vec3 p;
uniform float metal;
uniform float phase;
vec3 prism(float t) {
  return mix(vec3(.09,.22,.42),vec3(.81,.91,.98),.5+.5*cos(6.28318*t));
}
void main(){
  vec3 N=normalize(n);
  vec3 r=reflect(normalize(p),N);
  float rim=pow(1.-max(N.z,0.),2.);
  float a=r.y+.22*r.x+.18*sin(r.x*5.+phase)+.04*p.y;
  float strip=smoothstep(.77,.95,cos(8.*a));
  float sharp=smoothstep(.96,.998,cos(18.*a));
  vec3 hue=prism(.74+.19*r.x+.16*r.y+.06*p.x+.04*p.y+phase*.09);
  vec3 light=mix(vec3(.045,.018,.14),hue,.41+.38*sin(12.*a));
  light+=strip*(.29+hue*.55)+sharp*.38+rim*vec3(.35,.74,.95);
  light+=smoothstep(.81,.99,-r.x)*vec3(.26,.48,.71);
  if(metal==1.){
    vec3 enamel=mix(vec3(.04,.16,.32),vec3(.24,.57,.81),clamp(.55+p.y*.22-p.x*.12,0.,1.));
    light=mix(light,enamel, .80-.65*rim)+vec3(.01,.04,.08);
    light+=.42*smoothstep(.79,1.,r.y)+.23*sharp;
  }
  if(metal==2.) light=mix(light,vec3(1.,.99,1.),.89-.71*rim);
  gl_FragColor=vec4(light,1.);
}`;

export function mountSculpture(stage) {
  const canvas = stage.querySelector("canvas");
  const gl = canvas.getContext("webgl2", { alpha:true, antialias:true });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({ canvas, context:gl, alpha:true, antialias:true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 1.6, .1, 40);
  camera.position.z = 12;
  const phase = { value:0 };
  const [chrome, ink, pearl] = [0,1,2].map(value => new T.ShaderMaterial({
    vertexShader, fragmentShader, uniforms:{metal:{value},phase}
  }));
  const badge = new T.Group();
  const rails = new T.Group();
  scene.add(badge, rails);
  const mesh = (parent, geometry, material, x=0,y=0,z=0) => {
    const part = new T.Mesh(geometry,material);
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  };
  const plates = [];
  for (const [z,depth,material] of [[-.60,.24,chrome],[-.38,.16,pearl],[-.18,.28,chrome],[.13,.46,ink]]) {
    plates.push(mesh(badge,new RoundedBoxGeometry(3.72,3.72,depth,7,.62),material,0,0,z));
  }
  const svg = new DOMParser().parseFromString(tile,"image/svg+xml");
  const unit=3.72*0.1021/128;
  const blocks=[];
  for(const rect of svg.querySelectorAll("#blocks rect")){
    const dim = key => Number(rect.getAttribute(key))*unit;
    const w=dim("width"),h=dim("height");
    blocks.push(mesh(badge,new RoundedBoxGeometry(w,h,.27,6,dim("rx")),pearl,dim("x")+w/2-1.86,1.86-dim("y")-h/2,.474));
  }
  const path=svg.querySelector("#join-arrow").getAttribute("d").match(/\d+/g).map(Number);
  const points=[];
  for(let i=0;i<path.length;i+=2) points.push(new T.Vector2(path[i]*unit-1.86,1.86-path[i+1]*unit));
  const arrow=mesh(badge,new T.ExtrudeGeometry(new T.Shape(points),{depth:.022,bevelThickness:.012,bevelSize:.009,bevelSegments:3}),ink,0,0,.613);

  // Inclined elliptical tubes with a second hairline of light along the edge.
  const tau=2*Math.PI;
  const rail = (radius, thickness, pitch, roll, material) => {
    const curve = new T.CatmullRomCurve3(Array.from({length:96},(_,i)=>{
      const t=tau*i/96;
      return new T.Vector3(radius*Math.cos(t),radius*.70*Math.sin(t),.18*Math.sin(t*3));
    }),true);
    const hoop=mesh(rails,new T.TubeGeometry(curve,144,thickness,12,true),material);
    hoop.rotation.set(pitch,0,roll,"ZXY");
    return hoop;
  };
  rail(4.08,.103,1.04,.37,chrome);
  rail(4.30,.019,1.04,.37,pearl);
  rail(3.92,.027,1.04,.37,ink);
  rail(3.49,.054,1.09,-.51,chrome);
  rail(3.60,.014,1.09,-.51,pearl);
  let seed=923;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const sphere=new T.SphereGeometry(1,24,16);
  // Group the 90 orbiting drops by finish, preserving the seeded arrangement.
  const drops=[chrome,pearl,ink].map(material=>{
    const batch=new T.InstancedMesh(sphere,material,30);
    rails.add(batch);
    return batch;
  });
  const drop=new T.Object3D();
  for(let i=0;i<90;i++){
    const t=rand()*tau, radius=3.1+1.95*rand();
    drop.position.set(Math.cos(t)*radius,Math.sin(t)*radius*.64,rand()*2-1);
    drop.scale.setScalar(i<12 ? .09+.16*rand() : .01+.033*rand());
    drop.updateMatrix();
    drops[i%3].setMatrixAt(Math.floor(i/3),drop.matrix);
  }
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const button=stage.querySelector("button");
  let tx=0,ty=0,x=0,y=0,spin=0,spread=0,start=-Infinity,frame=0,visible=false;
  function paint(now) {
    frame=0;
    x+=(tx-x)*.12; y+=(ty-y)*.12;
    const t=Math.min(1,(now-start)/1650);
    const travel=motion.matches?0:spread || Math.sin(Math.PI*t)**2;
    phase.value=x*.9+travel*1.9+spin*.3;
    badge.rotation.set(.19+y*.27+travel*.35,-.36-spread*.75+x*.46+tau*(t*t*(3-2*t)),.19+x*.09-travel*.42);
    rails.rotation.set(y*.19,x*.17,.08*x+travel*.36);
    plates.forEach((part,i)=>part.position.z=[-.6,-.38,-.18,.13][i]-(3-i)*travel*.42);
    blocks.forEach((block,i)=>block.position.z=.474+travel*(i===2?.48:.86));
    arrow.position.z=.613+.48*travel;
    rails.scale.setScalar(1+travel*.06);
    // Leave room for pointer tilt and pull back as the rings and drops spread.
    camera.zoom=.93-.21*travel;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    if (visible && (t<1 || Math.abs(tx-x)+Math.abs(ty-y)>.003)) frame=requestAnimationFrame(paint);
  }
  function wake(){ if(visible&&!frame) frame=requestAnimationFrame(paint); }
  function resize(){
    const width=Math.min(1200,Math.round(stage.clientWidth*Math.min(devicePixelRatio,2)));
    cancelAnimationFrame(frame);
    if (!width) return;
    renderer.setSize(width,Math.round(width/1.6),false);
    paint(performance.now());
  }
  resize();
  stage.dataset.ready="";
  button.hidden=motion.matches;
  const observer=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible) wake();
  });
  observer.observe(stage);
  new ResizeObserver(resize).observe(stage);
  stage.addEventListener("pointermove",event=>{
    if(motion.matches || event.pointerType==="touch")return;
    const box=stage.getBoundingClientRect();
    tx=T.MathUtils.clamp((event.clientX-box.left)/box.width*2-1,-1,1);
    ty=T.MathUtils.clamp((event.clientY-box.top)/box.height*2-1,-1,1);
    wake();
  });
  stage.addEventListener("pointerleave",()=>{tx=ty=0;wake()});
  motion.addEventListener("change",()=>{start=-Infinity;spread=0;tx=ty=x=y=0;button.hidden=motion.matches;wake()});
  canvas.addEventListener("webglcontextlost",()=>{delete stage.dataset.ready;button.hidden=true;});
  canvas.addEventListener("webglcontextrestored",()=>{resize();stage.dataset.ready="";button.hidden=motion.matches});
  /** @param {number} [amount] */
  return function spinMark(amount){
    spread=amount ?? 0;
    if (amount!==undefined) {
      start=-Infinity;
      wake();
      return;
    }
    if(frame)cancelAnimationFrame(frame);
    spin=(spin+1)%7;
    start=performance.now();
    paint(start);
  };
}
