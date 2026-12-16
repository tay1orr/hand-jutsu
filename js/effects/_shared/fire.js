// 불꽃의 열에 따라 짙은 적색에서 백금색까지 올라가는 공통 색 함수
export const fire=/* glsl */ `
vec3 heat(float k) {
  k=max(0.,k);
  vec3 color=vec3(1.28,.036,.002)*sq(sat(k*1.3));
  color+=vec3(1.,.49,.012)*sq(sat((k-.46)*1.55));
  color+=vec3(.64,.85,.31)*sat((k-.95)*1.53);
  color+=vec3(1.15,1.1,.84)*sat(k-1.38);
  return color;
}
float embers(vec2 p,float t){
  vec2 q=p*vec2(7.,3.3);
  q.y+=t*1.75; q.x+=sin(p.y*4.+t)*.29+t*.57;
  vec2 i=floor(q);
  float k=hash(i);
  vec2 d=fract(q)-.15-vec2(hash(i+13.),hash(i+3.))*.7;
  return smoothstep(.38,.86,k)*beam(d.x+d.y*.4,.009)*beam(d.y,.049)*2.;
}
`;
