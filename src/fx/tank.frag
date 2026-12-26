// Geometry in CSS pixels: tube length, half-height, chamber centre X and radius.
// The sprite includes a small transparent margin for the rim and pressure pulse.
uniform vec4 uGlass;
uniform vec4 uInputPixel;
uniform float uLevel;
uniform float uRisk;
uniform float uAccent;
uniform float uIntake;

float bell(float x) { return exp(-x*x); }

void main() {
  float R = uGlass.w;
  vec2 p = (uv * uOutputFrame.zw - vec2(uGlass.z,.5*uOutputFrame.w)) / R;
  float px = uInputPixel.z * uInputSize.x / R;
  float x = p.x + (uGlass.z - .16*R) / R;
  float tube = uGlass.x / R;
  float h = .88*uGlass.y / R;
  float t = uTime;
  float critical = step(.6, uRisk);
  float hot = step(.001, uRisk);
  float pulse = .5 + .5*sin(3.2*t);
  float stress = critical * (.4 + .6*pulse);

  // The signed envelope runs from +/-1 to zero. A credit compresses the
  // chamber at the far end of the wave, a debit sends the recoil back.
  float age = 1. - abs(uForce);
  float forward = step(0., uForce);
  float along = x / (uGlass.z/R - .16);
  float travel = mix(1.-along, along, forward);
  float surge = bell((travel - (1.55*age-.08)) * 6.) * smoothstep(0.,.26,abs(uForce));
  float kick = forward*bell((age-.69)*8.) - (1.-forward)*bell((age-.13)*12.);
  float radius = .96 + .071*kick + .018*stress*sin(21.*t);
  float dist = length(p);
  float bulb = dist - radius;
  float pipe = length(vec2(x-clamp(x,h,uGlass.z/R-1.),p.y)) - h - .035*surge;
  // Smooth union. The rim and its reflections bend around the same neck.
  float join = clamp(.5+.5*(pipe-bulb)/.68,0.,1.);
  float d = mix(pipe,bulb,join) - .68*join*(1.-join);
  float mask = 1.-smoothstep(-.55*px,.55*px,d);
  float inner = max(.058, .82*px);
  float rim = bell((d+.5*inner)/inner);
  float depth = -d/mix(h,radius,join);
  float top = 1.-smoothstep(-.08,.08,p.y);

  // Independent readings: Pump progress runs left to right, Overflow rises.
  float front = x - tube*uFill + .10*(1.-pow(min(1.,abs(p.y)/h),2.))
                + .026*sin(8.*p.y+3.*t);
  float surface = p.y - (radius-inner)*(1.-2.*uLevel)
                + .022*sin(4.*p.x+2.6*t) + .09*kick*sin(4.*p.x+t) + .04*p.x*p.x;
  float wetPipe = step(.0001,uFill)*(1.-smoothstep(-px,px,front));
  float pool = smoothstep(-.05,.08,radius-dist);
  float wetBulb = step(.0001,uLevel)*smoothstep(-px,px,surface)*pool;
  float wet = max(wetPipe,wetBulb);
  float line = max(step(.0001,uFill)*bell(front/max(.09,px)),
                   step(.0001,uLevel)*bell(surface/max(.042,.72*px))*pool);
  vec3 ice = vec3(.52,.75,1.);
  vec3 warning = vec3(1.,.24,.055);
  vec3 base = vec3(.055,.058,.15) + ice*.11*bell(depth/.38) + uColor*.10*join;
  vec3 juice = pow(uColor,vec3(1.38))*(.58+.42*depth+.22*bell((depth-.38)*5.));
  juice += .16*bell((depth-.44)*6.)*top + .09*bell((depth-.26)*7.)*(1.-top);
  vec3 col = mix(base,juice,wet);
  col += line*(.56+.21*uColor);
  col += surge*(.20+.50*uColor)*(.32+.68*bell(p.y*2.7));
  // The intake travels from the chamber into the tube, opposite the
  // reflected pressure wave. Both use the glass SDF below as their mask.
  if(uIntake!=0.){
    float strength=abs(uIntake);
    float clock=1.-strength;
    float head=1.-(1.-uFill*.88)*smoothstep(.0,.76,clock);
    float ray=bell((along-head)*7.);
    float wake=smoothstep(head-.07,head+.06,along)*bell((along-head)*2.8);
    float caustic=.6+.4*sin(28.*along-26.*clock+3.*p.y);
    float whirl=bell((dist-.64)*4.)*(.6+.4*cos(3.*atan(p.y,p.x+.0001)+clock*22.+dist*7.));
    col+=uColor*(.61*ray+.84*wake*caustic+1.06*whirl*bell(clock*3.6))*strength;
    col+=vec3(.57,.61,.68)*bell(p.y*3.)*ray*strength;
    // A negative intake marks the main task award. Bounce a gold glint
    // back to the chamber after the first wave reaches the liquid.
    if(uIntake<0.){
      float echo=bell((along-mix(uFill,1.,smoothstep(.38,.94,clock)))*8.);
      col+=vec3(1.,.72,.24)*(rim+echo+.55*whirl)*sin(3.14159*clock);
    }
  }

  // Sparse beads in the liquid. Each lane has its own drift and rise time.
  float lane = floor(x*1.35);
  float seed = fract(lane*.618+.26);
  vec2 bead = vec2((fract(x*1.35)-.5)*.74+.05*sin(3.*t+lane),
                   p.y - (1.-2.*fract(t*(.18+.16*seed)+lane*.37))*mix(h,radius,join));
  float size = .034+.043*seed;
  col += .62*wet*bell((length(bead)-size)/max(.027,.42*px))*smoothstep(.06,.24,depth);

  // A continuous strip light and a smaller elliptical glint on the round face.
  float strip = bell((depth-.30)/max(.12,px/h*.47))*top;
  vec2 gleam = p + vec2(.32,.54);
  float spot = bell((gleam.x-.45*gleam.y)*4.)*bell((gleam.y+.45*gleam.x)*8.);
  col += (.39*strip*(1.-.84*join)+.96*spot+.09*bell((depth-.21)*9.)*(1.-top))*vec3(.89,.94,1.);
  vec3 accent = uAccent < 0. ? vec3(.75,.36,1.) : uColor;
  vec3 edge = mix(ice,accent,abs(uAccent)*.82);
  col += rim*mix(edge,warning,hot*(.44+.5*stress))*(.62+.26*top)*(1.-.60*wet);
  col += warning*stress*.17*join;

  // Pipe graduations and one illuminated notch per Overflow threshold.
  float tick = abs(fract(10.*x/tube+.5)-.5)*tube*.1;
  col += .47*bell(tick/max(.032,.5*px))*smoothstep(.22,.38,p.y/h)*step(x,.94*tube);
  float angle = atan(p.y,max(.001,p.x));
  float index = clamp(floor(2.5-angle/.43),0.,4.);
  float notch = bell((angle-(2.-index)*.43)/max(.063,.50*px))
              * bell((dist-1.026)/.109)*step(0.,p.x);
  float lit = step(index+1.,uLevel*5.+.001);
  vec3 gauge = mix(.62*ice,1.15*uColor+.28,lit);
  if(index == 4.) gauge = vec3(1.,.53,.14)*(.82+.6*stress);
  vec3 halo = warning*hot*(.23+.40*stress)+accent*abs(uAccent)*(.24+.14*pulse);
  // Transmit the DOM's striped Pump preview and the two staged crack sprites.
  float alpha = mask*(.89-.45*max(critical,max(0.,uAccent)));
  finalColor = vec4(col*mask + gauge*notch + halo*bell((d-.036)/.13), max(alpha,notch));
}
