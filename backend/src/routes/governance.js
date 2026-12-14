import { Router, json } from 'express'
import { createGovernanceController } from '../controllers/governanceController.js'
import { validateBody, validateDeactivationBody } from '../middlewares/validate.js'

export function createGovernanceRouter({ accounts, mailer, requireSession, sameOrigin, secure }) {
  const router = Router()
  const controller = createGovernanceController({ accounts, mailer, secure })

  router.get('/gobernanza/documentos', controller.getLegalDocuments)
  router.get('/cuenta/perfil', requireSession, controller.getProfile)
  router.patch('/cuenta/perfil', requireSession, sameOrigin, json({ limit: '2kb' }), controller.updateProfile)
  router.post('/cuenta/baja', requireSession, sameOrigin, json({ limit: '4kb' }), validateBody(validateDeactivationBody), controller.deactivateAccount)

  return router
}
