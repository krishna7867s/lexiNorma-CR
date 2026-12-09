import { parentPort, workerData } from 'node:worker_threads'

async function recognizeImage(bytes) {
  const [{ default: tesseract }, { default: language }] = await Promise.all([
    import('tesseract.js'), import('@tesseract.js-data/spa'),
  ])
  const worker = await tesseract.createWorker(language.code, 1, {
    langPath: language.langPath, gzip: language.gzip, cacheMethod: 'none',
  })
  try {
    const { data } = await worker.recognize(Buffer.from(bytes))
    return data.text
  } finally {
    await worker.terminate()
  }
}

try {
  let text
  if (workerData.mime === 'application/pdf') {
    const { readPdfPages } = await import('./pdfText.js')
    text = (await readPdfPages(workerData.bytes, { maxPages: 20, maxText: 100000 })).join('\n')
  } else {
    text = await recognizeImage(workerData.bytes)
  }
  parentPort.postMessage({ text })
} catch {
  parentPort.postMessage({ error: true })
}
