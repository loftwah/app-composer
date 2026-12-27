#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPointer;
uniform float uTime;
uniform float uSeed;
out vec4 pixel;

const float tau=6.28318530718;
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float hash(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float bloom(float d,float k){return exp(-k*abs(d));}

// A cluster of radiolarians. Each chamber bends the bands behind it.
vec3 colony(vec2 p,vec2 light,float t,float seed){
  float r=length(p), a=atan(p.y,p.x);
  float lobe=cos(a*9.+.2*sin(t))*0.025+cos(a*18.)*.006;
  float edge=r-.32-lobe;
  float inside=1.-smoothstep(-.002,.002,edge);
  float z=sqrt(max(.0,1.-min(1.,r*r*8.95)));
  vec3 n=normalize(vec3(p*3.,.09+z));
  vec3 lamp=normalize(vec3(light,1.1));
  float spec=pow(max(.0,dot(n,normalize(lamp+vec3(0,0,1)))),84.);
  float film=5.8*z+2.*dot(n,lamp)+.45*sin(t+3.*a)+seed;
  vec3 rainbow=.54+.46*cos(film+vec3(0,2,4));
  vec3 body=mix(vec3(.005,.052,.105),rainbow*.63,.21+.79*pow(1.-z,2.));
  vec2 q=p*turn(.11*sin(t+seed));
  for(int i=0;i<3;i++){
    float f=float(i);
    float count=9.+9.*f;
    float phi=tau/count;
    float angle=atan(q.y,q.x)+f*.23+.08*cos(t+f);
    float local=mod(angle+.5*phi,phi)-.5*phi;
    vec2 v=vec2(cos(local),sin(local))*r-vec2(.117+.076*f,0.);
    v.x*=.77;
    float d=length(v)-(.033-.004*f);
    body=mix(body,vec3(.005,.043,.079),1.-smoothstep(-.006,-.001,d));
    body+=(vec3(.18,.89,.86)+rainbow*.5)*(.62*bloom(d,380.)+.20*bloom(d,90.));
    body+=vec3(.88,.56,.22)*bloom(length(v-light*.005)-.006,190.);
  }
  float spokes=pow(.5+.5*cos(a*27.+.85*sin(19.*r-t)),16.);
  body+=vec3(.05,.29,.25)*spokes*smoothstep(.08,.28,r);
  body+=vec3(.95,.36,.15)*(.95*bloom(r-.063,250.)+.5*bloom(r,32.));
  body+=rainbow*bloom(edge+.016,190.)+.84*spec;
  float ray=pow(.5+.5*cos(a*54.+.8*sin(15.*r-t)),22.);
  vec3 fringe=vec3(.16,.64,.79)*ray*exp(-max(0.,edge)*29.);
  vec3 ring=mix(vec3(.4,1.,.98),rainbow,.42)*(.97*bloom(edge,370.)+.44*bloom(edge,44.));
  return mix(fringe,body,inside)+ring;
}
void main(){
  float t=tau*uTime/6.;
  vec2 p=(gl_FragCoord.xy-.5*uSize)/min(uSize.x,uSize.y);
  vec2 light=(uPointer-.5)*2.;
  float seed=fract(uSeed*.618034)*tau;
  vec2 drift=vec2(cos(t+seed),sin(t));
  float fog=noise(4.*p+drift*.18+seed);
  vec3 col=mix(vec3(.006,.014,.054),vec3(.01,.22,.28),fog*fog*.72);
  col*=1.-.57*smoothstep(.3,1.,length(p));
  for(int j=0;j<3;j++){
    float f=float(j);
    vec2 q=(p+.015*drift+light*.007*f)*(8.+6.*f)+seed;
    float k=hash(floor(q));
    col+=vec3(.17,.77,.79)*bloom(length(fract(q)-.5),35.+k*54.)*step(.73,k);
  }
  vec2 c=p-.025*drift;
  col+=colony((c-vec2(.46,.29))*2.45,light,t,seed+.4)*.53;
  col+=colony((c+vec2(.44,.31))*1.93,light,t,seed+2.)*.68;
  col+=colony(c*turn(.05*cos(t)+seed),light*turn(.05*cos(t)+seed),t,seed);
  col+=(hash(gl_FragCoord.xy)-.5)*.021;
  pixel=vec4(clamp(col,0.,1.),1.);
}
