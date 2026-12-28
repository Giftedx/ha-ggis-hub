import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

/** Ask for the same shaders on software renderers without polling an unavailable extension. */
export async function compile(
  gl: WebGLRenderer,
  what: Object3D,
  camera: Camera,
  scene?: Scene
): Promise<void> {
  if (gl.extensions.has('KHR_parallel_shader_compile')) await gl.compileAsync(what, camera, scene);
  else gl.compile(what, camera, scene);
}
