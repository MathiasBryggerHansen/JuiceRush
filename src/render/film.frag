#version 300 es
precision highp float;
uniform sampler2D field;
uniform float t, power;
uniform vec3 dye;
uniform float shock,heat;
flat in vec4 info;
flat in float opacity;

in vec2 uv;
out vec4 frag;
const vec2 size=vec2(840.,452.);
float g(float x){return exp(-x*x);}
float spot(vec2 p, vec2 extent){
  vec2 q=p/extent;
  return exp(-dot(q,q));
}
vec3 spectrum(float u){
  vec3 tone=clamp(abs(fract(u+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);
  return .035+.965*tone*tone;
}
// The softbox lights reflected in the film stay fixed as the bubble rolls.
float softbox(vec3 ray,vec3 look,vec2 span){
  vec3 north=normalize(look);
  vec3 right=normalize(cross(north,vec3(0.,1.,0.)));
  vec3 up=cross(north,right);
  vec2 q=vec2(dot(ray,right),dot(ray,up))/span;
  return smoothstep(.1,.45,dot(ray,north))*(1.-smoothstep(.76,1.12,max(abs(q.x),abs(q.y))));
}
void main(){

  float seed=info.w;
  vec2 p=uv;
  float radius=info.z;
  float a=atan(p.y,p.x);
  float distortion=.022*smoothstep(6.,65.,radius);
  float undulation=distortion*(sin(a*3.+t*4.5+seed*17.)+.38*cos(a*5.-3.3*t+seed*15.));
  p*=1.+undulation;
  float r=length(p);
  float aa=clamp(.94/radius,.005,.39);
  if(r>1.10) discard;

  vec3 base=info.x<420.?vec3(.08,.72,1.):vec3(.95,.19,1.);
  vec3 ink=mix(mix(spectrum(seed),base,.68),dye,min(.98,power+.4*heat));
  if(r>=1.){
    frag=vec4(ink,opacity*(.11+.10*power)*g((r-1.)*28.));
    return;
  }
  float nz=sqrt(max(0.,1.-r*r));
  vec3 n=vec3(p,nz);
  vec3 incident=vec3(0.,0.,-1.);
  vec3 ray=reflect(incident,n);
  float fresnel=.022+.978*pow(1.-nz,5.);
  // Two interfaces in a water film. Thickness varies as the film drains.
  float thickness=400.+124.*p.y+42.*sin(4.4*p.y+sin(2.4*p.x+t+seed*3.)+t*.89)
     +31.*sin(13.*nz-1.6*t+p.x*2.7)+86.*sin(7.*seed);
  vec3 transmitted=refract(incident,n,1./1.333);
  float path=2.*1.333*thickness*abs(dot(n,transmitted));
  vec3 interference=.5-.5*cos(6.283185*path/vec3(650.,537.,447.));
  vec3 film=mix(ink,interference,.62);
  // Transmitted rays stay nearly straight through the center, bending near the rim.
  vec2 origin=vec2(info.x,size.y-info.y);
  vec2 bent=origin+radius*(p+.76*transmitted.xy*(1.-nz));
  float panel=step(420.,info.x)*.5;
  vec3 back=texture(field,clamp(bent/size,vec2(panel+.003,.003),vec2(panel+.497,.997))).rgb;
  vec2 reflected=origin+radius*ray.xy*1.62;
  vec3 reflection=texture(field,clamp(reflected/size,vec2(panel+.003,.003),vec2(panel+.497,.997))).rgb;
  vec3 col=back*(.96-.25*r)+ink*(.045+.102*r*r);
  col+=reflection*(.085+.54*pow(r,4.));
  col=mix(col,film*(.76+.74*reflection),.58*fresnel);
  float lightPhase=.055*sin(t*1.83+seed*31.);
  vec3 key=vec3(-.72+lightPhase,.9,-.09);
  float strip=softbox(ray,key,vec2(.42,.091));
  float second=softbox(ray,key+vec3(.06,.04,.235),vec2(.21,.036));
  float dotlight=pow(max(0.,dot(ray,normalize(vec3(.74,.52,.13)))),105.);
  float lower=softbox(ray,vec3(.2,-.9,-.5),vec2(.58,.061));
  float edge=g((r-.987)*110.)*(.54+.46*cos(4.*a+1.23));
  col+=film*(.26*g((r-.85)*14.)+.57*g((r-.965)*35.));
  col+=interference*(.36*g((r-.908)*44.)+.19*g((r-.82)*29.))*(.62+.38*sin(4.*a+t));
  col+=vec3(.88,.96,1.)*(strip*.91+second*.64+.72*lower+dotlight*1.61+edge*.94);
  col+=vec3(.72,.94,1.)*.39*pow(max(0.,dot(ray,normalize(key))),8.);
  col+=.9*vec3(.9,.95,1.)*spot(p-vec2(-.18,-.744),vec2(.045,.037));
  col+=vec3(.7,.82,.98)*g((r-.93)*65.)*pow(max(0.,sin(a+.45)),5.);
  col+=ink*(.32+.25*power)*spot(p-vec2(.07,.77),vec2(.49,.12));
  col+=dye*(.13*heat+.28*shock)*g((r-.91)*12.);
  if(radius<6.)col+=ink*.53+vec3(.68)*g(r*3.);
  frag=vec4(col,opacity*(1.-smoothstep(1.-aa,1.,r)));
}
