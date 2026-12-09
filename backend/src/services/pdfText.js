import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

const require = createRequire(import.meta.url)
const packageDir = dirname(require.resolve('pdfjs-dist/package.json')).replaceAll('\\', '/')

export async function readPdfPages(data, { maxPages, maxText }) {
  const task = getDocument({
    data, isEvalSupported: false, stopAtErrors: true, standardFontDataUrl: packageDir + '/standard_fonts/',
  })
  try {
    const pdf = await task.promise
    if (pdf.numPages > maxPages) throw new Error('Límite de páginas')
    const pages = []
    let length = 0
    for (let page = 1; page <= pdf.numPages; page++) {
      const { items } = await (await pdf.getPage(page)).getTextContent()
      const text = items.map(item => (item.str ?? '') + (item.hasEOL ? '\n' : '')).join('')
      length += text.length
      if (length > maxText) throw new Error('Límite de texto')
      pages.push(text)
    }
    return pages
  } finally {
    await task.destroy()
  }
}
