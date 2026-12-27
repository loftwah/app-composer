#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPointer;
uniform float uTime;
uniform float uSeed;
out vec4 pixel;
const float tau=6.28318530718;

float hash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.107,.137,.093));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float turbulence(vec2 p){
  float v=0.;
  for(int j=0;j<5;j++){
    v+=noise(p)*exp2(-float(j)-1.);
    p=mat2(1.62,-1.21,1.21,1.62)*p+6.;
  }
  return v;
}
float haze(float d,float k){return exp(-abs(d)*k);}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uSize)/min(uSize.x,uSize.y);
  float t=uTime*tau/6.;
  vec2 drift=vec2(cos(t),sin(t));
  vec2 aim=uPointer-.5;
  vec2 q=mat2(.94,-.342,.342,.94)*(p-aim*.04);
  float seed=uSeed*.36;
  float nebula=turbulence(q*vec2(1.8,6.)+seed+.08*drift);
  vec3 col=vec3(.013,.009,.055)+vec3(.22,.048,.39)*pow(nebula,2.);
  for(int i=0;i<2;i++){
    vec2 s=(q+aim*float(i)*.025)*float(35+27*i);
    float k=hash(floor(s)+seed);
    float star=haze(length(fract(s)-.5),14.)*step(.79,k);
    col+=vec3(.94,.82,1.)*star*(.7+.26*sin(k*59.+t));
  }
  float r=length(q);
  float sun=.243;
  vec2 normal=q/max(.0001,r);
  float ridge=turbulence(normal*6.+drift*.36+r*4.);
  float arc=r-sun;
  float flare=haze(arc,10.+20.*ridge);
  vec3 fire=mix(vec3(1.,.091,.043),vec3(1.,.76,.29),ridge);
  col+=fire*(flare*(.64+.6*ridge)+haze(arc,130.)+.32*haze(arc,5.));
  float h=sqrt(max(0.,1.-pow(min(1.,r/sun),2.)));
  vec3 rock=mix(vec3(.03,.017,.075),vec3(.12,.043,.17),1.-h);
  rock+=fire*pow(1.-h,7.);
  col=mix(rock,col,smoothstep(-.002,.002,arc));
  float tilt=.29+.22*aim.x;
  vec2 ring=vec2(q.x,q.y/tilt);
  float radius=length(ring);
  vec2 radial=ring/max(.001,radius);
  vec2 flow=vec2(dot(radial,drift),dot(radial,vec2(-drift.y,drift.x)));
  float density=turbulence(flow*2.+radius*vec2(3.,43.)+seed);
  float band=smoothstep(.284,.308,radius)*(1.-smoothstep(.48,.505,radius));
  float stripe=.62+.38*sin(270.*radius+density*3.);
  float dust=band*stripe*pow(density,1.3);
  float gaps=smoothstep(.004,.009,abs(radius-.418));
  float core=haze(radius-.362,320.)+.46*haze(radius-.472,540.);
  float front=1.-step(0.,q.y)*(1.-smoothstep(-.002,.002,arc));
  vec3 glass=mix(vec3(.92,.23,.075),vec3(.99,.84,.48),density);
  col+=front*(glass*(2.*dust*gaps+core)+vec3(.55,.13,.085)*haze(radius-.355,20.));
  vec2 moon=q-vec2(.366*cos(t),tilt*.366*sin(t));
  float mr=length(moon);
  float side=clamp(.45-dot(normalize(moon+1e-6),vec2(cos(t),sin(t)))*.66,0.,1.);
  col=mix(col,vec3(.042,.019,.14)+side*vec3(.77,.53,.51),front*(1.-smoothstep(.015,.018,mr)));
  col+=(hash(gl_FragCoord.xy)-.5)*.024;
  pixel=vec4(clamp(col,0.,1.),1.);
}
