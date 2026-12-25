#version 300 es
precision highp float;
uniform float t,power,beatGlow;
uniform vec3 dye;
uniform bool light;
out vec4 frag;
#include <cueField>
float bell(float x){return exp(-x*x);}
float silk(float d){
 d=abs(d);
 return .58*exp(-d*152.)+.37*exp(-d*39.)+.12*exp(-d*12.);
}
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
void main(){
 float j=step(420.,gl_FragCoord.x),dir=j*2.-1.;
 vec2 p=gl_FragCoord.xy/vec2(420.,452.)-vec2(j+.5,.5);
 float phase=cue.y;
 int mode=int(cue.x);
 float k=cue.z;
 vec3 gold=vec3(1.,.62,.063),ice=vec3(.048,.48,1.);
 vec3 col=vec3(0.);
 float l=length(p);
 float a=atan(p.y,p.x);
 vec2 grain=p*5.+vec2(dir,t);
 float n=noise(grain)-.5;
 if(!light)n+=.39*(noise(grain*3.1+t)-.5)+.19*(noise(grain*8.9)-.5);
 float u=p.y+.058*n;
 float x=p.x+.084*n;
 float ang=a+t*dir;
 if(mode==CHALLENGE||mode==ROYAL){
   // Interweave the two strands. Alternate the brighter strand at crossings.
   float theta=dir*(u*8.+t*3.);
   float braid=.26*sin(theta);
   for(int i=0;i<5;i++){
     float b=float(i)-2.;
     float d=.024*b*sin(theta*1.41+t)+.008*b;
     col+=gold*silk(x-braid+d)*(.29+.132*cos(theta));
     col+=ice*silk(x+braid+d)*(.28-.13*cos(theta));
   }
   float tier=mode==CHALLENGE?1.:cue.w;
   col*=tier;
   col+=dye*(.3+.38*(1.-tier))*silk(l-.28-.11*sin(ang*2.+t)-n*.075);
   if(k>.44)col+=gold*tier*.44*silk(l-.34-.046*cos(3.*ang)-n*.05);
   if(k>.8)col+=ice*tier*.6*silk(l-.43+.041*sin(5.*ang)-n*.042);
 }
 if(mode==UPGRADE){
   // Curl the advancing crest around its lip, then let spray settle in its wake.
   vec2 d=p-vec2(dir*(.39-.88*phase),.62-1.42*phase);
   float curl=dir*4.85*exp(-13.*dot(d,d));
   float wave=sin(curl)*d.x+cos(curl)*d.y+.068*sin(9.*p.x+t*3.)+.093*n;
   float foam=smoothstep(.04,.4,noise(grain*7.)-.4);
   vec3 surf=mix(vec3(.026,.62,1.),dye,.37);
   col+=surf*(silk(wave)+.68*silk(wave-.053)+.38*silk(wave-.108));
   col+=vec3(.78,1.,1.)*(.44+foam)*bell(wave*18.);
   col+=surf*(.21+.23*n)*smoothstep(-.02,.08,wave);
   col+=ice*.4*silk(x-.23*sin(9.*u-4.*t));
 }else if(mode==ZEST||mode==ROYAL){
   float heat=mode==ZEST?1.:1.-cue.w;
   float bolt=x+.13*sin(9.*u+4.*t)+.026*sin(38.*u+18.*t)+.052*(noise(vec2(u*88.,floor(t*8.)))-.5);
   float arc=silk(bolt)+.54*silk(bolt+.23*(u-.1)+.035*sin(u*23.));
   col+=heat*(vec3(1.,.92,.48)*arc*(.54+beatGlow)+dye*.5*silk(sin(ang*2.+l*16.)*.13+n*.16));
 }else if(mode==CONCENTRATE){
   float waist=mix(.37,.042,smoothstep(.03,.54,phase));
   float throat=waist+.85*u*u;
   col+=dye*(silk(abs(x)-throat)+.36*silk(abs(x)-throat*.76)+.44*bell(10.*x)*smoothstep(.42,.64,phase));
 }else if(mode==BASKET){
   vec2 d=p-vec2(0.,.31-.53*phase+.3*phase*phase);
   float petals=.057*cos(atan(d.y,d.x)*6.+t);
   col+=dye*(silk(length(d)-.55*phase+petals+n*.063)+.46*silk(length(d)-.38*phase-petals));
 }else if(mode==WILD){
   float cut=x+.13*sin(5.*t);
   col+=mix(dye,vec3(1.,.44,.75),step(0.,cut))*silk(abs(cut)-.17-.09*sin(12.*u+sign(cut)*5.*t));
   col+=dye*.36*silk(cut);
 }else if(mode==FLAVOR){
   for(int i=0;i<4;i++){
     float k0=float(i);
     col+=mix(dye,vec3(.44,1.,.94),k0*.23)*.51*silk(u+.035*k0+.15*sin(x*11.+dir*t*5.+k0*.68));
   }
 }else if(mode==LEGENDARY||mode==PRESS){
   vec3 hue=mode==LEGENDARY?gold:mix(ice,vec3(1.,.06,.53),j);
   col+=hue*(silk(x-.23*sin(u*8.+t*3.))+.55*silk(l-.32+.087*sin(3.*ang)+n*.06));
 }
 frag=vec4(col*(.72+.29*k+.28*beatGlow),1.);
}
