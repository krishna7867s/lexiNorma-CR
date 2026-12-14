import { createHash } from 'node:crypto'
const redactionPatterns = [
  [/\bCR\d{2}(?:\s?\d{4}){4}(?:\s?\d{2,4})?\b/gi, '[CUENTA_IBAN]'],
  [/\b[1-9]\d{8,11}\b/g, '[IDENTIFICACION]'],
  [/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, '[CORREO]'],
  [/\b(?:\+?506[\s-]?)?[245678]\d{3}[\s-]?\d{4}\b/g, '[TELEFONO]'],
]

export function maskPersonalData(text) {
  if (typeof text !== 'string') return { masked: '', redactions: 0 }
  let masked = text
  let redactions = 0
  for (const [pattern, replacement] of redactionPatterns) {
    masked = masked.replace(pattern, () => {
      redactions += 1
      return replacement
    })
  }
  return { masked, redactions }
}

const costaRicaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Costa_Rica' })
let dailyUsage = { day: '', attempts: 0 }

function reserveDeepSeekCall(limit) {
  const day = costaRicaDay.format(new Date())
  if (dailyUsage.day !== day) dailyUsage = { day, attempts: 0 }
  if (dailyUsage.attempts >= limit) return false
  dailyUsage.attempts += 1
  return true
}

export function resolveAiConfig(env = process.env) {
  const mode = (env.AI_PROVIDER ?? 'auto').toLowerCase()
  if (mode === 'disabled' || mode === 'local') return null

  const geminiKey = env.GEMINI_API_KEY?.trim()
  const deepseekKey = env.DEEPSEEK_API_KEY?.trim()
  if (mode === 'deepseek' && deepseekKey) {
    const requestedLimit = Number(env.DEEPSEEK_DAILY_REQUEST_LIMIT?.trim() || 30)
    return {
      provider: 'deepseek',
      apiKey: deepseekKey,
      model: env.AI_MODEL?.trim() || 'deepseek-flash',
      baseUrl: 'https://api.deepseek.com',
      dailyLimit: Number.isSafeInteger(requestedLimit) && requestedLimit >= 0 ? requestedLimit : 30,
    }
  }

  const openaiKey = env.OPENAI_API_KEY?.trim()

  if ((mode === 'gemini' || mode === 'auto') && geminiKey) {
    return {
      provider: 'gemini',
      apiKey: geminiKey,
      model: env.AI_MODEL?.trim() || 'gemini-2.5-flash',
      baseUrl: env.AI_BASE_URL?.trim() || 'https://generativelanguage.googleapis.com/v1beta',
    }
  }
  if ((mode === 'openai' || mode === 'auto') && openaiKey) {
    return {
      provider: 'openai',
      apiKey: openaiKey,
      model: env.AI_MODEL?.trim() || 'gpt-4o-mini',
      baseUrl: env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1',
    }
  }
  return null
}

export function createAiClient({ env = process.env, request = fetch } = {}) {
  const config = resolveAiConfig(env)

  async function complete({ systemPrompt, userPrompt, jsonMode = false }) {
    if (!config) return null
    const safeSystem = maskPersonalData(systemPrompt).masked
    const safeUser = maskPersonalData(userPrompt).masked
    const promptHash = createHash('sha256').update(safeSystem).update('\n').update(safeUser).digest('hex')

    if (config.provider === 'deepseek' && !reserveDeepSeekCall(config.dailyLimit)) return null

    try {
      if (config.provider === 'gemini') {
        const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`
        const response = await request(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
          redirect: 'error',
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: safeSystem }] },
            contents: [{ role: 'user', parts: [{ text: safeUser }] }],
            generationConfig: jsonMode
              ? { temperature: 0.2, responseMimeType: 'application/json' }
              : { temperature: 0.2 },
          }),
        })
        if (!response.ok) return null
        const data = await response.json()
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
        return typeof text === 'string' && text.trim()
          ? { text: text.trim(), provider: 'gemini', model: config.model, promptHash }
          : null
      }

      const url = `${config.baseUrl.replace(/\/$/, '')}/chat/completions`
      const response = await request(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
        body: JSON.stringify({
          model: config.model,
          temperature: 0.2,
          ...(config.provider === 'deepseek' ? { thinking: { type: 'disabled' }, max_tokens: 768 } : {}),
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: safeSystem },
            { role: 'user', content: safeUser },
          ],
        }),
      })
      if (!response.ok) return null
      const data = await response.json()
      const choice = data?.choices?.[0]
      if (config.provider === 'deepseek' && choice?.finish_reason === 'length') return null
      const text = choice?.message?.content
      return typeof text === 'string' && text.trim()
        ? { text: text.trim(), provider: config.provider, model: config.model, promptHash }
        : null
    } catch {
      return null
    }
  }

  return {
    isConfigured: () => Boolean(config),
    providerInfo: () => (config ? { provider: config.provider, model: config.model } : { provider: 'local', model: 'reglas-deterministas' }),
    maskPersonalData,
    async generateText({ systemPrompt, userPrompt }) {
      return complete({ systemPrompt, userPrompt, jsonMode: false })
    },
    async generateJson({ systemPrompt, userPrompt }) {
      const result = await complete({ systemPrompt, userPrompt, jsonMode: true })
      if (!result) return null
      try {
        const cleaned = result.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
        return { data: JSON.parse(cleaned), provider: result.provider, model: result.model, promptHash: result.promptHash }
      } catch {
        return null
      }
    },
  }
}
