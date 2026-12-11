import { fail } from '../services/agentAccess.js'
import { compareCitationValidity, legalOperation, openCitation } from '../services/legalEvidence.js'
import { findContradictionDraft, listContradictionDrafts } from '../services/contradictionDrafts.js'

export function createLegalController(pool, aiClient, audit = async () => {}) {
  return {
    async query(req, res) {
      res.json(await legalOperation(pool, res.locals.actor, req.params.code, req.body ?? {}, false, aiClient))
    },

    async contradictions(req, res) {
      res.json(await legalOperation(pool, res.locals.actor, req.params.code, req.body ?? {}, true, aiClient))
    },

    async contradictionDrafts(req, res) {
      res.json(await listContradictionDrafts(pool, res.locals.actor, req.params.code))
    },

    async contradictionDraft(req, res) {
      const actor = res.locals.actor
      const { code, folio } = req.params
      const draft = await findContradictionDraft(pool, actor, code, folio)
      if (!draft) fail(404, 'El borrador no está disponible.')
      const result = { ...draft.resultado, folio: draft.folio }
      if (draft.fragmento) {
        const citation = await openCitation(pool, actor, code, result.fecha, draft.fragmento)
        if (citation) return res.json({ ...result, cita: citation })
      }
      if (draft.fragmento || result.semaforo !== 'amarillo') {
        delete result.dias
        delete result.sugerencia
        result.semaforo = 'amarillo'
        result.mensaje = 'La cláusula de respaldo ya no está disponible. Revisá la vigencia antes de usar esta comparación.'
      }
      res.json(result)
    },

    async citation(req, res) {
      const citation = await openCitation(pool, res.locals.actor, req.params.code, req.query.fecha, req.params.fragment)
      if (!citation) fail(404, 'La cita no está disponible para esa fecha.')
      await audit({ actor: res.locals.actor.userId, action: 'apertura_cita',
        resource: 'fragmento:' + citation.id, ip: req.ip })
      res.json(citation)
    },

    async currentValidity(req, res) {
      const comparison = await compareCitationValidity(pool, res.locals.actor, req.params.code, req.query.fecha, req.params.fragment)
      if (!comparison) fail(404, 'La cita contractual no está disponible para esa fecha.')
      res.json(comparison)
    },
  }
}
