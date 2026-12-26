#version 300 es
precision highp float;
uniform highp sampler2D profileMap;
uniform float boosted, splashPower;
uniform highp sampler2D splashField;
uniform float crestPhase;
uniform vec4 clock; // flow angle, roll phase, rotor drive, water time

in vec2 lens;
in vec2 point;
flat in vec4 bubbleData;
out vec4 color;
float G(float r){return exp(-r*r);}
// A stationary pointer keeps sending short, pulsing ripples out from PUMP.
vec2 pumpRipple(float dx,float power,float time){
 float dist=sqrt(dx*dx+49.);
 float beat=.68+.32*cos(9.6*time-dist*.023);
 float wave=sin(dist*.18-time*39.)+.36*sin(dist*.31-time*51.+.45);
 return power*G(dist/138.)*vec2(1.35*sin(39.*time+.13*dx),5.+beat*(6.8*wave+3.1*cos(time*31.)));
}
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
uniform highp int pass;
const float TAU=6.28318530718;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float speed(float t){
 return smoothstep(0.,.5,t)*(1.-smoothstep(2.32,3.28,t));
}
uniform vec4 deck; // eye x, aspect correction, top of glass, rotor (0 off, 1 spin, 2 recover, 3 gamble)
uniform vec4 cursor; // pointer in native deck units, proximity, accumulated turn
uniform vec4 pump; // ripple source, amplitude, needle pressure, gauge brightness
float hash(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
// Curved streaks are sampled in rotating log-polar coordinates. Offsets in
// log radius move fluid toward the eye; the inner flow turns faster.
vec3 whirl(vec2 point,vec2 eye,float age){
 vec2 p=point-eye;
 p.x*=deck.y;
 // Keep the eye circular at the blades. Stretch the returning current
 // progressively along the glass without folding the far end back on itself.
 p.x=116.*asinh(p.x/116.);
 float r=max(length(p),.3);
 float phi=atan(p.y,p.x+.00001);
 float l=log(1.+r/23.);
 float t=age-.5;
 float theta=phi-4.1*t-3.6*(1.-exp(-t*1.35))/(1.+r*.012)+1.94*l;
 float s=l+t*1.04;
 vec2 dir=vec2(cos(theta),sin(theta));
 float n=noise(dir*3.2+s*vec2(2.,-3.));
 float m=noise(dir*10.+s*vec2(5.,4.)+n*2.);
 float turn=theta+.19*n+.07*m+.05*sin(.088*r+phi*2.+t*7.);
 vec2 flow=vec2(cos(turn),sin(turn));
 float ripple=noise(flow*21.+vec2(3.*s,4.*s));
 float lace=noise(flow*47.+vec2(-7.*s,6.*s)+ripple);
 float arm=sin(turn*3.+.54*m);
 float w=sin(turn*12.+m*3.+2.*s+1.4*ripple);
 float cut=sin(turn*24.+3.*ripple+2.8*m+s*5.+lace);
 float ridge=.5+.5*arm;
 float f=.5+.5*w;
 float crest=G(cut/.32)*smoothstep(.23,.89,lace)*smoothstep(27.,94.,r);
 float foam=smoothstep(.57,.84,.42*m+.3*lace+.28*ripple);
 float beam=pow(f,4.)*(.25+.75*lace)*(.32+.68*smoothstep(18.,74.,r));
 float tint=mix(smoothstep(260.,1590.,point.x),.5+.5*cos(turn+.43+.34*m),
                .24+.67*G(r/152.));
 vec3 cyan=vec3(.016,.81,1.),magenta=vec3(1.,.017,.44),violet=vec3(.42,.052,1.);
 vec3 ink=mix(cyan,violet,smoothstep(.13,.56,tint));
 ink=mix(ink,magenta,smoothstep(.51,.91,tint));
 float light=.17+.39*ridge+.24*(m-.5)+.19*(ripple-.5)+.09*(lace-.5);
 vec3 liquidColor=vec3(.016,.005,.066)+ink*(light+.40*beam+.29*crest);
 liquidColor+=mix(ink,vec3(1.),.62)*(.68*beam+.49*crest+.77*foam)*(.4+.9*ridge);
 float hole=41.+2.8*sin(3.*theta)+1.2*n;
 float edge=r-hole;
 float wall=smoothstep(-1.,29.,edge);
 liquidColor*=.29+.71*wall;
 liquidColor+=ink*(.9*G((edge-4.)/9.)+.36*G((edge-14.)/14.));
 liquidColor+=mix(ink,vec3(1.),.67)*G((edge-4.)/1.53)*(.5+.73*ridge);
 liquidColor=mix(vec3(.085,.004,.079)+ink*.25*G(edge/10.),liquidColor,smoothstep(-4.,4.,edge));
 return liquidColor;
}
// Inverse polar flow bends the actual sampled surface into an overturning lip.
// The differential rotation pulls the inside of the crest around faster than the outside.
const float flowStart=1300.;
vec2 flow(vec2 p,float k,float a){
 float t=clock.w;
 float lift=smoothstep(.03,.56,clock.y)*(1.-smoothstep(1.51,2.34,clock.y));
 float swell=G((p.x-1461.)/84.);
 float right=G((p.x-1790.)/42.);
 float pull=G((p.x-1442.+(clock.y-1.76)*230.)/63.)*smoothstep(1.7,1.94,clock.y);
 vec2 q=p;
 q.y+=7.*right+lift*((34.-22.*G((p.x-1612.)/85.)+3.*sin(p.x*.052-a*.5))*smoothstep(1370.,1450.,p.x)+4.*swell+12.*right+3.*sin(p.x*.14-a*1.25));
 q.y+=pull*9.*cos(p.x*.096-clock.y*20.);
 vec2 tip=vec2(1782.+3.*sin(4.*t+a*.25),27.-9.*k);
 vec2 z=q-tip;
 float spin=G(length(z)/27.)*(2.2-1.42*k+.28*sin(3.*t+a*.5));
 q=tip+rot(spin)*z;
 vec2 center=vec2(1461.,-35.+lift*35.);
 z=q-center;
 float r=length(z);
 float curl=G(r/54.)*(1.15+1.23*k+.26*sin(a+1.6*t));
 q=center+rot(-curl)*z;
 q.y+=.87*sin(q.x*.32+q.y*.13-4.*t-a)*k;
 q=mix(p,q,smoothstep(1350.,1415.,p.x));
 return mix(q,p,splashPower);
}
// The two crests have submerged roots. Measure along the curve and across
// its normal separately so highlights can travel from the pool to the tips.
vec3 stream(vec2 pos, bool outer, float turn, float age){
 float t=clock.w;
 float reach=smoothstep(.04,outer?.71:.56,age)*(1.-smoothstep(1.59,2.52,age));
 vec2 center=outer?vec2(1674.,-8.):vec2(1465.,-20.);
 center.y+=34.*(1.-smoothstep(.0,.36,reach));
 vec2 axes=outer?vec2(114.,65.):vec2(60.,54.);
 float signX=outer?1.:-1.;
 vec2 z=(pos-center)/axes;
 float arc=atan(signX*z.x,z.y+.00001);

 float end=(outer?3.39+.29*sin(turn*.50+t*2.):5.12+.40*sin(turn*.5+t*2.))*reach;
 if(arc<end*.5-3.141593)arc+=TAU;
 float u=clamp(arc,0.,end);
 vec2 dir=vec2(signX*sin(u),cos(u));
 float travel=u*(outer?1.47:1.);
 float phase=travel*4.-turn*.94-t*5.;
 float waviness=3.1*sin(phase*.65)+.72*cos(1.63*phase+u)+.32*sin(4.*phase+2.*u);
 vec2 normal=normalize(dir/axes);
 vec2 path=center+axes*dir+normal*waviness*smoothstep(0.,.68,u);
 vec2 delta=pos-path;
 float crossFlow=dot(delta,normal);
 float radius=mix(outer?28.:30.,outer?12.:11.,smoothstep(.0,2.7,u));
 radius*=1.+.16*sin(phase*.55-.9)+.045*cos(1.6*phase);
 radius*=1.-.68*smoothstep(end-.72,end,u);
 // Smoothly retract the tail below the surface as the spin ends.
 radius*=smoothstep(0.,.16,reach);
 float distanceToWater=radius-length(delta);
 distanceToWater=mix(-35.,distanceToWater,smoothstep(.0,.63,u));
 return vec3(distanceToWater,travel*68.,crossFlow/max(.01,radius));
}
float joinSurface(float d,float e,float r){
 float f=max(0.,r-abs(d-e));
 return max(d,e)+.25*f*f/r;
}
vec3 streamLight(vec3 rgb,vec3 jet,float a,float k,float depth){
 float across=jet.z;
 float pos=jet.y-a*14.-clock.w*55.;
 float striation=across+.07*sin(pos*.064+across*4.)+.037*sin(pos*.19-3.*across);
 float band=sin(12.*striation+.32*sin(pos*.146)+.95*sin(8.*across));
 float lace=sin(27.*striation+.15*pos+sin(7.*across));
 float flow=.5+.5*cos(.097*pos+across*5.);
 float spec=G((striation-.66)/.082)+.53*G((striation+.73)/.1);
 float streak=G(band/.29)*(.2+.8*flow)+.6*G(lace/.21)*flow;
 vec3 tint=mix(vec3(.48,.002,.22),vec3(1.,.017,.42),.34+.42*flow+.21*sin(10.*striation));
 tint+=vec3(.83,.27,.54)*streak+vec3(.91,.48,.77)*spec*(.28+.67*flow);
 tint+=vec3(.53,.07,.29)*G((depth-2.)/3.);
 float mask=smoothstep(-1.,1.,jet.x)*smoothstep(0.,65.,jet.y)*(1.-smoothstep(12.,56.,point.y))*(.74+.24*k);
 return mix(rgb,tint,mask);
}
// A segmented dial with a moving pool of light behind the needle.
vec3 gauge(vec2 p){
 float r=length(p);
 float angle=atan(p.x,-p.y+.0001);
 float pressure=pump.z;
 float needle=.32+1.55*pressure+(.016+.062*pressure)*sin(clock.w*29.);
 bool phone=deck.z< -100.;
 float tick=angle/(phone?.38:.25);
 float arc=1.-smoothstep(2.07,2.14,abs(angle));
 float segment=1.-smoothstep(phone?.22:.31,phone?.49:.43,abs(fract(tick+.5)-.5));
 float lit=1.-smoothstep(needle-.12,needle+.19,angle);
 vec3 cyan=vec3(.01,.71,1.);
 vec3 ink=mix(vec3(.018,.19,.56),cyan,lit);
 ink+=vec3(.48,.49,.35)*G((angle-needle)/.31);
 vec3 c=vec3(.008,.04,.16)+cyan*(.12+.09*pressure)*G(r/35.);
 c+=arc*ink*(.65*G((r-44.)/11.)+.35*G((r-45.)/19.));
 float blocks=arc*segment*(1.-smoothstep(5.1,6.6,abs(r-44.)));
 c+=blocks*(ink+vec3(.52,.56,.58)*G((r-48.)/2.)+cyan*.3*G((r-40.)/1.5));
 if(!phone)c+=arc*cyan*(.76*G((r-34.)/1.)+.46*G((r-53.)/.85));
 // Rotate into needle space. A warm bevel joins the tapered shaft to its hub.
 vec2 n=rot(-needle)*p;
 float shaft=max(max(n.y,-n.y-37.),abs(n.x)-4.5-.105*n.y);
 float d=min(shaft,r-7.);
 c+=vec3(1.,.34,.01)*.74*G(d/5.);
 vec3 gold=vec3(1.,.56,.025)+vec3(.24,.43,.32)*G((n.x+1.4)/2.4);
 gold+=vec3(.28,.29,.45)*(G((r-5.8)/1.)+G((d+.7)/.8));
 return mix(c,gold,1.-smoothstep(-.8,.8,d));
}
vec3 vortex(vec3 bg,vec2 p,float k,float a){
 float r=max(length(p),.001),theta=atan(p.y,p.x+.0001);
 // Leave a dark separation between the blades when the fluid is also gold.
 bg*=1.-boosted*.68*(1.-smoothstep(36.,49.,r));
 float u=r/(45.-3.*k);
 float arg=theta-a+4.15*u;
 // Three tapering gold arms. The angle wraps in phase space, away from the contour.
 float da=(fract(3.*arg/TAU+.5)-.5)*TAU/3.;
 float width=(.87-.13*clock.z)*pow(max(0.,sin(3.14159*min(u,1.))),.66);
 float blade=max((u-1.)*45.,(abs(da)-width)*r*inversesqrt(1.+17.*u*u));
 float sd=-joinSurface(-blade,8.-r,4.);
 float bevel=clamp(.5+.5*da/(.02+width),0.,1.);
 float lit=.55-.34*p.y/r+.28*cos(bevel*4.9);
 vec3 gold=mix(vec3(1.,.22,.005),vec3(1.,.94,.12),clamp(lit,0.,1.));
 gold=mix(vec3(1.,.78,.075),gold,smoothstep(5.,13.,r));
 gold+=vec3(.8,.54,.48)*G((sd+1.)/.68)+vec3(.62,.42,.29)*G((bevel-.18)/.12);
 // A single bright leading edge makes the three-fold rotation easy to follow.
 float glint=clock.z*smoothstep(.55,.95,cos(arg))*smoothstep(.38,.86,u);
 gold+=vec3(.16,.42,.78)*glint;
 bg+=vec3(1.,.12,.01)*(.44*G(sd/4.)+.36*G(sd/1.6)+.28*G(r/46.));
 bg=mix(bg,gold,1.-smoothstep(-.4,.4,sd));
 return bg+vec3(1.,.77,.31)*(G(r/2.)+.54*G(r/6.));
}
// Use the original liquid lighting as a reflection map. The same gold
// response follows the ripples, spray, refracted bubbles and spinning current.
vec3 gild(vec3 c,float amount){
 if(amount<=0.)return c;
 float v=max(c.r,max(c.g,c.b));
 vec3 metal=mix(vec3(.026,.008,.036),vec3(.53,.17,.012),smoothstep(.06,.46,v));
 metal=mix(metal,vec3(1.,.71,.075),smoothstep(.36,.88,v));
 metal+=vec3(.54,.42,.29)*G((v-.59)/.074);
 metal=mix(metal,vec3(1.,.98,.74),smoothstep(.86,1.48,v));
 metal+=vec3(.34,.27,.25)*smoothstep(1.3,2.1,v);
 return mix(c,metal,amount);
}
// Sample the approaching wave in button coordinates. Ease the left edge
// into the next control and leave a trough under the price.
float waveHeight(float x,bool right){
 float u=x/240.+.5/float(textureSize(splashField,0).x);
 return texture(splashField,vec2(u,right?.75:.25)).x;
}
float swellAt(float across,bool right){
 float weight=1.16*smoothstep(-78.,24.,across)*(1.-smoothstep(24.,86.,across));
 // Round the shoulder where the wave enters the glass.
 float u=sqrt(across*across+196.)-14.;
 return waveHeight(u,right)*weight*splashPower;
}
// A rounded crest with a steep inner face. Let it lean into the spin
// only when the rotor starts pulling the water across the glass.
float breaker(vec2 p,float cycle,float lift,float pull,vec2 eye,bool right){
 float drop=smoothstep(.43,.64,cycle);
 float wash=smoothstep(.49,.81,cycle);
 float start=0.,end=smoothstep(.12,.43,cycle);
 float h=lift*(1.-.90*wash);
 float taper=mix(11.,17.,pull);
 vec2 root=vec2(8.+32.*wash,.30*h);
 vec2 shoulder=vec2(12.+42.*wash,.82*h);
 vec2 crown=vec2(21.+19.*wash,.96*h);
 vec2 tip=vec2(24.+41.*drop+29.*wash,h*(.92-1.47*drop));
 // Draw the same lip out into a tapered jet. The far tip skims the
 // pool below the lettering, then turns up into the eye of the rotor.
 if(pull>0.){
   float chase=pull*pull;
   // Once the tip lands, feed the rest of the sheet along the same curve.
   start=(1.-splashPower)*chase;
   end=mix(end,1.,pull);
   root+=vec2(16.,-12.)*chase;
   shoulder=mix(shoulder,vec2(right?112.:34.,h*1.62),pull);
   crown=mix(crown,vec2(eye.x-(right?66.:34.),right?-26.:h*1.48),chase);
   tip.x=mix(tip.x,eye.x,right?pull*smoothstep(0.,.32,pull):pull);
   tip.y=mix(tip.y,eye.y,pull)+sin(3.14159*pull)*(right?-48.:8.);
 }
 // Cubic Bezier in power form. Sweep a thinning sheet along it and
 // refine the nearest section to keep the silhouette smooth as it grows.
 vec2 a=tip-root+3.*(shoulder-crown);
 vec2 b=3.*(root-2.*shoulder+crown);
 vec2 c=3.*(shoulder-root);
 vec2 offset=p-root;
 float best=-1e6,t=0.;
 for(int i=0;i<=7;i++){
   float u=mix(start,end,float(i)/7.);
   vec2 v=offset-u*(c+u*(b+u*a));
   float r=23.-taper*smoothstep(0.,1.,u);
   float score=r*r-dot(v,v);
   if(score>best){best=score;t=u;}
 }
 for(int i=0;i<2;i++){
   vec2 v=offset-t*(c+t*(b+t*a));
   vec2 tangent=c+t*(2.*b+3.*t*a);
   float r=23.-taper*smoothstep(0.,1.,t),dr=-6.*taper*t*(1.-t);
   float den=dot(tangent,tangent)-dot(v,2.*b+6.*t*a)-dr*dr+6.*taper*r*(1.-2.*t);
   t=clamp(t+clamp((dot(v,tangent)+r*dr)/max(1.,den),-.09,.09),start,end);
 }
 vec2 v=offset-t*(c+t*(b+t*a));
 float r=23.-taper*smoothstep(0.,1.,t);
 return (r*r-dot(v,v))/(2.*r);
}
float lip(vec2 key,float surface,float stretch,bool right,vec2 eye,float pull){
 float x=(right?480.-key.x:key.x)*stretch;
 float reach=right?480.-eye.x:eye.x;
 if(x< -50. || x>160.+reach*stretch*pull || crestPhase<=.10)return -200.;
 float crest=waveHeight(max(0.,(min(crestPhase,.43)-.21)*195.),right)*mix(splashPower,1.,pull);
 float energy=smoothstep(12.,60.,crest);
 if(energy<=0.)return -200.;
 float sink=(1.-smoothstep(.10,.24,crestPhase)+smoothstep(.68,.90,crestPhase)+1.-energy)*55.;
 return breaker(vec2(x,surface+sink),crestPhase,min(100.,crest),pull,vec2(reach*stretch,eye.y),right);
}
// Shade the displaced surface once, in its final palette. Feeding the
// small highlights back through gild turns them into broad white bands.
vec3 waveLight(vec3 sky,vec3 pink,float gold,vec2 n,float depth,float pixel){
 float t=clock.w;
 vec3 tint=mix(pink,vec3(1.,.39,.035),gold);
 vec3 sun=mix(vec3(1.,.66,.94),vec3(1.,.93,.56),gold);
 float facing=dot(n,normalize(vec2(-.42,-1.)));
 float shine=pow(max(0.,facing),9.);
 // Refract broad bands of light through the moving face. Fade the
 // influence of the surface normal with distance below the waterline.
 float face=G(depth/18.);
 vec3 ray=refract(vec3(0.,0.,-1.),vec3(n*.8,sqrt(max(.0,1.-.64*dot(n,n)))),1./1.33);
 vec2 uv=point+ray.xy*(15.*face);
 float ripple=sin(.095*uv.x+.14*uv.y-5.*t)+.53*sin(.19*uv.x-.08*uv.y+7.*t);
 float light=.5+.5*cos(.081*uv.x+.11*uv.y+1.6*ripple+3.*t);
 float fold=.40*uv.y+.076*uv.x+2.6*ripple+5.*t;
 float caustic=pow(.5+.5*cos(fold),5.)*light;
 vec3 pool=sky*.26+tint*(.18+.15*light+.36*face);
 pool+=sun*face*((.12+.27*shine)*light*light+.47*caustic);
 pool+=tint*(.16+.2*face)*caustic;
 float width=sqrt(.66+pixel*pixel*.24);
 vec3 c=mix(sky,pool,smoothstep(-width,width,depth));
 c+=tint*(.24*G(depth/6.)+.28*G(depth/2.5));
 c+=sun*G((depth-4.-1.6*ripple)/1.15)*(.23+.35*shine+.16*light);
 c+=mix(sun,vec3(1.),.66)*G(depth/width)*(.89+.46*shine+.15*ripple);
 return c;
}
void main(){
 float age=clock.y;
 float k=speed(age),a=clock.x;
 vec2 center=vec2(deck.x,-35.+16.*k);
 vec2 p=(point-center)*vec2(deck.y,1.);
 vec2 local=vec2(1465.+p.x,point.y);
 bool gamble=deck.w==3.;
 bool blades=deck.w>.5 && !gamble;
 vec2 dial=(point-vec2(deck.z< -100.?175.:93.,-25.))*vec2(deck.y,1.);
 // Limit the dial by both deck height and the space before the P.
 dial/=min(1.,deck.y/(deck.z< -100.?.59:1.04));
 bool meter=pass==0 && pump.w>0. && dot(dial,dial)<76.*76.;
 bool phone=deck.z< -100.;
 float scale=phone?912./480.:1824.*.264/480.;
 vec2 key=vec2(480.+(point.x-1824.)/scale,point.y+92.);
 float pixel=abs(dFdy(point.y));
 bool recovering=deck.w==2. && cursor.z>.001 && key.x> -60.;
 bool splashing=splashPower>0. && key.x> -92. && key.y> -12.;
 float gold=boosted*smoothstep(-150.,18.,key.x);
 // Sky above the resting pool is transparent so all real controls stay live.
 if(pass==0 && !meter && !splashing && !recovering && age>3.52 && point.y<(gamble?-16.:0.) && (!blades || local.x<flowStart)){
   color=vec4(0.);return;
 }
 float radius=max(1660.,deck.x+180.)*smoothstep(.49,1.52,age);
 float dist=length((point-center)*vec2(1.,deck.z< -100.?1.55:2.85));
 float front=radius-dist+13.*sin(point.x*.042+age*7.)+6.*cos(point.y*.18+age*14.);
 float rise=smoothstep(.43,.87,age)*smoothstep(-148.,84.,front);
 float returnTime=age-2.36;
 float drain=1.-smoothstep(0.,1.16,returnTime);
 float cover=rise*smoothstep(0.,.44,drain);
 float wave=sin(point.x*.021+age*9.)+cos(point.x*.057-age*7.);
 float surge=rise*drain;
 // As the water rises the gold travels across the deck with its front.
 gold=mix(gold,boosted,smoothstep(.04,.4,cover));
 float bladeAngle=cursor.w;
 if(pass==3){
   // Refract the current through a spherical bubble. The upper glint and
   // lower reflected rim stay lit from the same direction as the idle pool.
   float d=length(lens);
   if(d>1. || cover<.01)discard;
   float z=sqrt(max(0.,1.-d*d));
   float R=bubbleData.z;
   float shine=pow(max(0.,dot(vec3(lens,z),normalize(vec3(-.46,-.68,.64)))),20.);
   float rim=G((d-.84)/(.074+.23/R));
   float crescent=G((d-.72)/.115)*smoothstep(.1,.85,lens.y+.3*lens.x);
   vec3 refracted=whirl(point-lens*R*z*1.35,center,age);
   vec3 ink=mix(neon(point.x),refracted,.48);
   vec3 tint=refracted*(.38+.35*z)+ink*rim*.76;
   tint+=mix(ink,vec3(1.),.74)*(shine*1.8+crescent*.85+rim*.31);
   float waterDepth=point.y-profile(point.x).x+surge*(90.-deck.z+wave*11.);
   float alpha=cover*bubbleData.w*(1.-smoothstep(1.-min(.53,.87/R),1.,d));
   alpha*=smoothstep(-1.,2.,waterDepth);
   alpha*=smoothstep(42.,60.,length(p));
   color=vec4(gild(tint,gold)*alpha,alpha);return;
 }
 if(cover>.999 && drain>.995 && age>1.41){
   if(pass!=0)discard;
   vec3 water=gild(whirl(point,center,age),gold);
   if(blades && length(p)<80.)water=vortex(water,p,k,bladeAngle);
   color=vec4(water,1.);return;
 }
 vec2 q=point;
 if(blades && local.x>flowStart){
   vec2 curved=flow(local,k,a);
   q+=vec2((curved.x-local.x)/deck.y,curved.y-local.y);
 }
 if(pump.y>.001)q+=pumpRipple(point.x-pump.x,pump.y,clock.w);
 vec4 s=profile(q.x);
 if(gamble){
   // Keep a single continuous surface under the floating coin.
   float x=p.x;
   float lift=G(x/74.)*(15.-3.*cursor.z+9.*clock.z);
   float ripples=cos(.054*x)*sin(4.2*clock.w)*G(x/130.)*(1.4+1.6*cursor.z);
   s.x-=lift+ripples;
 }
 if(recovering){
   // Send crests away from the pointer. The two outer swells take turns
   // climbing the glass while the trough leaves the coin return legible.
   float dx=(local.x-cursor.x)/(deck.y*scale);
   float phase=clock.w*5.6;
   float wave=cos(sqrt(dx*dx+64.)*.059-phase);
   float left=G((key.x-65.-21.*sin(phase*.7))/59.);
   float right=G((key.x-449.+15.*sin(phase*.83))/39.);
   float lift=18.+11.*wave+left*(55.+24.*sin(phase))+right*(64.-25.*sin(phase));
   float power=cursor.z*smoothstep(-60.,44.,key.x);
   q.y+=power*lift;
   float clear=1.-smoothstep(80.,138.,abs(key.x-302.));
   float limit=point.y+s.x-24.+4.*wave;
   q.y=mix(q.y,-joinSurface(-q.y,-limit,8.),power*clear);
 }
 vec2 grad=vec2(-s.y,1.);
 float blend=0.;
 float sheet=-200.;
 float foam=0.;
 if(splashing){
   bool right=key.x>240.;
   float stretch=phone?(right?1.95:1.26):(right?1.:1.15);
   float x=(240.-abs(key.x-240.))*stretch;
   // Settle the rim under the raised crests while the light keeps moving.
   float hold=splashPower*smoothstep(-78.,0.,x)*(1.-smoothstep(68.,120.,x));
   s.xy=mix(s.xy,vec2(39.,0.),hold);
   float cycle=crestPhase;
   float crest=waveHeight(max(0.,(min(cycle,.43)-.21)*195.),right)*splashPower;
   float energy=smoothstep(12.,60.,crest);
   float pull=age<1.?smoothstep(0.,.36,age):0.;
   vec2 eye=vec2(480.+(deck.x-1824.)/scale,39.-center.y);
   float surface=mix(s.x-q.y,39.-point.y,pull);
   if(!right)sheet=lip(key,surface,stretch,false,eye,smoothstep(0.,.68,pull));
   if(right || pull>0.)sheet=max(sheet,lip(key,surface,phone?1.95:1.,true,eye,pull));
   float slope=(swellAt(x+3.,right)-swellAt(x-3.,right))/6.;
   // The plunging lip drives a smaller crest and entrains air below it.
   float impact=energy*smoothstep(.49,.58,cycle)*(1.-smoothstep(.61,.96,cycle));
   float front=x-77.-(cycle-.52)*185.;
   float runout=24.*G(front/17.)+8.*G((front+27.)/11.);
   s.x-=swellAt(x,right)+impact*runout;
   if(impact>0. && abs(front)<63. && q.y> -30.){
     vec2 uv=rot(.54)*vec2(front+18.,q.y-48.*cycle)*.29;
     float seed=hash(floor(uv));
     vec2 center=.28+.44*fract(seed*vec2(13.4,31.7));
     float fleck=G(length(fract(uv)-center)/(.13+.12*seed));
     foam=impact*G((front+18.)/22.)*G((q.y-26.)/21.)*(.13+.85*fleck);
   }
   s.y+=(right?1.:-1.)*slope*stretch/scale;
   blend=splashPower*smoothstep(-85.,-24.,key.x);
 }
 float d=q.y-s.x;
 float flood=d+surge*(90.-deck.z+wave*11.);
 float surface=1.-smoothstep(-3.,2.,flood);
 // Derivatives across the transparent early-out boundary are undefined.
 float depth=age>3.52 ? d*inversesqrt(1.+s.y*s.y) : d/max(1.,length(vec2(dFdx(d),dFdy(d)))*3.);
 if(splashing){
   depth=joinSurface(depth,sheet,12.);
   vec2 normal=vec2(dFdx(depth),-dFdy(depth));
   grad=normal/max(pixel,length(normal));
 }
 vec3 jet=vec3(-100.,0.,0.);
 if(blades && local.x>1340. && clock.y>.04 && clock.y<2.52){
   vec3 left=stream(local,false,a,clock.y);
   vec3 right=stream(local,true,a,clock.y);
   jet=left.x>right.x?left:right;
   depth=joinSurface(depth,jet.x,9.);
 }
 if(pass!=0){
   float r=length(lens);
   if(r>1.) discard;
   if(pass==7){
     // Transparent film with a soft reflected lower arc and a small sun glint.
     float life=bubbleData.w;
     float pop=smoothstep(.92,1.,life);
     float rim=G((r-.85)/(.09+.26/bubbleData.z));
     float glint=G(length((lens+vec2(.34,.52))*vec2(.86,1.3))/.21);
     float arc=G((r-.71)/.14)*smoothstep(.15,.83,lens.y+.32*lens.x);
     float sparkle=glint+arc*.66;
     float fade=smoothstep(0.,.11,life)*(1.-pop);
     float alpha=fade*min(1.,.14*(1.-r)+rim*.69+sparkle);
     vec3 shell=mix(vec3(.94,.08,.42),vec3(1.,.82,.91),.42*rim+.8*sparkle);
     shell+=vec3(.6,.55,.44)*sparkle;
     color=vec4(shell*alpha,alpha);return;
   }
   float z=sqrt(max(0.,1.-r*r));
   float R=bubbleData.z;
   float mask=pass==2?1.-smoothstep(-1.,6.,depth):smoothstep(.2,2.,depth);
   float alpha=(1.-cover*smoothstep(.15,.55,drain))*bubbleData.w*mask*(1.-smoothstep(1.-min(.68,.53/R),1.,r));
   vec2 b=q-lens*R*z*.69;
   vec3 local=liquid(b,splashing?s:profile(b.x));
   vec3 n=vec3(lens,z);
   float spec=pow(max(0.,dot(n,normalize(vec3(-.44,-.72,.69)))),14.);
   float rim=G((r-.78)/.17)*(.43+.28*lens.y-.18*lens.x);
   vec3 c=local*(.58+.39*z)+neon(point.x)*rim+vec3(1.,.78,.93)*(spec*1.8+.41*rim);
   if(pass==2)c+=vec3(.66,.09,.38)*(.43+.55*z)+vec3(1.,.52,.83)*G((r-.81)/.14);
   color=vec4(gild(c,gold)*alpha,alpha);
   return;
 }
 float t=clock.w;
 vec3 pink=neon(point.x);
 pink=mix(pink,vec3(1.,.014,.45),smoothstep(1220.,1430.,point.x));
 vec3 bg=vec3(.045,.018,.112)+pink*(.105+.14*k)*G(length((point-vec2(1620.,-33.))*vec2(.34,1.))/83.);
 bg+=pink*cursor.z*(.21*G(length((local-cursor.xy)*vec2(.4,1.))/86.)+.12*G(length(p)/83.));
 float throat=length(p);
 float angle=atan(p.y,p.x+.0001);
 float rad=throat+3.*sin(angle*3.-a*2.+throat*.09);
 float filament=.5+.5*sin(rad*1.13+angle*5.-a*3.+t*2.);
 float swirl=G((rad-52.)/13.)*(.18+.25*k)*(.3+filament*filament)*(.72+.28*sin(angle*3.-a));
 if(blades)bg+=pink*(swirl+.21*G(throat/62.));
 vec2 e=(local-vec2(1584.,-24.))*vec2(.32,1.);
 float path=length(e)+4.*sin(atan(e.y,e.x+.0001)*4.-a+t);
 if(blades)bg+=pink*G((path-58.)/9.)*(.09+.12*k)*(.65+.55*sin(.88*path+1.5*t));
 if(blades)for(int i=0;i<3;i++)bg+=pink*G((local.x-1731.)/43.)*G((point.y+47.-float(i)*13.)/1.1)*(1.-.91*splashPower);
 vec3 water=liquid(q,s);
 if(jet.x>-5.){
   float wet=smoothstep(-5.,3.,jet.x)*smoothstep(0.,64.,jet.y)*(1.-smoothstep(5.,40.,point.y));
   water=mix(water,pink*(.38+.23*G(depth/9.)),wet);
 }
 float caustic=.5+.5*cos(.32*q.x+.46*d+1.55*sin(q.x*.17+t*3.-a)+.8*cos(d*.55+t*3.));
 water+=pink*(.14+.26*k)*caustic*caustic*G(depth/23.);
 float strand=sin(d*.68+1.3*sin(.07*q.x+clock.w*3.)+.9*sin(q.x*.15-a*.5+d*.07));
 water+=mix(pink,vec3(1.),.12)*(.13+.28*k)*G(strand/.18)*G(depth/21.)*caustic;
 if(jet.x>-2.)water=streamLight(water,jet,a,k,depth);
 float pressure=pump.y*G((point.x-pump.x)/122.);
 water+=vec3(.02,.53,.78)*pressure*(.23+.14*cos((point.x-pump.x)*.18+t*28.))*G(depth/32.);
 vec3 rgb=mix(bg,water,smoothstep(-5.,.1,depth));
 if(gamble && depth> -5.){
   // Break the coin's reflection into short highlights that follow the pool.
   float radius=min(51.,(phone?912.:481.5)*deck.y*.133);
   float spread=radius+.24*max(depth,0.);
   float u=(p.x+6.*sin(.49*depth+t*3.)+3.*wave)/spread;
   float band=.5+.5*cos(.75*depth+1.6*wave+.8*sin(p.x*.19+t*3.));
   float beam=G(u)*exp(-max(0.,depth)/37.)*(1.+.14*cursor.z+.34*clock.z);
   float fleck=pow(band,4.)*G(u*1.35);
   rgb+=vec3(1.,.39,.015)*(.56*G(u*.65)*G(depth/42.)+beam*.48);
   rgb+=vec3(1.,.84,.25)*beam*(.3+.32*band+1.08*fleck);
 }
 rgb+=pink*(.36*G(depth/6.)+.28*G(depth/2.))+vec3(1.,.73,.94)*.85*G(depth/.79);
 // Composite over the HTML only where liquid or the blade graphic exists.
 float alpha=max(smoothstep(-13.,-1.,depth),smoothstep(0.,18.,point.y));
 if(gamble)alpha=smoothstep(-6.,-.5,depth);
 if(meter){
   float glow=1.-smoothstep(52.,76.,length(dial));
   rgb=mix(rgb,gauge(dial)*pump.w,glow);
   alpha=max(alpha,glow);
 }
 if(blades){
   alpha=max(alpha,1.-smoothstep(53.,74.,throat));
   if(age>3.52)alpha=max(alpha,smoothstep(1470.,1550.,local.x)*smoothstep(-92.,-63.,point.y));
 }
 if(cover>0.){
   vec3 swirl=whirl(point,center,age);
   float froth=G(flood/4.)*smoothstep(.05,.46,drain);
   float weight=cover*(1.-surface*(1.-G(length((point-center)*vec2(.55,1.))/68.)*(1.-smoothstep(1.3,1.6,age))));
   rgb=mix(rgb,swirl,weight);
   alpha=max(alpha,weight);
   rgb+=mix(pink,vec3(1.),.64)*(froth*cover+G(front/10.)*.53*rise*(1.-surface));
 }
 rgb=gild(rgb,gold);
 if(blend>0.){
   vec3 surf=waveLight(gild(bg,gold),pink,gold,-grad,depth,pixel);
   surf+=mix(vec3(1.,.72,.92),vec3(1.,.88,.54),gold)*foam*G((depth-6.)/9.);
   rgb=mix(rgb,surf,blend);
 }
 if(blades && throat<80.)rgb=vortex(rgb,p/(1.+cursor.z*.074),k,bladeAngle);
 color=vec4(rgb*alpha,alpha);
}
