import { createHash, timingSafeEqual } from 'node:crypto'
import { Router, json, raw } from 'express'
import { invoiceXmlTypes } from '../services/invoiceXml.js'
import { createAutomationController } from '../controllers/automationController.js'

const digest = value => createHash('sha256').update(value).digest()
const lawArchiveContentTypes = new Set(['application/zip', 'application/x-zip-compressed', 'application/octet-stream'])

export function acceptsLawArchiveContentType(value = '') {
  return lawArchiveContentTypes.has(value.split(';', 1)[0].trim().toLowerCase())
}

export function createAutomationRouter(pool, providers, env = process.env) {
  const router = Router()
  const controller = createAutomationController(pool, providers, env)

  function authenticate(key, demo = false) {
    const secret = env[key]
    return (req, res, next) => {
      if (!secret || secret.length < 32 || (demo && !providers.simulated)) {
        return res.status(503).json({ error: { message: 'Automatización no habilitada.' } })
      }
      const header = req.get('authorization') ?? ''
      if (!timingSafeEqual(digest(header), digest(`Bearer ${secret}`))) {
        return res.status(401).json({ error: { message: 'Credencial de automatización inválida.' } })
      }
      next()
    }
  }

  router.post('/facturas-correo', authenticate('N8N_INVOICE_EMAIL_TOKEN'), (req, res, next) => {
    if (!req.is(invoiceXmlTypes)) return res.status(415).json({ error: { message: 'Adjuntá una factura XML.' } })
    next()
  }, raw({ type: invoiceXmlTypes, limit: '2mb', inflate: false }), controller.receiveInvoiceEmail)

  router.post('/facturas', authenticate('N8N_INVOICE_TOKEN', true), json({ limit: '16kb' }), controller.receiveInvoice)
  router.post('/tipo-cambio', authenticate('N8N_EXCHANGE_TOKEN', false), json({ limit: '16kb' }), controller.syncExchange)
  router.post('/bajas', authenticate('N8N_REMOVAL_TOKEN', true), json({ limit: '16kb' }), controller.processRemoval)

  router.post('/recordatorios-contractuales', authenticate('N8N_CONTRACT_REMINDER_TOKEN'), controller.contractReminders)

  router.post('/catalogo-normativo', authenticate('N8N_LAW_CATALOG_TOKEN'), (req, res, next) => {
    if (!acceptsLawArchiveContentType(req.get('content-type') ?? '')) return res.status(415).json({ error: { message: 'Enviá el catálogo como archivo ZIP.' } })
    next()
  }, raw({ type: req => acceptsLawArchiveContentType(req.headers['content-type'] ?? ''), limit: '100mb', inflate: false }), controller.importLawCatalog)

  return router
}
