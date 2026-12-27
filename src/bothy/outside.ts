// What you see through the big opening: a glen at first light. Painted rather than lit,
// because the colours matter more than the physics out there.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Season } from '../app/almanac.ts';
import {
  LAST,
  at,
  Mesher,
  NOISE,
  clamp,
  fbm,
  grit,
  lerp,
  noise,
  paint,
  rng,
  smooth,
  vary,
} from './kit.ts';

export const SUN = new Vector3(-7, 13, -185);
const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
export const time = { value: 0 };
/** 0 is dawn, as it always is here but for the bells, and 1 is the middle of the night. */
export const dark = { value: 0 };
/** How high the sun is when it is up. */
export const UP = SUN.y;

/** What grows out there, and how much of it is under snow. Colours are as paint. */
interface Look {
  /** The braes: one patch, another, and where the bushes are. */
  readonly brae: readonly [number, number, number];
  readonly hill: number;
  /** The bushes: most of them, and the rest. Then the grass. */
  readonly bush: readonly [number, number];
  readonly grass: number;
  /** How much of a clump is in bush. */
  readonly thick: number;
  /** How high the tufts stand. */
  readonly tall: number;
  readonly pine: readonly [number, number];
  readonly larch: readonly [number, number];
  /** The height that snow lies down to. */
  readonly snow: number;
}
const LOOKS: Readonly<Record<Season, Look>> = {
  winter: {
    brae: [0x5a4a34, 0x6c5a3a, 0x5a4048],
    hill: 0x5a4a40,
    bush: [0x5c3a42, 0x74505a],
    grass: 0x94804e,
    thick: 0.6,
    tall: 0.8,
    pine: [0x1f302c, 0x8a6a3a],
    larch: [0x3c2a26, 0x7a5038],
    snow: -9,
  },
  // Gorse, which is out before anything else.
  spring: {
    brae: [0x4c662a, 0x6c7a30, 0x6a6a2a],
    hill: 0x5c6a3c,
    bush: [0xe8b41e, 0xf6d24a],
    grass: 0x74903a,
    thick: 0.62,
    tall: 0.95,
    pine: [0x20302a, 0x8a6a3a],
    larch: [0x3a5226, 0xa8a048],
    snow: 9,
  },
  summer: {
    brae: [0x50552a, 0x7a6a30, 0x7a4b6e],
    hill: 0x67603c,
    bush: [0x9b4a97, 0xc879ae],
    grass: 0x77763a,
    thick: 0.86,
    tall: 1,
    pine: [0x20302a, 0x8a6a3a],
    larch: [0x20302a, 0x8a6a3a],
    snow: 99,
  },
  // Bracken, which goes the colour of the coo.
  autumn: {
    brae: [0x6a5426, 0x8a6428, 0x8a4422],
    hill: 0x7c5630,
    bush: [0xa84a1a, 0xd07a26],
    grass: 0xa08838,
    thick: 0.84,
    tall: 1.05,
    pine: [0x20302a, 0x8a6a3a],
    larch: [0x8a4a12, 0xf0a030],
    snow: 99,
  },
};

export interface Outside {
  readonly group: Group;
  train(t: number): void;
  /** Takes the sun down behind the hills: 0 is as it was, 1 is night. */
  nightfall(to: number): void;
}

