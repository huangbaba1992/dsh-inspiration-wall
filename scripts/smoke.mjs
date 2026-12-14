/**
 * 本地自测：不启 DSH、不走 HTTP，直接验证仓库逻辑。
 *   node scripts/smoke.mjs
 * 覆盖：新建 / 列表 / 重载持久化 / 编辑 / 删除 / 删不存在 / 写盘失败不留脏数据 / 坏文件拒绝写入。
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { NoteStore, resolveDataDirectory, __internals } from '../index.js'

const { cleanText } = __internals

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'inspiration-wall-'))
const dir = path.join(root, 'inspiration-wall')
let passed = 0

function ok(label) {
  passed += 1
  console.log(`  ✓ ${label}`)
}

function section(title) {
  console.log(`\n${title}`)
}

try {
  section('路径解析')
  assert.equal(resolveDataDirectory({ DSH_HOME: '/tmp/example-home' }), path.join('/tmp/example-home', 'storages', 'inspiration-wall'))
  assert.ok(resolveDataDirectory({}).endsWith(path.join('storages', 'inspiration-wall')))
  ok('DSH_HOME 与默认 home 都落在 storages/inspiration-wall')

  section('新建与排序')
  const store = new NoteStore(dir)
  assert.equal(store.count, 0)
  const first = await store.create({ text: '  第一条灵感  ', color: 'mint', sessionId: 'sess-a', sessionTitle: '会话 A', cwd: '/tmp/a' })
  assert.equal(first.text, '第一条灵感')
  assert.equal(first.sessionId, 'sess-a')
  assert.equal(first.color, 'mint')
  assert.ok(first.id.length > 0)
  const second = await store.create({ text: '第二条灵感' })
  assert.ok(second.color.length > 0)
  assert.deepEqual(store.list().map(note => note.text), ['第二条灵感', '第一条灵感'])
  ok('正文去首尾空白、纸色可指定/自动分配、按最近更新在前排序')

  section('空正文与非法输入')
  await assert.rejects(() => store.create({ text: '   ' }), /不能为空/)
  await assert.rejects(() => store.update(first.id, { text: '' }), /不能为空/)
  assert.equal(cleanText('a\r\nb'), 'a\nb')
  ok('空正文被拒，CRLF 归一')

  section('重新加载（持久化）')
  const reloaded = new NoteStore(dir)
  assert.equal(reloaded.count, 2)
  assert.equal(reloaded.list()[1].text, '第一条灵感')
  ok('重建实例后内容仍在（落盘生效）')

  section('编辑')
  const edited = await reloaded.update(first.id, { text: '第一条灵感（改）', color: 'lilac' })
  assert.equal(edited.text, '第一条灵感（改）')
  assert.equal(edited.color, 'lilac')
  assert.ok(edited.updatedAt >= edited.createdAt)
  assert.equal(new NoteStore(dir).list()[0].id, first.id)
  ok('编辑写盘、换色生效且推进到列表最前')

  section('删除')
  await reloaded.remove(second.id)
  assert.equal(new NoteStore(dir).count, 1)
  await assert.rejects(() => reloaded.remove(second.id), /不在了/)
  assert.equal(reloaded.count, 1)
  ok('删除生效；重复删除报错且不改变条数')

  section('写盘失败不留脏数据')
  const before = reloaded.list()
  fs.chmodSync(dir, 0o500)
  let failed = null
  try {
    await reloaded.create({ text: '这条不该存在' })
  } catch (error) {
    failed = error
  } finally {
    fs.chmodSync(dir, 0o700)
  }
  assert.ok(failed !== null, '只读目录应当写入失败')
  assert.equal(failed.code, 'persist-failed')
  assert.deepEqual(reloaded.list(), before)
  assert.equal(new NoteStore(dir).count, 1)
  ok('写入失败抛 persist-failed，内存与磁盘都没变化')

  section('坏文件拒绝写入')
  const brokenDir = path.join(root, 'broken')
  fs.mkdirSync(brokenDir, { recursive: true })
  const brokenFile = path.join(brokenDir, 'notes.json')
  const original = '{"version":1,"notes": [ broken'
  fs.writeFileSync(brokenFile, original, 'utf8')
  const broken = new NoteStore(brokenDir)
  assert.equal(broken.count, 0)
  assert.notEqual(broken.fatal, '')
  await assert.rejects(() => broken.create({ text: '别覆盖' }), /无法解析/)
  assert.equal(fs.readFileSync(brokenFile, 'utf8'), original)
  ok('坏文件不被覆盖，写入以 store-corrupt 拒绝')

  section('置顶与批量删除')
  const batchDir = path.join(root, 'batch')
  const batch = new NoteStore(batchDir)
  const noteA = await batch.create({ text: 'A' })
  const noteB = await batch.create({ text: 'B' })
  const noteC = await batch.create({ text: 'C' })
  await batch.setPinned(noteA.id, true)
  assert.equal(batch.list()[0].id, noteA.id, '置顶的便利贴应排最前')
  assert.equal(batch.list()[0].pinned, true)
  await batch.setPinned(noteA.id, false)
  assert.equal(batch.list()[0].id, noteC.id, '取消置顶后回到按最近更新排序')
  assert.equal(new NoteStore(batchDir).list()[0].id, noteC.id, '置顶状态不写盘也应该持久')
  await batch.setPinned(noteB.id, true)
  assert.equal(new NoteStore(batchDir).list()[0].id, noteB.id, '置顶状态要落盘')
  const removedCount = await batch.removeMany([noteB.id, noteC.id])
  assert.equal(removedCount, 2)
  assert.equal(batch.count, 1)
  assert.deepEqual(batch.list().map(note => note.text), ['A'])
  await assert.rejects(() => batch.removeMany([]), /没有选中/)
  await assert.rejects(() => batch.removeMany(['no-such-id']), /不在了/)
  ok('置顶排序/落盘、批量删除一次删多条、空选择与不存在都报错')

  section('容量、并发和覆盖保护')
  const fullDir = path.join(root, 'full')
  fs.mkdirSync(fullDir)
  const fullFile = path.join(fullDir, 'notes.json')
  const records = Array.from({ length: 500 }, (_, index) => ({ ...noteA, id: String(index), pinned: index === 499 }))
  const fullText = JSON.stringify({ version: 1, notes: records })
  fs.writeFileSync(fullFile, fullText)
  const full = new NoteStore(fullDir)
  await assert.rejects(full.create({ text: '第 501 条' }), { code: 'store-full' })
  assert.equal(fs.readFileSync(fullFile, 'utf8'), fullText)
  assert.equal(full.list()[0].id, '499')
  await full.remove('0')
  await full.create({ text: '整理后新增' })
  assert.equal(full.count, 500)
  ok('满墙时不丢记录，整理后可以新增')

  const writers = [new NoteStore(batchDir), new NoteStore(batchDir)]
  const created = await Promise.all(Array.from({ length: 16 }, (_, i) => writers[i % 2].create({ text: String(i) })))
  const merged = new NoteStore(batchDir)
  assert.equal(merged.count, 17)
  assert.equal(new Set(created.map(note => note.updatedAt)).size, 16)
  assert.deepEqual(merged.list().slice(0, 16).map(note => note.id), created.map(note => note.id).reverse())
  ok('两个仓库实例并发新建不丢记录，时间戳严格递增')

  const expectedUpdatedAt = created[0].updatedAt
  await writers[0].update(created[0].id, { text: '新版', expectedUpdatedAt })
  await assert.rejects(writers[1].update(created[0].id, { text: '旧稿', expectedUpdatedAt }), { code: 'edit-conflict' })
  assert.equal(new NoteStore(batchDir).list()[0].text, '新版')
  await assert.rejects(merged.create({ text: '字'.repeat(2001) }), { code: 'text-too-long' })
  ok('旧稿无法覆盖新版本，超长文本拒绝截断')

  for (const value of [{}, { version: 2, notes: [] }, { notes: [noteA, noteA] }, { notes: [noteA, null] }]) {
    const raw = JSON.stringify(value)
    fs.writeFileSync(brokenFile, raw)
    await assert.rejects(broken.create({ text: '不能写' }), { code: 'store-corrupt' })
    assert.equal(fs.readFileSync(brokenFile, 'utf8'), raw)
  }
  fs.writeFileSync(brokenFile, JSON.stringify({ version: 1, notes: [noteA] }))
  await broken.create({ text: '已修复' })
  assert.equal(broken.count, 2)
  ok('结构损坏和未知版本一律保留原文件，修复后可恢复')

  section('HTTP 路由常量')
  const hostSource = fs.readFileSync(new URL('../index.js', import.meta.url), 'utf8')
  assert.match(hostSource, /ROUTE_BASE = '\/api\/dsh-inspiration-wall'/)
  assert.match(hostSource, /ROUTE_CANDIDATES/)
  assert.match(hostSource, /`\$\{base\}\/state`/)
  assert.match(hostSource, /`\$\{base\}\/notes`/)
  ok('两条同源路由（含热重载退路）都存在')

  console.log(`\n全部通过：${passed} 项`)
} finally {
  fs.rmSync(root, { recursive: true, force: true })
}
