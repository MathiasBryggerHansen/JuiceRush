#version 300 es
precision highp float;
uniform highp sampler2D profileMap;
uniform vec4 clock;
in vec2 lens;
in vec2 point;
flat in vec4 bubbleData;
out vec4 color;
float G(float r){return exp(-r*r);}
vec4 profile(float x){
 float u=clamp(x*.5,0.,911.99);
 int i=int(u);
 return mix(texelFetch(profileMap,ivec2(i,0),0),texelFetch(profileMap,ivec2(i+1,0),0),fract(u));
}
vec3 neon(float x){
 vec3 blue=mix(vec3(.015,.84,1.),vec3(.39,.17,1.),smoothstep(80.,1010.,x));
 return mix(blue,vec3(1.,.026,.52),smoothstep(861.,1580.,x));
}
vec3 liquid(vec2 p,vec4 s){
 float x=p.x,v=p.y-s.x,t=clock.w;
 float dist=v*inversesqrt(1.+s.y*s.y);
 float glint=G((s.y+.17+.11*sin(.03*x-t))/.19);
 vec3 ink=neon(x);
 float wave=.5+.5*cos(.019*x+t*2.7+.036*v+1.23*sin(.036*x+.096*v-t*3.1));
 float ray=.5+.5*cos(.103*x+sin(.044*x+.09*v+t*3.9)*1.5+v*.046-t*.95);
 float under=smoothstep(-1.,1.,dist);
 vec3 c=vec3(.024,.014,.082);
 c+=ink*(.034+.21*G(dist/15.)+.38*G(dist/5.2));
 c+=under*ink*(.13+.095*wave+.19*G(v/29.)+.135*wave*ray*ray);
 c+=under*mix(ink,vec3(1.),.18)*(.1*glint+.16*s.z)*G(dist/11.);
 c+=mix(ink,vec3(1.),.46+.33*glint)*G(dist/(1.29+.34*glint))*(.58+.34*glint+.35*s.z);
 c+=vec3(.98,.95,1.)*G((dist+.6)/.83)*(.24+.55*glint+.27*s.z);
 return c;
}
void main(){
 vec4 s=profile(point.x);
 float depth=point.y-s.x;
 vec3 ink=neon(point.x);
 if(bubbleData.z<.1){
   float a=smoothstep(0.,15.,point.y);
   color=vec4(liquid(point,s)*a,a);
   return;
 }
 float r=length(lens);
 if(r>1. || depth<0.)discard;
 float z=sqrt(max(0.,1.-r*r));
 float R=bubbleData.z;
 float aa=min(.56,1.3/R);
 vec2 p=point-lens*R*z*.69;
 vec3 local=liquid(p,profile(p.x));
 vec3 n=vec3(lens,z);
 float a=bubbleData.w*(1.-smoothstep(1.-aa,1.,r))*smoothstep(.2,2.,depth);
 vec3 L=normalize(vec3(-.28+.65*sin(point.x*.069+clock.w),-.83,.77));
 float light=pow(max(0.,dot(n,L)),13.+R*1.6);
 float reflectLine=G((depth+2.55*R*lens.y*z)/(2.+.72*R));
 float rim=G((r-.78)/(.07+.56*aa))*(.33+.29*lens.y-.20*lens.x);
 vec3 c=local*(.49+.32*z)+ink*rim+mix(ink,vec3(1.),.65)*(light*1.67+reflectLine*.86+rim*.24);
 color=vec4(c*a,a);
}
