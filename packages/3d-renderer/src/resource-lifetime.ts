/**
 * Release once after asynchronous setup settles, including an owner lost during setup.
 *
 * `dispose` learns whether setup completed. A rejected setup owns only what it acquired before the
 * rejection, so its release must skip teardown that assumes a finished setup.
 */
export function createAsyncResourceLifetime(dispose: (ready: boolean) => void) {
  let ready: boolean | null = null
  let released = false
  let disposed = false
  const flush = () => {
    if (ready === null || !released || disposed) return
    disposed = true
    dispose(ready)
  }
  const settle = (outcome: boolean) => {
    ready ??= outcome
    flush()
  }
  return {
    release() {
      released = true
      flush()
    },
    /** Setup completed. Returns whether the owner still wants the resource. */
    finish() {
      settle(true)
      return !released
    },
    /** Setup rejected. Nothing was published, so the resource releases now. */
    fail() {
      released = true
      settle(false)
    },
  }
}
