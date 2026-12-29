// The last step before your eyes: glow, sunbeams, tone, a little warmth in the shadows.
//
// The room is drawn once, smoothed, into `film`. Whatever in it is brighter than white is
// halved in size again and again, then added back up the same way: that is the glow, and it
// costs about one extra look at each pixel. The sun's share of it is also smeared away from
// the sun, so anything standing in front of the window cuts the light into beams.
import {
  AdditiveBlending,
  Group,
  HalfFloatType,
  InstancedMesh,
  type Material,
  Mesh,
  MeshDepthMaterial,
  MeshDistanceMaterial,
  PlaneGeometry,
  type Camera,
  type Object3D,
  type Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SUN, UP } from './outside.ts';
import { compile } from './compile.ts';

const LEVELS = 6;
/** Which of the halvings the beams are cut from: a quarter of the size is plenty. */
const BEAMS = 1;

const screen = (uniforms: ShaderMaterial['uniforms'], fragmentShader: string): ShaderMaterial =>
  new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader:
      'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader,
  });

/** The side of a thing its shadow is drawn from, for the side that is seen: front, back, both. */
const AWAY = [1, 0, 2] as const;
/**
 * What the shadows are drawn with. three.js leaves it out when it is asked to get a scene ready.
 * This is one thing of each kind that throws a shadow, dressed for the sun and for the fire.
 */
function shades(scene: Scene): Group {
  const all = new Group(),
    met = new Set<string>();
  scene.traverse((o) => {
    if (!(o instanceof Mesh) || !o.castShadow) return;
    const m = o.material as Material,
      side = m.shadowSide ?? AWAY[m.side],
      kind = `${side}${o instanceof InstancedMesh ? ' of many' : ''}`;
    if (met.has(kind)) return;
    met.add(kind);
    for (const dress of [new MeshDepthMaterial({ side }), new MeshDistanceMaterial({ side })])
      all.children.push(
        Object.create(o, { material: { value: dress }, children: { value: [] } }) as Mesh
      );
  });
  return all;
}

export class Lens {
  private film: WebGLRenderTarget;
  private down: WebGLRenderTarget[] = [];
  private beams: [WebGLRenderTarget, WebGLRenderTarget];
  private gl: WebGLRenderer;
  private scene: Scene;
  private camera: Camera;
  /** The finished picture, before its edges are smoothed. */
  private print = new WebGLRenderTarget(4, 4, { depthBuffer: false });
  private quad = new FullScreenQuad();
  private indoors = true;
  private at = new Vector3();

