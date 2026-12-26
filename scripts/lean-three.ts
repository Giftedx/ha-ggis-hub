// Leaves out of the bundle the parts of three.js that this page never runs: headsets, reflections
// of a surrounding picture or a blurred one behind the scene, and the shaders of materials that are
// not used here.
//
// three.js cannot be tree-shaken that far, because its renderer imports all of it. So the page is
// built from three's own source files, and the ones below are swapped for something that does
// nothing. Nothing in node_modules is changed. If the page starts to use one of these, take it off
// the list: the shader would come out blank or the call would fail, and the gates would show it.
// If an upgrade renames a file, the build stops and says which.
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const ROOT = join(dirname(createRequire(import.meta.url).resolve('three')), '..');
/** A file's path inside three. On Windows Vite's names for files have / in them, and ROOT does not. */
const inThree = (id: string): string => relative(ROOT, id).split(sep).join('/');

/** What the renderer asks of a headset, answered by there not being one. */
const NO_HEADSET = `
const nothing = () => {};
export class WebXRManager {
  enabled = false;
  isPresenting = false;
  cameraAutoUpdate = false;
  constructor() {
    for (const k of ['setAnimationLoop', 'addEventListener', 'removeEventListener', 'dispose'])
      this[k] = nothing;
    this.hasDepthSensing = () => false;
    this.getEnvironmentBlendMode = nothing;
  }
}`;
const NO_SURROUNDINGS = `
export function WebGLEnvironments() {
  return { get: () => null, dispose() {} };
}`;

/** Whole materials, and the passes nothing here takes part in. */
const SHADERS = [
  'backgroundCube',
  'cube',
  'equirect',
  'linedashed',
  'meshlambert',
  'meshmatcap',
  'meshnormal',
  'meshphong',
  'meshtoon',
  'points',
  'shadow',
  'sprite',
  'vsm',
];
/** Pieces of shader for features no material here switches on. Each sits inside an #ifdef. */
const CHUNKS = [
  'alphahash_fragment',
  'alphahash_pars_fragment',
  'alphamap_fragment',
  'alphamap_pars_fragment',
  'aomap_fragment',
  'aomap_pars_fragment',
  'batching_pars_vertex',
  'batching_vertex',
  'bumpmap_pars_fragment',
  'clearcoat_normal_fragment_begin',
  'clearcoat_normal_fragment_maps',
  'clearcoat_pars_fragment',
  'clipping_planes_fragment',
  'clipping_planes_pars_fragment',
  'clipping_planes_pars_vertex',
  'clipping_planes_vertex',
  'displacementmap_pars_vertex',
  'displacementmap_vertex',
  'emissivemap_fragment',
  'emissivemap_pars_fragment',
  'envmap_common_pars_fragment',
  'envmap_fragment',
  'envmap_pars_fragment',
  'envmap_pars_vertex',
  'envmap_physical_pars_fragment',
  'envmap_vertex',
  'gradientmap_pars_fragment',
  'iridescence_fragment',
  'iridescence_pars_fragment',
  'lightmap_pars_fragment',
  'lightprobes_pars_fragment',
  'lights_lambert_fragment',
  'lights_lambert_pars_fragment',
  'lights_phong_fragment',
  'lights_phong_pars_fragment',
  'lights_toon_fragment',
  'lights_toon_pars_fragment',
  'logdepthbuf_fragment',
  'logdepthbuf_pars_fragment',
  'logdepthbuf_pars_vertex',
  'logdepthbuf_vertex',
  'map_particle_fragment',
  'map_particle_pars_fragment',
  'morphcolor_vertex',
  'morphinstance_vertex',
  'morphnormal_vertex',
  'morphtarget_pars_vertex',
  'morphtarget_vertex',
  'skinbase_vertex',
  'skinning_pars_vertex',
  'skinning_vertex',
  'skinnormal_vertex',
  'specularmap_fragment',
  'specularmap_pars_fragment',
  'transmission_fragment',
  'transmission_pars_fragment',
];

const INSTEAD = new Map<string, string>([
  ['src/renderers/webxr/WebXRManager.js', NO_HEADSET],
  ['src/renderers/webgl/WebGLEnvironments.js', NO_SURROUNDINGS],
  ['src/extras/BackgroundBlurGenerator.js', 'export class BackgroundBlurGenerator {}'],
  ...SHADERS.map((s): [string, string] => [
    `src/renderers/shaders/ShaderLib/${s}.glsl.js`,
    `export const vertex = '';\nexport const fragment = '';`,
  ]),
  ...CHUNKS.map((c): [string, string] => [
    `src/renderers/shaders/ShaderChunk/${c}.glsl.js`,
    `export default '';`,
  ]),
]);

/** Shader source without its comments and indents. A line that starts with # must stay a line. */
export const squeeze = (glsl: string): string =>
  glsl
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/^[ \t]+/gm, '')
    .replace(/\n{2,}/g, '\n');

export function leanThree(): Plugin {
  const left = new Set(INSTEAD.keys());
  return {
    name: 'lean-three',
    apply: 'build',
    enforce: 'pre',
    config: () => ({
      resolve: { alias: [{ find: /^three$/, replacement: join(ROOT, 'src/Three.js') }] },
    }),
    load(id) {
      const file = inThree(id);
      left.delete(file);
      return INSTEAD.get(file);
    },
    transform(code, id) {
      const file = inThree(id);
      // The book stores plain progress, never Three scene files. Keep this list
      // small and stop the build if the pinned classes change shape.
      const methods: Record<string, number> = {
        'src/materials/Material.js': 2,
        'src/core/Object3D.js': 1,
        'src/core/BufferGeometry.js': 1,
        'src/textures/Texture.js': 1,
      };
      if (methods[file]) {
        const json = /^\t(?:to|from)JSON\([^\n]*\) \{\r?\n[\s\S]*?^\t\}$/gm;
        if (code.match(json)?.length !== methods[file])
          throw new Error('Unexpected JSON methods in ' + file);
        return code.replace(json, '');
      }
      return file.startsWith('src/') && file.endsWith('.glsl.js') ? squeeze(code) : undefined;
    },
    buildEnd(error) {
      if (!error && left.size > 0)
        this.error(`three.js no longer has ${[...left].join(', ')}: see scripts/lean-three.ts`);
    },
  };
}
