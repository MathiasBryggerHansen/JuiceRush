import { defaultFilterVert, Filter, GlProgram } from 'pixi.js'

const common = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uInputClamp;
uniform vec3 uColor;
uniform float uTime;
uniform float uForce;
uniform float uFill;
uniform float uRisk;
#define uv (vTextureCoord*uInputSize.xy/uOutputFrame.zw)
vec4 readTex(vec2 coord){return texture(uTexture,clamp(coord,uInputClamp.xy,uInputClamp.zw));}
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.54);}
`
export function shader(
  name: string,
  fragment: string,
  color = '#ffffff',
  pad = 0,
  resolution: number | 'inherit' = 'inherit',
) {
  const rgb = color
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255)
  const filter = new Filter({
    glProgram: GlProgram.from({ name, vertex: defaultFilterVert, fragment: common + fragment }),
    resources: {
      fx: {
        uTime: { value: 0, type: 'f32' },
        uForce: { value: 0, type: 'f32' },
        uFill: { value: 0, type: 'f32' },
        uRisk: { value: 0, type: 'f32' },
        uColor: { value: new Float32Array(rgb), type: 'vec3<f32>' },
      },
    },
    padding: pad,
    resolution,
  })
  const uniforms: { uTime: number; uForce: number; uFill: number; uRisk: number } =
    filter.resources.fx.uniforms
  return { filter, uniforms }
}
// Contract the silhouette into folds and pull the colour out of the pulp.
export const shrivel = `
void main(){
  float dry = 1. - uFill;
  vec2 p = uv - .5;
  p /= vec2(1.-.10*dry, 1.-.15*dry);
  float crease = sin(56.*p.x + 2.4*sin(11.*p.y) + 1.7*sin(p.y*24. + p.x*15.));
  float fold = sin(p.y*45. + 2.8*sin(16.*p.x));
  p += dry * vec2(.015*crease+.028*sin(14.*p.y), .009*fold-.028*sin(10.*p.x));
  vec2 st = p + .5;
  if(min(st.x,st.y)<0. || max(st.x,st.y)>1.) {finalColor=vec4(0.);return;}
  vec4 c=readTex(st*uOutputFrame.zw*uInputSize.zw);
  float light=dot(c.rgb,vec3(.30,.59,.11));
  vec3 skin=mix(c.rgb, vec3(light)*vec3(.99,.88,.84),.60);
  float ridges=.72+.21*crease+.11*fold+.10*noise(floor(st*120.));
  finalColor = vec4(mix(c.rgb,skin*ridges,dry), c.a);
}
`
export const plasma = `
void main(){
  vec2 p=uv;
  float t=uTime*.39;
  float wave=sin(p.x*11.+sin(p.y*8.-t)+t)*.048+cos(p.x*18.-t)*.031;
  float k=abs(p.y-.205+wave);
  float mask=pow(abs(p.x-.5)*2.,2.);
  float a=(.025/(.058+k)+.14*sin(26.*p.y+wave*31.+t))*.85*uForce*mask;
  vec3 c=mix(vec3(.26,.08,.91),vec3(1.,.04,.55),.5+.5*cos(p.x*12.+t));
  finalColor=vec4(c,1.)*max(a,0.);
}`

export const liquid = `
void main(){
  vec2 p=uv;
  float aspect=uOutputFrame.z/uOutputFrame.w;
  vec2 v=(p-.5)*vec2(aspect,1.);
  float edge=length(vec2(max(0.,abs(v.x)-aspect*.5+.5),v.y));
  float mask=1.-smoothstep(.42,.51,edge);
  float swell=sin(9.*p.y+uTime*4.)*.009+sin(28.*p.x-uTime*2.)*.006;
  float level=uFill+(1.+abs(uForce)*2.)*swell;
  float wet=step(.0001,uFill)*(1.-smoothstep(level-.005,level+.009,p.x));
  float wave=.21+.055*cos(15.*p.x+uTime*2.7)+.062*sin(23.*p.x-uTime*4.);
  vec3 col=uColor*(.72+.24*sin(5.*p.y));
  col+=uColor*.4*exp(-abs(p.y-wave)*22.)+.36*exp(-abs(p.x-level)*aspect*11.);
  col+=uColor*.54*exp(-abs(p.y-.82)*9.);
  col+=max(uForce,0.)*.35+uForce*.14;
  col+=max(-uForce,0.)*exp(-abs(p.x-level)*aspect*3.)*(uColor+.36);
  for(int i=1;i<=13;i++){
    float a=float(i);
    vec2 b=vec2(fract(a*.618+.017*sin(a+uTime)),1.-fract(a*.321+uTime*(.21+fract(a*.67)*.31)));
    float r=length((b-p)*vec2(aspect,1.))-.018-.041*fract(a*.158);
    col+=(.6+uRisk*.25)*(1.-smoothstep(.0,.046+uRisk*.035,abs(r)));
  }
  col+=uRisk*vec3(.9,.38,.1)*pow(max(0.,sin(15.*p.x+uTime*2. + sin(p.y*8.+uTime))),9.);
  // Convex tube with a reflected strip of sky and a warm bounce along the lower lip.
  float arc=p.y+.17*pow(2.*abs(p.x-.5),8.);
  float shine=.52*exp(-abs(arc-.24)*16.)+.27*exp(-abs(p.y-.88)*18.);
  shine+=.32*step(.96,fract(p.x*10.))*step(.6,p.y);
  col*=.74+.32*sin(3.14*p.y);
  finalColor=vec4(col*wet+shine,wet+shine*(1.-wet))*mask;
}`
// A rising meniscus clipped by the actual fruit silhouette.
export const infusion = `
void main(){
  vec2 p=uv;
  vec4 fruit=readTex(vTextureCoord);
  float wave=.018*sin(p.x*11.+uTime*8.)+.009*cos(p.x*23.-uTime*12.);
  float d=p.y-1.+uFill+wave;
  float wet=smoothstep(-.014,.01,d);
  float rim=exp(-abs(d)*64.)*(.46+.42*uForce);
  vec3 glow=uColor*(.14+.24*uForce)*wet + (uColor+.64)*rim;
  for(int i=1;i<=7;i++){
    float a=float(i);
    vec2 b=vec2(fract(.618*a+.03*sin(a+uTime*4.)),1.-fract(a*.37+uTime*(.4+a*.07)));
    float r=length(b-p)-.016;
    glow+=wet*(1.-smoothstep(.0,.009,abs(r)))*.53;
  }
  finalColor=vec4(fruit.rgb+fruit.a*glow,fruit.a);
}`
export const motionBlur = `
void main(){
  vec2 p=vTextureCoord;
  vec4 c=vec4(0.);
  // Half the tap spacing for a continuous vertical shutter at desktop scale.
  for(int i=-11;i<=11;i++) c+=readTex(p+vec2(0.,float(i)*.0074*uForce*uOutputFrame.w*uInputSize.w));
  finalColor=c/23.;
}`

export const aberration = `
void main(){
  vec2 p=vTextureCoord;
  vec2 d=(uv-.5)*uForce*14.*uInputSize.zw;
  vec4 l=readTex(p-d), c=readTex(p), r=readTex(p+d);
  finalColor=vec4(l.r,c.g,r.b,max(l.a,max(c.a,r.a)));
}`

// Locations follow the upgrade artwork. Animate light across the painted
// details without resampling or displacing the fruit's silhouette.
const materials = [
  // A pulse runs down the three segments of the Zesty bolt and forks around the skin.
  `float age=fract(t*.61)*1.8;
   float charge=(1.-smoothstep(.76,1.,age)) * smoothstep(0.,.09,age);
   vec2 head=mix(vec2(.635,.234),vec2(.365,.484),smoothstep(.0,.32,age));
   head=mix(head,vec2(.596,.42),smoothstep(.32,.54,age));
   head=mix(head,vec2(.326,.834),smoothstep(.54,.91,age));
   float spark=star(p-head,.068)*charge;
   float arc=smoothstep(.72,.96,fruit.g)*smoothstep(.44,.8,fruit.r);
   float surge=exp(-19.*abs(p.y-age))+.48*exp(-16.*abs(p.y-age+.23));
   light+=vec3(1.,.89,.38)*(.84*spark+surge*arc*.48+charge*.61*spot(p-head,.112));
   halo+=.11*charge;`,
  // A ripple converges on the drop in the center of the cut orange.
  `float age=fract(t*.59);
   vec2 center=vec2(.477,.52);
   float radius=length(p-center);
   float ring=exp(-pow(abs(radius-.4*(1.-age))*29.,2.))*sin(age*3.14159);
   float glint=star(p-center-vec2(-.023,-.037),.089)*flash(t,.78);
   light+=fruit.a*vec3(1.,.72,.24)*(.38*ring+glint+.42*spot(p-center,.105)*flash(t,.8));
   halo+=.07*ring;`,
  // Follow the golden basket rim and shimmer across the grapes.
  `float age=fract(t*.53);
   vec2 head=cubic(vec2(.06,.53),vec2(.15,.80),vec2(.85,.80),vec2(.94,.53),age);
   float glow=sin(age*3.14159);
   float purple=smoothstep(.25,.65,fruit.b-fruit.g);
   float shimmer=.5+.5*sin(t*4.5-18.*length(p-.5));
   light+=vec3(1.,.83,.41)*glow*(star(p-head,.077)+spot(p-head,.14));
   light+=vec3(.47,.20,.64)*purple*shimmer;
   halo+=.16*shimmer;`,
  // Catch the gold trim, central jewel and glossy cherries.
  `float sparkle=star(p-vec2(.48,.38),.072)*flash(t,.10)
       +star(p-vec2(.45,.44),.068)*flash(t,.28)
       +star(p-vec2(.31,.62),.082)*flash(t,.51)
       +star(p-vec2(.60,.645),.058)*flash(t,.75);
   float glaze=smoothstep(.25,.68,fruit.b)*smoothstep(.5,.91,fruit.r);
   light+=vec3(1.,.82,.97)*(sparkle+.34*glaze*sweep(p,t));`,
  // A traveling caustic refracts turquoise, mint and violet through the cut facets.
  `vec2 q=p-vec2(.414,.463);
   float angle=atan(q.y,q.x);
   float spin=t*1.72;
   float facet=pow(max(0.,cos(spin-angle)),8.)*smoothstep(.25,.40,length(q));
   vec3 dispersion=.54+.46*cos(vec3(0.,2.1,4.2)+angle*7.-t*3.);
   light+=fruit.a*dispersion*vec3(.65,.94,1.)*(facet+.28*sweep(p,t));
   light+=vec3(.5,1.,.91)*star(p-vec2(.805,.16),.083)*flash(t,.4);
   halo+=.065*(1.+cos(spin));`,
  // The gold trim and crown catch a traveling foil glint, keeping the berries blue.
  `float gold=smoothstep(.43,.88,fruit.r)*smoothstep(.12,.55,fruit.g);
   vec3 foil=.58+.42*cos(vec3(.1,.77,1.66)+p.y*9.+t*2.);
   light+=fruit.a*gold*foil*(.22+1.24*sweep(p,t));
   light+=vec3(1.,.88,.52)*(star(p-vec2(.456,.103),.089)*flash(t,.17)
      +star(p-vec2(.646,.167),.062)*flash(t,.29)
      +star(p-vec2(.25,.706),.058)*flash(t,.52));`,
]
export function enchanted(colors: string[]) {
  const branches = materials.map((material, i) => {
    const color = i === 5 ? '#ffcd15' : colors[i]
    const rgb = color.slice(1).match(/../g)!.map((hex) => parseInt(hex, 16) + '.0')
    return `if (f == ${i}) {
      glowColor = vec3(${rgb}) / 255.;
      ${material}
    }`
  })
  return `
