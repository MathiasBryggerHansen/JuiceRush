#version 300 es
precision highp float;
uniform sampler2D field, atlas;
uniform float t, power;
uniform vec3 juice[3], hitAge, stage, upcoming;
flat in vec4 info;
flat in float opacity;
flat in float row;
in vec2 uv;
out vec4 frag;
const vec2 size=vec2(1862.,846.);
float g(float x){return exp(-x*x);}
float spot(vec2 p, vec2 extent){
  vec2 q=p/extent;
  return exp(-dot(q,q));
}
vec3 spectrum(float u){
  vec3 tone=clamp(abs(fract(u+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);
  return .035+.965*tone*tone;
}
vec4 fruitAt(vec2 tc,float tier){
  return texture(atlas,(vec2(tier,row)+clamp(tc,.002,.998))/vec2(6.,3.));
}
void main(){
  bool carrier=row>=0.;
  float seed=info.w;
  vec2 p=uv;
  float radius=info.z;
  float a=atan(p.y,p.x);
  float distortion=(carrier?.008:.022)*smoothstep(6.,65.,radius);
  float undulation=distortion*(sin(a*3.+t*4.5+seed*17.)+.38*cos(a*5.-3.3*t+seed*15.));
  p*=1.+undulation;
  float r=length(p);
  float aa=clamp(.94/radius,.005,.39);
  if(r>1.10) discard;
  int lane=max(0,int(row));
  vec3 ink=carrier?juice[lane]:mix(spectrum(seed),juice[int(mod(floor(seed*23.),3.))],.23);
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
  vec2 bent=info.xy+radius*(p+.76*transmitted.xy*(1.-nz));
  vec3 back=texture(field,bent/size).rgb;
  vec2 reflected=info.xy+radius*vec2(ray.x,-ray.y)*1.62;
  vec3 reflection=texture(field,clamp(reflected/size,vec2(.01),vec2(.99))).rgb;
  vec3 col=back*(.96-.25*r)+ink*(.045+.102*r*r);
  col+=reflection*(.085+.54*pow(r,4.));
  col=mix(col,film*(.76+.74*reflection),.58*fresnel);
  float hit=hitAge[lane];
  if(carrier){
    float sizeFactor=.744+.059*smoothstep(-.03,.12,hit)+.09*g((hit-.107)*7.)+.013*sin(5.*t+row);
    vec2 tc=p/sizeFactor*.5+.5;
    col=col*.62+vec3(.012,.006,.04);
    col+=ink*(.095+.28*power)*g((r-.76)*4.8);
    if(max(abs(tc.x-.5),abs(tc.y-.5))<.5){
      vec4 fruit=mix(fruitAt(tc,stage[lane]),fruitAt(tc,upcoming[lane]),smoothstep(-.059,.058,hit));
      col=mix(col,fruit.rgb,fruit.a);
    }
    col+=ink*g((r-.927)*19.)*.32;
    col+=vec3(.76,.83,.88)*g(hit*13.)*.85;
  }

  vec2 panel=vec2(info.x<465.?228.:(info.x>1397.?1622.:931.),385.);
  vec2 D=panel-info.xy;
  vec3 raylight=normalize(vec3(D.x+94.*sin(t*1.65+seed*3.+info.y*.009),D.y-204.,90.+72.*cos(seed*13.+t)));
  float sheen=pow(max(0.,dot(ray,raylight)),68.+50.*sin(seed*47.+t));
  vec2 q=info.xy+ray.xy*(.76*radius+95.)/(1.28+ray.z*.46);
  vec3 streak=texture(field,clamp(q/size,vec2(.01),vec2(.99))).rgb;
  float strength=dot(streak,vec3(.29,.57,.14));
  float fres=pow(r,4.);
  col+=streak*(.18+.51*fres)*(.35+strength);
  col+=mix(ink,vec3(.93,.98,1.),.78)*sheen*(.91+.29*sin(seed*22.+t));
  col+=film*(.16*g((r-.85)*14.)+.56*g((r-.965)*35.));
  col+=interference*(.36*g((r-.908)*44.)+.19*g((r-.82)*29.))*(.62+.38*sin(4.*a+t));
  col+=vec3(.88,.96,1.)*g((r-.982)*80.)*(.44+.4*cos(4.*a+seed*10.+.73*t));
  col+=ink*.64*g((r-.81)*11.)*pow(max(0.,dot(-raylight.xy,p)),3.);
  if(radius<6.)col+=ink*.53+vec3(.68)*g(r*3.);
  frag=vec4(col,opacity*(1.-smoothstep(1.-aa,1.,r)));
}
