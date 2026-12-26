#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D bodies, fluid;
uniform vec2 extent;
uniform float time, power, impulse, dt;
uniform float finishAt;
uniform bool pump, flowing;
out vec4 state;
#include <cueField>
#include <pumpJet>
// Each bead keeps its position and velocity in row zero and its optical
// properties in row one. Recycle only after it has left the panel.
void deckBead(int i,vec4 s){
 float id=float(i-28);
 float side=mod(id,2.)*2.-1.;
 float bank=mod(floor(id*.5),2.)*2.-1.;
 float seed=fract(id*.618034);
 float r=2.+5.8*seed*seed;
 vec2 p=s.xy,v=s.zw;
 float x=abs(p.x-931.)-jetRoot();
 if(s.x==0. || x>jetRun()+115. || x< -20. || abs(p.y-715.)>90.){
   x=s.x==0.?fract(floor(id*.25)*.38197+seed*.25)*(jetRun()+45.):0.;
   p=vec2(931.+side*(jetRoot()+x),715.+bank*(19.+22.*seed));
   v=vec2(side*130.,0.);
 }
 vec2 flow=flowing?texture(fluid,p/extent).xy:vec2(0.);
 float returnFlow=3.*(715.+bank*(31.+15.*seed)-p.y);
 vec2 drift=vec2(side*(148.+86.*seed),returnFlow+14.*sin(time*6.+id));
 v+=dt*7.*(drift+.56*flow-v);
 p+=dt*v;
 Jet j=jetShape(p,jet);
 float gap=jetDistance(j)-r;
 float fade=jetFade();
 if(gap<22. && fade>0.){
   vec2 n=jetNormal(j,side);
   float push=wallSpeed(p,j)-dot(v,n);
   v+=n*max(0.,push)*fade*bellJet(max(0.,gap)/12.);
   p+=n*max(0.,1.-gap)*fade;
 }
 float a=fade*smoothstep(0.,45.,x-j.tail)*smoothstep(-36.,12.,j.tip-x)
             *(1.-smoothstep(66.,82.,abs(p.y-715.)));
 state=gl_FragCoord.y<1.?vec4(p,v):vec4(r,seed,a,1.+.08*sin(id+time*8.));
}
void main(){
 int i=int(gl_FragCoord.x), count=pump?28:textureSize(bodies,0).x;
 int halfCount=count/2, start=i<halfCount?0:halfCount;
 float j=float(start>0);
 vec4 s=texelFetch(bodies,ivec2(i,0),0), shape=texelFetch(bodies,ivec2(i,1),0);
 if(i>=count){deckBead(i,s);return;}
 vec2 p=s.xy,v=s.zw;
 float r=shape.x,seed=shape.y,z=shape.z,t=time;
 if(gl_FragCoord.y>1.){
   float goal=1.+.025*sin(5.*t+seed*37.)+clamp(.00000043*(v.y*v.y-v.x*v.x),-.08,.09);
   state=vec4(shape.xyz,mix(shape.w,goal,1.-exp(-dt*12.)));
   return;
 }
 float x=p.x,y=p.y;
 vec2 center=pump?vec2(mix(231.,1624.,j),382.):vec2(210.+420.*j,226.);
 vec2 current=flowing?texture(fluid,clamp(p/extent,vec2(.001),vec2(.999))).xy:vec2(0.);
 if(pump){
   float drift=sin(2.9*t+seed*6.28+y*.012);
   vec2 goal=vec2(97.*drift+59.*cos((y-center.y)*.026+t*3.),-105.-2.65*r);
   goal*=.8+.28*power+impulse;
   v+=dt*(8.8-r*.049)*(goal+current*.22-v);
   float d=x-center.x;
   v.x-=sign(d)*max(0.,abs(d)-188.)*dt*69.;
 }else{
   float phase=t*1.35+.47*j;
   float m=center.x+(213.-y)*.74+40.*sin(phase+y*.012)+23.*sin(t*.9+y*.023+j)+(2.*j-1.)*10.;
   float channel=exp(-(x-m)*(x-m)/7744.);
   float stream=20.+38.*channel+11.*sin(.024*(x-j*420.)+t*1.87+seed*3.);
   float drift=4.+channel*(31.+21.*cos(phase+y*.012))+15.*sin(y*.021+t*1.33+j+z*2.);
   if(flowing){stream=mix(stream,-current.y,.24);drift=mix(drift,current.x,.30);}
   float slip=v.y+stream;
   float gravity=249.*(.65+.54*z);
   float lift=sin(t*(6.6-r*.068)+seed*31.)*min(1.,r/19.)*68.;
   v.y-=dt*gravity*(1.+slip*abs(slip)/(88.*r+38.));
   v.x+=dt*(lift-(v.x-drift)*(2.45+5./(1.+r))+.4*(m-x)*channel);
 }
 if(cue.x>.5){
   vec3 field=circulation((p-center)/420.,j*2.-1.,t,impulse);
   // Light follows the same jets analytically, without the pressure grid.
   vec2 drift=flowing?mix(field.xy,current,.62):field.xy;
   v+=dt*(pump?7.2:4.7)*(drift-v);
 }
 // Jacobi contacts: each particle reads only the previous step.
 vec2 shift=vec2(0.);
 for(int k=0;k<72;k++){
   if(k>=halfCount)break;
   int other=start+k;
   if(other==i)continue;
   vec4 b=texelFetch(bodies,ivec2(other,0),0);
   vec4 body=texelFetch(bodies,ivec2(other,1),0);
   float reach=pump?(r+body.x)*.966:r+body.x+1.;
   vec2 d=b.xy-p;
   float dz=pump?0.:(body.z-z)*127.;
   float dist2=dot(d,d)+dz*dz;
   if(dist2>=reach*reach)continue;
   float dist=sqrt(max(.0001,dist2));
   vec2 normal=d/dist;
   float ratio=body.x*body.x/(r*r+body.x*body.x);
   if(pump)v-=normal*ratio*(2.8*(reach-dist)+.76*max(0.,dot(v-b.zw,normal)));
   else shift-=normal*ratio*min(1.,(reach-dist)*.27);
 }
 v=clamp(v,vec2(-1100.),vec2(1100.));
 p+=v*dt+shift;
 if(cue.x>.5){
   // Avoid stranding bubbles outside a tank during a long horizontal jet.
   float limit=pump?206.:201.;
   float xEdge=p.x-center.x;
   if(abs(xEdge)>limit){
     p.x=center.x+sign(xEdge)*limit;
     v.x=-sign(xEdge)*abs(v.x)*.42;
   }
   if(p.y>(pump?680.:520.))v.y=-abs(v.y);
 }
 if(pump&&p.y<64.){p.y+=636.;p.x=center.x+178.*cos(t*5.+seed*6.28);}
 if(!pump&&p.y< -65.){
   p.y=524.;p.x=j*420.+(r>16.?105.:52.)+(r>16.?103.:310.)*fract(sin(t+seed*17.)*734.3);
   v=vec2(0.,-15.);
 }
 state=vec4(p,v);
}
