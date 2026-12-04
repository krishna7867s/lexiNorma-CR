import { useEffect, useState } from 'react'
import { apiRequest } from '../authApi.js'

export default function ContractUpload({ code }) {
  const path = `juridico/${encodeURIComponent(code)}/contratos`
  const [series, setSeries] = useState(null)
  const [state, setState] = useState({})
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(path, { signal: controller.signal })
      .then(setSeries)
      .catch(error => {
        if (!controller.signal.aborted) setState(current => ({ ...current, error: error.message }))
      })
    return () => controller.abort()
  }, [path, refresh])

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const pdf = fields.get('pdf')
    if (!pdf?.size || pdf.size > 10 * 1024 * 1024) {
      setState({ error: 'Elegí un PDF de hasta 10 MiB.' })
      return
    }

    const query = new URLSearchParams({ base: fields.get('base'), desde: fields.get('desde') })
    setState({ pending: true })
    try {
      const result = await apiRequest(`${path}?${query}`, {
        method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: pdf,
      })
      form.reset()
      setState({ result })
      setRefresh(value => value + 1)
    } catch (error) {
      setState({ error: error.message })
      if (error.status === 409) setRefresh(value => value + 1)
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
      <label className="grid gap-1">Contrato PDF (hasta 10 MiB)
        <input type="file" name="pdf" accept="application/pdf,.pdf" required />
      </label>
      <button className="work-primary disabled:opacity-60" disabled={state.pending}>Subir versión</button>
    </form>}
    {state.pending && <p role="status">Guardando el PDF y buscando la cláusula 4…</p>}
    {state.error && <p role="alert" className="text-focus">{state.error}</p>}
    {state.result && <p role="status">Versión {state.result.version} guardada. {state.result.indexStatus === 'indexado'
      ? 'Cláusula 4 disponible en Rayos X.'
      : state.result.reviewReason === 'extraccion_fallida'
        ? 'Pendiente de revisión por error de extracción.'
        : 'Pendiente de revisión porque no se identificó la cláusula 4.'}</p>}
  </section>
}
