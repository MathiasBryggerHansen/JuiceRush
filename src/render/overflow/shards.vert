layout(location=0) in vec4 loc;
layout(location=1) in vec4 param;
layout(location=2) in vec4 edge;
out vec3 bary;
flat out vec3 normal;
flat out vec4 details;

flat out int pane;
void main(){
 float id=param.x,a=t-param.y;
 float u=hash(id+2.),v=hash(id+77.),m=hash(id*5.);

 vec3 pos=vec3(loc.xy,min(0.,edge.x+1.)*2.7*smoothstep(.0,.08,a)),N=vec3(0.,0.,1.);
 pane=int(edge.w);
 vec2 origin=loc.zw;
 vec2 center=origin;
 float opacity=1.;
 if(a>0.){
   float power=1.-exp(-3.3*a);
   vec2 vel=param.zw*vec2(578.,454.)+vec2((u-.5)*389.,-105.-356.*v);
   center+=vel*(.49*power+.23*a)+vec2(0.,(res.y>res.x?1080.:727.)*a*a);
   mat2 rx=rot((m-.5)*a*13.),ry=rot((u-.5)*a*12.),rz=rot((v-.5)*a*8.);
   pos.yz=rx*pos.yz;pos.xz=ry*pos.xz;pos.xy=rz*pos.xy;
   N.yz=rx*N.yz;N.xz=ry*N.xz;N.xy=rz*N.xy;
   float z=1./max(.49,1.-(pos.z+power*(v-.52)*738.)/968.);
   pos.xy*=z*(1.-.29*power);
   opacity=(1.-smoothstep(.41,.94,a))*(1.-.38*power);
 }
 bary=edge.xyz;normal=N;
 details=vec4(id,a,opacity,length(param.zw));
 gl_Position=vec4(screen(center+pos.xy),0.,1.);
}
