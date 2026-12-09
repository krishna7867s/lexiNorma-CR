import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router'
import { apiRequest } from '../authApi.js'

const path = 'gestion/expedientes'
const control = 'w-full rounded-md border border-line bg-obsidiana px-3 py-2'

export default function CaseManagementPage() {
  const { roles } = useOutletContext()
  const admin = roles.includes('Administrador')
  return admin || roles.includes('Colaborador') ? <ManagedCases key={String(admin)} admin={admin} />
    : <p className="work-card">Acceso restringido.</p>
}

function ManagedCases({ admin }) {
  const [cases, setCases] = useState(null)
  const [people, setPeople] = useState(null)
  const [selected, setSelected] = useState(null)
  const [state, setState] = useState({})

  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    Promise.all([apiRequest(path, options), admin ? apiRequest(`${path}/asignables`, options) : []])
      .then(([records, accounts]) => { setCases(records); setPeople(accounts) })
      .catch(error => { if (!controller.signal.aborted) setState({ error: error.message }) })
    return () => controller.abort()
  }, [admin])

  const current = cases?.find(item => item.id === selected)

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    if (current) {
      for (const name of ['cliente', 'colaborador']) {
        if (!fields[name]) delete fields[name]
      }
    }
    setState({ pending: true })
    try {
      const record = await apiRequest(current ? `${path}/${current.id}` : path, {
        method: current ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields),
      })
      if (current) {
        setCases(items => items.map(item => item.id === record.id ? record : item))
      } else {
        setCases(items => [...items, record])
      }
      setSelected(null)
      setState({ message: `Expediente ${record.code} ${current ? 'actualizado' : 'creado y asignado'}.` })
    } catch (error) {
      setState({ error: error.message })
    }
  }

  const clients = people?.filter(person => person.rol === 'Cliente')
  const collaborators = people?.filter(person => person.rol === 'Colaborador')

  return <section className="work-stack">
    <header className="work-hero flex flex-wrap items-center justify-between gap-4">
      <h1 className="work-title">Gestionar expedientes</h1>
      {admin && cases && <button type="button" className="work-primary" disabled={state.pending}
        onClick={() => { setSelected('new'); setState({}) }}>Crear expediente</button>}
    </header>
    {!cases && !state.error && <p className="work-card" role="status">Cargando expedientes…</p>}
    {state.error && <p className="work-card text-focus" role="alert">{state.error}</p>}
    {state.message && <p className="work-card" role="status">{state.message}</p>}
    {cases?.length === 0 && <p className="work-card">No hay expedientes disponibles.</p>}
    {!selected && cases?.length > 0 && <ul className="work-stack">
      {cases.map(item => <li key={item.id} className="work-card flex flex-wrap items-center justify-between gap-4">
        <div><p className="work-kicker">{item.code} · {item.status}</p><p className="font-semibold">{item.title}</p></div>
        <button type="button" className="work-secondary" disabled={state.pending}
          onClick={() => { setSelected(item.id); setState({}) }}>{item.status.toLowerCase() === 'cerrado' ? 'Ver' : 'Editar'}
          <span className="sr-only"> {item.code}</span>
        </button>
      </li>)}
    </ul>}
    {selected && people && <section className="work-card" aria-label={current ? current.code : 'Crear expediente'}>
      <h2 className="mb-4 font-editorial text-2xl">{current ? current.code : 'Crear expediente'}</h2>
      {current?.status.toLowerCase() === 'cerrado' ? <div className="work-stack">
        <p>{current.title} · {current.status}</p>
        {current.description && <p>{current.description}</p>}
        <p>El expediente cerrado es de solo lectura.</p>
      </div> : <>
      {!current && (!clients.length || !collaborators.length) &&
        <p role="status">Se necesita al menos un Cliente y un Colaborador activos.</p>}
      {(current || (clients.length > 0 && collaborators.length > 0)) &&
        <form key={selected} className="grid max-w-3xl gap-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">Código del expediente
            <input className={control} name="codigo" maxLength={30} required placeholder="EXP-001" defaultValue={current?.code} />
          </label>
          <label className="grid gap-1">Título
            <input className={control} name="titulo" maxLength={160} required defaultValue={current?.title} />
          </label>
        </div>
        <label className="grid gap-1">Descripción (opcional)
          <textarea className={control} name="descripcion" rows={3} maxLength={2000} defaultValue={current?.description ?? ''} />
        </label>
        <label className="grid gap-1">Estado
          <select className={control} name="estado" defaultValue={/^en tr[aá]mite$/i.test(current?.status) ? 'En trámite' : 'Abierto'}>
            <option>Abierto</option><option>En trámite</option><option>Cerrado</option>
          </select>
        </label>
        {admin && <div className="grid gap-4 sm:grid-cols-2">
          <Assignee name="cliente" label="Cliente" people={clients} value={current?.client} editing={Boolean(current)} />
          <Assignee name="colaborador" label="Colaborador responsable" people={collaborators}
            value={current?.collaborator} editing={Boolean(current)} />
        </div>}
        <button className="work-primary w-fit disabled:opacity-60" disabled={state.pending}>
          {state.pending ? 'Guardando…' : current ? 'Guardar cambios' : 'Crear y asignar'}
        </button>
      </form>}
      </>}
      <button type="button" className="work-secondary mt-4" disabled={state.pending}
        onClick={() => setSelected(null)}>Volver al listado</button>
    </section>}
  </section>
}

function Assignee({ name, label, people, value = '', editing }) {
  return <label className="grid gap-1">{label}
    <select className={control} name={name} defaultValue={value ?? ''} required={!editing}>
      <option value="" disabled>{editing ? 'Sin responsable' : 'Elegí una cuenta'}</option>
      {value && !people.some(person => person.id === value) && <option value={value}>Cuenta actual · #{value}</option>}
      {people.map(person => <option key={person.id} value={person.id}>{person.name} · #{person.id}</option>)}
    </select>
  </label>
}