precision highp float;
in vec4 vUV;
in vec3 vEffect;
in vec4 vTint;
uniform sampler2D uSheet;
out vec4 finalColor;
float spot(vec2 q,float r) { return exp(-dot(q,q)/(r*r)); }
float star(vec2 q, float r) {
  return spot(q,r*.28) + spot(q*vec2(5.5,.82),r) + spot(q*vec2(1.,6.),r);
}
float flash(float time,float phase) {
  return pow(max(0.,cos(6.283185*(.47*time-phase))),12.);
}
float sweep(vec2 p,float time) {
  float band=p.x+p.y*.41-(fract(time*.37)*2.65-.45);
  return exp(-band*band*52.);
}
vec2 cubic(vec2 a,vec2 b,vec2 c,vec2 d,float s){
  float v=1.-s;
  return v*v*v*a+3.*v*v*s*b+3.*v*s*s*c+s*s*s*d;
}
void main(){
  vec2 p=vUV.xy;
  int f=int(vEffect.x+.5);
  vec4 fruit=texture(uSheet,vUV.zw)*vTint;
  float uForce=vEffect.y;
  float t=vEffect.z;
  vec3 glowColor=vec3(0.);
  vec3 light=vec3(0.);
  float halo=.11;
  ${branches.join(' else ')}
  // Radiant points orbit the crest of advanced fruit beyond the last sheet.
  if(uForce>.60){
    float energy=(uForce-.60)*2.5;
    for(int i=0;i<3;i++){
      float a=float(i)*2.0944+t*(.58+energy*.46);
      vec2 orbit=vec2(cos(a),sin(a))*.39;
      light+=energy*(glowColor+.55)*star(p-.5-orbit,.064);
    }
    light+=energy*fruit.a*.26*sweep(p,t)*vec3(1.,.85,.56);
  }
  // Smooth falloff, with no displaced copies of the alpha mask.
  float falloff=1.-smoothstep(.28,.50,length(p-.5));
  light+=glowColor*halo*falloff*(1.-fruit.a);
  light*=.87+.51*uForce;
  float shine=max(light.r,max(light.g,light.b));
  finalColor=vec4(fruit.rgb+light,fruit.a+(1.-fruit.a)*min(1.,shine));
}`
}
