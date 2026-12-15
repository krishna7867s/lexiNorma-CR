import { Router, json } from 'express'
import { consultNormativa } from '../services/normativeConsultation.js'

// Búsqueda sobre el catálogo normativo oficial (public.catalogo_leyes / catalogo_articulos).
// Devuelve cada coincidencia con su ley, estado, enlace oficial y fecha de verificación.
export function createNormativaRouter(pool, requireSession, sameOrigin, aiClient) {
  const router = Router()
  router.use(requireSession)

  router.post('/consulta', sameOrigin, json({ limit: '8kb' }), async (req, res) => {
    const { userId, profile } = res.locals.session
    res.json(await consultNormativa(pool, { userId, role: profile.roles[0] }, req.body ?? {}, aiClient))
  })

  router.get('/buscar', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 200) : ''
    const ley = typeof req.query.ley === 'string' ? req.query.ley.trim() : ''
    if (ley && !/^[1-9][0-9]{0,8}$/.test(ley)) {
      return res.status(400).json({ error: { message: 'Revisá el número de ley.' } })
    }
    if (!q && !ley) {
      return res.status(400).json({ error: { message: 'Escribí una ley o un tema para buscar.' } })
    }
    const { rows } = await pool.query(
      `SELECT l.scij_id::text AS id, l.identificador, l.titulo, l.estado, l.fuente_url,
              to_char(l.fecha_extraccion, 'YYYY-MM-DD') AS fecha_extraccion,
              a.orden, a.etiqueta,
              CASE WHEN $1 <> '' THEN ts_headline('spanish', a.texto, websearch_to_tsquery('spanish', $1),
                'MaxFragments=1, MaxWords=45, MinWords=15') ELSE left(a.texto, 300) END AS fragmento
       FROM public.catalogo_leyes l
       JOIN public.catalogo_articulos a ON a.scij_id = l.scij_id
       WHERE ($2 = '' OR regexp_replace(l.identificador, '\\D', '', 'g') = $2)
         AND ($1 = '' OR a.busqueda @@ websearch_to_tsquery('spanish', $1))
       ORDER BY CASE WHEN $1 = '' THEN 0 ELSE ts_rank(a.busqueda, websearch_to_tsquery('spanish', $1)) END DESC,
                l.scij_id, a.orden
       LIMIT 50`,
      [q, ley],
    )
    res.json(rows)
  })

  return router
}
