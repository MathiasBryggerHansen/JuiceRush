// Coordinates are in tank widths. Positive y points down the cabinet.
// Returns flow in cabinet pixels per second and the local dye source.
uniform vec4 cue;
vec3 circulation(vec2 q,float dir,float clock,float pulse){
  int effect=int(cue.x);
  float phase=cue.y, force=cue.z, crown=cue.w;
  vec2 v=vec2(0.);
  float dye=0.;
  float t=clock;
  float r=length(q);
  vec2 tangent=dir*vec2(-q.y,q.x);
  if(effect==CHALLENGE || effect==ROYAL){
    // A counter-rotating double helix gathers around the winning fruit.
    float a=dir*(q.y*8.+t*3.);
    float spiral=.26*sin(a);
    float lane=exp(-106.*pow(abs(abs(q.x)-abs(spiral)),2.));
    v=vec2(134.*cos(a)*sign(q.x*spiral),-68.-92.*lane)+tangent*(155.+200.*pulse);
    dye=.15+.82*lane;
    if(effect==ROYAL){
      v=mix(vec2(90.*sin(12.*q.y+t*6.),-184.),v,crown);
      dye*=.65+.35*crown;
    }
  }else if(effect==LEGENDARY){
    float outburst=sin(phase*3.14159);
    v=tangent*(478.+225.*pulse)-q*126.+vec2(0.,-48.-(130.+100.*pulse)*outburst);
    dye=.25+.87*exp(-90.*(r-.34)*(r-.34));
  }else if(effect==UPGRADE){
    // A travelling, overturning front followed by downward backwash.
    vec2 d=q-vec2(dir*(.39-.88*phase),.62-1.42*phase);
    float front=exp(-14.*dot(d,d));
    v=vec2(-dir*150.,-370.)*front+dir*vec2(-d.y,d.x)*1480.*front;
    v.y+=125.*smoothstep(.42,.91,phase)-80.*pulse;
    dye=.16+front*1.65;
  }else if(effect==ZEST){
    float hot=exp(-25.*q.x*q.x);
    v=tangent*850.*exp(-5.*r*r)+vec2(98.*sin(q.y*32.+t*16.),-108.-206.*pulse)*hot;
    dye=.34+hot*(.7+pulse);
  }else if(effect==CONCENTRATE){
    // Draw inward through the throat, then release a narrow jet.
    float jet=smoothstep(.43,.58,phase);
    v=mix(-510.*q+tangent*280.,vec2(-342.*q.x,-332.*exp(-22.*q.x*q.x)),jet);
    dye=exp(-r*r*10.)+.6*jet;
  }else if(effect==BASKET){
    float opening=smoothstep(.25,.55,phase);
    v=vec2(q.x*465.*opening,-238.+515.*phase*phase);
    dye=exp(-14.*pow(abs(r-.57*phase),2.));
  }else if(effect==WILD){
    float split=tanh(11.*(q.x+.13*sin(t*5.)));
    v=vec2(117.*split,-128.*split)+vec2(-q.y,q.x)*split*421.;
    dye=.8-.47*abs(split);
  }else if(effect==FLAVOR){
    v=vec2(-dir*177.,124.*cos(13.*q.x+t*6.))+tangent*286.;
    dye=.42+.39*cos(q.y*26.+t*12.);
  }else if(effect==PRESS){
    v=vec2(119.*sin(t*3.+q.y*9.),-170.-108.*pulse);
    dye=.47;
  }
  return vec3(v*(.68+.54*force),dye*(.48+.53*force));
}
