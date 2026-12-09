export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 30),
  keyGenerator = (req) => req.ip ?? req.socket?.remoteAddress ?? 'unknown',
  message = 'Demasiados intentos. Esperá unos minutos antes de volver a intentar.',
} = {}) {
  if (!Number.isSafeInteger(max) || max < 1) {
    throw new RangeError('El límite de solicitudes debe ser un entero positivo.')
  }
  const buckets = new Map()

  return (req, res, next) => {
    const now = Date.now()
    const key = keyGenerator(req)
    const entry = buckets.get(key)

    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs })
      if (buckets.size > 5000) {
        for (const [bucketKey, bucket] of buckets) {
          if (bucket.resetAt <= now) buckets.delete(bucketKey)
        }
      }
      return next()
    }

    if (entry.count >= max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000))
      res.setHeader('Retry-After', String(retryAfterSeconds))
      return res.status(429).json({ error: { message } })
    }

    entry.count += 1
    next()
  }
}
