out vec2 q;
flat out float alpha;
flat out float type;
void main(){
 int id=gl_InstanceID;
 float i=float(id);
 vec4 box=panes[id%5];
 float a=t-impact[id%5]-hash(i+532.)*.49;
 vec2 center=box.xy+box.zw*vec2(.1+.8*hash(i+8.),.63);
 vec2 v=vec2(511.*(hash(i+18.)-.5),-186.-360.*hash(i+2.));
 center+=a*v+vec2(0.,772.*a*a);
 v.y+=1544.*a;
 float r=1.1+9.4*pow(hash(i*31.),3.);
 alpha=smoothstep(.01,.08,a)*(1.-smoothstep(.54,1.05,a));
 type=0.;
 if(id>=237){
   // Glistening beads pulled down the current, accelerating towards the eye.
   float age=t-1.08-hash(111.+i)*1.78;
   float u=sat(age*(.74+.78*hash(i+75.)));
   float theta=-u*13.+i*8.;
   float radius=panes[4].w*(1.-u);
   center=eye+vec2((hash(i)*res.x-eye.x)*(1.-u),0.)+vec2(cos(theta)*1.7,sin(theta)*.43)*radius;
   v=vec2(480.*sign(eye.x-center.x),sin(theta)*122.);
   r*=.89-.56*u;alpha=smoothstep(.01,.13,u)*(1.-smoothstep(.86,1.,u))*(1.-smoothstep(3.13,3.54,t));
   type=1.;
 }
 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 vec2 dir=normalize(v+.001);
 vec2 p=center+r*(dir*q.y*(1.+length(v)*.001)+vec2(-dir.y,dir.x)*q.x);
 if(alpha<.005)p=vec2(-100.);
 gl_Position=vec4(screen(p),0.,1.);
}
