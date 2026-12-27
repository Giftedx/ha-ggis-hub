// The fire, its sparks, the light it throws, and the dust that drifts through the sunbeams.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  ShaderMaterial,
} from 'three';
import { at, Mesher, NOISE, clamp, ease, grit, noise, rng } from './kit.ts';
import { time } from './outside.ts';

export class Fire {
  group = new Group();
  light = new PointLight(new Color(1, 0.44, 0.13), 48, 15, 1.48);
  private heat = { value: 1 };
  private flare = 0;
  private sparks: InstancedMesh;
  private bits: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    max: number;
  }[] = [];

  constructor(shadows: boolean) {
    const uniforms = { t: time, heat: this.heat, grit };
    const make = (w: number, h: number, seed: number): Mesh => {
      const m = new Mesh(
        new PlaneGeometry(w, h, 1, 1),
        new ShaderMaterial({
          uniforms: { ...uniforms, seed: { value: seed } },
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          side: DoubleSide,
          vertexShader:
            'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: /* glsl */ `
          uniform float t, heat, seed; varying vec2 u; ${NOISE}
          void main() {
            float y = u.y, x = u.x - .5;
            // Tongues: the higher up, the more the noise tears the flame apart.
            float lick = fbm(vec3(u.x * 4.2 + seed, y * 2.1 - t * 1.7, t * .55 + seed));
            float fine = fbm(vec3(u.x * 11. - seed, y * 4.6 - t * 3.1, t * .9));
            x += (lick - .5) * y * .55;
            float body = 1. - smoothstep(.10, .46 - y * .20, abs(x));
            float tall = .52 + .30 * heat + (vnoise(vec3(u.x * 5. + seed, t * 1.4, seed)) - .5) * .5;
            float f = body * (1. - smoothstep(tall * .25, tall, y + (fine - .5) * .55)) * smoothstep(0., .06, y);
            f *= .55 + fine * .9;
            vec3 c = mix(vec3(1.7, .14, .02), vec3(3.6, 1.02, .10), smoothstep(.10, .52, f));
            c = mix(c, vec3(5.6, 3.4, 1.15), smoothstep(.54, 1.02, f));
            gl_FragColor = vec4(c * f * .58, 1.);
          }`,
        })
      );
      return m;
    };
    for (const [w, h, x, z, ry, s] of [
      [1.25, 1.0, 0, -3.72, 0, 1],
      [0.95, 0.86, -0.16, -3.5, 0.35, 4],
      [0.9, 0.92, 0.2, -3.58, -0.4, 9],
    ] as const) {
      const m = make(w, h, s);
      m.position.set(x, h / 2 + 0.12, z);
      m.rotation.y = ry;
      this.group.add(m);
    }
    // Peats and logs, glowing where they touch.
    const ember = new MeshStandardMaterial({ color: 0x1b1210, roughness: 1 });
    ember.onBeforeCompile = (sh) => {
      sh.uniforms.t = time;
      sh.uniforms.heat = this.heat;
      sh.uniforms.grit = grit;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;'
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vAt; uniform float t, heat;\n${NOISE}`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
          float crack = 1. - abs(fbm(vAt * 8.) * 2. - 1.);
          float glow = smoothstep(.72, .98, crack) + smoothstep(.34, .04, vAt.y) * .55;
          totalEmissiveRadiance += vec3(3.2, .62, .08) * glow * (.55 + .5 * vnoise(vec3(vAt.xz * 4., t * 1.3))) * heat;`
        );
    };
    const r = rng(9);
    const pile = new Mesher(),
      black = new Color(1, 1, 1);
    for (let i = 0; i < 6; i++)
      pile.add(
        new CylinderGeometry(0.07, 0.085, 0.95 - i * 0.05, 9),
        at(((i % 3) - 1) * 0.14, 0.13 + Math.floor(i / 3) * 0.13, -3.62 + (i % 2) * 0.12).multiply(
          new Matrix4().makeRotationFromEuler(
            new Euler(
              0.1 * (i % 2),
              (i % 2 ? 0.5 : -0.45) + i * 0.13,
              Math.PI / 2 + (i % 2 ? 0.12 : -0.12)
            )
          )
        ),
        black
      );
    for (let i = 0; i < 26; i++)
      pile.add(
        new IcosahedronGeometry(0.04 + r() * 0.06, 0),
        at((r() - 0.5) * 1.15, 0.05, -3.62 + (r() - 0.5) * 0.55, r() * 6, r() * 6),
        black,
        { round: false }
      );
    this.group.add(new Mesh(pile.build([], false), ember));
    // What comes off the kettle.
    const steam = new Mesh(
      new PlaneGeometry(0.34, 0.5).translate(0.05, 0.25, 0),
      new ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader:
          'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */ `uniform float t; varying vec2 u; ${NOISE}
          void main() {
            float n = fbm(vec3(u.x * 4., u.y * 3. - t * .8, t * .3));
            float x = u.x - .3 - u.y * .16 + (n - .5) * u.y * .8;
            float a = smoothstep(.05 + u.y * .26, 0., abs(x)) * smoothstep(0., .08, u.y) * smoothstep(1., .25, u.y) * smoothstep(.25, .7, n);
            gl_FragColor = vec4(1., .74, .52, a * .5);
          }`,
      })
    );
    steam.position.set(-0.23, 0.74, -3.27);
    steam.renderOrder = 3;
    this.group.add(steam);
    this.sparks = new InstancedMesh(
      new IcosahedronGeometry(0.013, 0),
      new ShaderMaterial({
        vertexShader:
          'void main() { gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
        fragmentShader: 'void main() { gl_FragColor = vec4(7., 2.4, .45, 1.); }',
      }),
      130
    );
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);
    this.light.position.set(0, 0.68, -2.66);
    this.light.castShadow = shadows;
    this.light.shadow.mapSize.setScalar(512);
    this.light.shadow.camera.near = 0.15;
    this.light.shadow.bias = -0.004;
    this.light.shadow.normalBias = 0.03;
    this.light.shadow.radius = 5;
    this.group.add(this.light);
  }

  feed(): void {
    this.flare = 1;
    for (let i = 0; i < 90; i++) this.spark(3.4);
  }
  private spark(force: number): void {
    const max = 0.7 + Math.random() * 1.5;
    this.bits.push({
      x: (Math.random() - 0.5) * 0.8,
      y: 0.3 + Math.random() * 0.4,
      z: -3.5 + Math.random() * 0.3,
      vx: (Math.random() - 0.5) * force * 0.7,
      vy: (0.5 + Math.random()) * force * 0.55,
      vz: Math.random() * force * 0.42,
      life: max,
      max,
    });
    if (this.bits.length > 130) this.bits.shift();
  }

  update(dt: number): void {
    const t = time.value;
    this.flare = ease(this.flare, 0, 1.1, dt);
    this.heat.value = 1 + this.flare * 1.6;
    const gutter = 0.84 + 0.22 * noise(t * 5.5, 0.5) + 0.13 * noise(t * 14, 7.5);
    this.light.intensity = 17.5 * gutter * (1 + this.flare * 1.7);
    this.light.position.x = (noise(t * 3, 3.5) - 0.5) * 0.06;
    if (Math.random() < dt * 9) this.spark(1.2);
    const m = new Matrix4();
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (let i = 0; i < 130; i++) {
      const b = this.bits[i];
      if (!b) {
        this.sparks.setMatrixAt(i, HIDE);
        continue;
      }
      b.vy += (0.7 - b.vy * 0.5) * dt;
      b.vx += (noise(b.y * 4, t * 2, i) - 0.5) * 5 * dt;
      b.vz *= Math.exp(-0.9 * dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y > 1.0 && b.y < 1.6 && b.z < -2.96) b.z = -2.95; // out under the arch, not through the mantel
      const s = clamp(b.life / b.max) * (0.6 + 0.4 * Math.sin(b.life * 40 + i));
      this.sparks.setMatrixAt(i, m.makeScale(s, s * 1.8, s).setPosition(b.x, b.y, b.z));
    }
    this.sparks.instanceMatrix.needsUpdate = true;
  }
}
const HIDE = new Matrix4().makeScale(0, 0, 0);

/** Slanting light from the opening, and the dust you only see because of it. */
export function buildBeams(): { group: Group; dark: { value: number } } {
  const g = new Group(),
    dark = { value: 0 };
  const mat = (seed: number): ShaderMaterial =>
    new ShaderMaterial({
      uniforms: { t: time, dark, grit, seed: { value: seed } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      vertexShader:
        'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float t, dark, seed; varying vec2 u; ${NOISE}
      void main() {
        float bars = fbm(vec3(u.x * 5. + seed, seed, t * .05)), a = smoothstep(.42, .75, bars);
        a *= smoothstep(0., .22, u.x) * smoothstep(1., .78, u.x) * smoothstep(1., .9, u.y) * pow(max(u.y, 0.), 1.5) * smoothstep(0., .1, u.y);
        gl_FragColor = vec4(vec3(1., .56, .26) * a * .035 * (1. - dark), 1.);
      }`,
    });
  for (let i = 0; i < 5; i++) {
    const m = new Mesh(new PlaneGeometry(5.0, 8.4), mat(i * 3.7));
    m.applyMatrix4(
      at((i - 2) * 0.24, 2.9 + i * 0.16, -0.5, 0.05 * (i - 2), Math.PI / 2 - 0.42 + i * 0.03)
    );
    m.matrixAutoUpdate = true;
    m.renderOrder = 5;
    g.add(m);
  }
  const n = 420,
    r = rng(4),
    p = new Float32Array(n * 3),
    s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    p.set([(r() - 0.5) * 12, r() * 5, -3.8 + r() * 8], i * 3);
    s[i] = r();
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(p, 3));
  geo.setAttribute('s', new BufferAttribute(s, 1));
  const dust = new Points(
    geo,
    new ShaderMaterial({
      uniforms: { t: time },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `attribute float s; uniform float t; varying float a;
      void main() {
        vec3 p = position;
        p += vec3(sin(t * .13 + s * 40.) * .7, mod(s * 7. + t * .035, 1.) * 1.4 - .7, cos(t * .1 + s * 70.) * .6);
        vec4 v = modelViewMatrix * vec4(p, 1.);
        // Brightest in the slab of sunlight under the opening.
        float beam = 1. - smoothstep(.0, 1.7, abs(p.y - (2.9 - (p.z + 4.) * .42)));
        a = (.10 + .9 * beam * (1. - smoothstep(2., 4.2, abs(p.x)))) * (.35 + .65 * sin(t * (.4 + s) + s * 90.));
        gl_PointSize = (1.4 + s * 2.6) * 16. / -v.z; gl_Position = projectionMatrix * v;
      }`,
      fragmentShader:
        'varying float a; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.6, .96, .52) * max(a, 0.) * smoothstep(.5, .1, d) * .85, 1.); }',
    })
  );
  dust.frustumCulled = false;
  g.add(dust);
  return { group: g, dark };
}
