// The last step before your eyes: glow, tone, a little warmth in the shadows.
import {
  HalfFloatType,
  type Camera,
  type Scene,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export class Lens {
  private composer: EffectComposer;
  private pass: RenderPass;
  private grade: ShaderPass;
  bloom = new UnrealBloomPass(new Vector2(128, 128), 0.2, 0.62, 1.15);

  private gl: WebGLRenderer;

  constructor(gl: WebGLRenderer, scene: Scene, camera: Camera, samples: number) {
    this.gl = gl;
    this.composer = new EffectComposer(
      gl,
      new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples })
    );
    this.pass = new RenderPass(scene, camera);
    this.grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        aspect: { value: 1 },
        veil: { value: 1 },
        exposure: { value: 1 },
      },
      vertexShader:
        'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float aspect, veil, exposure; varying vec2 u;
        vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
        void main() {
          vec3 c = texture2D(tDiffuse, u).rgb * exposure;
          c = film(c * .82);
          c = pow(c, vec3(1. / 2.2));
          float l = dot(c, vec3(.3, .59, .11));
          // Plum in the shadows, honey in the lights.
          c += (vec3(.040, .010, .052) * (1. - smoothstep(0., .42, l))) + (vec3(.022, .008, -.022) * smoothstep(.5, 1., l));
          c = mix(vec3(l), c, 1.12);
          vec2 q = u - vec2(.5, .47); q.x *= mix(1., aspect, .45);
          c *= 1. - smoothstep(.16, 1.05, dot(q, q) * 1.9) * .62;
          c = mix(c, vec3(.075, .035, .07), veil);
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 170.;
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.composer.addPass(this.pass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
  }
  look(scene: Scene, camera: Camera): void {
    this.pass.scene = scene;
    this.pass.camera = camera;
  }
  set veil(v: number) {
    this.grade.uniforms.veil!.value = v;
  }
  get veil(): number {
    return this.grade.uniforms.veil!.value as number;
  }
  set exposure(v: number) {
    this.grade.uniforms.exposure!.value = v;
  }
  resize(w: number, h: number): void {
    this.composer.setPixelRatio(this.gl.getPixelRatio());
    this.composer.setSize(w, h);
    this.grade.uniforms.aspect!.value = w / h;
  }
  render(dt: number): void {
    this.composer.render(dt);
  }
}
