#version 300 es
precision highp float;
uniform float t,power,beatGlow;
uniform vec3 dye;
uniform bool light;
out vec4 frag;
// Render into the same orientation as the side-glass atlas. The bubble
// simulation samples this current's center and vertical drift in spinCurrent.
void main(){
 float j=step(420.,gl_FragCoord.x),x=gl_FragCoord.x-j*420.,y=gl_FragCoord.y;
 float u=y/452.,phase=t*1.35+.47*j;
 float center=210.+(213.-y)*.74+40.*sin(phase+y*.012)+23.*sin(t*.9+y*.023+j)+(j*2.-1.)*10.;
 float slope=-.74+.48*cos(phase+y*.012)+.529*cos(t*.9+y*.023+j);
 vec3 hue=mix(vec3(0.,.616,1.),vec3(.796,.11,1.),j);
 vec3 core=mix(vec3(.25,.933,1.),vec3(1.,.486,.925),j);
 vec3 col=vec3(.009,.021,.083)+hue*.039;
 float boost=power/.28;
 float pulse=1.38-1.76*fract(t*.53+.21*j);
 float pigment=boost*(.071+.04*beatGlow)*max(0.,1.-abs(u-pulse)/.35);
 if(abs(x-center)<149.){
   for(int i=-11;i<=11;i++){
     if(light && (i+11)%3!=0)continue;
     float f=float(i),q=f*.14;
     float ph=phase*1.1+y*.018+q;
     float twist=phase*1.85+u*5.+q;
     float dx=x-center-f*(3.7+2.55*sin(ph))-15.*sin(twist)-f*.8*cos(u*18.+phase);
     float tangent=slope+.0459*f*cos(ph)+.166*cos(twist)-f*.0319*sin(u*18.+phase);
     float d=abs(dx)*inversesqrt(1.+tangent*tangent);
     float peak=.50+.27*sin(phase*.92+f*.047);
     float p=clamp(min((u-.65*peak)/(.35*peak),(peak+.19-u)/.19),0.,1.);
     float fade=clamp(min(u/(.65*peak),(1.-u)/(.81-peak)),0.,1.);
     vec3 tone=mix(.677*hue,i%4==0?vec3(.72,.98,1.):core,p)*fade;
     float shine=(i%5==0?.55:.20)*(1.-smoothstep(.08,i%5==0?2.1:1.13,d));
     float halo=.023*(1.-smoothstep(20.,29.,d))+.047*(1.-smoothstep(7.,11.,d))+.077*(1.-smoothstep(2.,4.,d));
     float k=light?2.45:1.;
     col+=k*(tone*(halo+shine)*(.60+.15*beatGlow+.19*boost)*(.73+.24*cos(f*2.+phase))+dye*pigment*(1.-smoothstep(2.5,4.5,d)));
   }
 }
 float dist=length(vec2(x-mix(410.,10.,j),y-245.));
 col+=dye*(.085+.18*beatGlow)*boost*max(0.,1.-dist/320.);
 frag=vec4(col,1.);
}
