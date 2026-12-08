// Shader materials for mine pools: flowing lava, cracked ancient ice, and still dark water.
import * as THREE from 'three';
import { U } from './world.js';

const NOISE = `
  float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
  float cells(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h21(i + g), h21(i + g + 3.7));
      float dd = length(g + o - f); if (dd < d) { d2 = d; d = dd; } else if (dd < d2) d2 = dd; }
    return d2 - d; }`;

const VERT = `varying vec2 vUv; varying vec3 vWP; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;

export function poolMaterial(theme) {
  const frag = {
    magma: `
      void main(){
        vec2 c = vUv - 0.5; float d = length(c) * 2.0;
        vec2 p = vWP.xz * 1.6; float t = uTime;
        vec2 flow = vec2(fbm(p * 0.7 + t * 0.12), fbm(p * 0.7 - t * 0.1 + 3.0));
        float crust = cells(p * 1.3 + flow * 1.4 + vec2(t * 0.05, 0.0));
        float hot = 1.0 - smoothstep(0.03, 0.22, crust);
        float glow = fbm(p * 2.0 + flow * 2.0 - t * 0.3);
        vec3 crustC = mix(vec3(0.10, 0.04, 0.03), vec3(0.28, 0.08, 0.04), glow);
        vec3 lava = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.75, 0.25), glow);
        vec3 col = mix(crustC, lava * (1.4 + 0.4 * sin(t * 1.7)), hot);
        col += vec3(1.0, 0.35, 0.05) * smoothstep(0.75, 1.0, d) * 0.6;
        float a = 1.0 - smoothstep(0.92, 1.0, d);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }`,
    frost: `
      void main(){
        vec2 c = vUv - 0.5; float d = length(c) * 2.0;
        vec2 p = vWP.xz * 1.4;
        float cr = cells(p * 1.1); float crack = 1.0 - smoothstep(0.0, 0.05, cr);
        float deep = fbm(p * 0.8);
        vec3 col = mix(vec3(0.20, 0.42, 0.62), vec3(0.62, 0.84, 0.96), smoothstep(0.2, 1.0, d) * 0.7 + deep * 0.35);
        col = mix(col, vec3(0.92, 0.98, 1.0), crack * 0.75);
        vec3 V = normalize(cameraPosition - vWP); float fres = pow(1.0 - V.y, 2.0);
        col += vec3(0.5, 0.7, 0.9) * fres * 0.35 + vec3(0.3, 0.6, 1.0) * 0.08;
        col += vec3(0.9, 0.97, 1.0) * pow(vn(p * 6.0 + uTime * 0.05), 12.0) * 1.2;
        float a = 1.0 - smoothstep(0.93, 1.0, d);
        gl_FragColor = vec4(col, a * 0.96);
        #include <colorspace_fragment>
      }`,
    earth: `
      void main(){
        vec2 c = vUv - 0.5; float d = length(c) * 2.0;
        vec2 p = vWP.xz * 2.0; float t = uTime;
        float w = fbm(p + vec2(t * 0.15, t * 0.1)) - fbm(p * 1.7 - t * 0.12);
        vec3 col = mix(vec3(0.03, 0.12, 0.16), vec3(0.08, 0.28, 0.34), smoothstep(0.0, 0.9, 1.0 - d));
        col += vec3(0.25, 0.6, 0.7) * smoothstep(0.1, 0.35, w) * 0.25;
        float ring = sin(length(vWP.xz - vec2(floor(vWP.x) + 0.5, floor(vWP.z) + 0.5)) * 18.0 - t * 3.0) * 0.5 + 0.5;
        col += vec3(0.3, 0.7, 0.8) * ring * 0.04;
        col = mix(col, vec3(0.5, 0.75, 0.8), smoothstep(0.82, 0.97, d) * 0.5);
        float a = 1.0 - smoothstep(0.93, 1.0, d);
        gl_FragColor = vec4(col, a * 0.94);
        #include <colorspace_fragment>
      }`,
  }[theme];
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime }, vertexShader: VERT, fragmentShader: 'varying vec2 vUv; varying vec3 vWP; uniform float uTime;\n' + NOISE + frag });
}

/** a heap of cave-wall boulders filling one tile, tinted for the floor theme */
const wallMats = {};
export function wallMass(theme, r) {
  const col = { earth: ['#5e5866', '#4c4656'], frost: ['#687696', '#56628a'], magma: ['#6a4a40', '#5a3e36'], crystal: ['#5e5080', '#4e4270'] }[theme];
  const g = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const key = theme + k % 2;
    const m = wallMats[key] || (wallMats[key] = new THREE.MeshStandardMaterial({ color: col[k % 2], roughness: 0.9, flatShading: true, emissive: col[k % 2], emissiveIntensity: 0.18 }));
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + r() * 0.25, 1), m);
    const pos = b.geometry.attributes.position;
    const seed = r() * 100;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const hsh = Math.abs(Math.sin(Math.round(x * 97) * 12.9898 + Math.round(y * 97) * 78.233 + Math.round(z * 97) * 37.719 + seed) * 43758.5453) % 1;
      const f = 1 + (hsh - 0.5) * 0.3;
      pos.setXYZ(i, x * f, y * f, z * f);
    }
    b.geometry.computeVertexNormals();
    b.position.set((r() - 0.5) * 0.5, 0.35 + k * 0.35 + r() * 0.2, (r() - 0.5) * 0.5); b.scale.y = 1.1 + r() * 0.5; b.rotation.set(r() * 3, r() * 3, r() * 3);
    b.castShadow = true; b.receiveShadow = true; g.add(b);
  }
  if ((theme === 'frost' || theme === 'crystal') && r() < 0.7) {
    const im = new THREE.MeshStandardMaterial({ color: '#cfeaff', emissive: '#5aa8ff', emissiveIntensity: 0.6, roughness: 0.1 });
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.07 + r() * 0.06, 0.4 + r() * 0.5, 5), im); c.position.set((r() - 0.5) * 0.6, 0.9 + r() * 0.5, (r() - 0.5) * 0.6 + 0.3); c.rotation.set((r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8); g.add(c); }
  }
  if (theme === 'magma' && r() < 0.6) {
    const gm = new THREE.MeshBasicMaterial({ color: '#ff6a1a' });
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.05), gm); v.position.set((r() - 0.5) * 0.4, 0.6, 0.42); v.rotation.z = (r() - 0.5) * 0.8; g.add(v);
  }
  return g;
}
