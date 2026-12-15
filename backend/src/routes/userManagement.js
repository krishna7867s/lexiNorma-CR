import { Router, json } from 'express'
import { fail, id } from '../services/agentAccess.js'
import { validateBody, validateManagedUserBody } from '../middlewares/validate.js'

const roles = ['Administrador', 'Auditor', 'Cliente', 'Colaborador']
const statuses = ['pendiente', 'activo', 'inactivo', 'suspendido', 'rechazado']
const actions = { asignar: 'asignacion_rol', retirar: 'retiro_rol', desactivar: 'desactivacion_usuario', aprobar: 'aprobacion_solicitud', rechazar: 'rechazo_solicitud' }

export function createUserManagementRouter(accounts, requireSession, requireAdmin, sameOrigin) {
  const router = Router()
  router.use(requireSession, requireAdmin)

  router.post('/', sameOrigin, json({ limit: '8kb' }), validateBody(validateManagedUserBody), async (req, res) => {
    const account = await accounts.createManagedUser({ ...req.validatedBody, actorId: res.locals.actor.userId, ip: req.ip })
    res.status(201).json(account)
  })

  router.get('/', async (req, res) => {
    const { buscar = '', estado = '', desde } = req.query
    if (typeof buscar !== 'string' || buscar.length > 254 || (estado !== '' && !statuses.includes(estado))) {
      fail(400, 'Revisá el nombre, correo o estado de búsqueda.')
    }
    const page = await accounts.listManagedUsers({
      search: buscar.trim(), status: estado, after: desde === undefined || desde === '' ? '0' : id(desde),
    })
    res.json({ ...page, cuentaActual: res.locals.actor.userId })
  })

  router.post('/:userId/:operation', sameOrigin, json({ limit: '1kb' }), async (req, res) => {
    const { userId, operation } = req.params
    if (!Object.hasOwn(actions, operation)) fail(404, 'Operación no disponible.')
    const role = req.body?.rol
    if (['asignar', 'retirar'].includes(operation) && !roles.includes(role)) fail(400, 'Elegí un rol válido.')
    res.json(await accounts.manageUser({ userId: id(userId), actorId: res.locals.actor.userId, action: actions[operation], role, ip: req.ip }))
  })

  return router
}