  private shrink = screen(
    { from: { value: null }, step: { value: new Vector2() }, over: { value: 0 } },
    /* glsl */ `uniform sampler2D from; uniform vec2 step; uniform float over; varying vec2 u;
    vec3 look(vec2 d) { return texture2D(from, u + d * step).rgb; }
    void main() {
      vec3 c = look(vec2(0.)) * .25
        + (look(vec2(-1., -1.)) + look(vec2(1., -1.)) + look(vec2(-1., 1.)) + look(vec2(1., 1.))) * .125
        + (look(vec2(-2., 0.)) + look(vec2(2., 0.)) + look(vec2(0., -2.)) + look(vec2(0., 2.))) * .0625;
      float l = dot(c, vec3(.2126, .7152, .0722));
      gl_FragColor = vec4(min(c, vec3(24.)) * (over > 0. ? smoothstep(over - .12, over + .12, l) : 1.), 1.);
    }`
  );
  private grow = screen(
    { from: { value: null }, step: { value: new Vector2() }, k: { value: 1 } },
    /* glsl */ `uniform sampler2D from; uniform vec2 step; uniform float k; varying vec2 u;
    vec3 look(float x, float y) { return texture2D(from, u + vec2(x, y) * step).rgb; }
    void main() {
      gl_FragColor = vec4(k * (look(0., 0.) * .25
        + (look(1., 0.) + look(-1., 0.) + look(0., 1.) + look(0., -1.)) * .125
        + (look(1., 1.) + look(-1., 1.) + look(1., -1.) + look(-1., -1.)) * .0625), 1.);
    }`
  );
  private smear = screen(
    {
      from: { value: null },
      sun: { value: new Vector2() },
      reach: { value: 1 },
      aspect: { value: 1 },
      first: { value: 1 },
    },
    /* glsl */ `uniform sampler2D from; uniform vec2 sun; uniform float reach, aspect, first; varying vec2 u;
    void main() {
      vec2 way = (sun - u) * reach / 8.; vec3 c = vec3(0.);
      for (int i = 0; i < 8; i++) {
        vec2 p = u + way * float(i), d = (p - sun) * vec2(aspect, 1.);
        // Only light from round the sun: the fire and the lamps have no beams to give.
        c += texture2D(from, p).rgb * (first > .5 ? smoothstep(.34, .06, length(d)) : 1.) * (1. - float(i) / 11.);
      }
      gl_FragColor = vec4(c / 5.5, 1.);
    }`
  );
  private grade = screen(
    {
      film: { value: null },
      glow: { value: null },
      beams: { value: null },
      shine: { value: 0 },
      aspect: { value: 1 },
      edge: { value: 0.62 },
      veil: { value: 1 },
    },
    /* glsl */ `
    uniform sampler2D film, glow, beams; uniform float aspect, veil, edge, shine; varying vec2 u;
    vec3 tone(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      vec3 c = texture2D(film, u).rgb + texture2D(glow, u).rgb * .115 + texture2D(beams, u).rgb * shine;
      c = tone(c * .82);
      c = pow(c, vec3(1. / 2.2));
      float l = dot(c, vec3(.3, .59, .11));
      // Plum in the shadows, honey in the lights.
      c += (vec3(.040, .010, .052) * (1. - smoothstep(0., .42, l))) + (vec3(.022, .008, -.022) * smoothstep(.5, 1., l));
      c = mix(vec3(l), c, 1.12);
      vec2 q = u - vec2(.5, .47); q.x *= mix(1., aspect, .45);
      c *= 1. - smoothstep(.16, 1.05, dot(q, q) * 1.9) * edge;
      c = mix(c, vec3(.075, .035, .07), veil);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170.;
      gl_FragColor = vec4(c, dot(c, vec3(.3, .59, .11)));
    }`
  );
  /**
   * The film smooths edges before it is toned, so where something dark stands against the sun
   * they are still steps. This finds what is left, and slides along it. The brightness of each
   * pixel comes in its fourth number.
   */
  private tidy = screen(
    { from: { value: null }, step: { value: new Vector2() } },
    /* glsl */ `uniform sampler2D from; uniform vec2 step; varying vec2 u;
    void main() {
      vec4 m = texture2D(from, u);
      float a = texture2D(from, u + vec2(-.5, -.5) * step).a, b = texture2D(from, u + vec2(.5, -.5) * step).a,
        c = texture2D(from, u + vec2(-.5, .5) * step).a, d = texture2D(from, u + vec2(.5, .5) * step).a;
      float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d)));
      if (hi - lo > max(.045, hi * .11)) {
        vec2 way = vec2((c + d) - (a + b), (a + c) - (b + d));
        way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + c + d) * .03, .008)), -8., 8.) * step;
        vec4 near = .5 * (texture2D(from, u - way / 6.) + texture2D(from, u + way / 6.));
        vec4 wide = near * .5 + .25 * (texture2D(from, u - way * .5) + texture2D(from, u + way * .5));
        m = wide.a < lo || wide.a > hi ? near : wide;
      }
      gl_FragColor = vec4(m.rgb, 1.);
    }`
  );

