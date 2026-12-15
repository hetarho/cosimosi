/**
 * Whether this browser has a backend the renderer can start on: WebGPU, or the WebGL2 fallback.
 * Read from the globals alone, with no context created to find out; a backend that is declared but
 * then fails to start throws from the canvas, and the host's error boundary takes it down the same
 * way (UI-65: no WebGPU and no WebGL2 means every surface wears its CSS form).
 */
export function canDrawDust(scope: object = globalThis): boolean {
  const view = scope as { navigator?: { gpu?: unknown }; WebGL2RenderingContext?: unknown }
  return Boolean(view.navigator?.gpu) || typeof view.WebGL2RenderingContext === 'function'
}
