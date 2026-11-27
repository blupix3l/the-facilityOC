// Post processing: bodycam look with barrel/fisheye distortion, grain, vignette.
import * as THREE from 'three';

const FRAG = `
uniform sampler2D tDiffuse;
uniform vec2 uRes;
uniform float uTime, uGrain, uBarrel, uVig, uExpo, uBlack, uWhite, uDread, uGlitch, uPing;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453123); }
vec3 aces(vec3 x){
  return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0);
}
void main(){
  vec2 c = vUv - 0.5;
  c.x *= uRes.x / uRes.y;
  float r2 = dot(c, c);
  // barrel / fisheye
  vec2 d = c * (1.0 + uBarrel * (r2 * 1.35 + 0.42));
  d.x /= (uRes.x / uRes.y);
  vec2 uv = d + 0.5;
  // glitch rows
  if (uGlitch > 0.001) {
    float row = floor(uv.y * 90.0);
    uv.x += (hash(vec2(row, floor(uTime*22.0))) - 0.5) * 0.09 * uGlitch;
  }
  float inside = step(max(abs(uv.x-0.5), abs(uv.y-0.5)), 0.5) * step(length(d), 0.72);
  vec3 col;
  if (inside > 0.0) {
    float ca = 0.0016 * (0.4 + r2 * 1.6);
    vec2 dir = normalize(d + 1e-6);
    vec3 cr = texture2D(tDiffuse, uv - dir * ca).rgb;
    vec3 cg = texture2D(tDiffuse, uv).rgb;
    vec3 cb = texture2D(tDiffuse, uv + dir * ca).rgb;
    col = vec3(cr.r, cg.g, cb.b);
    col *= uExpo;
    col = aces(col);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, 0.86); // muted facility palette
    float vig = smoothstep(1.05, 0.28, length(d) + uDread * 0.25);
    col *= mix(1.0, vig, uVig);
    col *= (1.0 - uDread * 0.22 * smoothstep(0.25, 0.7, length(d)));
    float g = hash(uv * uRes * 0.37 + uTime * 137.0) - 0.5;
    col += g * uGrain * (0.35 + (1.0 - l) * 0.65);
    col = mix(col, vec3(0.0), uBlack);
    col = mix(col, vec3(1.0), uWhite);
  }
  gl_FragColor = vec4(pow(max(col, 0.0), vec3(1.0/2.2)), 1.0);
}
`;

const VERT = `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.u = {
      tDiffuse: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uGrain: { value: 0.06 },
      uBarrel: { value: 0.06 },
      uVig: { value: 0.85 },
      uExpo: { value: 1.0 },
      uBlack: { value: 0 },
      uWhite: { value: 0 },
      uDread: { value: 0 },
      uGlitch: { value: 0 },
      uPing: { value: 0 }
    };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false
    });
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.setSize(1, 1);
  }

  setSize(w, h) {
    if (this.rt) this.rt.dispose();
    const scale = this.qualityScale || 1;
    this.rt = new THREE.WebGLRenderTarget(
      Math.max(2, Math.floor(w * scale)),
      Math.max(2, Math.floor(h * scale)),
      { depthBuffer: true, type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }
    );
    this.u.uRes.value.set(this.rt.width, this.rt.height);
  }

  setQualityScale(s) {
    this.qualityScale = s;
    const sz = new THREE.Vector2();
    this.renderer.getSize(sz);
    this.setSize(sz.x, sz.y);
  }

  render(scene, camera, dt) {
    this.u.uTime.value += dt;
    this.u.tDiffuse.value = this.rt.texture;
    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }

  dispose() {
    this.rt.dispose();
    this.mat.dispose();
  }
}
