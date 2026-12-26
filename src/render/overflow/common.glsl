#version 300 es
precision highp float;
precision highp int;
uniform sampler2D game,grit,scene,finalScene;
uniform vec3 fruit;
uniform vec2 res,eye;
uniform vec4 panes[5];
uniform float t,impact[5];
const float TAU=6.28318530718;
const vec3 gold=vec3(1.,.72,.045),ice=vec3(.46,.79,1.);
float sat(float v){return clamp(v,0.,1.);}
float G(float r){return exp(-r*r);}
float hash(float n){return fract(sin(n*43.734+12.1)*12453.412);}
float n(vec2 p){return textureLod(grit,p/256.,0.).r;}
float noise(vec2 p){vec2 f=fract(p);return n(floor(p)+f*f*(3.-2.*f)+.5);}
float fBm(vec2 p){
 mat2 R=mat2(1.59,1.26,-1.26,1.59);
 return .53*noise(p)+.275*noise(R*p)+.14*noise(R*R*p)+.055*noise(R*R*R*p);
}
// Only incoming streams and drops change hue. The pool is gold from the first frame.
vec3 pigment(float y){
 return mix(fruit,gold,smoothstep(panes[4].y-24.,panes[4].y+14.,y));
}
vec2 screen(vec2 p){return vec2(2.,-2.)*(p/res-.5);}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float paneEdge(vec2 p,vec4 box){
 float radius=min(min(box.z,box.w)*.25,res.y>res.x?24.:31.);
 vec2 q=abs(p-box.xy-box.zw*.5)-box.zw*.5+radius;
 return length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
}
float fill(int j){
 if(j==4)return mix(res.y>res.x?.244:.36,1.,smoothstep(.82,1.74,t))*(1.-smoothstep(2.04,3.54,t));
 return smoothstep(.04,.73,t)*(1.-smoothstep(.15,j==0?.86:1.59,t-impact[j]));
}
float surface(float x,int j){
 vec4 b=panes[j];float a=t-impact[j],f=fill(j);
 float u=(x-b.x)/b.z,dx=u-(j==1?.68:j==3?.29:.5);
 float wave=.044*sin(x*.023+t*5.+sin(x*.037-t*2.7))+.024*sin(27.*u-6.2*t)+.014*sin(x*.079-7.*t);
 float hole=(j==2?.43:.23)*G(dx/.144)+.095*G(dx/.32);
 float shock=.13*sin(x*.031+11.*a)*smoothstep(0.,.21,a)*exp(-2.*abs(a));
 float fold=sin(3.14159*f)*smoothstep(0.,.53,a);
 if(j==4){
   float dist=(eye.x-x)/b.w;
   hole=.48*G(dist/.103)-.25*G(dist/.28)+1.2*smoothstep(2.35,3.18,t)*smoothstep(.35,5.,abs(dist));
   wave+=smoothstep(.38,1.3,t)*(.055*sin(17.*dist+t*7.)+.026*cos(x*.047-t*10.));
 }
 return b.y+b.w*(1.12-.96*f+f*wave+fold*hole+shock);
}
vec3 glassLight(vec3 N,vec2 p){
 vec3 r=reflect(vec3(0.,0.,-1.),N);
 float f=.26+.74*pow(1.-abs(N.z),3.);
 float a=atan(r.y,r.x+.00001);
 float line=G((r.y+.53-.075*sin(4.*r.x+2.*p.x))/.072);
 float blue=G((r.x+.66)/.115)*smoothstep(-.5,.9,r.y);
 float side=G((r.y-.72)/.18);
 return (vec3(1.7,1.65,1.32)*line+ice*blue+vec3(1.,.4,.11)*side)*f+
 vec3(.55,.7,.87)*.12*smoothstep(-.6,.7,sin(7.*a+sin(p.y*6.)));
}
