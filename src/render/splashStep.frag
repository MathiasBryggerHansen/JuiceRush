#version 300 es
precision highp float;
uniform highp sampler2D state;
uniform float dt, time, bias, pressure, seed;
uniform vec2 phase;
out vec2 nextWave;

// Each row runs from the outer wall towards the middle of SPIN.
// Store surface displacement and vertical velocity in button units.
vec2 sampleAt(int x){
 return texelFetch(state,ivec2(clamp(x,0,textureSize(state,0).x-1),int(gl_FragCoord.y)),0).xy;
}
void main(){
 int i=int(gl_FragCoord.x);
 float side=gl_FragCoord.y-.5;
 float dx=240./float(textureSize(state,0).x);
 vec2 center=sampleAt(i);
 if(i==0){
   // A broad push at the wall. Only this cell is driven. All other
   // motion follows from pressure gradients in the water.
   float angle=phase[int(side)]+.18*sin(time*3.1+seed+side);
   float lift=51.+37.*sin(angle)+11.*sin(angle*2.+side-.45)+6.*sin(angle*3.7+seed);
   float target=pressure*lift*(1.+bias*(1.-2.*side));
   // Light damping lets the surface rebound as the pressure drops.
   float v=center.y+dt*(780.*(target-center.x)-32.*center.y);
   nextWave=vec2(center.x+dt*v,v);
   return;
 }
 vec2 l=sampleAt(i-1),r=sampleAt(i+1);
 vec2 lap=l+r-2.*center;
 // Damped shallow-water wave with viscosity and a capillary term.
 // Low velocity diffusion keeps the smaller ripples behind the crest.
 float curvature=sampleAt(i-2).x+sampleAt(i+2).x-2.*center.x-4.*lap.x;
 float a=(266.*266.*lap.x+3.5*lap.y-12000.*curvature/(dx*dx))/(dx*dx);
 float loss=.62+27.*smoothstep(135.,230.,float(i)*dx);
 float v=(center.y+dt*a)/(1.+dt*loss);
 nextWave=vec2(center.x+dt*v,v);
}
