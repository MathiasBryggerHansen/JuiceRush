#version 300 es
precision highp float;
uniform float t,power,finishAt,scale,beat;
#include <pumpJet>
uniform float legendary;
uniform float flowing;
uniform vec4 trailingJet;
uniform highp sampler2D velocity;
out vec4 frag;
#define S smoothstep
#define TAU 6.2831853
float sq(float a){return a*a;}
float g(float a){return exp(-a*a);}
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 f=fract(p);vec2 i=floor(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float fbm(vec2 p){
 mat2 m=mat2(1.63,1.21,-1.21,1.63);
 if(scale<.75)return .61*noise(p)+.39*noise(m*p);
 return .53*noise(p)+.266*noise(m*p)+.134*noise(m*m*p)+.07*noise(m*m*m*p);
}
vec3 chroma(float u){
 vec3 tone=clamp(abs(fract(u+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);
 return .017+.98*pow(tone,vec3(1.42));
}
void main(){
 vec2 p=gl_FragCoord.xy/scale;
 vec4 current=vec4(0.);
 float foamTrail=0.;
 vec3 foamInk=vec3(0.);
 if(flowing>.5){
   current=texture(velocity,p/vec2(1862.,846.));
   vec2 drift=current.xy*(.035+.019*power);
   // Refract the base pattern without moving the cabinet masks or fruit.
   p-=drift*vec2(1.,.68);
 }
 if(legendary<.5 && abs(gl_FragCoord.y/scale-715.)<88. && jet.x>2.88){
   vec2 point=gl_FragCoord.xy/scale;
   Jet j=jetShape(point,jet);
   foamInk=jetInk(point.x-931.,j.u/max(1.,j.tip),j.pulse);
   float gap=jetDistance(j);
   // The glass also samples inside the jet. Taper refraction to zero
   // across the centerline so the two sides meet without a seam.
   vec2 n=jetNormal(j,sign(point.x-931.))*S(-max(1.,j.radius),0.,gap);
   float push=jetFade()*bellJet(max(0.,gap)/32.);
   // Displace the surface texture around the stream. The grid transports
   // the disturbed dye after contact, including when a pulse has passed.
   p-=n*push*j.radius*.52;
   if(flowing>.5){
     p-=jetFade()*current.xy*vec2(.036,.054);
     foamTrail=smoothstep(.45,1.28,current.z)*(1.-S(.88,1.55,t-finishAt));
   }else{
     // Without a pressure grid, sample the outline a short time earlier
     // for the roll of water returning behind the crest.
     Jet trail=jetShape(point,trailingJet);
     float curl=trail.pulse*bellJet((jetDistance(trail)-6.)/16.)*jetFade();
     float speed=wallSpeed(point,j);
     p-=n*(push*speed*.048-10.*curl);
     foamTrail=push*abs(speed)/650.+curl;
   }
   p.y=max(p.y,619.);
 }
 if(legendary>.5 && p.x>460. && p.x<1400. && p.y>155. && p.y<618.){frag=vec4(0.);return;}
 vec2 v=(p-vec2(931.,383.))/421.;
 float k=pow(.5+.5*cos(TAU*(t-finishAt)/beat),4.);
 float phase=1.23*t+.75*power+.075*sin(t*8.);
 vec2 uv=v;
 float d=length(v);
 float polar=atan(v.y,v.x);
 float roll=.40*sin(uv.x*3.1+phase+.57*cos(4.4*uv.y+phase));
 vec2 q=vec2(uv.x+.108*sin(uv.y*4.+phase)+.1*roll,uv.y+phase*.76+.22*roll);
 float n=fbm(q*2.7+vec2(.57*phase,0.));
 float m=fbm(q*vec2(4.,2.)+vec2(n*2.5,-phase*.22));

 float hue=.80+.25*v.x+.16*sin(.96*v.y*5.+v.x*3.2+t*1.72)+.32*n+.41*m-.26*t;
 vec3 tint=mix(chroma(hue),juice[int(clamp(floor(p.x/621.),0.,2.))],.25);
 vec3 lightcol=chroma(hue+.08);
 vec3 col=vec3(.017,.004,.081)+.093*tint+vec3(.048,0.,.118)*n;
 if(p.y<155.||p.y>618.){
   float y=p.y<155.?(p.y-76.)/125.:(p.y-714.)/171.;
   float x=(p.x-931.)/175.;
   for(int i=0;i<3;i++){
    float j=float(i);
    float bx=x+(1.36+j*.29)*t*(i==1?-1.:1.);
    if(legendary>.5)bx=abs(x)-t*1.37-j*.17;
    float surge=y-.10*j+.14+.19*sin(bx*1.64+.47*m+j)+.109*cos(bx*3.44+1.3*n);
    vec2 cur=vec2(mod(bx+1.55,3.1)-1.55,surge);
    surge=(turn(-3.1*exp(-11.*dot(cur,cur)))*cur).y;
    float surface=surge+.071*(m-.5)+.038*sin(bx*5.+n*9.);
    float foam=fbm(vec2(bx*2.7+1.5*m,surface*15.+n*3.));
    vec3 ink=chroma(.54+.111*x+.15*j+.08*t+.14*n);
    col=mix(col,ink*(.16+.63*foam+.31*m)+vec3(.016,.006,.064),.86*S(-.016,.03,surface));
    col+=ink*(.43*g(surface*10.)+.65*g(surface*27.));
    col+=vec3(.69,.78,1.)*g(surface*110.)*(.52+foam);
    col+=ink*.26*g((foam-.56)*22.)*g(surface*4.);
   }
   col*=.29+.71*S(.35,2.15,abs(x));
 }else if(p.x<460.||p.x>1400.){
   float side=p.x<460.?1.:-1.;
   vec2 f=(p-vec2(side>0.?232.:1624.,382.))/218.;
   if(legendary>.5){
    vec2 v2=f+.09*vec2(cos(phase),sin(phase));
    float rr=length(v2);
    float theta=atan(v2.y,v2.x)*side+9.*exp(-rr*1.58)-t*2.22;
    float curl=sin(theta*3.+.84*n+2.*m);
    float edgeLight=g((curl+.24)*13.);
    col=.54*chroma(.39+.28*side+.14*sin(theta+t))*(.63+.62*curl);
    col+=.48*chroma(.17+.37*side+.16*cos(theta*2.))*(g(curl*2.9)+edgeLight);
    col+=.46*vec3(.79,.95,1.)*edgeLight;
    float streak=fbm(vec2(7.*curl+3.*m,rr*10.-phase));
    col+=vec3(.42,.36,.19)*(.16+.84*streak)*(.52+.48*cos(theta*3.+4.*n));
    col+=vec3(.52,.63,.37)*g((streak-.57)*28.)*g(curl*2.7);
    col*=.18+.82*S(.04,.37,rr);
   }else{
   float x=f.x+.21*sin(f.y*4.4+phase*2.1)+.09*sin(f.y*7.+phase*1.33);
   float path=x+.59*(n-.5)+.3*(m-.5);
   vec3 a=chroma(.51+.17*path+.18*side+.14*sin(phase*.48+f.y*2.));
   float flow=fbm(vec2(path*5.7,f.y*1.9+phase*2.02)+.52*m);
   col+=a*(.06+.71*flow)*(.72+.38*sin(path*7.+phase+4.*n));
   col+=tint*g((flow-.58)*7.)*(.23+.43*m);
   col+=lightcol*(.66*g((flow-.615)*74.)+.52*g((flow-.735)*39.));
   col+=vec3(.52,.92,1.)*.39*g((flow-.607)*128.);
   }
   col*=.62+.38*g(f.x);
 }else{
   float twist=polar-.75*d+.2*sin(t*3.)+.15*m;
   float rays=fbm(25.*vec2(cos(twist),sin(twist))+vec2(d*2.8-6.*t,0.));
   float crease=g((rays-.62)*21.);
   float shine=pow(max(0.,rays+.21),5.)*.46+.29*crease;
   col+=chroma(.54+.19*cos(2.*polar+.85*t)+.06*n)*(.09+shine)*S(.12,.95,d);
   col+=tint*.34*g((fract(d*1.34-t*1.55)-.5)*16.)*S(.12,1.1,d);
   col*=.48+.38*S(.25,1.,abs(v.y));
 }
 if(p.x>470. && p.x<1392. && p.y>201. && p.y<600.){
    float ring=fract(d*1.52-t*(1.12)-power*.33);
    col+=.28*power*chroma(.39+.43*cos(polar)+.17*t)*g((ring-.55)*26.);
    float streak=pow(max(0.,sin(44.*polar+1.6*sin(t*2.7)+d*4.)),14.);
    col+=streak*chroma(.65+.2*cos(polar)+.24*t)*S(.18,.92,d)*(.09+.45*power*power);
 }
 float pause=g((t-finishAt+.34)/.23);
 float punch=g((t-finishAt-.035)/.14);
 col*=(.67+.26*power+.13*k)*(1.-.55*pause+.48*punch);
 if(flowing>.5){
   float gleam=length(vec2(dFdx(current.z),dFdy(current.z)));
   col+=lightcol*(.084*current.z+.3*min(1.,gleam*26.));
 }
 col+=foamTrail*(.32*foamInk+.045+.11*col);
 frag=vec4(col,1.);
}
