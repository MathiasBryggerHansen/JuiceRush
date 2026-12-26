precision highp float;
in vec2 vUV;
in vec4 vPhase;
in vec3 vInk;
uniform sampler2D uFruit;
out vec4 finalColor;

float bell(float d){return exp(-d*d);}
float star(vec2 p){
  return bell(p.x*46.)*bell(p.y*8.)+bell(p.x*8.)*bell(p.y*46.);
}
void main(){
  float age=vPhase.x;
  float part=vPhase.y;
  float swirl=min(1.,vPhase.z);
  bool prize=vPhase.z>1.5 && vPhase.z<2.5;
  vec3 gold=vec3(1.,.62,.08);
  float fruit=vPhase.w;
  vec3 ink=pow(vInk,vec3(1.48));
  vec3 pearl=mix(ink,vec3(1.),.72);
  vec2 p=vUV;
  float r=length(p);
  float aa=.051;
  float t=age*13.+fruit;
  if(part<.5){
    // Transverse normal of a liquid filament. Two moving reflections ride
    // the meniscus, with detached beads in the low-density wake.
    float s=p.x;
    float wave=sin(s*16.-t)+.56*sin(s*26.+t*1.6);
    float radius=.33+.062*wave+.15*bell((s-.95)*10.);
    float d=(p.y+.055*sin(s*9.+t))/radius;
    float a=abs(d);
    float edge=.16;
    float wet=1.-smoothstep(1.-edge,1.+edge,a);
    float normal=sqrt(max(0.,1.-d*d));
    float strip=bell((d-.4-.10*wave)*5.);
    float rim=bell((a-.86)*10.);
    vec3 fluid=ink*(.57+.44*normal)+pearl*(.19*normal+.71*strip+.53*rim);
    float halo=bell(p.y*1.92);
    vec2 b=vec2(fract(8.*s+age*2.)-.5,abs(p.y)-.68-.14*sin(s*18.+t));
    float bead=bell(length(b*vec2(.72,1.))*11.);
    float fade=smoothstep(.0,.24,s)*(1.-smoothstep(1.,1.22,age));
    vec3 stream=fluid*wet+ink*halo*.58+pearl*bead;
    if(prize){
      // Fine gilded threads turn around the main ribbon. White flecks
      // skim their crests without washing out the juice beneath.
      float crest=abs(p.y)-.58-.11*sin(13.*s-t);
      float thread=bell(crest*23.);
      float glint=bell((fract(s*5.-age*3.)-.5)*16.);
      stream+=gold*(thread+.37*bell(crest*7.))+vec3(.9)*glint*bell(crest*8.);
    }
    finalColor=vec4(stream, max(wet,.35*halo+bead))*fade;
    return;
  }
  if(r>=1.)discard;
  if(part<1.5){
    float life=age/mix(.31,.67,swirl);
    float strength=smoothstep(.0,.24,life)*(1.-smoothstep(.72,1.,life));
    float theta=atan(p.y,p.x+.00001);
    float spin=theta+age*11.;
    float arc=sin(3.*spin+r*12.);
    float ring=mix(r-.65+.019*arc,cos(1.5*spin+6.4*r)*.32,swirl);
    float band=bell(ring*16.)*smoothstep(.05,.4,r)*(1.-smoothstep(.6,.81,r));
    float core=bell(ring*47.)*(1.-smoothstep(.54,.72,r));
    float aura=bell((r-.45)*3.3)*(1.-smoothstep(.68,.98,r));
    float flash=star(p-.65*vec2(cos(age*11.),sin(age*11.)));
    float well=swirl*(1.-smoothstep(.17,.66,r));
    vec3 color=ink*(.54*aura+1.15*band)+pearl*(core+flash)+.62*well*ink;
    finalColor=vec4(color,max(.65*band+.18*aura,.74*well))*strength;
    return;
  }
  // The rounded nose catches the cabinet lights. A fruit silhouette spins
  // inside it for special transfers, then contracts through the port.
  float lens=1.-smoothstep(.55-aa,.55+aa,r);
  float ring=bell((r-.5)*18.);
  float light=bell(length((p+vec2(.17,.28))*vec2(4.,8.)));
  float shine=star(p-vec2(.38,-.36));
  float glow=bell(2.1*r);
  vec3 color=ink*(lens*.89+glow*.84)+pearl*(ring*.76+light+shine);
  if(swirl>.5 && r<.52){
    float a=vPhase.z>1.5 ? .3*sin(t) : age*6.28+r*.65;
    vec2 coord=mat2(cos(a),sin(a),-sin(a),cos(a))*p*.94+.5;
    vec4 stamp=texture(uFruit,(vec2(mod(fruit,3.),floor(fruit/3.))+coord)/vec2(3.,2.));
    color=color*(1.-.84*stamp.a)+stamp.rgb;
  }
  if(prize){
    float edge=bell((r-.61)*31.);
    vec2 axis=vec2(cos(t),sin(t));
    color+=gold*(edge+.38*bell((r-.6)*8.));
    color+=vec3(1.,.97,.78)*(star((p-.61*axis)*.8)+star(p+.61*axis));
  }
  finalColor=vec4(color,max(lens,.48*glow))*(1.-smoothstep(.94,1.,age));
}
