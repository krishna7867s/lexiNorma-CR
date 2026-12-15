import assert from 'node:assert/strict'
import test from 'node:test'
import { validateLawArchiveInspection } from '../../scripts/importarCatalogoLeyes.js'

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
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, errores: 1 }), { status: 422 })
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, leyes: 500 }), { status: 422 })
})

test('rechaza fechas faltantes o archivos desactualizados', () => {
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, sinFechaFuente: 1 }), { status: 422 })
  assert.throws(() => validateLawArchiveInspection({ ...freshCatalog, fechaMasAntigua: '2026-10-13' }, {
    now: new Date('2026-12-15T12:00:00Z'),
  }), { status: 422 })
})
