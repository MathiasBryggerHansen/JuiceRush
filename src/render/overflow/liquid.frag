out vec4 color;
float joinSurface(float d,float e,float r){
 float f=max(0.,r-abs(d-e));
 return max(d,e)+.25*f*f/r;
}
vec3 vortex(vec3 bg,vec2 p,float k,float a){
 float r=max(length(p),.001),theta=atan(p.y,p.x+.0001);
 // Leave a dark separation between the blades when the fluid is also gold.
 bg*=1.-.68*(1.-smoothstep(36.,49.,r));
 float u=r/(45.-3.*k);
 float arg=theta-a+4.15*u;
 // Three tapering gold arms. The angle wraps in phase space, away from the contour.
 float da=(fract(3.*arg/TAU+.5)-.5)*TAU/3.;
 float width=(.87-.13*k)*pow(max(0.,sin(3.14159*min(u,1.))),.66);
 float blade=max((u-1.)*45.,(abs(da)-width)*r*inversesqrt(1.+17.*u*u));
 float sd=-joinSurface(-blade,8.-r,4.);
 float bevel=clamp(.5+.5*da/(.02+width),0.,1.);
 float lit=.55-.34*p.y/r+.28*cos(bevel*4.9);
 vec3 gold=mix(vec3(1.,.22,.005),vec3(1.,.94,.12),clamp(lit,0.,1.));
 gold=mix(vec3(1.,.78,.075),gold,smoothstep(5.,13.,r));
 gold+=vec3(.8,.54,.48)*G((sd+1.)/.68)+vec3(.62,.42,.29)*G((bevel-.18)/.12);
 // A single bright leading edge makes the three-fold rotation easy to follow.
 float glint=k*smoothstep(.55,.95,cos(arg))*smoothstep(.38,.86,u);
 gold+=vec3(.16,.42,.78)*glint;
 bg+=vec3(1.,.12,.01)*(.44*G(sd/4.)+.36*G(sd/1.6)+.28*G(r/46.));
 bg=mix(bg,gold,1.-smoothstep(-.4,.4,sd));
 return bg+vec3(1.,.77,.31)*(G(r/2.)+.54*G(r/6.));
}

