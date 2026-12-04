export function createMailer({ env = process.env, request = fetch } = {}) {
  const resendKey = env.RESEND_API_KEY?.trim()
  const webhookUrl = env.MAIL_WEBHOOK_URL?.trim()
  const webhookToken = env.MAIL_WEBHOOK_TOKEN?.trim()
  const from = env.MAIL_FROM?.trim() || 'LexiNorma CR <no-responder@lexinorma.cr>'

  const isConfigured = () => Boolean((resendKey && from) || webhookUrl)

  async function send({ to, subject, text, html }) {
    if (!isConfigured()) {
      return { sent: false, reason: 'unconfigured' }
    }

    try {
      if (resendKey) {
        const response = await request('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
          body: JSON.stringify({ from, to: [to], subject, text, ...(html ? { html } : {}) }),
        })
        if (!response.ok) return { sent: false, reason: `provider_${response.status}` }
        const data = await response.json().catch(() => ({}))
        return { sent: true, provider: 'resend', messageId: data.id ?? null }
      }

      const headers = { 'Content-Type': 'application/json' }
      if (webhookToken) headers.Authorization = `Bearer ${webhookToken}`
      const response = await request(webhookUrl, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
        body: JSON.stringify({ from, to, subject, text, html }),
      })
      if (!response.ok) return { sent: false, reason: `webhook_${response.status}` }
      return { sent: true, provider: 'webhook', messageId: null }
    } catch {
      return { sent: false, reason: 'network_error' }
    }
  }

  return { isConfigured, send }
}
