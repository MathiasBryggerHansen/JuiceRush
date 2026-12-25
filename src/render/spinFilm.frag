#version 300 es
precision highp float;
uniform sampler2D field;
uniform float t,power,heat,shock;
uniform vec3 dye;
flat in vec4 info;
flat in float opacity;
in vec2 uv;
out vec4 frag;
float g(float x){return exp(-x*x);}
float energy(vec3 c){return dot(c,vec3(.27,.53,.2));}
vec3 glass(vec2 p,float side){
 return texture(field,vec2(clamp(p.x,1.,419.)+side*420.,clamp(p.y,1.,451.))/vec2(840.,452.)).rgb;
}
void main(){
 float side=step(420.,info.x),s=info.w,R=info.z;
 vec2 C=vec2(info.x-side*420.,452.-info.y);
 float focus=smoothstep(.15,.83,opacity);
 float angle=atan(uv.y,uv.x), roll=31.*s+t*(.7+s*.6);
 vec2 p=uv;
 float wob=smoothstep(4.,38.,R);
 p.x+=wob*.075*sin(roll*2.7)*p.y;
 p*=1.+wob*(.027*sin(3.*angle+2.*roll)+.014*cos(4.*angle-roll*2.4));
 float r=length(p);
 if(r>1.06)discard;
 float z=sqrt(max(0.,1.-r*r));
 vec3 n=normalize(vec3(p,max(z,.001)));
 vec3 ray=reflect(vec3(0.,0.,-1.),n);
 vec3 trans=refract(vec3(0.,0.,-1.),n,1./1.333);
 vec3 tint=mix(mix(vec3(.05,.69,1.),vec3(1.,.11,.58),side),dye,power*.85);
 // Project the curved reflection into the moving luminous stream and the four edge lights.
 vec2 q=C+ray.xy*(107.+90.*opacity+32.*s)/(1.31+ray.z*.46);
 vec3 glow=glass(q,side)*.54+.23*(glass(q+vec2(5.,4.),side)+glass(q-vec2(5.,4.),side));
 float soft=9.+(1.-focus)*11.;
 q+=vec2(11.*sin(.025*q.y+t),9.*sin(.037*q.x-t)); float edge=g((q.x-66.)/soft)*g((q.y-305.)/72.)+.8*g((q.x-361.)/soft)*g((q.y-145.)/55.)
      +g((q.y-459.)/(soft*1.72))*g((q.x-176.)/68.)+.66*g((q.y+17.)/(soft*1.9))*g((q.x-216.)/77.);
 vec2 pos=C+R*(p+.92*trans.xy*(1.-z));
 vec3 through=glass(pos,side);
 float fres=.025+.975*pow(1.-z,3.8);
 float phase=3.1*angle+.9*sin(2.*angle+roll)+1.2*roll;
 vec3 film=.58+.42*cos(vec3(0.,2.15,4.2)+phase+z*13.);
 vec3 rim=mix(tint,film,.29);
 float width=1.6/R+.027+.055*(1.-focus);
 float contour=g((r-.947)/width);
 float value=.48+.34*sin(phase)+.23*cos(2.*angle+s*31.+t);
 vec3 l=normalize(vec3(182.-C.x+78.*sin(t*1.15+side),476.-C.y,62.+138.*s));
 float hot=pow(max(0.,dot(ray,l)),19.+89.*focus);
 float sweep=pow(max(0.,dot(ray,normalize(vec3(C.x-144.,-C.y-12.,84.+48.*sin(roll))))),68.); vec3 c=through*(.99-.32*r*r)+tint*.038;
 c+=mix(tint,vec3(1.),.46)*sweep*.57; c+=mix(glow,vec3(1.),.24*energy(glow))*(.16+1.03*r*r);
 c+=mix(tint,vec3(1.),.65)*edge*(.13+.39*focus)*(.19+.81*r);
 c+=rim*((.20+value*.92)*contour+.46*fres+.11*g((r-.82)*9.));
 c+=vec3(.88,.96,1.)*(hot+.21*pow(hot,.19))*(.58+1.42*focus);
 c+=tint*g((r-.72)*5.)*.26*max(0.,dot(-l.xy,p));
 float a=opacity*(1.-smoothstep(1.-max(.98/R,.018),1.025,r));
 if(R<7.)c+=(1.-smoothstep(0.,7.,R))*mix(tint,vec3(1.),.44)*.67;
 frag=vec4(c,a);
}