// Gold viewed at a grazing angle. The throat of the funnel moves down as the pool empties.
vec3 whirl(vec2 point){
 vec2 p=(point-eye)*144./panes[4].w;
 p.x=116.*asinh(p.x/116.);
 p.y*=1.87;
 float r=max(.01,length(p));
 float a=atan(p.y,p.x+.00001);
 float l=log(1.+r/29.);
 float time=t-.8;
 float phi=a+3.46*time+2.86*l;
 vec2 dir=vec2(cos(phi),sin(phi));
 float z=l+time*.91;
 float n1=noise(dir*2.9+z*vec2(4.,-2.));
 float n2=noise(dir*8.+n1+z*vec2(3.,5.));
 float angle=phi+.15*n1+.064*n2;
 vec2 d=vec2(cos(angle),sin(angle));
 float ripple=noise(d*20.+vec2(3.*z,10.*z));
 float lace=noise(d*53.+vec2(14.*z,-7.*z)+ripple);
 float arms=.5+.5*sin(angle*3.+.55*n2);
 float w=.5+.5*sin(angle*7.+n2*2.+1.8*z+1.6*ripple);
 float thread=G(sin(angle*13.+1.7*ripple+2.6*n2+z*4.+lace)/.21);
 float beam=pow(w,5.)*(.25+.75*lace);
 float v=.23+.38*arms+.31*(n2-.5)+.19*(ripple-.5)+.14*(lace-.5);
 vec3 fluid=mix(vec3(.32,.106,.005),vec3(1.,.66,.026),sat(v*1.33));
 fluid+=vec3(.76,.67,.23)*(.44*beam+.23*thread+.13*arms);
 fluid+=vec3(1.,.97,.78)*smoothstep(.53,.91,lace)*(.65*thread+.86*beam);
 float edge=r-27.-3.8*sin(3.*phi)-8.*(n1-.5);
 fluid*=.22+.78*smoothstep(-6.,24.,edge);
 fluid+=vec3(1.,.65,.03)*(.74*G((edge-6.)/7.)+.21*G((edge-13.)/14.));
 fluid+=vec3(1.,.98,.69)*G((edge-7.)/1.94)*(.32+.73*arms);
 return mix(vec3(.045,.018,.009)+vec3(.49,.24,.0)*G(edge/8.),fluid,smoothstep(-6.,5.,edge));
}
vec3 juice(vec2 p,int j,vec3 dry,vec2 U){
 vec4 b=panes[j];float a=t-impact[j],amt=fill(j);
 float r=distance(p,eye),near=j==4?1.-smoothstep(74.,280.,r):0.;
 float delta=(j==4?eye.x:b.x+.5*b.z)-p.x;
 float surge=smoothstep(-.02,.52,a);
 vec2 flow=p*.019-vec2(surge*1.43*t*tanh(delta*.009),2.1*t);
 flow.y-=surge*(1.73+1.7*G(delta/128.))*a;
 vec2 warp=vec2(fBm(flow*.83+12.),fBm(flow*.93))-.5;
 float cloud=noise(flow*.84+warp*1.13);
 float detail=noise(flow*4.+warp*1.75);
 float height=surface(p.x,j)+16.*warp.x+5.*(cloud-.5);
 float depth=p.y-height;
 float dd=depth/max(1.,length(vec2(dFdx(depth),dFdy(depth))));
 float edge=G(dd/5.);
 float bulge=G((dd-2.)/15.);
 vec2 tilt=vec2(dFdx(cloud),-dFdy(cloud))*9.+warp*.41;
 tilt+=vec2(dFdx(depth),1.)*.41*bulge;
 vec3 N=normalize(vec3(tilt,1.));
 vec2 refraction=(N.xy*22.+warp*50.)*(1.+bulge);
 vec3 back=texture(game,(p+refraction)/res).rgb;
 float thick=smoothstep(0.,.42*b.w,max(0.,depth));
 vec3 body=mix(.88*fruit,.32*fruit*fruit,sat(thick*.81+warp.y*.55));
 body+=fruit*(.31*(cloud-.37)+.12*(detail-.48));
 vec3 shine=j==4?gold:mix(fruit,vec3(1.),.24);
 float bands=sin(flow.y*9.+flow.x*3.+warp.x*10.+2.8*sin(flow.x+6.*cloud));
 float caustics=G(bands/.18)*smoothstep(.35,.8,cloud);
 float foam=smoothstep(.49,.81,cloud*.55+.45*detail)*G((dd-6.)/18.);

 vec3 liquid=back*(.06+.16*fruit)+body+glassLight(N,U)*(.12+.18*cloud+.41*bulge);
 if(j==4){
   float level=sat(.75-.61*thick+.64*(cloud-.5)+.22*(detail-.5));
   liquid=mix(vec3(.49,.20,.004),vec3(.99,.74,.05),level);
   liquid+=vec3(1.,.83,.38)*(.38*caustics+.27*bulge)+glassLight(N,U)*.41;
 }
 liquid+=shine*(.19*caustics+.24*bulge+.64*foam);
 // Refracting bubbles rising at two depths.
 for(int i=0;i<2;i++){
   float z=float(i);vec2 q=(p+vec2(8.*sin(t*3.+p.y*.024),t*(59.+z*47.)))/(36.+z*31.);
   vec2 id=floor(q);float h=noise(id+31.*z);
   vec2 f=fract(q)-.29-.39*vec2(h,noise(id+15.));
   float rad=length(f)/(.042+.122*h*h);
   float mask=(1.-smoothstep(.81,1.13,rad))*smoothstep(.4,.61,h);
   vec3 tint=liquid*.49+shine*(.8*G((rad-.86)/.13)+1.55*G(length(f+vec2(.036,.054))/.03));
   liquid=mix(liquid,tint,mask);
 }
 vec3 rgb=mix(dry,liquid,smoothstep(-2.,1.,dd));
 if(j==4){
   rgb+=vec3(1.,.72,.045)*(.20*G(dd/12.)+.43*edge)+vec3(1.,.98,.76)*G(dd/1.34);
   float force=smoothstep(.94,1.72,t)*(1.-smoothstep(3.21,3.55,t));
   if(force>.001){
     float reach=1.-smoothstep(60.+900.*amt,145.+1800.*amt,r);
     float mask=max(near,max(smoothstep(-12.,12.,depth)*.91,reach*.88));
     float collapse=1.-.98*smoothstep(3.01,3.54,t);
     mask*=1.-smoothstep(178.*collapse,325.*collapse,r)*smoothstep(2.81,3.12,t);
     rgb=mix(rgb,whirl(eye+(p-eye)/collapse),force*mask);
   }
   float scale=1.-smoothstep(.78,1.51,t);
   if(scale>.01&&r<panes[4].w*.64){
    vec2 v=(p-eye)*(res.x>res.y?144.:307.)/panes[4].w/scale;
    rgb=vortex(rgb,v,.65*force,-t*(1.3+2.6*t));
   }
 }else{
   rgb+=shine*(.28*G(dd/12.)+.47*edge)+mix(shine,vec3(1.),.75)*G(dd/1.31);
 }
 return rgb;
}
void main(){
 vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
 vec3 rgb=vec3(0.);
 float alpha=0.;
 for(int j=0;j<5;j++){
   vec4 box=panes[j];float cut=paneEdge(p,box);
   if(cut>2.)continue;
   vec2 U=(p-box.xy)/box.zw;
   float a=t-impact[j];
   float cover=smoothstep(.01,.72,t);
   // The live DOM remains visible above the rising surface. Cover the busy
   // control completely so the original spinner cannot ghost through.
   alpha=(1.-smoothstep(-1.,1.,cut))*max(cover,smoothstep(-7.,6.,p.y-surface(p.x,j)));
   if(j==4){
     alpha=1.-smoothstep(-1.,1.,cut);
     rgb=mix(vec3(.013,.029,.099),vec3(.068,.015,.079),U.x);
   }
   vec3 dark=vec3(.018,.009,.057)+vec3(.19,.012,.057)*G(length((U-.5)*vec2(1.,1.35))/.56);
   dark+=vec3(.54,.035,.11)*(.61*G((cut+1.)/3.)+.16*G(cut/24.));
   vec3 bg=mix(rgb,dark,smoothstep(.0,.82,t)*(.66+.34*smoothstep(-.13,.53,a)));
   vec3 c=juice(p,j,bg,U);
   float r=length((U-.5)*vec2(box.z/box.w,1.));
   c+=vec3(1.,.81,.61)*.37*G((a-.049)/.071)*G(r/.54);
   rgb=mix(rgb,c,1.-smoothstep(-1.,1.,cut));
   break;
 }
 color=vec4(rgb,alpha);
}
