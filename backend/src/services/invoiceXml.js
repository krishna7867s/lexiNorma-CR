import { SaxesParser } from 'saxes'
import { amount, date, fail, field } from './agentAccess.js'

export const invoiceXmlLimit = 10 * 1024 * 1024
export const invoiceXmlTypes = ['application/xml', 'text/xml']

const namespaces = new Set([
  'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica',
  'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.3/facturaElectronica',
  'https://www.hacienda.go.cr/ATV/docs/esquemas/2017/v4.3/facturaElectronica',
])

const xmlFields = new Map([
  ['FacturaElectronica/NumeroConsecutivo', 'numero'],
  ['FacturaElectronica/FechaEmision', 'emision'],
  ['FacturaElectronica/Emisor/Nombre', 'emisor'],
  ['FacturaElectronica/Emisor/Identificacion/Numero', 'identificacion'],
  ['FacturaElectronica/ResumenFactura/CodigoTipoMoneda/CodigoMoneda', 'moneda'],
  ['FacturaElectronica/ResumenFactura/TotalVentaNeta', 'subtotal'],
  ['FacturaElectronica/ResumenFactura/TotalImpuesto', 'impuestos'],
  ['FacturaElectronica/ResumenFactura/TotalComprobante', 'total'],
])

function readFields(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length) fail(415, 'Elegí una factura electrónica en XML.')

  const fields = {}
  const stack = []
  let namespace
  const parser = new SaxesParser({ xmlns: true })
  parser.on('doctype', () => fail(415, 'El XML de la factura no admite declaraciones DOCTYPE.'))
  parser.on('opentag', tag => {
    if (!stack.length) {
      if (tag.local !== 'FacturaElectronica' || !namespaces.has(tag.uri)) {
        fail(415, 'El archivo debe ser una FacturaElectronica de Costa Rica, versión 4.3 o 4.4.')
      }
      namespace = tag.uri
    }
    if (stack.length >= 64) fail(415, 'El XML de la factura tiene una estructura demasiado profunda.')
    if (stack.at(-1)?.key) fail(422, 'El XML contiene un campo de factura con una estructura inválida.')
    const name = tag.uri === namespace ? tag.local : ''
    const path = stack.length ? [stack.at(-1).path, name].join('/') : name
    stack.push({ path, key: xmlFields.get(path), value: '' })
  })
  const append = text => {
    const leaf = stack.at(-1)
    if (!leaf?.key) return
    leaf.value += text
    if (leaf.value.length > 1024) fail(422, 'El XML contiene un campo de factura demasiado largo.')
  }
  parser.on('text', append)
  parser.on('cdata', append)
  parser.on('closetag', () => {
    const leaf = stack.pop()
    if (!leaf.key) return
    if (Object.hasOwn(fields, leaf.key)) fail(422, 'El XML contiene campos de factura duplicados.')
    fields[leaf.key] = leaf.value.trim()
  })

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    parser.write(text).close()
  } catch (error) {
    if (error.status) throw error
    fail(415, 'El archivo no contiene XML válido en UTF-8.')
  }
  return fields
}

function invoiceAmount(value, label) {
  if (typeof value !== 'string' || !/^\d{1,10}(?:\.\d{1,5})?$/.test(value)) {
    fail(422, 'Revisá el importe de ' + label + ' en el XML.')
  }
  const [whole, fraction = ''] = value.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2)) + Number((fraction[2] ?? '0') >= '5')
  const decimal = (cents / 100).toFixed(2)
  if (Math.trunc(cents / 100) >= 10 ** 10) fail(422, 'El importe de ' + label + ' excede el formato del registro.')
  return { decimal, rounded: /[1-9]/.test(fraction.slice(2)) }
}

export function extractInvoiceXml(bytes) {
  const values = readFields(bytes)
  const identification = values.identificacion?.replace(/[\s-]/gu, '')
  if (!/^\d{20}$/.test(values.numero ?? '') || !/^\d{9,12}$/.test(identification ?? '')) {
    fail(422, 'Revisá el número consecutivo y la identificación del emisor en el XML.')
  }
  if (!['CRC', 'USD'].includes(values.moneda)) fail(422, 'La factura debe indicar una moneda CRC o USD.')
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(values.emision ?? '') ||
      !Number.isFinite(Date.parse(values.emision))) {
    fail(422, 'Revisá la fecha de emisión del XML.')
  }
  const subtotal = invoiceAmount(values.subtotal, 'venta neta')
  const tax = invoiceAmount(values.impuestos ?? '0', 'impuestos')
  const total = invoiceAmount(values.total, 'total')
  const avisos = []
  if ([subtotal, tax, total].some(value => value.rounded)) avisos.push('Los importes se redondearon a dos decimales para el registro.')
  if (amount(subtotal.decimal) + amount(tax.decimal) !== amount(total.decimal)) {
    avisos.push('El total difiere de la venta neta más los impuestos. Revisá cargos, ajustes o devoluciones antes de guardar.')
  }
  let emisor
  let fecha
  try {
    emisor = field(values.emisor, 160, 'emisor')
    fecha = date(values.emision.slice(0, 10))
  } catch {
    fail(422, 'Revisá el nombre del emisor y la fecha de emisión del XML.')
  }
  return {
    campos: {
      emisor, identificacion: identification, numero: values.numero, fecha, moneda: values.moneda,
      subtotal: subtotal.decimal, impuestos: tax.decimal, total: total.decimal,
    },
    avisos,
  }
}
