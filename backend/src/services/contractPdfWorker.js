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
  const starts = []
  const counts = new Map()
  for (const [index, line] of lines.entries()) {
    const match = heading.exec(line.text)
    if (!match) continue
    const number = match[1]
    starts.push({ index, number })
    counts.set(number, (counts.get(number) ?? 0) + 1)
  }
  const sections = starts.flatMap(({ index, number }, position) => {
    if (counts.get(number) !== 1 || number.length > 20) return []
    const text = lines.slice(index, starts[position + 1]?.index).map(line => line.text).join('\n').trim()
    if (text.length <= 12 || text.length > 20000 || !/\p{L}/u.test(text.slice(heading.exec(text)?.[0].length))) return []
    return [{ number, text, page: lines[index].page }]
  })
  parentPort.postMessage(sections.some(section => section.number === '4')
    ? { sections } : { reason: 'clausula_4_no_identificada' })
} catch {
  parentPort.postMessage({ reason: 'extraccion_fallida' })
} finally {
  await task.destroy()
}
