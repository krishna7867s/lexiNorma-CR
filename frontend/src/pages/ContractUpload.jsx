import { useEffect, useState } from 'react'
import { apiRequest } from '../authApi.js'
import ContractValidity from './ContractValidity.jsx'

const mediaTypes = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
}

export default function ContractUpload({ code }) {
  const path = `juridico/${encodeURIComponent(code)}/contratos`
  const [series, setSeries] = useState(null)
  const [history, setHistory] = useState(null)
  const [state, setState] = useState({})
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    Promise.all([apiRequest(path, options), apiRequest(`${path}/historial`, options)])
      .then(([series, history]) => { setSeries(series); setHistory(history) })
      .catch(error => {
        if (!controller.signal.aborted) setState(current => ({ ...current, error: error.message }))
      })
    return () => controller.abort()
  }, [path, refresh])

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const file = fields.get('archivo')
    const extension = file?.name.split('.').at(-1).toLowerCase()
    const type = Object.hasOwn(mediaTypes, extension) ? mediaTypes[extension] : null
    if (!type || !file.size || file.size > 10 * 1024 * 1024) {
      setState({ error: 'Elegí un PDF, DOCX o TXT de hasta 10 MiB.' })
      return
    }

    const query = new URLSearchParams({ base: fields.get('base'), desde: fields.get('desde') })
    setState({ pending: true })
    try {
      const result = await apiRequest(`${path}?${query}`, {
        method: 'POST', headers: { 'Content-Type': type }, body: file,
      })
      form.reset()
      setState({ result })
      setRefresh(value => value + 1)
    } catch (error) {
      setState({ error: error.message })
      if (error.status === 409) setRefresh(value => value + 1)
    }
  }

  async function publish(event, versionId) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setState({ pending: true })
    try {
      const result = await apiRequest(`${path}/${versionId}/publicar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texto: fields.get('texto'), ...(fields.has('pagina') && { pagina: Number(fields.get('pagina')) }),
          confirmar: fields.has('confirmar'),
        }),
      })
      setState({ result })
      setRefresh(value => value + 1)
    } catch (error) {
      setState({ error: error.message })
      if (error.status === 409) setRefresh(value => value + 1)
    }
  }

  async function retry(versionId) {
    setState({ pending: true })
    try {
      const result = await apiRequest(`${path}/${versionId}/reindexar`, { method: 'POST' })
      setState({ result })
    } catch (error) {
      setState({ error: error.message })
    } finally {
      setRefresh(value => value + 1)
    }
  }

  return <section className="work-card work-stack" aria-labelledby="contract-upload-title">
    <h2 id="contract-upload-title" className="work-heading">Nueva versión de contrato</h2>
    {!series && !state.error && <p role="status">Cargando contratos…</p>}
    {series?.length === 0 && <p className="text-silver">Este expediente no tiene contratos para versionar.</p>}
    {series?.length > 0 && <form className="work-form" onSubmit={submit}>
      <label className="grid gap-1">Contrato
        <select className="rounded-md border border-line bg-obsidiana px-3 py-2" name="base" required>
          {series.map(item => <option key={item.id} value={item.id}>{item.title} · Nueva versión {item.version + 1}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Inicio de vigencia
        <input className="rounded-md border border-line bg-obsidiana px-3 py-2" type="date" name="desde" required />
      </label>
      <label className="grid gap-1">Contrato PDF, DOCX o TXT (hasta 10 MiB)
        <input type="file" name="archivo" accept=".pdf,.docx,.txt" required />
      </label>
      <button className="work-primary disabled:opacity-60" disabled={state.pending}>Subir versión</button>
    </form>}
    {series?.filter(item => item.indexStatus === 'pendiente' && item.reviewReason).map(item =>
      <div key={item.id} className="work-inset flex flex-wrap items-center justify-between gap-3 p-4">
        <p>Versión {item.version} · {item.title}. {item.reviewReason === 'extraccion_fallida'
          ? 'Falló la extracción del texto.' : 'No se identificó la cláusula 4.'}</p>
        <button type="button" className="work-secondary" disabled={state.pending} onClick={() => retry(item.id)}>
          Reintentar indexación
        </button>
      </div>)}
    {series?.filter(item => item.indexStatus === 'pendiente' && item.reviewReason === 'clausula_4_no_identificada')
      .map(item => <form key={item.id} className="work-inset grid gap-3 p-4" onSubmit={event => publish(event, item.id)}>
        <h3 className="font-semibold">Revisar versión {item.version} · {item.title}</h3>
        <p className="text-silver">Vigencia propuesta {item.validFrom}. Cotejá la cláusula con el archivo antes de publicar.</p>
        <label className="grid gap-1">Texto de la cláusula 4
          <textarea className="rounded-md border border-line bg-obsidiana px-3 py-2" name="texto" rows={4}
            maxLength={20000} placeholder="Cláusula 4. Para terminar el contrato…" required />
        </label>
        {item.format === 'pdf' && <label className="grid gap-1">Página del PDF
          <input className="w-fit rounded-md border border-line bg-obsidiana px-3 py-2" name="pagina"
            type="number" min={1} max={80} defaultValue={1} required />
        </label>}
        <label className="flex items-start gap-2">
          <input className="mt-1" type="checkbox" name="confirmar" required />
          Confirmo que el texto coincide con el archivo.
        </label>
        <button className="work-primary w-fit disabled:opacity-60" disabled={state.pending}>Publicar versión revisada</button>
      </form>)}
    {state.pending && <p role="status">Procesando la versión…</p>}
    {state.error && <p role="alert" className="text-focus">{state.error}</p>}
    {state.result && <p role="status">Versión {state.result.version} guardada. {state.result.indexStatus === 'indexado'
      ? 'Cláusula 4 disponible en Rayos X.'
      : state.result.reviewReason === 'extraccion_fallida'
        ? 'Pendiente de revisión por error de extracción.'
        : 'Pendiente de revisión porque no se identificó la cláusula 4.'}</p>}
    <ContractValidity history={history} path={path} disabled={state.pending} onChange={() => setRefresh(value => value + 1)} />
  </section>
}
