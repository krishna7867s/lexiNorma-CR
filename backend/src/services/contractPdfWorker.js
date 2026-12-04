import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const require = createRequire(import.meta.url)
const packageDir = dirname(require.resolve('pdfjs-dist/package.json')).replaceAll('\\', '/')
const fonts = `${packageDir}/standard_fonts/`
const task = getDocument({
  data: workerData, isEvalSupported: false, stopAtErrors: true, standardFontDataUrl: fonts,
})

try {
  const pdf = await task.promise
  if (pdf.numPages > 80) throw new Error('Límite de páginas')
  const lines = []
  let length = 0
  for (let page = 1; page <= pdf.numPages; page++) {
    const { items } = await (await pdf.getPage(page)).getTextContent()
    const text = items.map(item => (item.str ?? '') + (item.hasEOL ? '\n' : '')).join('')
    length += text.length
    if (length > 250000) throw new Error('Límite de texto')
    lines.push(...text.split('\n').map(text => ({ text: text.trim(), page })))
  }

  const heading = /^cl[áa]usula\s+(\d+)(?=\s|[.():–—-]|$)/iu
  const starts = lines.flatMap(({ text }, index) => heading.exec(text)?.[1] === '4' ? [index] : [])
  if (starts.length !== 1) {
    parentPort.postMessage({ reason: 'clausula_4_no_identificada' })
  } else {
    const start = starts[0]
    const next = lines.findIndex(({ text }, index) => index > start && heading.test(text))
    const text = lines.slice(start, next === -1 ? undefined : next).map(line => line.text).join('\n').trim()
    parentPort.postMessage(text.length > 12 && text.length <= 20000
      ? { text, page: lines[start].page }
      : { reason: 'clausula_4_no_identificada' })
  }
} catch {
  parentPort.postMessage({ reason: 'extraccion_fallida' })
} finally {
  await task.destroy()
}
