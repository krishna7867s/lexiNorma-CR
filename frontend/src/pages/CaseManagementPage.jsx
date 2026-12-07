import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { apiRequest } from '../authApi.js'

const path = 'gestion/expedientes'
const control = 'w-full rounded-md border border-line bg-obsidiana px-3 py-2'

export default function CaseManagementPage() {
  const { roles } = useOutletContext()
  return roles.includes('Administrador') ? <NewCaseForm /> : <p className="work-card">Acceso restringido.</p>
}

function NewCaseForm() {
  const [people, setPeople] = useState(null)
  const [state, setState] = useState({})

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`${path}/asignables`, { signal: controller.signal })
      .then(setPeople)
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [])

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    setState({ pending: true })
    try {
      const record = await apiRequest(path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
      })
      form.reset()
      setState({ message: `Expediente ${record.code} creado y asignado.` })
    } catch (error) {
      setState({ error: error.message })
    }
  }

  const clients = people?.filter(person => person.rol === 'Cliente')
  const collaborators = people?.filter(person => person.rol === 'Colaborador')

  return <section className="work-stack">
    <header className="work-hero"><h1 className="work-title">Crear expediente</h1></header>
    <div className="work-card">
      {!people && !state.error && <p role="status">Cargando cuentas disponibles…</p>}
      {people && (!clients.length || !collaborators.length) &&
        <p role="status">Se necesita al menos un Cliente y un Colaborador activos.</p>}
      {clients?.length > 0 && collaborators?.length > 0 && <form className="grid max-w-3xl gap-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">Código del expediente
            <input className={control} name="codigo" maxLength={30} required placeholder="EXP-001" />
          </label>
          <label className="grid gap-1">Título
            <input className={control} name="titulo" maxLength={160} required />
          </label>
        </div>
        <label className="grid gap-1">Descripción (opcional)
          <textarea className={control} name="descripcion" rows={3} maxLength={2000} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Assignee name="cliente" label="Cliente" people={clients} />
          <Assignee name="colaborador" label="Colaborador responsable" people={collaborators} />
        </div>
        <button className="work-primary w-fit disabled:opacity-60" disabled={state.pending}>
          {state.pending ? 'Creando expediente…' : 'Crear y asignar'}
        </button>
      </form>}
      {state.error && <p className="mt-3 text-focus" role="alert">{state.error}</p>}
      {state.message && <p className="mt-3" role="status">{state.message}</p>}
    </div>
  </section>
}

function Assignee({ name, label, people }) {
  return <label className="grid gap-1">{label}
    <select className={control} name={name} defaultValue="" required>
      <option value="" disabled>Elegí una cuenta</option>
      {people.map(person => <option key={person.id} value={person.id}>{person.name} · #{person.id}</option>)}
    </select>
  </label>
}
