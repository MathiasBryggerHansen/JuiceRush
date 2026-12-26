in vec3 bary;
flat in vec3 normal;
flat in vec4 details;

flat in int pane;
out vec4 color;
void main(){
 float a=details.y;
 float d=max(0.,bary.x);
 vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
 vec2 U=gl_FragCoord.xy/res;
 float time=t-impact[pane];
 float seed=hash(details.x*12.);
 float radius=distance(p,bary.yz);
 float front=(time+.401)*1810.;
 float open=smoothstep(-10.,20.,front-radius-14.*noise(p*.018));
 if(a>0.)open=1.;
 if(open<=.001||details.z<=.01)discard;
 if(a<=0.&&paneEdge(p,panes[pane])>-.8)discard;
 vec2 R=normal.xy*sign(normal.z);
 float grain=noise(p*.32);
 float feather=smoothstep(.0,.11,a);
 if(bary.x<-.5){
   float side=-bary.x-1.;
   float spec=G((side-.14)/.13)+G((side-.89)/.165);
   float lum=.42+.53*noise(p*.086+t*.4)+.48*pow(abs(normal.y),4.);
   vec3 tint=mix(vec3(.016,.095,.135),vec3(.59,.87,1.),.17+.59*spec+.15*grain);
   color=vec4(tint*lum,details.z*.86*feather);
   return;
 }
 vec2 slope=vec2(dFdx(d),dFdy(d));
 vec2 grad=slope/max(.01,length(slope));
 float bevel=G((d-1.42)/1.44);
 float cut=G((d-.39)/.58);
 float spark=pow(abs(dot(grad,vec2(-.64,.768))),7.);
 float rim=G((d-1.07)/.54);
 float glint=noise(p*.019+seed*3.+t*1.1);
 vec2 turn=vec2(seed-.5,hash(details.x)-.5);
 vec2 off=(R*48.+turn*8.+grad*(6.+grain*3.)*bevel)/res;
 vec3 ref=vec3(texture(scene,U+off*1.042).r,texture(scene,U+off).g,texture(scene,U+off*.947).b);
 vec3 base=texture(scene,U).rgb;
 // First the slender, dark fissure, then one silver, light-facing lip.
 float scatter=(.10+glint*.74)*(.54+.56*grain);
 vec3 intact=mix(base,ref,.31+.39*bevel);
 intact*=1.-.71*cut-.12*bevel;
 intact+=vec3(.69,.87,1.)*rim*scatter*(.59+1.23*spark);
 intact+=vec3(.87,.97,1.)*G((d-.58)/.44)*scatter*.88;
 intact+=ice*.11*G((front-radius)/29.)*bevel;
 vec3 N=normal*sign(normal.z);
 float fresnel=.065+.93*pow(1.-abs(N.z),3.);
 vec2 env=reflect(vec3(0.,0.,-1.),N).xy;
 vec3 sky=texture(game,vec2(.5,.36)+env*vec2(.408,.274)+(U-.5)*.16).rgb;
 float line=env.y+.36*env.x+.69*(U.y-.5)+seed*.29;
 float bar=G((line+.52)/.088)+.45*G((line+.394)/.017)+.6*G((line-.61)/.166);
 float blue=G((env.x-.29*env.y+.58+U.x*.36)/.12);
 vec3 studio=vec3(.05,.12,.19)+.59*sky+vec3(.75,.94,1.)*bar+.71*ice*blue;
 vec3 glass=mix(ref*vec3(.89,.97,1.),studio,min(1.,fresnel+.036));
 glass+=vec3(.82,.93,1.)*(bar*.47+blue*.29);
 glass=mix(glass,glass*.24+studio*.58,bevel*.85);
 glass+=ice*bevel*(.18+.34*grain)+vec3(.81,.95,1.)*(rim*.63+cut*.51)*(spark+.04+glint*.61);
 float fade=details.z*open;
 color=vec4(mix(intact,glass,feather),fade*mix(1.,.84+.16*bevel,feather));
}
