#version 300 es
precision highp float;
// The original Tidal Spin breakers. Draw only the strip visible in the glass.
uniform float t, beatGlow, span;
uniform vec2 size;
uniform bool travelling;
out vec4 frag;
#define S smoothstep
#define TAU 6.2831853
float sq(float a){return a*a;}
float g(float a){return exp(-a*a);}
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
float kick;
vec3 palette(float f){
 vec3 a=mix(vec3(.015,.73,1.),vec3(.18,.09,1.),S(.0,.45,f));
 a=mix(a,vec3(.9,.014,.96),S(.35,.68,f));
 return mix(a,vec3(1.,.017,.19),S(.68,1.,f));
}
vec3 glass(vec3 hue,vec3 rim,float value,float edge,float foam){
 vec3 col=mix(vec3(.013,.006,.094),hue*.56,value);
 col+=rim*(.36*edge+.6*foam)+vec3(.68,.77,.94)*foam*foam;
 return col;
}
vec3 surf(vec2 uv){
 float u=t-.9;
 vec2 p=(uv-.5)*vec2(span,1.);
 // Propagating breakers curl over a shallow bed.
 float px=p.x+u*1.58;
 float swell=.14*sin(px*1.63+.8*sin(px*1.3))+.1*sin(px*2.7+.3*u);
 p.y-=swell;
 p.x+=.12*cos(px*1.63)*sin(3.5*p.y);
 float a=fbm(vec2(.93*p.x+u*1.1,p.y*1.8-u*.46));
 float b=fbm(vec2(1.71*p.x+u*1.6,2.4*p.y+u*.44)+a);

 float k=uv.x+.085*sin(2.5*p.x+u*4.)+.18*(a-.5);
 vec3 col=vec3(.013,.007,.08)+palette(k)*(.08+.17*b+.055*sin(p.x*2.2+u*3.8));
 for(int i=0;i<3;i++){
   float n=float(i);
   float dir=i==1?-1.:1.;
   float x=p.x+u*(1.15+n*.215)*dir+n*2.4;
   float peak=sin(x*(2.+.16*n)-.3*sin(1.3*x+u)+.15*sin(3.*p.y+u));
   float y=p.y+.13-.165*n;
   float cre=peak*(.068+.029*cos(.63*x-u))+.043*sin(4.37*x+n+u)+.025*sin(6.6*x+u*1.9)+.19*(a-.5);
   float h=y-cre+.068*(b-.5);
   vec2 wavevec=vec2(mod(x+1.6,3.2)-1.6,y);
   wavevec=turn(-3.85*exp(-dot(wavevec,wavevec)*11.))*wavevec;
   h+=.84*(wavevec.y-y)*g(y*2.1);
   float n1=fbm(vec2(x*2.,h*7.)+b*1.45);
   h+=.09*(n1-.5);
   float l=g(h*29.);
   float spec=g(h*175.)+.53*g((h-.022)*305.);
   float lace=g((sin(48.*h+8.*n1+3.*b))*5.)*g(h*6.)*S(.33,.74,n1);
   vec3 tint=palette(k+.08*sin(n*3.+x*.61+u));
   vec3 rim=mix(vec3(.11,.87,1.),vec3(1.,.09,.61),S(.25,.68,k));
   float flux=fbm(vec2(x*3.2,(h*.64+.11*n1)*12.)+b*2.);
   float caustic=.047/(.057+abs(flux-.53))+.04/(.05+abs(n1-.49));
   float foam=S(.48,.74,flux)*g(h*13.);
   vec3 juice=glass(tint,rim,.06+1.35*n1+.32*b,l+g(h*7.)*.48,spec*.67+lace*.81+foam*.66);
   juice+=tint*(.32*caustic+.36*n1*n1)+rim*.12*caustic*caustic;
   col=mix(col,juice,S(-.043,.005,h)*(.71+n*.061));
   col+=rim*(l*.19+.08*g(h*9.));
 }
 return col*(.87+.22*kick);
}
void main() {
  kick=beatGlow;
  vec2 uv=gl_FragCoord.xy/size;
  vec3 color=surf(vec2(uv.x,1.-uv.y));
  // The full-width upgrade breaker travels through the rolling reel mask.
  float mask=travelling?S(0.,.33,uv.y)*S(0.,.21,1.-uv.y):1.;
  frag=vec4(color*mask,mask);
}
