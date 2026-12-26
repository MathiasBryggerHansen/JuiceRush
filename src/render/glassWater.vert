#version 300 es
layout(location=0) in vec4 orb;
uniform int pass;
uniform vec4 clock;
uniform vec4 cursor;
uniform vec4 pump;
uniform vec4 deck;
out vec2 lens;
out vec2 point;
flat out vec4 bubbleData;
float rand(float k){return fract(sin(k*54.131+1.23)*15731.143);}
void main(){
 vec2 uv=vec2(gl_VertexID&1,gl_VertexID>>1);
 lens=uv*2.-1.;
 bubbleData=vec4(0.);
 point=vec2(0.,deck.z)+uv*vec2(1824.,76.-deck.z);
 if(pass==1){
   bubbleData=orb;
   point=orb.xy+lens*orb.z;
   if(deck.w==3.)point.x=orb.x+lens.x*orb.z/deck.y;
 }
 if(pass==2){
   float id=float(gl_InstanceID);
   bool right=gl_InstanceID%2==1;
   float start=.19+rand(id)*1.86;
   float life=clock.y-start;
   float strength=smoothstep(.15,.55,start)*(1.-smoothstep(1.61,2.24,start));
   vec2 base=right?vec2(1783.,24.-60.*strength):vec2(1408.,12.-54.*strength);
   base+=vec2(20.*rand(id+46.)-9.,9.*rand(id+97.));
   vec2 v=vec2((right?-1.:1.)*(203.*rand(id+3.)-64.),-(109.+179.*rand(id+51.))*(.54+.46*strength));
   if(gl_InstanceID%4<2){
     base=right?vec2(1789.-65.*strength,27.-89.*strength):vec2(1400.+94.*strength,19.-85.*strength);
     v=vec2((right?-1.:1.)*(87.+163.*rand(id+57.)),-(36.+146.*rand(id+33.)));
   }
   vec2 center=base+life*(v+vec2(0.,367.*life));
   float r=.46+2.33*pow(rand(id+137.),4.);
   vec2 speed=v+vec2(0.,734.*life);
   vec2 dir=normalize(speed+vec2(.01));
   float alpha=smoothstep(0.,.042,life)*(1.-smoothstep(.59,.87,life));
   if(alpha==0.)center=vec2(-100.);
   point=center+r*(dir*lens.y*(1.+length(speed)*.004)+vec2(-dir.y,dir.x)*lens.x);
   point.x=deck.x+(point.x-1465.)/deck.y;
   bubbleData=vec4(center,r,alpha);
 }

 if(pass==3){
   float i=float(gl_InstanceID);
   float age=clock.y;
   float t=max(age-.38,0.);
   float k=smoothstep(0.,.5,age)*(1.-smoothstep(2.32,3.28,age));
   vec2 eye=vec2(deck.x,-35.+16.*k);
   float progress=fract(rand(i+6.)+t*(.33+.36*rand(i+9.)));
   float seed=rand(i+23.);
   float R=.94+6.6*pow(rand(i+63.),3.);
   float alpha=smoothstep(0.,.13,progress)*(1.-smoothstep(.87,1.,progress));
   vec2 center;
   if(gl_InstanceID<345){
     // Buoyant bubbles accelerate toward SPIN along both sides of the strip.
     float side=seed<.8?-1.:1.;
     float span=side<0.?deck.x+60.:1884.-deck.x;
     float dx=mix(span,76.,progress*progress*.68+.32*progress);
     float y=(91.-deck.z)*rand(i+17.)+deck.z+20.-42.*progress;
     y+=sin(dx*.012+t*4.+seed*6.28)*(8.+11.*progress);
     center=eye+vec2(side*dx,y);
   }else{
     // A second population spirals down toward the tips of the blades.
     float radius=mix(174.,45.,progress);
     float angle=6.283185*seed+progress*progress*5.8+t*2.35;
     vec2 radial=vec2(cos(angle),sin(angle));
     center=eye+radius*radial*vec2((1.+1.68*smoothstep(55.,174.,radius))/deck.y,1.);
     R*=.43+.46*(1.-progress);
   }
   alpha*=smoothstep(.48,.92,age)*(1.-smoothstep(2.86,3.46,age));
   float wobble=1.+.059*sin(i*7.+t*9.);
   point=center+R*lens*vec2(wobble/deck.y,1./wobble);
   bubbleData=vec4(center,R,alpha);
 }
 if(pass==7){
   // A few large bubbles escape either side of the coin. The finer fizz
   // stays low in the pool, away from the action and its score.
   float i=float(gl_InstanceID);
   bool rising=i<10.;
   float side=gl_InstanceID%2==0?1.:-1.;
   float life=rising?fract(i*.1+clock.w*(.39+.031*side)):
                     fract(rand(i+77.)+clock.w*(.31+.32*rand(i+11.)));
   float width=(deck.z< -100.?912.:481.5)*deck.y;
   float edge=min(.135*width,52.);
   float dx=rising?side*mix(edge+6.,.165*width,rand(i+45.)):
                   ((i-10.+rand(i+130.))/26.-.22)*.95*width;
   float x=deck.x+(dx+3.5*sin(7.*life+i))/deck.y;
   float height=rising?115.+30.*rand(i+91.):36.+14.*rand(i+83.);
   float y=81.-height*life*(.7+.3*life);
   float r=rising?3.5+5.4*rand(i+82.):1.6+3.8*rand(i+12.);
   r=min(r,.018*width);
   r*=(.73+.27*life)*(1.+.42*smoothstep(.92,1.,life));
   point=vec2(x,y)+lens*r*vec2(1./deck.y,1.);
   bubbleData=vec4(x,y,r,life);
 }
 if(pass==4 || pass==5){
   bool vibrate=pass==5;
   float i=float(gl_InstanceID);
   float life=fract(rand(i+77.)+clock.w*(.58+.58*rand(i+11.))*(vibrate?1.58:1.));
   float dx=(rand(i+210.)-.5)*(vibrate?208.:140.)+6.*sin(i+life*7.);
   if(vibrate)dx+=1.4*sin(clock.w*39.+i);
   vec2 center=vec2((vibrate?pump.x:deck.x+(cursor.x-1465.)/deck.y)+dx,81.-life*(91.-.24*abs(dx)));
   float r=(.9+3.9*pow(rand(i+12.),3.))*(.67+.33*life);
   float alpha=(vibrate?pump.y:cursor.z)*smoothstep(.04,.19,life)*(1.-smoothstep(.83,1.,life));
   point=center+lens*r;
   bubbleData=vec4(center,r,alpha);
 }
 if(pass==6){
   // Stagger the spray on either side of the powered Spin label.
   float i=float(gl_InstanceID);
   float life=fract(rand(i+13.)+clock.w*(.84+.55*rand(i+61.)));
   float inward=mod(i,2.)<1.?1.:-1.;
   bool phone=deck.z< -100.;
   float width=phone?912.:1824.*.264;
   float spread=30.+life*(120.*rand(i+76.)-43.);
   if(phone)spread/=inward<0.?1.95:1.26;
   float height=(54.+75.*rand(i+5.)+cursor.z*13.)*4.*life*(1.-life);
   vec2 center=vec2(1824.-width*.5+inward*(spread-240.)*width/480.,35.-height);
   float r=1.3+2.6*pow(rand(i+9.),3.);
   float alpha=smoothstep(.03,.24,life)*(1.-smoothstep(.68,.98,life));
   point=center+lens*r*vec2(1./deck.y,1.+abs(1.-2.*life));
   bubbleData=vec4(center,r,alpha);
 }
 gl_Position=vec4((point-vec2(0.,deck.z))/vec2(912.,(deck.z-76.)*.5)+vec2(-1.,1.),0.,1.);
}
