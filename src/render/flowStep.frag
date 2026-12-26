#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D fluid, pressure;
uniform vec2 extent;
uniform float time, power, impulse, dt;
uniform float finishAt;
uniform bool pump;
uniform int pass;
out vec4 nextState;
#include <cueField>
#include <pumpJet>
float gaussian(vec2 d){return exp(-dot(d,d));}
void main(){
 vec2 grid=vec2(textureSize(fluid,0)), cell=1./grid;
 vec2 uv=gl_FragCoord.xy*cell;
 // Spin uses adjacent tanks. Clamp every stencil and backtrace at the seam.
 float side=step(.5,uv.x);
 vec2 lo=vec2(pump?0.:.5*side,0.)+.5*cell;
 vec2 hi=vec2(pump?1.:.5+.5*side,1.)-.5*cell;
 vec2 L=max(lo,uv-vec2(cell.x,0.)), R=min(hi,uv+vec2(cell.x,0.));
 vec2 T=max(lo,uv-vec2(0.,cell.y)), B=min(hi,uv+vec2(0.,cell.y));
 vec2 spacing=extent*cell;
 if(pass==0){
   // Semi-Lagrangian transport of velocity and dye, in cabinet pixels/second.
   vec2 v=texture(fluid,uv).xy;
   vec2 back=clamp(uv-dt*v/extent,lo,hi);
   vec4 state=texture(fluid,back);
   vec2 p=uv*extent;
   float t=time,dir=side*2.-1.,y=p.y;
   float center=pump?mix(231.,1624.,side):210.+420.*side+(213.-y)*.74+
    40.*sin(t*1.35+.47*side+y*.012)+23.*sin(t*.9+y*.023+side)+10.*dir;
   float dx=p.x-center;
   float ribbon=exp(-dx*dx/(pump?20500.:4300.));
   vec2 force=vec2(0.);
   float ink=0.;
   if(pump){
     // Inward jets at the deck feed the two rising columns.
     float inlet=exp(-pow(abs(y-715.)/85.,2.));
     force=vec2(-dir*inlet*188.+78.*sin(y*.022+3.1*t)*ribbon,-34.-ribbon*186.);
     force*=.58+.74*power+.43*impulse;
     ink=(inlet*.42+ribbon*.5)*(.5+power);
     vec2 d=(p-vec2(931.,383.))/212.;
     force+=impulse*480.*d*gaussian(d*.63);
   }else{
     force=vec2(3.+ribbon*(34.+18.*cos(t*1.35+y*.012)),-14.-45.*ribbon);
     ink=ribbon*(.18+power*1.5);
   }
   vec2 q=vec2(dx-50.*sin(2.5*t+side),y-(pump?394.:234.)-93.*cos(t*1.94+side));
   force+=dir*vec2(-q.y,q.x)*gaussian(q/(pump?155.:92.))*
          (pump?2.45+1.6*power:.56+1.3*power)*(.81+.45*impulse);
   if(cue.x>.5){
     vec2 local=(p-(pump?vec2(center,382.):vec2(210.+420.*side,226.)))/420.;
     vec3 field=circulation(local,dir,t,impulse);
     force=force*.24+field.xy;
     ink+=field.z;
   }
   v=mix(state.xy,force,1.-exp(-dt*(pump?3.5:2.6)));
   float density=state.z*exp(-dt*1.8)+dt*ink;
   if(pump && cue.x<.5 && jetFade()>0. && abs(y-715.)<110.){
     Jet j=jetShape(p,jet);
     float gap=jetDistance(j);
     if(abs(gap)<56.){
       vec2 n=jetNormal(j,dir);
       float speed=wallSpeed(p,j);
       float contact=jetFade()*bellJet(gap/22.);
       // Match normal velocity at the moving wall before pressure projection.
       // Outward drag along the surface rolls the displaced water into eddies.
       v+=contact*(n*(speed-dot(v,n))+.44*j.pulse*vec2(dir*330.,0.));
       density+=dt*jetFade()*bellJet((gap-7.)/8.)*abs(speed)*.043;
     }
   }
   nextState=vec4(v,clamp(density,0.,1.4),state.w*.84);
   return;
 }
 if(pass==1){
   float divergence=.5*(texture(fluid,R).x-texture(fluid,L).x+texture(fluid,B).y-texture(fluid,T).y);
   nextState=vec4(texture(fluid,uv).w,divergence,0.,0.);
   return;
 }
 float l=texture(pressure,L).x,r=texture(pressure,R).x;
 float a=texture(pressure,T).x,b=texture(pressure,B).x;
 if(pass==2){
   float rhs=texture(pressure,uv).y;
   nextState=vec4(.25*(l+r+a+b-rhs),rhs,0.,0.);
   return;
 }
 vec4 c=texture(fluid,uv);
 // Project away compression. Both grid axes have nearly equal spacing.
 vec2 v=c.xy-.5*vec2(r-l,b-a);
 vec2 wall=clamp(min(uv-lo,hi-uv)*extent/spacing,0.,1.);
 nextState=vec4(clamp(v*wall,vec2(-480.),vec2(480.)),min(c.z,1.4),texture(pressure,uv).x);
}
