export function resolveAppOrigin(env = process.env) {
  return env.APP_ORIGIN || env.RENDER_EXTERNAL_URL || 'http://127.0.0.1:5173'
}
