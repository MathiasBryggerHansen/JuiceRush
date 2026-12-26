out vec4 color;
void main(){
 vec2 U=gl_FragCoord.xy/res;

 vec3 c=texture(finalScene,U).rgb;
 // Soften the highest contrast at the subpixel edges of rotating shards.
 if(t>.39 && t<2.8){
   vec2 stepPx=.57/res;
   vec3 tl=texture(finalScene,U-stepPx).rgb,tr=texture(finalScene,U+vec2(stepPx.x,-stepPx.y)).rgb;
   vec3 br=texture(finalScene,U+stepPx).rgb,bl=texture(finalScene,U+vec2(-stepPx.x,stepPx.y)).rgb;
   vec3 blur=.25*(tl+tr+br+bl);
   float contrast=max(length(tl-br),length(tr-bl));
   c=mix(c,blur,.63*smoothstep(.15,.55,contrast));
 }
 vec3 bloom=max(vec3(0.),textureLod(finalScene,U,3.).rgb-.52)*.44+max(vec3(0.),textureLod(finalScene,U,5.).rgb-.38)*.33;
 c+=bloom*vec3(1.,.82,.72);
 color=vec4(c,texture(finalScene,U).a);
}
