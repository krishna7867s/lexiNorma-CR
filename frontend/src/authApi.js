export async function apiRequest(path, options) {
  const response = await fetch(`/api/${path}`, { cache: 'no-store', ...options })

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const message = response.status >= 500
      ? 'El servicio no está disponible. Intentá de nuevo.'
      : body?.error?.message ?? 'No se pudo completar la solicitud.'
    throw Object.assign(new Error(message), { status: response.status })
  }
  return response.status === 204 ? null : response.json()
}

export function authRequest(path, options) {
  return apiRequest(`auth/${path}`, options)
}
