import { amount, date } from './agentAccess.js'

const aliases = {
  emisor: ['emisor', 'nombre del emisor', 'razon social del emisor'],
  identificacion: ['identificacion', 'identificacion del emisor', 'cedula', 'cedula del emisor', 'cedula juridica'],
  numero: ['numero', 'numero de factura', 'factura no', 'consecutivo', 'numero consecutivo'],
  fecha: ['fecha', 'fecha de emision', 'emitida'],
  moneda: ['moneda', 'codigo de moneda'],
  subtotal: ['subtotal', 'venta neta', 'total venta neta'],
  impuestos: ['impuestos', 'total impuestos', 'total impuesto', 'iva', 'total iva'],
  total: ['total', 'total a pagar', 'total comprobante', 'total del comprobante'],
}
const labels = {
  emisor: 'emisor', identificacion: 'identificación', numero: 'número', fecha: 'fecha de emisión',
  moneda: 'moneda', subtotal: 'subtotal', impuestos: 'impuestos', total: 'total',
}
const keys = new Map(Object.entries(aliases).flatMap(([key, values]) => values.map(value => [value, key])))
const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\.$/u, '')

function decimal(value) {
  const numeric = value.replace(/^(?:(?:CRC|USD)\s+|(?:₡|US\$|\$)\s*)/iu, '').trim()
  if (/^\d{1,10}(?:[.,]\d{2})?$/u.test(numeric)) {
    const [whole, cents = '00'] = numeric.split(/[.,]/u)
    return whole + '.' + cents
  }
  const grouped = /^(\d{1,3}(?:,\d{3}){1,3})\.(\d{2})$/u.exec(numeric) ??
    /^(\d{1,3}(?:\.\d{3}){1,3}),(\d{2})$/u.exec(numeric)
  if (!grouped) return ''
  const whole = grouped[1].replace(/[.,]/gu, '')
  return whole.length <= 10 ? whole + '.' + grouped[2] : ''
}

function valueFor(key, value) {
  if (key === 'emisor') return value.length <= 160 ? value : ''
  if (key === 'identificacion') {
    const digits = value.replace(/[\s-]/gu, '')
    return /^\d{9,12}$/u.test(digits) ? digits : ''
  }
  if (key === 'numero') return /^[\p{L}\d][\p{L}\d./-]{0,63}$/u.test(value) ? value : ''
  if (key === 'moneda') {
    const currency = normalize(value)
    if (['crc', 'colones', 'colon', '₡'].includes(currency)) return 'CRC'
    if (['usd', 'dolares', 'dolar', 'us$'].includes(currency)) return 'USD'
    return ''
  }
  if (key === 'fecha') {
    const local = /^(\d{2})\/(\d{2})\/(\d{4})$/u.exec(value)
    try {
      return date(local ? [local[3], local[2], local[1]].join('-') : value)
    } catch {
      return ''
    }
  }
  return decimal(value)
}

export function extractInvoiceText(text) {
  const candidates = Object.fromEntries(Object.keys(labels).map(key => [key, new Set()]))
  for (const line of text.split(/\r?\n/u)) {
    const match = /^\s*([^:]{2,45}?)(?:\s*:\s*| {2,})(\S.*?)\s*$/u.exec(line)
    if (!match) continue
    const key = keys.get(normalize(match[1]))
    if (key) candidates[key].add(valueFor(key, match[2]))
  }
  const campos = Object.fromEntries(Object.entries(candidates).map(([key, values]) =>
    [key, values.size === 1 ? [...values][0] : ''],
  ))
  const missing = Object.keys(campos).filter(key => !campos[key]).map(key => labels[key])
  const avisos = []
  if (missing.length) avisos.push('Completá o verificá los campos que no se pudieron leer con claridad: ' + missing.join(', ') + '.')
  if (campos.subtotal && campos.impuestos && campos.total && amount(campos.subtotal) + amount(campos.impuestos) !== amount(campos.total)) {
    avisos.push('El total leído difiere del subtotal más los impuestos. Cotejá los importes con la factura original.')
  }
  return { campos, avisos }
}