export function buildOutside(season: Season): Outside {
  const look = LOOKS[season];
  const g = new Group();
  const sky = new Mesh(
    new PlaneGeometry(620, 260),
    new ShaderMaterial({
      uniforms: { t: time, dark, grit, sun: { value: SUN } },
      depthWrite: false,
      fog: false,
      vertexShader:
        'varying vec3 p; void main() { p = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: /* glsl */ `
      uniform float t, dark; uniform vec3 sun; varying vec3 p; ${NOISE}
      /** The Merry Dancers: two curtains, sharp along the foot, that fold and go up in rays. */
      vec3 dancers(float h) {
        vec3 c = vec3(0.);
        for (int i = 0; i < 2; i++) {
          float k = float(i), x = p.x * .017 + k * 3.7;
          float fold = fbm(vec3(x * 1.45 + t * .022, t * .03, 5. + k)) - .5;
          float up = h - .095 - k * .085 - fold * .38;
          float rays = .38 + .62 * vnoise(vec3((x + fold * .9) * 26., t * .22, k * 9.));
          float some = smoothstep(.18, .58, vnoise(vec3(x * 1.3 - t * .03, 3. + t * .02, k * 5.)));
          float a = smoothstep(-.01, .026, up) * exp(-max(up, 0.) * mix(6.2, 3.8, rays)) * rays * some;
          c += mix(vec3(.12, 1.05, .48), vec3(.62, .20, .92), smoothstep(.04, .32, up)) * a * mix(1.55, .95, k);
        }
        return c;
      }
      vec3 night(float h) {
        vec3 c = mix(vec3(.035, .060, .150), vec3(.008, .012, .050), smoothstep(0., .75, h));
        vec2 q = p.xy * .42, cell = floor(q);
        float n = h31(vec3(cell, 3.)), d = length(fract(q) - .5 - .3 * vec2(h31(vec3(cell, 7.)) * 2. - 1., h31(vec3(cell, 9.)) * 2. - 1.));
        c += vec3(.9, .95, 1.2) * step(.86, n) * smoothstep(.26, .0, d) * (.65 + .35 * sin(t * (1. + n) + n * 90.));
        return c + dancers(h);
      }
      vec3 dawn(float h) {
        vec2 d = (p.xy - sun.xy) / vec2(1.25, 1.);
        float near = exp(-length(d) / 42.);
        vec3 c = mix(vec3(.88, .25, .08), vec3(.66, .16, .19), smoothstep(.0, .20, h));
        c = mix(c, vec3(.29, .11, .30), smoothstep(.12, .42, h));
        c = mix(c, vec3(.08, .06, .23), smoothstep(.34, .85, h));
        c += vec3(.75, .24, .04) * near * .5;
        // Two decks of cloud, each lit from underneath by the sun.
        for (int i = 0; i < 2; i++) {
          float k = float(i), s = mix(.020, .034, k);
          vec3 q = vec3(p.x * s + t * mix(.010, .018, k), p.y * s * mix(3.1, 4.2, k) - k * 9., 23. + k * 7. + t * .006);
          float n = fbm(q), under = fbm(q - vec3(0., .34, 0.));
          float cover = smoothstep(.50, .66, n + .07 * sin(p.y * .09 + k * 2.)) * smoothstep(.03, .16, h);
          float lit = clamp((n - under) * 3.4 + .42, 0., 1.);
          vec3 shade = mix(vec3(.20, .09, .25), vec3(.36, .12, .20), near);
          vec3 glow = mix(vec3(.95, .26, .24), vec3(1.35, .38, .12), clamp(near * 1.6, 0., 1.));
          c = mix(c, mix(shade, glow, lit), cover * .88);
        }
        float r = length(p.xy - sun.xy);
        c += vec3(5., 2.7, 1.0) * smoothstep(4.6, 3.8, r) + vec3(1.0, .4, .08) * exp(-r / 8.);
        return c;
      }
      void main() {
        float h = (p.y - 2.) / 72.;
        // Only while one turns into the other are there two to draw.
        gl_FragColor = vec4(dark <= 0. ? dawn(h) : dark >= 1. ? night(h) : mix(dawn(h), night(h), dark), 1.);
      }`,
    })
  );
  sky.position.set(0, 90, -190);
  sky.renderOrder = LAST;
  g.add(sky);

  /* ---------- hills ---------- */
  const land = new Mesher();
  const haze = (p: Vector3): Color => {
    const toSun = Math.exp(-Math.hypot(p.x - SUN.x, (p.y - 8) * 1.4) / 46);
    return new Color(0.2, 0.095, 0.25).lerp(new Color(0.95, 0.34, 0.11), clamp(toSun * 0.85));
  };
  /** Snow, blue where the sun is not. `lies` is how much of it a slope holds. */
  const snowed = (c: Color, p: Vector3, up: number, lit: number, steep: number): Color => {
    const down = look.snow + 5 * fbm(p.x * 0.12, p.z * 0.12, 6);
    const lies = smooth(down, down + 1.6, p.y) * smooth(steep, steep + 0.18, up);
    if (lies === 0) return c;
    return c.lerp(
      new Color(0.22, 0.16, 0.42).lerp(new Color(1.25, 0.6, 0.38), clamp(lit * 0.95)),
      lies * 0.94
    );
  };
  const ridge = (x: number, z: number): number => 1 - Math.abs(fbm(x, z, 0, 5) * 2 - 1);
  const peak = (x: number, z: number, px: number, pz: number, w: number, tall: number): number => {
    const d = Math.hypot((x - px) / w, (z - pz) / (w * 0.85));
    return Math.max(0, 1 - d) ** 1.18 * tall * (0.72 + 0.42 * ridge(x * 0.045 + 3, z * 0.045));
  };
  const far = (x: number, z: number): number =>
    Math.max(
      peak(x, z, -33, -104, 31, 25),
      peak(x, z, 26, -98, 29, 27),
      peak(x, z, -66, -96, 40, 30),
      peak(x, z, 66, -108, 44, 33),
      peak(x, z, -25, -150, 24, 17),
      peak(x, z, 12, -156, 25, 16),
      peak(x, z, 1, -174, 20, 9)
    ) -
    3.4 +
    1.6 * fbm(x * 0.05, z * 0.05);
  grid(land, -150, 150, -178, -46, 96, 44, far, (p, n) => {
    const L = SUN.clone().sub(p).normalize();
    const lit = clamp(n.dot(L) * 1.35 + 0.1),
      up = clamp(n.y);
    const scree = noise(p.x * 0.3, p.y * 0.5, p.z * 0.3);
    const rock = paint(0x4b3560)
      .lerp(paint(0x6c4b63), scree)
      .lerp(paint(look.hill), smooth(0.55, 0.9, up) * smooth(16, 3, p.y));
    rock
      .multiplyScalar(0.5)
      .add(new Color(0.95, 0.3, 0.2).multiplyScalar(lit * (0.45 + 0.4 * scree)));
    snowed(rock, p, up + scree * 0.3, lit, 0.62);
    return rock.lerp(haze(p), clamp(smooth(50, 200, -p.z) * 0.66 + smooth(5, -3, p.y) * 0.22));
  });
  /* ---------- the near braes ---------- */
  const near = (x: number, z: number): number => {
    const d = -z - 4;
    const bank =
      x > 0
        ? smooth(0.2, 7.5, x) * 3.7 + smooth(6, 20, x) * 3
        : smooth(0.9, 7.5, -x) * 2.7 + smooth(6, 20, -x) * 2;
    const drop = -smooth(2, 44, d) * 3.6;
    return (
      0.5 +
      bank * smooth(-3, 20, d) +
      drop * (1 - 0.35 * smooth(2, 22, Math.abs(x))) +
      (fbm(x * 0.24, z * 0.24, 1) - 0.5) * 2.1 * smooth(1, 9, d)
    );
  };
  const braeColour = (p: Vector3, n: Vector3): Color => {
    const L = SUN.clone().sub(p).normalize(),
      lit = clamp(n.dot(L) * 1.1 + 0.16);
    const k = fbm(p.x * 0.35, p.z * 0.35, 2);
    const c = paint(look.brae[0])
      .lerp(paint(look.brae[1]), smooth(0.4, 0.6, k))
      .lerp(paint(look.brae[2]), smooth(0.55, 0.68, k));
    if (n.y < 0.72) c.lerp(paint(0x6a5a60), 0.7);
    c.multiplyScalar(0.55).add(new Color(1.0, 0.52, 0.24).multiplyScalar(lit * 0.42));
    return snowed(c, p, n.y + (k - 0.5) * 0.5, lit, 0.62).lerp(haze(p), smooth(10, 62, -p.z) * 0.5);
  };
  grid(land, -34, 34, -52, -4.6, 70, 46, near, braeColour);

  // Tufts use the same vertex colours, depth and material as the hills.
  const r = rng(77);
  for (let i = 0; i < 2600; i++) {
    const z = -5.2 - r() ** 1.7 * 30,
      x = (r() - 0.5) * lerp(13, 52, (-z - 5) / 30),
      y = near(x, z);
    const clump = fbm(x * 0.35, z * 0.35, 2),
      bush = clump > 0.5 ? r() < look.thick : r() < 0.12;
    const s = lerp(0.16, 0.42, r()) * (bush ? 1 : 0.85) * look.tall;
    const base = vary(paint(bush ? look.bush[r() < 0.7 ? 0 : 1] : look.grass), r, 0.3);
    const back = new Color(1.3, 0.62, 0.32),
      hz = haze(V(x, y, z)),
      hk = smooth(10, 62, -z) * 0.5;
    const dark = base.clone().multiplyScalar(0.32).lerp(hz, hk),
      tip = base.clone().multiplyScalar(0.85).lerp(back, 0.28).lerp(hz, hk);
    for (let k = 0; k < 7; k++) {
      const a = r() * 6.28,
        l = r() * 0.55,
        w = s * 0.16;
      const top = V(x + Math.cos(a) * s * l, y + s * (1.05 - l * 0.5), z + Math.sin(a) * s * l),
        mid = y - 0.04;
      land.tri(
        V(x + Math.cos(a) * s * 0.2 - w, mid, z),
        V(x + Math.cos(a) * s * 0.2 + w, mid, z),
        top,
        (p) => (p.y > y + s * 0.3 ? tip : dark)
      );
    }
  }
  for (const [x, z, s] of [
    [4.9, -17, 3.5],
    [5.9, -19, 4.3],
    [4.2, -22, 2.7],
    [6.6, -16, 3.6],
    [3.4, -27, 2.0],
    [5.4, -28, 2.6],
    [-6.4, -20, 3.0],
    [-7.4, -18, 3.7],
    [-5.3, -26, 2.1],
  ] as const) {
    // Every third one is a larch, which is the only one to notice what month it is.
    const [dark, rim] = Math.round(s * 10) % 3 ? look.pine : look.larch;
    pine(land, x, near(x, z) - 0.2, z, s, r, haze(V(x, 3, z)), dark, rim, season === 'winter');
  }
  for (let i = 0; i < 46; i++) {
    // boulders
    const z = -7 - r() * 24,
      x = (r() - 0.5) * 34,
      s = lerp(0.2, 0.9, r() ** 2);
    land.add(
      new ConeGeometry(s, s * 1.1, 6, 2),
      at(x, near(x, z) + s * 0.15, z, r() * 6, r() * 0.4, r() * 0.4),
      braeColour
    );
  }

  // The morning train's viaduct bends around the head of the loch. Keep the
  // arches open to the water and put the soffits in the same mesh as the land.
  const face = paint(0x815566),
    shadow = paint(0x553956),
    coping = paint(season === 'winter' ? 0xf6dde1 : 0xdc9169);
  for (let span = -3; span <= 3; span++) {
    const mid = span * 3.6;
    // A straight deck between piers on the parabola z = -34 + 0.027 x².
    const bridge = (x: number, y: number, depth = 0): Vector3 =>
      V(x, y, -34 + 0.027 * (1.8 ** 2 + mid * (2 * x - mid)) - depth);
    const strip = (x: number, w: number, y: number, h: number, c: Color): void => {
      land.quad(bridge(x, y), bridge(x + w, y), bridge(x + w, y + h), bridge(x, y + h), c);
    };
    strip(mid - 1.8, 3.6, 2, 0.065, shadow);
    strip(mid - 1.8, 3.6, 2.065, 0.175, face);
    for (let j = 0; j < 6; j++) strip(mid - 1.8 + j * 0.6, 0.06, 2.33, 0.16, shadow);
    strip(mid - 1.8, 3.6, 2.49, 0.044, shadow);
    strip(mid - 1.8, 3.6, 2.24, 0.09, coping);
    for (const s of [-1, 1]) {
      const x = mid + s * 1.51;
      strip(x, s * 0.29, -3.5, 3.5, s < 0 ? face : paint(0x724862));
      strip(mid + s * 1.68, s * 0.12, 0, 2, face);
      land.quad(bridge(x, -3.5), bridge(x, 0), bridge(x, 0, 1.2), bridge(x, -3.5, 1.2), shadow);
      land.quad(
        bridge(x, -0.12, -0.015),
        bridge(x + s * 0.29, -0.12, -0.015),
        bridge(x + s * 0.29, 0, -0.015),
        bridge(x, 0, -0.015),
        shadow
      );
    }
    const arch = (j: number, radius: number, depth = 0) => {
      const a = (j * Math.PI) / 12;
      return bridge(mid + Math.cos(a) * radius, Math.sin(a) * radius, depth);
    };
    for (let j = 0; j < 12; j++) {
      const a = arch(j, 1.51),
        b = arch(j + 1, 1.51),
        c = arch(j, 1.68),
        d = arch(j + 1, 1.68);
      land.quad(a, b, arch(j + 1, 1.51, 1.2), arch(j, 1.51, 1.2), shadow);
      land.quad(a, b, d, c, j % 2 ? paint(0x976574) : paint(0xb37772));
      land.quad(c, d, bridge(d.x, 2), bridge(c.x, 2), face);
    }
  }

  const flat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  const ground = new Mesh(land.build([], false), flat);
  g.add(ground);

  // The morning train. All three coaches share the engine's mesh. The
  // dark roof and lit windows read even through the opening on a phone.
  const rail = new Mesher();
  const coach = (x: number, y: number, w: number, h: number, c: number) => {
    rail.add(new BoxGeometry(w, h, 0.65), at(x, y, 0), paint(c));
  };
  const black = 0x2c2536;
  for (let i = 0; i < 4; i++) {
    const x = -i * 2.2;
    coach(x, 2.55, 2.19, 0.16, black);
    for (const side of [-1, 1])
      rail.add(
        new CylinderGeometry(0.19, 0.19, 0.7, 10),
        at(x + 0.66 * side, 2.49, 0, 0, Math.PI / 2),
        paint(black)
      );
    if (i) {
      coach(x, 2.91, 2.09, 0.71, 0x993638);
      coach(x, 3.33, 2.14, 0.15, black);
      for (let j = -2; j <= 2; j++)
        rail.add(new BoxGeometry(0.25, 0.29, 0.68), at(x + j * 0.37, 3, 0), paint(0xffce78));
    }
  }
  coach(-0.7, 2.97, 0.7, 0.86, 0x255451);
  coach(-0.7, 3.46, 0.91, 0.12, black);
  rail.add(
    new CylinderGeometry(0.34, 0.34, 1.38, 10),
    at(0.33, 2.91, 0, 0, 0, Math.PI / 2),
    paint(black)
  );
  coach(0.71, 3.35, 0.19, 0.57, black);
  coach(0.71, 3.67, 0.32, 0.12, black);
  rail.add(new BoxGeometry(0.32, 0.31, 0.68), at(-0.68, 3.14, 0), paint(0xffce78));
  coach(1.04, 2.88, 0.13, 0.15, 0xffe587);
  const engine = new Mesh(rail.build([], false), flat);
  engine.add(trainSteam());
  g.add(engine);

  /* ---------- the loch, and the mist on it ---------- */
  const loch = new Mesh(
    new PlaneGeometry(240, 150),
    new ShaderMaterial({
      uniforms: { t: time, dark, grit, sun: { value: SUN } },
      vertexShader:
        'varying vec3 p; void main() { p = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: /* glsl */ `
      uniform float t, dark; uniform vec3 sun; varying vec3 p; ${NOISE}
      void main() {
        float away = clamp((-p.z - 30.) / 120., 0., 1.);
        float line = p.x - mix(-1.6, sun.x, away), wide = mix(1.6, 6., away);
        vec3 c = mix(vec3(.17, .09, .23), vec3(.75, .28, .13), away);
        c = mix(c, vec3(1.05, .46, .15), exp(-abs(line) / (wide * 2.6)) * .8);
        float rip = vnoise(vec3(p.x * .5, p.z * 1.7 + t * .35, t * .2)) * vnoise(vec3(p.x * 1.4 - t * .2, p.z * 3.1, t * .3));
        c *= .82 + rip * .5;
        c += vec3(5.5, 3., 1.2) * smoothstep(.34, .62, rip) * exp(-abs(line) / wide);
        // At night it has the Dancers in it.
        vec3 deep = mix(vec3(.012, .022, .06), vec3(.05, .20, .16), away * (.5 + .5 * vnoise(vec3(p.x * .06, t * .05, 1.))));
        c = mix(c, deep + vec3(.12, .7, .4) * smoothstep(.36, .62, rip) * .7, dark);
        gl_FragColor = vec4(c, 1.);
      }`,
    })
  );
  // After the walls: most of it is behind them.
  for (const o of [loch, ground]) o.renderOrder = 2;
  loch.rotation.x = -Math.PI / 2;
  loch.position.set(0, -2.35, -105);
  g.add(loch);
  for (const [z, y, k] of [
    [-38, -0.9, 0.5],
    [-62, 0.2, 0.6],
    [-88, 1.6, 0.7],
  ] as const) {
    const mist = new Mesh(
      new PlaneGeometry(130, 7),
      new ShaderMaterial({
        uniforms: { t: time, dark, grit, k: { value: k } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader:
          'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float t, dark, k; varying vec2 u; ${NOISE}
        void main() { float n = fbm(vec3(u.x * 11. + t * .03, u.y * 2.2, k * 9. + t * .02)); float a = smoothstep(.36, .8, n) * sin(u.y * 3.14) * k * .42 * (1. - .85 * dark);
          gl_FragColor = vec4(mix(vec3(.34, .15, .27), vec3(.85, .34, .14), exp(-abs(u.x - .47) * 7.)) * a, a); }`,
      })
    );
    mist.position.set(0, y, z);
    g.add(mist);
  }
  g.add(geese());
  if (season === 'winter') g.add(snowfall());
  const [day, night] = [new Color(1, 1, 1), new Color(0.095, 0.15, 0.2)];
  return {
    group: g,
    train(t) {
      const x = ((t * 1.04 + 10) % 39) - 13;
      engine.visible = x < 20;
      const mid = x - 3.3;
      // Put the middle of the consist on the curve. Pivoting at the
      // engine left the rear carriage off the deck at the bend.
      const yaw = -Math.atan(0.054 * mid);
      engine.position.set(
        mid + 3.3 * Math.cos(yaw),
        0,
        -34.37 + 0.027 * mid * mid - 3.3 * Math.sin(yaw)
      );
      engine.rotation.y = yaw;
    },
    nightfall(to) {
      dark.value = to;
      SUN.y = UP - 26 * to;
      flat.color.copy(day).lerp(night, to);
    },
  };
}

