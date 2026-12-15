import { Router, json } from 'express'
import { consultNormativa } from '../services/normativeConsultation.js'
import { normativeFragmentIsFresh } from '../services/normativeReferences.js'

// Búsqueda sobre el catálogo normativo oficial (public.catalogo_leyes / catalogo_articulos).
// Devuelve cada coincidencia con su ley, estado, enlace oficial y fecha de verificación.
export function createNormativaRouter(pool, requireSession, sameOrigin, aiClient) {
  const router = Router()
  router.use(requireSession)

  router.get('/estado', async (_req, res) => {
    const [{ rows: [catalog] }, { rows: [latest] }] = await Promise.all([
      pool.query(`SELECT count(*)::int AS normas,
                         count(*) FILTER (WHERE estado = 'vigente')::int AS vigentes,
                         (SELECT count(*)::int FROM public.catalogo_articulos) AS articulos,
                         max(fecha_extraccion)::text AS extraccion_hasta
                  FROM public.catalogo_leyes`),
      pool.query(`SELECT sha256, nombre_archivo, cantidad_normas AS normas,
                         cantidad_articulos AS articulos,
                         fecha_extraccion_minima::text AS extraccion_desde,
                         fecha_extraccion_maxima::text AS extraccion_hasta,
                         importada_en::text AS importada_en
                  FROM public.importaciones_catalogo_normativo
                  ORDER BY id_importacion DESC LIMIT 1`),
    ])
    const disponible = Number(catalog.normas) > 0
    const vigente = disponible && normativeFragmentIsFresh({ fecha_extraccion: catalog.extraccion_hasta })
    res.json({
      estado: !disponible ? 'vacio' : vigente ? 'reciente' : 'desactualizado',
      catalogo: { normas: catalog.normas, vigentes: catalog.vigentes, articulos: catalog.articulos,
        extraccion_hasta: catalog.extraccion_hasta },
      ultima_importacion: latest ?? null,
      antiguedad_maxima_dias: Number(process.env.LAW_CATALOG_MAX_AGE_DAYS ?? 45),
      mensaje: !disponible ? 'Todavía no hay un catálogo importado.'
        : vigente ? 'La última extracción está dentro del límite configurado.'
          : 'La extracción superó el límite configurado. Las respuestas generativas con esta fuente quedan detenidas.',
    })
  })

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
    res.json(rows.map(row => ({
      ...row,
      extraccion_reciente: normativeFragmentIsFresh({ fecha_extraccion: row.fecha_extraccion }),
    })))
  })

  return router
}
