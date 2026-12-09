import yauzl from 'yauzl'
import { SaxesParser } from 'saxes'

const contentTypes = 'http://schemas.openxmlformats.org/package/2006/content-types'
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships'
const officeRelationships = [
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument',
]
const wordNamespaces = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]
const documentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'
const requiredParts = new Set(['[Content_Types].xml', '_rels/.rels', 'word/document.xml'])
const xmlLimit = 4 * 1024 * 1024

function xmlParser(xml) {
  const parser = new SaxesParser({ xmlns: true })
  parser.on('doctype', () => { throw new Error('DOCTYPE no permitido') })
  return { parser, parse: () => parser.write(xml).close() }
}

async function readParts(buffer) {
  const archive = await yauzl.fromBufferPromise(buffer, { strictFileNames: true })
  const parts = new Map()
  try {
    if (archive.entryCount > 2000) throw new Error('Demasiadas entradas')
    for await (const entry of archive.eachEntry()) {
      if (!requiredParts.has(entry.fileName)) continue
      if (parts.has(entry.fileName) || entry.uncompressedSize > xmlLimit) throw new Error('Entrada inválida')
      const chunks = []
      let size = 0
      for await (const chunk of await archive.openReadStreamPromise(entry)) {
        size += chunk.length
        if (size > xmlLimit) throw new Error('XML demasiado extenso')
        chunks.push(chunk)
      }
      parts.set(entry.fileName, new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
    }
  } finally {
    archive.close()
  }
  if (parts.size !== requiredParts.size) throw new Error('Paquete incompleto')
  return parts
}

function hasDeclaration(xml, namespace, root, element, test) {
  const { parser, parse } = xmlParser(xml)
  let depth = 0
  let validRoot = false
  let declared = false
  parser.on('opentag', tag => {
    depth++
    if (depth === 1) validRoot = tag.uri === namespace && tag.local === root
    if (depth === 2 && tag.uri === namespace && tag.local === element && test(tag.attributes)) declared = true
  })
  parser.on('closetag', () => depth--)
  parse()
  return validRoot && declared
}

export async function readDocxText(buffer) {
  const parts = await readParts(buffer)
  if (!hasDeclaration(parts.get('[Content_Types].xml'), contentTypes, 'Types', 'Override',
    attrs => attrs.PartName?.value === '/word/document.xml' && attrs.ContentType?.value === documentType) ||
    !hasDeclaration(parts.get('_rels/.rels'), relationships, 'Relationships', 'Relationship',
      attrs => officeRelationships.includes(attrs.Type?.value) &&
        ['word/document.xml', '/word/document.xml'].includes(attrs.Target?.value) &&
        [undefined, 'Internal'].includes(attrs.TargetMode?.value))) {
    throw new Error('El paquete no contiene un documento Word')
  }

  const { parser, parse } = xmlParser(parts.get('word/document.xml'))
  let root = true
  let body = false
  let seenBody = false
  let inText = false
  const text = []
  parser.on('opentag', tag => {
    const word = wordNamespaces.includes(tag.uri)
    if (root && (!word || tag.local !== 'document')) throw new Error('Documento Word inválido')
    root = false
    if (word && tag.local === 'body') {
      body = true
      seenBody = true
    }
    if (!body || !word) return
    if (tag.local === 't') inText = true
    if (tag.local === 'tab') text.push(' ')
    if (tag.local === 'br' || tag.local === 'cr') text.push('\n')
  })
  parser.on('text', value => { if (inText) text.push(value) })
  parser.on('cdata', value => { if (inText) text.push(value) })
  parser.on('closetag', tag => {
    if (!body || !wordNamespaces.includes(tag.uri)) return
    if (tag.local === 't') inText = false
    if (tag.local === 'p') text.push('\n')
    if (tag.local === 'body') body = false
  })
  parse()
  if (!seenBody) throw new Error('Documento Word sin cuerpo')
  return text.join('')
}
