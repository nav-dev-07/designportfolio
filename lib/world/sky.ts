import * as THREE from 'three';
import { NOISE_GLSL, SKY_GLSL, U } from './shared';

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...U },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform float uTime,uStars; uniform vec3 uCloudLit,uCloudDark;
      ${NOISE_GLSL} ${SKY_GLSL}
      float cover(vec2 q){ vec2 w=vec2(fbm(q*.7+3.),fbm(q*.7+11.)); return fbmFine(q+w*1.6+vec2(uTime*.006,0.)); }
      // The same clouds in broad strokes: enough to tell which side faces the sun.
      float coverSoft(vec2 q){ vec2 w=vec2(fbmSoft(q*.7+3.),fbmSoft(q*.7+11.)); return fbm(q+w*1.6+vec2(uTime*.006,0.)); }
      void main(){
        vec3 d=normalize(vDir); vec3 c=skyBase(d);
        float s=max(dot(d,uSunDir),0.);
        if(d.y>0.005){
          // Long wind-blown streaks, stretched toward the sun like the light itself.
          vec2 q=d.xz/(d.y+.16); q=vec2(q.x*1.05,q.y*.42);
          float n=cover(q*1.1);
          float m=smoothstep(.465,.69,n)*smoothstep(.015,.16,d.y);
          // Clear sky skips the second, light-finding sample.
          float n2=m>0.?coverSoft(q*1.1+normalize(uSunDir.xz)*vec2(.16,.1)):n;
          // Sun from behind: thin edges and raised folds catch it, deep folds fall into shade.
          float fold=(n-n2)*6.5, rim=1.-smoothstep(.5,.66,n);
          float lit=smoothstep(0.,1.,clamp(fold+.5+rim*.22+pow(s,4.)*.45,0.,1.));
          vec3 cc=mix(uCloudDark,uCloudLit,lit); cc+=uCloudLit*pow(lit,5.)*(.1+.28*pow(s,3.));
          cc=mix(cc,skyBase(normalize(vec3(d.x,.04,d.z))),.1);
          c=mix(c,cc,m*.88);
        }
        c+=uGlow*(smoothstep(.9986,.9992,s)*.9+pow(s,420.)*.9);
        if(uStars>.01&&d.y>0.){
          vec2 g=vec2(atan(d.z,d.x)*60.,asin(d.y)*64.); vec2 id=floor(g),f=fract(g)-.5; float h=hash12(id);
          vec2 o=(vec2(hash12(id+7.),hash12(id+19.))-.5)*.7;
          float tw=.6+.4*sin(uTime*(1.+h*2.)+h*40.);
          c+=vec3(1.,.92,.96)*smoothstep(.09,.0,length(f-o))*step(.86,h)*tw*uStars*smoothstep(.05,.4,d.y);
        }
        c+=(hash12(gl_FragCoord.xy)-.5)/190.;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), material);
  mesh.frustumCulled = false;
  // Last of the opaque pass, so the clouds are only computed where sky is actually visible.
  mesh.renderOrder = 10;
  return mesh;
}
