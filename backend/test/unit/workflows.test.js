import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

const workflowsDirectory = new URL('../../../n8n/', import.meta.url)

test('los workflows n8n exportados tienen referencias válidas y permanecen inactivos', async () => {
  const files = (await readdir(workflowsDirectory)).filter(file => file.endsWith('.json')).sort()
  assert.equal(files.length, 7, 'Se esperaba conservar los siete workflows del proyecto.')

  for (const file of files) {
    const workflow = JSON.parse(await readFile(new URL(file, workflowsDirectory), 'utf8'))
    const names = workflow.nodes.map(node => node.name)
    const ids = workflow.nodes.map(node => node.id)

    assert.equal(workflow.active, false, `${file}: no se debe activar al importarlo.`)
    assert.ok(names.length > 0, `${file}: debe contener nodos.`)
    assert.ok(names.every(name => typeof name === 'string' && name.trim()), `${file}: cada nodo debe tener nombre.`)
    assert.equal(new Set(names).size, names.length, `${file}: los nombres de nodo deben ser únicos.`)
    assert.ok(ids.every(id => typeof id === 'string' && id), `${file}: cada nodo debe tener un ID.`)
    assert.equal(new Set(ids).size, ids.length, `${file}: los IDs de nodo deben ser únicos.`)

    for (const [source, outputs] of Object.entries(workflow.connections ?? {})) {
      assert.ok(names.includes(source), `${file}: la salida referencia el nodo inexistente «${source}».`)
      for (const output of Object.values(outputs)) {
        for (const branch of output ?? []) {
          for (const edge of branch ?? []) {
            assert.ok(names.includes(edge.node), `${file}: la conexión referencia el nodo inexistente «${edge.node}».`)
          }
        }
      }
    }
  }
})
