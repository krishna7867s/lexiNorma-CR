import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { parentPort, workerData } from 'node:worker_threads'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { splitContractSections } from './contractSections.js'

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

  parentPort.postMessage(splitContractSections(lines))
} catch {
  parentPort.postMessage({ reason: 'extraccion_fallida' })
} finally {
  await task.destroy()
}
