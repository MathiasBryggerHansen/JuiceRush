in vec2 q;
flat in float power;
flat in float seed;
flat in float splash;
out vec4 color;
void main(){
 if(power<.015||splash<.5)discard;
 float phase=q.y*splash*.038-t*12.+seed*8.;
 float n1=noise(vec2(phase*.94,seed*33.));
 float n2=noise(vec2(phase*2.62,seed*13.+1.));
 float axis=(n1-.5)*.49+(n2-.5)*.17+.27*sin(q.y*4.+seed+t*3.)*sin(q.y*3.14);
 float w=(.41+.38*exp(-q.y*7.)+.64*exp((q.y-1.)*7.)+.17*(n2-.43)+.13*sin(phase*1.3))*power;
 float x=(q.x-axis)/max(.001,w);
 float v=fBm(vec2(x*3.2,phase*.68));
 float d=abs(x)+.24*(v-.5);
 if(d>1.17)discard;
 float edge=G((d-.87)/.088);
 float gleam=G((x+.48+.2*sin(phase*.5)+.37*(v-.5))/.115);
 float strand=G(sin(x*8.+v*4.+phase*.41)/.29);
 vec3 ink=pigment(res.y-gl_FragCoord.y);
 vec3 juice=mix(ink*ink*.47,ink*1.14,.38+.39*v+.17*x+.13*sin(phase+v));
 juice+=mix(ink,vec3(1.),.37)*(.76*edge+.7*gleam+.26*strand);
 juice+=vec3(.99,.97,1.)*(.86*G((d-.99)/.038)+.55*G((x+.57+.37*(v-.5))/.05));
 color=vec4(juice,(1.-smoothstep(.985,1.09,d))*smoothstep(0.,.07,q.y)*(1.-smoothstep(.88,1.,q.y))*.93);
}
