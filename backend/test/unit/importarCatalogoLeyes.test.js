import assert from 'node:assert/strict'
import { test } from 'node:test'
import { splitArticles, toLaw } from '../../scripts/importarCatalogoLeyes.js'

const sample = `---
title: Ley N° 8968 — Protección de datos
identifier: Ley N° 8968
scij_id: 70975
type: act
date: '2011-07-07'
status: in_force
version: 1 de 1
source: https://sinalevi.go.cr/ResultadosNormativa/Informacion?param1=70975
retrieved: '2026-10-13'
---

# Ley N° 8968

Preámbulo de la ley.

###### Artículo 1

Objetivo y fin

Esta ley es de orden público.

###### Artículo 2

Ámbito de aplicación

Aplica a bases de datos.
`

test('toLaw lee la ficha SINALEVI y clasifica el estado', () => {
  const { law, articles } = toLaw('cr-master/leyes/2011/ley-8968.md', sample, '2026-12-14')
  assert.equal(law.scij_id, 70975)
  assert.equal(law.identificador, 'Ley N° 8968')
  assert.equal(law.estado, 'vigente')
  assert.equal(law.fecha_norma, '2011-07-07')
  assert.equal(law.version, '1 de 1')
  assert.equal(law.fecha_extraccion, '2026-10-13')
  assert.equal(articles.length, 3)
})

test('splitArticles separa preámbulo y cada artículo con su etiqueta', () => {
  const body = sample.slice(sample.indexOf('# Ley N°'))
  const chunks = splitArticles(body)
  assert.deepEqual(chunks.map(c => c.etiqueta), ['Preámbulo', 'Artículo 1', 'Artículo 2'])
  assert.deepEqual(chunks.map(c => c.orden), [0, 1, 2])
  assert.match(chunks[1].texto, /orden público/)
  assert.doesNotMatch(chunks[1].texto, /Artículo 2/)
})

test('una norma sin artículos queda como un único fragmento', () => {
  const body = '# Decreto\n\nTexto sin encabezados de artículo.\n'
  const chunks = splitArticles(body)
  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].etiqueta, 'Preámbulo')
})

test('una ficha sin identificador de SINALEVI se rechaza', () => {
  assert.throws(() => toLaw('x.md', '---\ntitle: X\n---\n', '2026-12-14'), /Ficha incompleta/)
})

test('una ficha sin cuerpo legal se rechaza antes de la importación', () => {
  const empty = sample.slice(0, sample.indexOf('\n# Ley N')) + '\n'
  assert.throws(() => toLaw('cr-master/leyes/2011/ley-vacia.md', empty, '2026-12-14'), /Ficha sin texto/)
})

test('estados repealed y status desconocido se clasifican', () => {
  const derogada = sample.replace('status: in_force', 'status: repealed')
  assert.equal(toLaw('x.md', derogada, '2026-12-14').law.estado, 'derogada')
  const incierta = sample.replace('status: in_force', 'status: otro')
  assert.equal(toLaw('x.md', incierta, '2026-12-14').law.estado, 'sin_confirmar')
})

test('el Código Penal de 1880 conserva su estado histórico derogado aunque el ZIP diga in_force', () => {
  const codigo1880 = sample
    .replace('scij_id: 70975', 'scij_id: 7306')
    .replace('identifier: Ley NÂ° 8968', 'identifier: Ley NÂ° 0')
    .replace('title: Ley NÂ° 8968 â€” ProtecciÃ³n de datos', 'title: Ley NÂ° 0 â€” Código Penal (1880)')
  assert.equal(toLaw('x.md', codigo1880, '2026-12-14').law.estado, 'derogada')
})
