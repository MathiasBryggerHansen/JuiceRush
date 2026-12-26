in vec2 q;
flat in float alpha;
flat in float type;
out vec4 color;
void main(){
 float r=length(q);if(r>=1.)discard;
 float z=sqrt(max(0.,1.-r*r));
 float spec=pow(max(0.,dot(vec3(q,z),normalize(vec3(-.43,-.55,.56)))),18.);
 vec3 ink=mix(pigment(res.y-gl_FragCoord.y),gold,type);
 vec3 c=ink*ink*.48+ink*(.23+.6*z+.17*q.y)+mix(ink,vec3(1.),.4)*(.72*G((r-.78)/.19)+.59*max(0.,q.y));
 c+=vec3(1.,.94,.84)*(1.7*spec+.5*G((r-.89)/.07));
 color=vec4(c,alpha*(1.-smoothstep(.71,1.,r)));
}
