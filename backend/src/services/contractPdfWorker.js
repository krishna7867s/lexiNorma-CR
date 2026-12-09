import { parentPort, workerData } from 'node:worker_threads'
import { splitContractSections } from './contractSections.js'
import { readPdfPages } from './pdfText.js'

try {
  const pages = await readPdfPages(workerData, { maxPages: 80, maxText: 250000 })
  const lines = pages.flatMap((text, index) => text.split('\n').map(line => ({ text: line.trim(), page: index + 1 })))
  parentPort.postMessage(splitContractSections(lines))
} catch {
  parentPort.postMessage({ reason: 'extraccion_fallida' })
}
