import { todayCR } from '../services/agentAccess.js'

export function createIntegrationsController(providers) {
  return {
    async getExchange(_req, res) {
      const result = await providers.exchangeFor(todayCR())
      if (!result) return res.status(503).json({ error: { message: 'No hay una lectura disponible.' } })
      res.json({ ...result, aviso: 'Última lectura registrada.' })
    },

    async refreshExchange(_req, res) {
      const result = await providers.refreshExchange()
      res.status(result.fecha ? 200 : 503).json(result)
    },

    async queryHacienda(req, res) {
      const result = await providers.hacienda(req.body?.identificacion, undefined, req.body?.tipo_identificacion)
      res.status(result.estado === 'error_proveedor' ? 503 : 200).json(result)
    },
  }
}
