#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uPointer;
uniform float uTime;
uniform float uSeed;
out vec4 pixel;

const float tau=6.283185307;
float dust(vec2 p){
    uvec2 k=uvec2(ivec2(p));
    uint m=k.x*334214467u+k.y*82618513u+uint(uSeed);
    m=(m^(m>>15))*1566083941u;
    return float(m^(m>>13))/4294967296.;
}
float haze(vec2 p){
    vec2 v=floor(p), w=fract(p);
    w*=w*(3.-2.*w);
    return mix(mix(dust(v),dust(v+vec2(1,0)),w.x),
               mix(dust(v+vec2(0,1)),dust(v+1.),w.x),w.y);
}
float gauss(float x){return exp(-x*x);}
vec2 slope(float h,float dx){
    return vec2(dFdx(h),dFdy(h))/dx;
}
void main(){
    float cycle=tau*fract(uTime/6.);
    vec2 wave=vec2(cos(cycle),sin(cycle));
    vec2 uv=gl_FragCoord.xy/uSize;
    float rad=min(.39*uSize.y,.289*uSize.x);
    float dx=1./rad;
    vec2 p=(gl_FragCoord.xy-uSize*vec2(.661,.508))*dx;
    vec3 lamp=normalize(vec3((uPointer-.5)*3.4+vec2(-.41,.13)+.16*wave,.87));
    vec3 halfDir=normalize(lamp+vec3(0,0,1));
    float cloud=haze(p*3.2);
    float sand=haze(p*43.);
    float grain=dust(gl_FragCoord.xy);
    float rock=.48*cloud+.23*haze(p*10.+cloud)+.17*sand+.12*grain;
    vec3 stoneN=normalize(vec3(-slope(rock*.047,dx),1));
    float wet=pow(max(0.,dot(stoneN,halfDir)),25.);
    vec3 stone=vec3(.012,.022,.030)*(.12+rock*rock*1.3+wet*.65+grain*.19);
    stone*=.16+.84*smoothstep(.24,.61,uv.x);
    stone*=.18+.82*smoothstep(.92,1.26,length(p+.14*lamp.xy));

    // Follow rays from the high point to the lip of the shell.
    vec2 peak=vec2(-.234,.205);
    vec2 d=p-peak;
    float l=max(length(d),.0001);
    vec2 v=d/l;
    float a=atan(d.y,d.x+float(d.x==0.)*.00001);
    float b=dot(v,peak);
    float radius=sqrt(1.-dot(peak,peak)+b*b)-b;
    float r=l/radius;
    r*=1.+.027*sin(3.*a+.9)+.019*sin(5.*a)+.011*sin(9.*a+1.7);
    float phase=22.*a+1.25*sin(a*4.)+.5*sin(a*7.)+1.8*r+.2*cloud;
    float ridges=smoothstep(.02,.18,l);
    float rib=.5+.5*cos(phase);
    float flute=ridges*(rib*rib+.15*cos(phase*3.));
    r*=1.-.025*flute;
    float edge=max(.001,dx*1.25);
    float mask=1.-smoothstep(1.-edge,1.+edge,r);
    float age=r+.014*sin(phase)*ridges+.009*(sand-.5);
    float rings=gauss((age-.39)*57.)+.6*gauss((age-.449)*114.)
               +gauss((age-.694)*49.)+.8*gauss((age-.911)*72.);
    float striae=sin(128.*age+3.*cloud);
    float h=.64*(1.-r*r*.36-.64*r)+.024*flute+.005*rings+.002*striae+.003*sand;
    // Smooth cone slope and radial ribs in a local polar basis.
    vec2 tangent=vec2(-v.y,v.x);
    float corrugation=(.54*rib*sin(phase)+.09*sin(3.*phase))*ridges;
    vec2 cone=v+tangent*dot(tangent,peak)/(radius+b);
    vec2 gradient=(.38+.57*r)*cone/radius+tangent*corrugation
                  +(.085*striae+.04*(sand-.5))*v;
    vec3 n=normalize(vec3(gradient,1.));
    float key=max(dot(n,lamp),0.);
    float glint=max(dot(n,halfDir),0.);
    float lip=gauss((r-.989)*58.);
    float frost=pow(1.-n.z,3.);
    float tint=.18+.57*rib+.17*striae+.3*cloud;
    vec3 shell=mix(vec3(.002,.024,.11),vec3(.012,.34,.61),tint*.71);
    shell*=.17+.99*key;
    shell+=vec3(.01,.32,.46)*(lip+.45*gauss((r-.84)*6.)*(1.-key)+frost);
    shell+=vec3(.28,.54,.57)*gauss(l*9.);
    vec3 metal=vec3(1.,.295,.086)*(.54+key+.34*grain);
    shell=mix(shell,metal,min(1.,rings));
    vec2 beneath=p+max(0.,h)*refract(vec3(0,0,-1),n,.71).xy;
    float path=dot(beneath,vec2(.73,.61))+.142*sin(4.*beneath.x+cycle)
               +.08*sin(7.*beneath.y-cycle)-.34*wave.x-.24*lamp.x;
    shell+=vec3(.14,.69,.92)*(.86*gauss(path*19.)+.21*gauss(path*6.))*(.3+.7*key);
    shell+=vec3(.83,.96,1.)*(1.3*pow(glint,104.)+.085*pow(glint,15.));
    vec3 rgb=mix(stone,shell,mask);
    rgb=max(rgb,vec3(0.));
    pixel=vec4(pow(rgb/(1.+rgb),vec3(.45455)),1.);
}
