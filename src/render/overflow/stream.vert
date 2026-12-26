out vec2 q;
flat out float power;
flat out float seed;
flat out float splash;
void main(){
 int id=gl_InstanceID;int j=id<5?0:1+(id-5)/2;
 vec4 b=panes[j];
 int k=res.y>res.x?j+1:(j==0?(id==0?1:id==4?3:2):4);
 vec4 dest=panes[k];
 bool mobile=res.y>res.x;
 seed=float(id);
 float a=(t-impact[j]-.12*hash(seed+27.))*(j==0?1.87:1.04);
 float x=b.x+b.z*(j==0?.1+.2*seed:.255+.46*float((id-5)%2)+.087*hash(seed*4.));
 if(mobile)x=b.x+b.z*(id%2==0?.117:.883)+sin(seed*2.7)*31.;
 float y=b.y+b.w-10.;
 power=smoothstep(.04,.32,a)*(1.-smoothstep(.86,1.35,a));
 float target=clamp(x,dest.x+14.,dest.x+dest.z-14.);
 float top=surface(target,k)+12.;
 float bottom=mix(y,clamp(top+12.,dest.y+22.,dest.y+dest.w-9.),smoothstep(0.,.26,a));
 y=mix(y,bottom,smoothstep(1.09,1.35,a));
 float radius=(mobile?31.:42.)*(.46+.47*hash(22.+seed));
 vec2 st=vec2(gl_VertexID&1,gl_VertexID>>1);
 q=vec2((st.x-.5)*3.6,st.y);
 splash=bottom-y;
 gl_Position=vec4(screen(vec2(mix(x,target,st.y)+q.x*radius,mix(y,bottom,st.y))),0.,1.);
}
