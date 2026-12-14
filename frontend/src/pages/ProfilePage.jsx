import { useEffect, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { apiRequest } from '../authApi.js'

const control = 'w-full rounded-md border border-line bg-obsidiana px-3 py-2'

export default function ProfilePage() {
  const navigate = useNavigate()
  const session = useOutletContext()
  const [profile, setProfile] = useState(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [profilePending, setProfilePending] = useState(false)
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState(null)
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('cuenta/perfil', { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return
        setProfile(data)
        setEditName(data.name ?? '')
        setEditPhone(data.phone ?? '')
      })
      .catch(error => {
        if (controller.signal.aborted) return
        if (error.status === 401) navigate('/login', { replace: true })
        else setLoadError(error.message)
      })
    return () => controller.abort()
  }, [navigate])

  async function handleProfileSave(event) {
    event.preventDefault()
    setProfilePending(true)
    setProfileMessage('')
    setProfileError('')
    try {
      const updated = await apiRequest('cuenta/perfil', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName, phone: editPhone }),
      })
      setProfile(current => ({ ...current, ...updated }))
      setEditName(updated.name)
      setEditPhone(updated.phone ?? '')
      setProfileMessage('Guardamos los cambios de tu perfil.')
      window.dispatchEvent(new CustomEvent('lexinorma:profile-updated', { detail: updated }))
    } catch (error) {
      setProfileError(error.message)
    } finally {
      setProfilePending(false)
    }
  }

  async function handleDeactivate(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setSubmitError('')
    try {
      const response = await apiRequest('cuenta/baja', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: fields.get('password'),
          motivo: fields.get('motivo'),
          confirmar: fields.get('confirmar') === 'on',
        }),
      })
      setResult(response)
      setTimeout(() => navigate('/login', { replace: true }), 2500)
    } catch (error) {
      setSubmitError(error.message)
      setPending(false)
    }
  }

  return (
    <section className="work-stack" aria-labelledby="profile-title">
      <header className="work-hero">
        <div className="grid gap-2">
          <p className="work-kicker">Gobernanza de datos · Ley N.° 8968</p>
          <h1 id="profile-title" className="work-title">Mi perfil y privacidad</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="work-secondary" to="/privacidad">Política de privacidad</Link>
          <Link className="work-secondary" to="/terminos">Términos y condiciones</Link>
        </div>
      </header>

      {session.availableRoles?.length > 1 && <RoleSelection session={session} />}
      {loadError && <p className="work-card text-focus" role="alert">{loadError}</p>}
      {!profile && !loadError && <p className="work-card text-silver" role="status">Cargando perfil…</p>}

      {profile && (
        <div className="work-split">
          <section className="work-card grid gap-4">
            <h2 className="work-heading">Datos de la cuenta</h2>
            <form className="grid gap-3" onSubmit={handleProfileSave}>
              <label className="grid gap-1 font-semibold">
                Nombre completo
                <input className={control} name="name" autoComplete="name" maxLength={160} required
                  value={editName} onChange={event => setEditName(event.target.value)} disabled={profilePending} />
              </label>
              <label className="grid gap-1 font-semibold">
                Teléfono (opcional)
                <input className={control} name="phone" type="tel" autoComplete="tel" maxLength={30}
                  value={editPhone} onChange={event => setEditPhone(event.target.value)} disabled={profilePending}
                  aria-describedby="profile-phone-help" />
                <span id="profile-phone-help" className="text-sm text-silver">Podés usar el formato +506 8888-8888.</span>
              </label>
              <button className="work-primary justify-self-start" type="submit" disabled={profilePending}>
                {profilePending ? 'Guardando…' : 'Guardar perfil'}
              </button>
              {profileMessage && <p className="text-silver" role="status">{profileMessage}</p>}
              {profileError && <p className="text-focus" role="alert">{profileError}</p>}
            </form>
            <dl className="grid gap-2">
              <div className="work-inset p-3">
                <dt className="text-sm text-silver">Correo registrado</dt>
                <dd className="font-semibold">{profile.email}</dd>
              </div>
              <div className="work-inset p-3">
                <dt className="text-sm text-silver">Rol activo</dt>
                <dd className="font-semibold">{profile.roles.join(', ')}</dd>
              </div>
            </dl>

            <div className="border-t border-line pt-4">
              <h3 className="font-semibold">Consentimientos registrados</h3>
              {profile.consents?.length ? (
                <ul className="mt-2 grid gap-2">
                  {profile.consents.map((item, idx) => (
                    <li key={`${item.type}-${idx}`} className="work-inset p-3 text-sm">
                      <span className="capitalize font-semibold">{item.type}</span> · Versión {item.version}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-silver">Cuenta preexistente sin consentimientos registrados en línea.</p>
              )}
            </div>
          </section>

          <section className="work-card grid gap-4" aria-labelledby="delete-account-title">
            <h2 id="delete-account-title" className="work-heading">Solicitar baja de cuenta</h2>
            <p className="text-sm text-silver">
              Al confirmar tu identidad con tu contraseña actual, se revocarán tus sesiones y se anonimizarán
              tus datos personales de contacto. Las facturas confirmadas y las bitácoras de auditoría se
              conservan sin datos personales de contacto por obligación legal y tributaria.
            </p>

            {result ? (
              <div className="work-inset p-4 grid gap-2" role="status">
                <p className="font-semibold text-focus">{result.mensaje}</p>
                <p className="text-sm text-silver">Folio de solicitud: {result.solicitud.id} · Estado: {result.solicitud.estado}</p>
                <p className="text-sm text-silver">{result.solicitud.retentionDetail}</p>
              </div>
            ) : (
              <form className="grid gap-3" onSubmit={handleDeactivate}>
                <label className="grid gap-1 font-semibold">
                  Contraseña actual (confirmación de identidad)
                  <input className={control} type="password" name="password" required disabled={pending} />
                </label>
                <label className="grid gap-1 font-semibold">
                  Motivo (opcional)
                  <textarea className={control} name="motivo" rows={2} maxLength={500} disabled={pending} />
                </label>
                <label className="flex items-start gap-2 text-sm text-silver">
                  <input type="checkbox" name="confirmar" className="mt-1" required disabled={pending} />
                  <span>Confirmo que deseo desactivar y anonimizar mi cuenta conforme a la Ley N.° 8968.</span>
                </label>
                <button className="work-primary" type="submit" disabled={pending}>
                  {pending ? 'Procesando baja…' : 'Confirmar baja de cuenta'}
                </button>
                {submitError && <p className="text-focus" role="alert">{submitError}</p>}
              </form>
            )}
          </section>
        </div>
      )}
    </section>
  )
}

function RoleSelection({ session }) {
  const [state, setState] = useState({})
  const [active] = session.roles
  const alternatives = session.availableRoles.filter(role => role !== active)

  async function changeRole(event) {
    event.preventDefault()
    const role = new FormData(event.currentTarget).get('rol')
    setState({ pending: true })
    try {
      await apiRequest('auth/session/rol', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rol: role }),
      })
      window.location.replace('/panel')
    } catch (error) {
      setState({ error: error.message })
    }
  }

  return <section className="work-card work-stack" aria-labelledby="active-role-title">
    <h2 id="active-role-title" className="work-heading">Cambiar rol activo</h2>
    <p className="text-silver">Estás usando el rol {active}.</p>
    <form className="flex flex-wrap items-end gap-3" onSubmit={changeRole}>
      <label className="grid gap-1">Nuevo rol
        <select name="rol" className={control} required>
          <option value="">Elegí un rol</option>
          {alternatives.map(role => <option key={role}>{role}</option>)}
        </select>
      </label>
      <button type="submit" className="work-primary" disabled={state.pending}>
        {state.pending ? 'Cambiando rol…' : 'Cambiar rol'}
      </button>
    </form>
    {state.error && <p role="alert" className="text-focus">{state.error}</p>}
  </section>
}
