#version 300 es
precision highp float;
uniform sampler2D currents;
uniform float t,power,heat,shock,beatGlow;
uniform vec3 dye;
out vec4 frag;
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 f=fract(p);vec2 i=floor(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float fbm(vec2 p){
 mat2 m=mat2(1.63,1.21,-1.21,1.63);
 return .53*noise(p)+.266*noise(m*p)+.134*noise(m*m*p)+.07*noise(m*m*m*p);
}
vec3 glass(vec2 p, float j){
 return texture(currents,vec2(.5*(clamp(p.x,.002,.998)+j),clamp(p.y,.002,.998))).rgb;
}
void main(){
 vec2 uv=gl_FragCoord.xy/vec2(840.,452.);
 float j=step(.5,uv.x),side=1.-2.*j;
 vec2 p=vec2(uv.x*2.-j,1.-uv.y);
 vec2 center=vec2(.5+.13*sin(t*1.1),.47+.13*cos(t));
 vec2 q=p-center;
 float radius=dot(q,q);
 // Back-trace into the rolling current. The electric field increases shear
 // and compresses the caustic folds nearest the core.
 vec2 flow=turn(-side*(.46+heat*2.7)*exp(-9.*radius))*q+center;
 flow.y+=t*.39;
 flow.x+=.105*sin(6.7*flow.y+side*t+.67*cos(flow.x*5.-t));
 float n=fbm(flow*vec2(4.,2.8));
 float m=fbm(flow*vec2(6.1,3.8)+2.4*n);
 vec2 dq=(vec2(n,m)-.5)*(.062+.18*heat+.03*power);
 vec2 bend=p+dq;
 vec3 src=glass(bend,j);
 vec3 halo=.25*(glass(bend+vec2(.009,.008),j)+glass(bend-vec2(.009,.008),j)+
                glass(bend+vec2(.023,-.019),j)+glass(bend-vec2(.023,-.019),j));
 vec3 base=mix(vec3(.04,.44,1.),vec3(.79,.08,.92),j);
 vec3 tone=mix(base,dye,min(.97,power*1.26+heat*.22));
 tone=mix(tone,vec3(1.,.51,.045),.6*heat);
 float filaments=fbm(vec2(flow.x*5.+3.*n+1.6*m,flow.y*1.6));
 float d=abs(filaments-.563);
 float crease=.44*exp(-155.*d)+.18*exp(-29.*d);
 float vein=exp(-19.*abs(m-.56));
 vec3 col=.86*src+.22*halo;
 col+=tone*(crease+vein*.22+filaments*.23)*(.38+power*.34+heat*.47);
 col+=tone*heat*(.11+.34*shock)*exp(-7.*radius);
 col+=vec3(1.,.98,.83)*shock*exp(-145.*d)*vein;
 col*=.84+.18*beatGlow+.23*power*beatGlow;
 frag=vec4(min(col,vec3(.83))+.17*(1.-exp(-max(vec3(0.),col-.83)*5.88)),1.);
}