/** Soft backlit puffs trailing back from the morning train's chimney. */
function trainSteam(): Points {
  const n = 30,
    r = rng(1897),
    seeds: number[] = [];
  for (let i = 0; i < n; i++) seeds.push(i / n, r(), r());
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(seeds, 3));
  const m = new Points(
    g,
    new ShaderMaterial({
      uniforms: { t: time, dark },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `uniform float t; varying float a, warm;
        void main() {
          float age = fract(position.x + t * .38);
          float drift = age * 4.2;
          vec3 p = vec3(
            .71 - drift - (position.y - .5) * .35 * age,
            3.76 + pow(age, .68) * 1.75 + sin(t * 1.8 + position.z * 9. + age * 4.5) * .22 * age,
            (position.z - .5) * (.22 + age * .85)
          );
          vec4 v = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(projectionMatrix[1][1] * (.55 + age * 1.85) * 260. / max(1., -v.z), 6., 48.);
          a = smoothstep(0., .08, age) * pow(1. - age, 1.65) * .22;
          warm = 1. - age * .45;
        }`,
      fragmentShader: /* glsl */ `uniform float dark; varying float a, warm;
        void main() {
          vec2 q = gl_PointCoord - .5;
          float d = length(q), soft = pow(smoothstep(.5, .04, d), 1.4);
          // Plum belly and sunlit dawn crown so puffs read clearly against bright horizon sky.
          float lit = smoothstep(.38, -.38, q.y - q.x * .35);
          vec3 day = mix(vec3(.50, .27, .38), mix(vec3(.96, .66, .56), vec3(1.42, 1.02, .74), warm), lit);
          vec3 nit = mix(vec3(.13, .18, .32), vec3(.48, .64, .82), lit);
          gl_FragColor = vec4(mix(day, nit, dark), a * soft);
        }`,
    })
  );
  m.renderOrder = 3;
  m.frustumCulled = false;
  return m;
}

