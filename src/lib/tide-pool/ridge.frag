#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPointer;
uniform float uTime;
uniform float uSeed;
out vec4 pixel;
const float tau=6.28318530718;
float hash(float x){return fract(sin(mod(x,456.7)*12.989)*4167.31);}
float noise(float x){
  float i=floor(x);
  return mix(hash(i),hash(i+1.),smoothstep(0.,1.,fract(x)));
}
float mountain(float x){
  return noise(x)*.52+noise(x*3.)*.20+noise(x*8.)*.10+noise(x*18.)*.07+noise(x*36.)*.035;
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*uSize)/min(uSize.x,uSize.y);
  p=floor(p*224.)/224.;
  float t=uTime*tau/6.;
  float seed=uSeed*.61;
  vec2 sun=vec2((uPointer.x-.5)*.42,.196+(uPointer.y-.5)*.22);
  float water=-.225;
  float ry=water-p.y;
  bool lake=ry>0.;
  float phase=noise(floor(p.y*393.)+seed)*tau;
  float ripple=sin(52.*p.x+phase+t)*cos(12.*p.x+phase-2.*t);
  if(lake){
    p.y=water+.106+ry*1.43+.04*ripple;
    p.x+=ripple*.087;
  }
  vec3 col=mix(vec3(1.,.64,.37),vec3(.23,.09,.50),smoothstep(-.14,.55,p.y));
  float d=length(p-sun);
  col+=vec3(.23,.13,.05)*exp(-5.*d);
  if(d<.105)col=vec3(1.,.945,.677);
  for(int i=0;i<7;i++){
    float j=float(i);
    float x=p.x+.09*cos(t+j)+seed;
    float y=.12+.061*j+hash(j+seed)*.045;
    float s=mountain(x*2.+j*19.)*.091-.04;
    if(p.y>y&&p.y<y+s)col=mix(vec3(.97,.25,.48),vec3(1.,.66,.4),step(p.y-y,.006));
  }
  for(int i=0;i<5;i++){
    float j=float(i);
    float x=(p.x+(uPointer.x-.5)*j*.062)+j*20.+seed;
    float top=.125-.069*j-.26*mountain(3.6*x)+.17*abs(p.x);
    vec3 land=mix(vec3(.66,.23,.41),vec3(.035,.031,.16),j*.245);
    if(i==4){
      float f=x*39.;
      float tree=.045+.125*hash(floor(f));
      float y=(p.y-top)/tree;
      if(y>0.&&y<1.&&abs(fract(f)-.5)<(.4-.3*y)*(.6+.5*fract(3.*y)))col=land;
    }
    if(p.y<top){
      col=land;
      if(i<3&&p.y>top-.009-.02*noise(120.*x)&&mountain(3.6*x+.04)>mountain(3.6*x))col+=vec3(.26,.18,.12);
    }
  }
  if(lake){
    col=mix(col,vec3(.20,.052,.34),.33);
    if(abs(p.x-sun.x)<.10+.06*ripple&&ripple>.08)col=mix(vec3(1.,.42,.22),vec3(1.,.89,.49),ripple);
    else if(ripple>.7)col+=vec3(.26,.11,.14);
  }
  pixel=vec4(col,1.);
}
