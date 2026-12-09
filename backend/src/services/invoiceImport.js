import { Worker } from 'node:worker_threads'
import { imageSize } from 'image-size'
import { fail } from './agentAccess.js'
import { extractInvoiceXml, invoiceXmlTypes } from './invoiceXml.js'
import { extractInvoiceText } from './invoiceText.js'

export const invoiceUploadLimit = 10 * 1024 * 1024
export const invoiceTypes = [...invoiceXmlTypes, 'application/pdf', 'image/jpeg', 'image/png']

let activeReads = 0

function verifyVisualFormat(bytes, mime) {
  if (mime === 'application/pdf') {
    if (!/^%PDF-\d\.\d[\r\n]/u.test(bytes.subarray(0, 12).toString('ascii'))) fail(415, 'El archivo no es un PDF válido.')
    return
  }
  let dimensions
  try {
    dimensions = imageSize(bytes)
  } catch {
    fail(415, 'El archivo no corresponde a una imagen JPG o PNG válida.')
  }
  const expected = mime === 'image/jpeg' ? 'jpg' : 'png'
  if (dimensions.type !== expected) fail(415, 'El contenido de la imagen no coincide con el formato declarado.')
  if (!dimensions.width || !dimensions.height || dimensions.width * dimensions.height > 12000000 ||
      Math.max(dimensions.width, dimensions.height) > 8000) {
    fail(422, 'La imagen supera el tamaño de lectura. Reducí sus dimensiones y volvé a intentar.')
  }
}

async function readVisual(bytes, mime) {
  if (activeReads >= 2) fail(503, 'Hay otras facturas en lectura. Intentá de nuevo en unos segundos.')
  activeReads++
  let worker
  let timer
  try {
    worker = new Worker(new URL('./invoiceVisualWorker.js', import.meta.url), {
      workerData: { bytes: Uint8Array.from(bytes), mime },
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    })
    const result = await new Promise(resolve => {
      timer = setTimeout(() => resolve({ timeout: true }), 30000)
      worker.once('message', resolve)
      worker.once('error', () => resolve({ error: true }))
      worker.once('exit', () => resolve({ error: true }))
    })
    if (result.timeout) fail(422, 'La lectura excedió el tiempo disponible. Probá con un archivo más corto o una imagen más pequeña.')
    if (result.error) fail(422, 'No se pudo leer el archivo. Revisá que esté legible y que el PDF no esté protegido.')
    return result.text
  } finally {
    clearTimeout(timer)
    await worker?.terminate().catch(() => {})
    activeReads--
  }
}

export async function extractInvoice(bytes, mime) {
  if (!Buffer.isBuffer(bytes) || !bytes.length) fail(415, 'Elegí un archivo de factura válido.')
  if (bytes.length > invoiceUploadLimit) fail(413, 'El archivo supera los 10 MiB.')
  if (!invoiceTypes.includes(mime)) fail(415, 'Elegí una factura XML, PDF, JPG o PNG.')
  if (invoiceXmlTypes.includes(mime)) return extractInvoiceXml(bytes)
  verifyVisualFormat(bytes, mime)
  const text = await readVisual(bytes, mime)
  if (!text?.trim()) {
    fail(422, mime === 'application/pdf'
      ? 'El PDF no tiene texto seleccionable. Cargá una imagen JPG o PNG de la factura.'
      : 'No se pudo identificar texto en la imagen.')
  }
  return extractInvoiceText(text)
}
