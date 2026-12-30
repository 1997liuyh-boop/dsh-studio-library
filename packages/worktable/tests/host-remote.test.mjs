import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

const { buildSync } = createRequire(new URL('../package.json', import.meta.url))('esbuild')
const load = file => {
  const code = buildSync({ entryPoints: [fileURLToPath(new URL('../src/client/' + file, import.meta.url))], bundle: true, write: false, platform: 'node', format: 'cjs' }).outputFiles[0].text
  const module = { exports: {} }
  runInNewContext(code, { module, exports: module.exports, Error })
  return module.exports
}
const { StudioModels, studioModelRemote } = load('studioModels.ts')
const context = services => ({ get: name => services[name] })
const storage = () => { const rows = new Map(); return { getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value) } }
const selection = { provider: 'p', model: 'm' }

/** 记录选模型请求的会话服务。 */
function session(extra = {}) {
  const calls = []
  return { calls, async selectModel(request) { calls.push(request); return { ok: true, value: {} } }, ...extra }
}

test('0.4.0 宿主：从 remote:models 取模型目录、用 remote:session 选模型', async () => {
  const face = session()
  const models = new StudioModels(studioModelRemote(context({
    'remote:session': face,
    'remote:models': { async catalog() { return { ok: true, value: { default: selection } } } },
  })), storage())
  await models.prepare('s1')
  assert.deepEqual(JSON.parse(JSON.stringify(face.calls)), [{ sessionId: 's1', ...selection, saveAsDefault: false }])
})

test('0.3.0 宿主：同样的接口挂在 remote.models / remote.session', async () => {
  const face = session()
  const models = new StudioModels(studioModelRemote(context({
    'remote.session': face,
    'remote.models': { async catalog() { return { ok: true, value: { default: selection } } } },
  })), storage())
  await models.prepare('s2')
  assert.equal(face.calls[0].model, 'm')
})

test('更早的宿主：没有 models 命名空间时用会话里的模型目录', async () => {
  const face = session({ async modelCatalog() { return { ok: true, value: { default: selection } } } })
  const models = new StudioModels(studioModelRemote(context({ 'remote.session': face })), storage())
  await models.prepare('s3')
  assert.equal(face.calls[0].provider, 'p')
})

test('会话服务没就绪时给出明确原因', async () => {
  const models = new StudioModels(studioModelRemote(context({})), storage())
  await assert.rejects(models.select('s4', { mode: 'custom', selection }), /会话服务尚未就绪/)
})

test('插件不把远程命名空间列为必需服务，否则换宿主后会一直等待', () => {
  const source = readFileSync(new URL('../src/client/index.tsx', import.meta.url), 'utf8')
  const inject = source.match(/export const inject = \[([^\]]*)\]/)[1]
  assert.doesNotMatch(inject, /remote[.:]/)
})
