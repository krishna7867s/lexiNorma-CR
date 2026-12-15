import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { inspectLawArchive, validateLawArchiveInspection } from '../../scripts/importarCatalogoLeyes.js'
import { acceptsLawArchiveContentType } from '../../src/routes/automation.js'

const freshCatalog = {
  leyes: 21_263,
  articulos: 137_366,
  vigente: 10_000,
  derogada: 10_000,
  sin_confirmar: 1_263,
  errores: 0,
  sinFechaFuente: 0,
  fechaMasAntigua: '2026-12-01',
  fechaMasReciente: '2026-12-01',
}

test('acepta un inventario completo con extracción reciente', () => {
  assert.doesNotThrow(() => validateLawArchiveInspection(freshCatalog, { now: new Date('2026-12-15T12:00:00Z') }))
})

test('rechaza un catálogo con errores o incompleto', () => {
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, errores: 1 }), error =>
    error.status === 422 && error.details.fichas_con_error === 1)
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, leyes: 500 }), { status: 422 })
})

test('rechaza fechas faltantes o archivos desactualizados', () => {
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, sinFechaFuente: 1 }), { status: 422 })
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, fechaMasAntigua: '2026-10-13' }, {
    now: new Date('2026-12-15T12:00:00Z'),
  }), { status: 422 })
})

test('el ZIP dañado se reporta como rechazo de carga con detalles', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'lexi-law-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const zipPath = join(directory, 'corrupto.zip')
  await writeFile(zipPath, 'no es un ZIP')
  await assert.rejects(() => inspectLawArchive(zipPath), error =>
    error.status === 422 && error.details.fase === 'lectura_zip')
})

test('el workflow de Drive vigila ZIP creados y actualizados en la carpeta configurada', async () => {
  const workflow = JSON.parse(await readFile(new URL('../../../n8n/sincronizacion-catalogo-normativo-drive.json', import.meta.url), 'utf8'))
  const triggers = workflow.nodes.filter(node => node.type === 'n8n-nodes-base.googleDriveTrigger')
  assert.equal(workflow.active, false)
  assert.equal(triggers.length, 2)
  assert.deepEqual(new Set(triggers.map(node => node.parameters.event)), new Set(['fileCreated', 'fileUpdated']))
  for (const node of triggers) {
    assert.equal(node.parameters.triggerOn, 'specificFolder')
    assert.equal(node.parameters.folderToWatch.value, '1vbZg2ZCsBLKzo0Wi_yctb1uFM7goqB6b')
    assert.ok(workflow.connections[node.name].main[0].some(connection => connection.node === 'Solo archivos ZIP'))
  }
  const upload = workflow.nodes.find(node => node.name === 'Importar catálogo en Express')
  assert.equal(upload.parameters.contentType, 'binaryData')
  assert.equal(upload.parameters.inputDataFieldName, 'data')
  assert.ok(upload.parameters.headerParameters.parameters.some(header => header.name === 'Content-Type' && header.value === 'application/zip'))
})

test('Express acepta MIME habituales de ZIP y rechaza tipos ajenos', () => {
  assert.equal(acceptsLawArchiveContentType('application/zip'), true)
  assert.equal(acceptsLawArchiveContentType('application/x-zip-compressed; charset=binary'), true)
  assert.equal(acceptsLawArchiveContentType('application/octet-stream'), true)
  assert.equal(acceptsLawArchiveContentType('application/pdf'), false)
})
