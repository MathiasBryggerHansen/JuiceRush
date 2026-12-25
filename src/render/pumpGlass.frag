#version 300 es
precision highp float;
uniform float t, power, finishAt, cue;
uniform vec3 juice[3];
uniform vec3 hitAge; uniform float reelX;
uniform float drainAt;
uniform sampler2D field;
uniform float scale,beat;
uniform float legendary;
uniform vec3 centers;
out vec4 frag;
#define S smoothstep
#define TAU 6.283185307
float g(float x){return exp(-x*x);}
float box(vec2 p,vec2 size,float r){
 vec2 a=abs(p)-(size-r);
 return min(max(a.x,a.y),0.)+length(max(a,0.))-r;
}
vec3 chroma(float u){vec3 tone=clamp(abs(fract(u+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);return .025+.975*pow(tone,vec3(1.34));}
void main(){
 vec2 p=vec2(gl_FragCoord.x/scale,846.-gl_FragCoord.y/scale), res=vec2(1862.,846.);

 float u=t-cue;
 bool top=p.y<154.,bottom=p.y>618.,left=p.x<931.;
 bool side=!top&&!bottom;
 bool middle=side&&abs(p.x-931.)<468.;
 if(legendary>.5&&middle){frag=vec4(0.);return;}
 vec2 center=top?vec2(931.,75.):bottom?vec2(931.,715.):middle?vec2(931.,397.):vec2(left?231.:1624.,387.);
 vec2 halfbox=top?vec2(909.,60.):bottom?vec2(910.,82.):middle?vec2(456.,198.):vec2(201.,217.);
 vec2 q=p-center;
 vec2 v=q/halfbox;
 float edge=box(q,halfbox,top?26.:bottom?33.:middle?15.:35.);
 float phase=atan(v.y,v.x)/TAU;
 float bounce=pow(.5+.5*cos(TAU*(t-finishAt)/beat),4.);
 vec3 tone=chroma(.54+phase-.42*u+.00031*p.x);
 tone=mix(tone,juice[int(clamp(floor(p.x/621.),0.,2.))],.21);
 float wave=p.y+48.*sin(.013*p.x+u*5.2)+22.*cos(.033*p.x-u*8.6)+9.*cos(.056*p.x+u*7.8);
 float origin=length((p-vec2(reelX,572.))*vec2(.51,1.));
 float rise=(u*970.-.57*origin-.43*(753.-wave)-57.)/124.;
 float fall=((t-drainAt)*950.-wave)/129.;
 if(middle)fall=((t-drainAt-.11)*910.-wave+29.)/105.;
 if(legendary>.5){
   tone=mix(vec3(1.,.23,.01),vec3(1.,.81,.08),bounce);
   float rad=length(v);
   rise=(u-.56)*3.1+(rad-.69)+.15*sin(3.*phase*TAU+u*6.+rad*7.);
   fall=-2.;
 }
 float level=min(rise,-fall);
 float blend=S(-.25,.25,level);
 float front=g(level*4.);
 vec3 shock=vec3(0.);
 vec2 offset=vec2(0.);
 for(int i=0;i<3;i++){
  float dt=hitAge[i];
  if(dt>0.&&dt<1.){
   vec2 dv=p-vec2(centers[i],382.);
   float radius=dt*1530.+72.;
   float val=g((length(dv)-radius)/41.)*(1.-S(.08,.85,dt));
   shock+=juice[i]*val;
   offset+=normalize(dv)*val*sin((length(dv)-radius)*.067)*13.;
  }
 }
 float l=S(.0,.32,u)*(1.-S(drainAt+.50,drainAt+1.03,t));
 float track=fract(phase-.65*t);
 float flux=.39+.33*power+.28*sin(12.566*track)+.38*bounce;
 float spark=g((track-.5)*17.)+.32*g((track-.77)*20.);
 if(edge>0.||level<-.25||l<=0.){frag=vec4(0.);return;}
 vec2 uv=p/res;

 vec3 liquid=texture(field,uv+offset/res).rgb;
 vec3 blur=vec3(0.);
 if(scale>.74)for(int i=0;i<8;i++){
   vec2 dir=vec2(cos(float(i)*.7854),sin(float(i)*.7854));
   blur+=max(vec3(0),texture(field,uv+dir*6./res).rgb-.69);
   blur+=max(vec3(0),texture(field,uv+dir*13./res).rgb-.69)*.48;
 }
 liquid+=blur*.042;
 liquid+=vec3(.69,.85,.98)*(.065*g((v.x+.29*v.y+.59)*8.)+.085*g((v.x+.29*v.y+.43)*29.));
 liquid+=shock*(.20+.38*power);
 if(legendary>.5){
  float lum=dot(liquid,vec3(.58,.8,.41));
  liquid=vec3(.12,.001,.012)+vec3(1.47,.26,.014)*lum+vec3(.6,.81,.083)*max(0.,lum-.48)*1.8+vec3(.59,.63,.77)*max(0.,lum-1.);
 }
 if(bottom && legendary>.5)liquid*=.23+.77*S(240.,558.,abs(p.x-931.));
 else if(bottom)liquid*=1.-.52*g((p.y-712.)/43.)*S(2.64,3.01,t)*(1.-S(drainAt-.32,drainAt+.01,t));
 if(top)liquid*=1.-.84*g((p.x-931.)/306.);
 if(middle)liquid*=1.-.24*g((p.y-535.)/32.);
 vec3 col=liquid;
 col+=tone*(.71*front+.29*g(level*12.))+vec3(.94,.89,1.)*.96*g(level*33.);
 float line=g((edge+4.)/2.1);
 col+=(tone*(flux+.47*spark)+vec3(.35,.42,.55)*spark)*l*(line+.24*exp(edge*.056));
 col+=vec3(.86,.95,1.)*l*g(edge+4.)*(.46+.33*sin(31.4159*track));

 // Soft shoulder retains texture in bright liquid and highlights.
 col=min(col,vec3(.82))+.18*(1.-exp(-max(vec3(0.),col-.82)*5.56));
 float alpha=l*max(blend,front)*(1.-S(-1.6,0.,edge));
 frag=vec4(col*l*alpha,alpha);
}