/** Not much of a fall. It is on its way over the hill. */
function snowfall(): Points {
  const r = rng(12),
    at: number[] = [];
  for (let i = 0; i < 700; i++) at.push(r(), r(), r() ** 1.6);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  const m = new Points(
    g,
    new ShaderMaterial({
      uniforms: { t: time, dark },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `uniform float t; varying float a;
        void main() {
          float far = mix(6., 42., position.z), fall = fract(position.y - t * mix(.075, .02, position.z));
          vec3 p = vec3((position.x - .5) * far * 1.7 + sin(t * .7 + position.x * 60.) * .35, fall * far * .8 - 1., -far);
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(projectionMatrix[1][1] * 26. / -v.z, 1.5, 9.);
          a = smoothstep(0., .1, fall) * smoothstep(1., .9, fall) * mix(.95, .5, position.z);
        }`,
      fragmentShader: `uniform float dark; varying float a; void main() {
        gl_FragColor = vec4(mix(vec3(1.25, .85, .8), vec3(.3, .4, .7), dark), a * smoothstep(.5, .15, length(gl_PointCoord - .5))); }`,
    })
  );
  m.frustumCulled = false;
  return m;
}

/** A skein of geese, going over about once a minute. */
function geese(): Mesh {
  const pos: number[] = [],
    beat: number[] = [];
  const bird = (x: number, y: number, phase: number): void => {
    // Each corner: along, across, and how far out on the wing it is. The last does the flapping.
    const tri = (...c: [number, number, number][]): void => {
      for (const [a, b, wing] of c) {
        pos.push(x + a, y + b, 0);
        beat.push(wing, phase);
      }
    };
    tri([-1.15, 0.05, 0], [0.5, 0.13, 0], [0.5, -0.13, 0]);
    tri([-0.15, 0, 0], [0.35, 0, 0], [0.35, 0.1, 1]);
    tri([-0.15, 0, 0], [0.35, 0, 0], [0.5, 0, -0.75]);
  };
  for (let i = 0; i < 9; i++) {
    const row = Math.ceil(i / 2),
      side = i % 2 ? 1 : -0.62;
    bird(row * 2.1 + noise(i, 3) * 0.7, row * side * 0.95 + noise(i, 8) * 0.4, i * 1.9);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('beat', new Float32BufferAttribute(beat, 2));
  const m = new Mesh(
    g,
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { t: time },
      vertexShader: /* glsl */ `attribute vec2 beat; uniform float t;
        void main() {
          vec3 p = position; float on = mod(t, 64.) - 9.;
          p.y += beat.x * (.35 + .75 * sin(t * 15. + beat.y)) + sin(t * .8 + beat.y) * .16;
          p.x += 34. - on * 3.6; p.y += on * .22;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(.13, .045, .10, 1.); }',
    })
  );
  m.position.set(0, 14, -120);
  m.frustumCulled = false;
  return m;
}

export function grid(
  out: Mesher,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  nx: number,
  nz: number,
  h: (x: number, z: number) => number,
  colour: (p: Vector3, n: Vector3) => Color
): void {
  const pts: Vector3[][] = [];
  for (let j = 0; j <= nz; j++) {
    const row: Vector3[] = [];
    for (let i = 0; i <= nx; i++) {
      const jx = (noise(i * 3.1, j * 2.7) - 0.5) * 0.7,
        jz = (noise(i * 1.9, j * 4.3, 5) - 0.5) * 0.7;
      const x = lerp(x0, x1, (i + (i && i < nx ? jx : 0)) / nx),
        z = lerp(z0, z1, (j + (j && j < nz ? jz : 0)) / nz);
      row.push(V(x, h(x, z), z));
    }
    pts.push(row);
  }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = pts[j]![i]!,
        b = pts[j]![i + 1]!,
        c = pts[j + 1]![i + 1]!,
        d = pts[j + 1]![i]!;
      if ((i + j) & 1) {
        out.tri(a, d, b, colour);
        out.tri(b, d, c, colour);
      } else {
        out.tri(a, d, c, colour);
        out.tri(a, c, b, colour);
      }
    }
}

function pine(
  out: Mesher,
  x: number,
  y: number,
  z: number,
  s: number,
  r: () => number,
  hz: Color,
  needles: number,
  edge: number,
  snowy: boolean
): void {
  const n = 8;
  const dark = paint(needles).lerp(hz, 0.16),
    rim = paint(edge).lerp(hz, 0.25),
    white = new Color(0.62, 0.36, 0.5).lerp(hz, 0.15);
  out.add(new ConeGeometry(s * 0.03, s * 0.4, 5), at(x, y + s * 0.15, z), paint(0x3a2620));
  for (let i = 0; i < n; i++) {
    const t = i / n,
      w = s * 0.24 * (1 - t) ** 0.85 + s * 0.02,
      c = new ConeGeometry(w, s * 0.21, 9, 1, true);
    const p = c.attributes.position!;
    for (let k = 0; k < p.count; k++)
      if (p.getY(k) < 0) {
        const j = 0.68 + r() * 0.6;
        p.setXYZ(k, p.getX(k) * j, p.getY(k) - r() * s * 0.03, p.getZ(k) * j);
      }
    const low = y + s * (0.18 + t * 0.8) - s * 0.09;
    out.add(c, at(x, y + s * (0.18 + t * 0.8), z, r() * 6), (p, nn) => {
      const side = clamp((x > 0 ? -nn.x : nn.x) * 0.9 + 0.05);
      const green = dark.clone().lerp(rim, side * 0.8);
      // It lies on the ends of the branches, and they show dark under the next lot up.
      return snowy ? green.lerp(white, smooth(s * 0.16, 0, p.y - low) * 0.85) : green;
    });
  }
}
