// Cabinet pixels, positive Y down. Jet samples contain time, progress,
// beat phase and amplitude. Use the same moving boundary in every pass.
uniform vec4 jet, previousJet;
// Portrait shows a narrower section of the deck. Keep the pressure readout
// clear and put the moving tips inside that section in every simulation pass.
uniform float deckWidth;
float jetRoot(){return deckWidth<1820.?deckWidth*.16:205.;}
float jetRun(){return deckWidth<1820.?deckWidth*.24:565.;}
uniform vec3 juice[3];
uniform int fruitCount, pulseRow;
// Outer fruit feed their own side. A third fruit feeds the roots of both
// streams. On an upgrade the winning fruit's color travels with the crest.
vec3 jetInk(float side,float along,float pulse){
  vec3 color=juice[side<0.?0:max(0,fruitCount-1)];
  if(fruitCount==3) color=mix(juice[1],color,smoothstep(.22,.48,along));
  if(pulseRow>=0) color=mix(color,juice[pulseRow],smoothstep(.12,.86,pulse));
  return pow(color,vec3(1.55));
}
struct Jet {
  vec2 delta;
  float radius, pulse, phase, u, tip, tail, bulge;
};
float bellJet(float x){return exp(-x*x);}
float jetFade(){
  return smoothstep(2.88,3.2,jet.x)*(1.-smoothstep(.18,1.12,jet.x-finishAt));
}
Jet jetShape(vec2 p,vec4 sampleAt){
  float t=sampleAt.x;
  float release=smoothstep(.18,1.12,t-finishAt);
  float x=abs(p.x-931.)-jetRoot();
  float tip=jetRun()*sampleAt.y+min(64.,deckWidth*.04)*release;
  float tail=release*tip;
  float u=clamp(x,tail,tip);
  float crest=jetRun()*sampleAt.y*sampleAt.z/.74;
  float pulse=sampleAt.w*bellJet((u-crest)/(35.+.055*tip));
  float flow=mix(u,tip,bellJet((tip-u)/17.));
  float phase=flow*.023-4.1*t+.74*sign(p.x-931.);
  float wave=10.*sin(phase)+4.*sin(1.63*phase+.86*t)+3.*cos(.011*flow-2.7*t);
  float bulge=bellJet((tip-u)/39.);
  float width=14.+6.*power+4.5*sin(1.8*phase)+3.*cos(.016*u-3.1*t);
  float r=mix(width*smoothstep(-16.,85.,u-tail),19.+7.*power,bulge);
  r+=17.*pulse*smoothstep(-5.,40.,u-tail);
  r*=clamp(deckWidth/820.,.62,1.);
  return Jet(vec2(x-u,p.y-715.-wave),r,pulse,phase,u,tip,tail,bulge);
}
float jetDistance(Jet j){return length(j.delta)-j.radius;}
vec2 jetNormal(Jet j,float side){
  return j.delta*vec2(side,1.)/max(1.,length(j.delta));
}
// Signed wall speed from successive outlines, including the round tip.
// The leading face pushes water away, the receding face draws it back.
float wallSpeed(vec2 p,Jet j){
  float travel=jetDistance(jetShape(p,previousJet))-jetDistance(j);
  return clamp(60.*travel,-340.,480.);
}
