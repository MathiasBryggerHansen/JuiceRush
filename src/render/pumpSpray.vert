#version 300 es
precision highp float;
uniform highp sampler2D velocity;
uniform float flowing,t,power,cue,finishAt,drainAt,reelX;
uniform float legendary;
uniform float boardScaleY;
#include <pumpJet>
uniform int spray;
layout(location=0) in vec4 data;
layout(location=1) in vec3 shape;
flat out vec4 info;
flat out float opacity;
flat out float row;
out vec2 uv;
void main(){
 info=data;opacity=shape.x;row=shape.z;
 float squash=shape.y;
 if(spray!=0){
   float i=float(gl_InstanceID),u=t-cue;
   float a=data.x,b=data.y,d=data.z,e=data.w,f=shape.x,j=shape.y,z=shape.z;
   row=-1.;
   if(spray==1){
     float age=fract(b+(.235+.36*e)*u+.115*smoothstep(0.,finishAt-cue,u));
     float depth=1./(1.65-1.18*age);
     info.x=a*1990.-65.+sin(7.*age+j*6.283185)*32.+(age-.5)*95.*(d-.5);
     info.y=919.-1130.*pow(age,1.25);
     info.z=(1.34+pow(f,4.)*11.3)*depth;
     opacity=(.63+.36*z)*smoothstep(0.,.09,age)*(1.-smoothstep(.86,.99,age));
     if(i<51.)info.z=(6.+f*f*22.)*(.52+.78*depth)*(.81+.36*power);
     else opacity*=smoothstep(0.,.18,power-i/1240.+.51);
     if(info.x>470.&&info.x<1390.&&info.y>195.&&info.y<600.)opacity*=.4;
     info.w=a+.22*d;
     squash=1.+.067*sin(4.*t+i);
   }else{
     float age=(u-.018-.36*b)/(.93+.71*e);
     if(age<=0.||age>=1.){gl_Position=vec4(2.,2.,0.,1.);return;}
     info.x=reelX+(a-.49)*2130.*pow(age*.83+.17,.8)+sin(t*3.+(1250.+i)*56.)*28.;
     info.y=744.-(740.+275.*f)*pow(age,.83)+37.*sin(5.*age+9.*z);
     info.z=(3.+28.*d*d*d)*(1.+1.5*age);
     info.w=.55+f*.79;
     opacity=(1.-smoothstep(.72,1.,age))*.92;
     squash=1.+.088*sin(age*12.+1250.+i);
   }
   float tension=exp(-pow(abs(t-finishAt+.36)/.235,2.));
   info.z*=1.-.28*tension;
   opacity*=1.-.29*tension;
   if(info.x>466.&&info.x<1390.)
     opacity*=1.-.94*smoothstep(477.,515.,info.y)*(1.-smoothstep(562.,593.,info.y));
   if(info.y-info.z<154.)
     opacity*=smoothstep(523.,661.,abs(info.x-931.)-info.z)*smoothstep(.83,1.05,u)*(1.-smoothstep(drainAt-.19,drainAt-.02,t));
   if(opacity<.004||info.z<.65){gl_Position=vec4(2.,2.,0.,1.);return;}
 }
 if(flowing>.5 && row<0.)info.xy+=texture(velocity,info.xy/vec2(1862.,846.)).xy*.041;
 if(legendary<.5 && row<0. && abs(info.y-715.)<96. && jetFade()>0.){
   Jet j=jetShape(info.xy,jet);
   float gap=jetDistance(j)-info.z;
   if(gap<24.){
     vec2 n=jetNormal(j,sign(info.x-931.));
     info.xy+=n*jetFade()*max(0.,3.-gap);
     // A rising speck passes behind the stream before emerging on top.
     opacity*=mix(1.,smoothstep(1.,10.,length(j.delta)),jetFade());
   }
 }
 uv=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*1.14;
 vec2 p=info.xy+uv*info.z*vec2(squash,1./squash);
 // The reel window includes the lock row. Keep the fruit and their
 // bubbles circular even when that window is taller on a phone.
 if(abs(info.x-931.)<456. && abs(info.y-397.)<198.)
   p.y=info.y+(p.y-info.y)*boardScaleY;
 gl_Position=vec4(2.*p/vec2(1862.,846.)-1.,0.,1.);
}
