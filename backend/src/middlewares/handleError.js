export function handleError(error, _req, res, next) {
  if (res.headersSent) return next(error)

  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 500

  if (status >= 500) console.error('Error al procesar la solicitud.', error.name, error.code ?? status)

  res.status(status).json({
    error: {
      message: status >= 500 ? 'Error interno del servidor.' : error.message,
      ...(status < 500 && error.details ? { details: error.details } : {}),
    },
  })
}
