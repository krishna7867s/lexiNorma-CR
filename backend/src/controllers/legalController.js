import { fail } from '../services/agentAccess.js'
import { compareCitationValidity, legalOperation, openCitation } from '../services/legalEvidence.js'

export function createLegalController(pool, aiClient) {
  return {
    async query(req, res) {
      res.json(await legalOperation(pool, res.locals.actor, req.params.code, req.body ?? {}, false, aiClient))
    },

    async contradictions(req, res) {
      res.json(await legalOperation(pool, res.locals.actor, req.params.code, req.body ?? {}, true, aiClient))
    },

    async citation(req, res) {
      const citation = await openCitation(pool, res.locals.actor, req.params.code, req.query.fecha, req.params.fragment)
      if (!citation) fail(404, 'La cita no está disponible para esa fecha.')
      res.json(citation)
    },

    async currentValidity(req, res) {
      const comparison = await compareCitationValidity(pool, res.locals.actor, req.params.code, req.query.fecha, req.params.fragment)
      if (!comparison) fail(404, 'La cita contractual no está disponible para esa fecha.')
      res.json(comparison)
    },
  }
}
