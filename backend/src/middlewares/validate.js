import { amount, date, fail, field, id, loggedAgents } from '../services/agentAccess.js'
import { reportParameters } from '../services/reportMetrics.js'

export function validateBody(validator) {
  return (req, _res, next) => {
    req.validatedBody = validator(req.body ?? {})
    next()
  }
}

export function validateQuery(validator) {
  return (req, _res, next) => {
    req.validatedQuery = validator(req.query ?? {})
    next()
  }
}

export function validateEmail(value) {
  if (typeof value !== 'string') fail(400, 'Ingresá un correo electrónico válido.')
  const normalized = value.trim().toLowerCase()
  if (!normalized || normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    fail(400, 'Ingresá un correo electrónico válido.')
  }
  return normalized
}

export function validateNewPassword(value) {
  if (typeof value !== 'string' || value.length < 12 || Buffer.byteLength(value) > 72) {
    fail(400, 'La contraseña debe tener entre 12 y 72 bytes.')
  }
  return value
}

export function validateManagedUserBody(body) {
  const roles = ['Administrador', 'Auditor', 'Cliente', 'Colaborador']
  if (!body || typeof body !== 'object' || !roles.includes(body.rol)) fail(400, 'Elegí un rol válido.')
  return {
    name: field(body.nombre_completo, 160, 'nombre completo'),
    email: validateEmail(body.correo),
    password: validateNewPassword(body.password),
    role: body.rol,
  }
}

export function validateRegisterBody(body) {
  if (!body || typeof body !== 'object') fail(400, 'Datos de registro inválidos.')
  if (body.acepta_privacidad !== true || body.acepta_terminos !== true) {
    fail(400, 'Debés aceptar la Política de Privacidad y los Términos y Condiciones.')
  }
  return {
    name: field(body.nombre_completo, 160, 'nombre completo'),
    email: validateEmail(body.correo),
    password: validateNewPassword(body.password),
    acceptPrivacy: true,
    acceptTerms: true,
  }
}

export function validateForgotPasswordBody(body) {
  return { email: validateEmail(body?.correo) }
}

export function validateResetPasswordBody(body) {
  return {
    token: field(body?.token, 256, 'token'),
    password: validateNewPassword(body?.password),
  }
}

export function validateDeactivationBody(body) {
  if (body?.confirmar !== true) {
    fail(400, 'Debés confirmar la solicitud de baja de cuenta.')
  }
  if (typeof body?.password !== 'string' || !body.password.length || Buffer.byteLength(body.password) > 72) {
    fail(400, 'Ingresá tu contraseña actual para confirmar tu identidad.')
  }
  return {
    password: body.password,
    reason: typeof body.motivo === 'string' && body.motivo.trim()
      ? field(body.motivo, 500, 'motivo')
      : 'Solicitud directa de la persona usuaria (Ley N.° 8968)',
  }
}

export function validateAuditQuery(query) {
  const from = query.desde === undefined ? null : date(query.desde)
  const to = query.hasta === undefined ? null : date(query.hasta)
  const state = query.estado ?? null
  if ((state !== null && !['completada', 'pendiente', 'error'].includes(state)) || (from && to && from > to)) {
    fail(400, 'Revisá el periodo o estado.')
  }
  const agent = query.agente ?? null
  if (agent !== null && !loggedAgents.includes(agent)) fail(400, 'Elegí un agente de la lista.')
  const folio = query.folio === undefined ? null : id(query.folio)
  return { from, to, state, agent, folio }
}

export function validateGeneralAuditQuery(query) {
  const { from, to, folio } = validateAuditQuery({ desde: query.desde, hasta: query.hasta, folio: query.folio })
  const action = query.accion ?? null
  if (action !== null && !['inicio_sesion', 'acceso_fallido', 'cierre_sesion', 'apertura_cita',
    'cambio_rol_activo', 'asignacion_rol', 'retiro_rol', 'desactivacion_usuario',
    'aprobacion_factura', 'aprobacion_comunicado', 'baja_cuenta', 'creacion_usuario', 'solicitud_registro',
    'aprobacion_solicitud', 'rechazo_solicitud', 'restablecimiento_admin'].includes(action)) fail(400, 'Elegí una acción de la lista.')
  return { from, to, folio, action }
}

export function validateConversionBody(body) {
  if (!['compra', 'venta'].includes(body?.operacion)) fail(400, 'Elegí compra o venta.')
  amount(body?.monto)
  return { operacion: body.operacion, monto: body.monto, fecha: date(body?.fecha) }
}

export function validateReportBody(body) {
  return reportParameters(body)
}

export function validatePrivacyBody(body) {
  return { formulario: field(body?.formulario, 4000, 'formulario') }
}

export function validateIdBody(body) {
  id(body?.id)
  return body
}

export function validateInvoiceApprovalBody(body) {
  const validated = validateIdBody(body)
  return { ...validated, comentario: field(body?.comentario, 500, 'comentario de aprobación') }
}