  constructor(gl: WebGLRenderer, scene: Scene, camera: Camera, samples: number) {
    this.gl = gl;
    this.scene = scene;
    this.camera = camera;
    const plain = (): WebGLRenderTarget =>
      new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
    this.film = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples });
    for (let i = 0; i < LEVELS; i++) this.down.push(plain());
    this.beams = [plain(), plain()];
    this.grow.blending = AdditiveBlending;
    this.grow.transparent = true;
    // Retire the old context's render targets before three rebuilds its caches.
    gl.domElement.addEventListener('webglcontextlost', () => {
      for (const target of [this.film, this.print, ...this.down, ...this.beams]) target.dispose();
    });
  }

  /** Get everything ready that the room, its shadows and its glow are drawn with. */
  async ready(): Promise<void> {
    const { gl, scene, camera } = this,
      sheet = new PlaneGeometry().deleteAttribute('normal'), // As the real one, or it is another program.
      // A program for the window is not the one for a film, so each is asked for where it is used.
      ask = (what: Object3D, to: WebGLRenderTarget | null, among?: Scene): Promise<unknown> => {
        gl.setRenderTarget(to);
        return compile(gl, what, camera, among);
      };
    const previous = gl.getRenderTarget();
    const all = [
      ask(scene, this.film),
      ask(shades(scene), this.film, scene),
      ...[this.shrink, this.smear, this.grow].map((m) => ask(new Mesh(sheet, m), this.down[0]!)),
      ask(new Mesh(sheet, this.grade), this.print),
      ask(new Mesh(sheet, this.tidy), null),
    ];
    gl.setRenderTarget(previous);
    await Promise.all(all);
  }
  /** `indoors`: the room itself, with the sun in its window and its corners in the dark. */
  look(scene: Scene, camera: Camera, indoors: boolean): void {
    this.scene = scene;
    this.camera = camera;
    this.indoors = indoors;
  }
  set veil(v: number) {
    this.grade.uniforms.veil!.value = v;
  }
  get veil(): number {
    return this.grade.uniforms.veil!.value as number;
  }

  resize(): void {
    const { x: w, y: h } = this.gl.getDrawingBufferSize(new Vector2()),
      by = (t: WebGLRenderTarget, k: number): void => {
        t.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
      };
    by(this.film, 1);
    by(this.print, 1);
    (this.tidy.uniforms.step!.value as Vector2).set(1 / w, 1 / h);
    this.tidy.uniforms.from!.value = this.print.texture;
    this.down.forEach((t, i) => {
      by(t, 2 ** (i + 1));
    });
    for (const t of this.beams) by(t, 2 ** (BEAMS + 1));
    this.grade.uniforms.aspect!.value = this.smear.uniforms.aspect!.value = w / h;
  }

  private draw(with_: ShaderMaterial, to: WebGLRenderTarget | null): void {
    this.gl.setRenderTarget(to);
    this.quad.material = with_;
    this.quad.render(this.gl);
  }

  render(): void {
    const { gl, film, down, shrink, grow, smear, grade } = this;
    gl.setRenderTarget(film);
    gl.clear();
    gl.render(this.scene, this.camera);

    const autoClear = gl.autoClear;
    gl.autoClear = false; // Every pass below covers the whole of what it draws on.
    down.forEach((to, i) => {
      const from = i ? down[i - 1]! : film;
      shrink.uniforms.from!.value = from.texture;
      (shrink.uniforms.step!.value as Vector2).set(1 / from.width, 1 / from.height);
      shrink.uniforms.over!.value = i ? 0 : 1.15;
      this.draw(shrink, to);
    });

    // How far off the middle of the picture the sun is, and how much it matters from here.
    const sun = this.at.copy(SUN).project(this.camera),
      off = Math.max(Math.abs(sun.x), Math.abs(sun.y)),
      // Down behind the hills it has no beams, and what is bright round there is the fire.
      high = Math.max(0, SUN.y / UP),
      shine =
        this.indoors && sun.z < 1 ? 0.3 * high * Math.max(0, Math.min(1, (1.25 - off) * 4)) : 0;
    grade.uniforms.shine!.value = shine;
    if (shine > 0) {
      (smear.uniforms.sun!.value as Vector2).set(sun.x / 2 + 0.5, sun.y / 2 + 0.5);
      const [a, b] = this.beams;
      for (const [from, to, reach, first] of [
        [down[BEAMS]!, a, 0.9, 1],
        [a, b, 0.9 / 8, 0],
      ] as const) {
        smear.uniforms.from!.value = from.texture;
        smear.uniforms.reach!.value = reach;
        smear.uniforms.first!.value = first;
        this.draw(smear, to);
      }
    }

    for (let i = LEVELS - 1; i > 0; i--) {
      const from = down[i]!;
      grow.uniforms.from!.value = from.texture;
      (grow.uniforms.step!.value as Vector2).set(1 / from.width, 1 / from.height);
      this.draw(grow, down[i - 1]!);
    }

    grade.uniforms.film!.value = film.texture;
    grade.uniforms.glow!.value = down[0]!.texture;
    grade.uniforms.beams!.value = this.beams[1].texture;
    grade.uniforms.edge!.value = this.indoors ? 0.62 : 0.3;
    this.draw(grade, this.print);
    this.draw(this.tidy, null);
    gl.autoClear = autoClear;
  }
}
