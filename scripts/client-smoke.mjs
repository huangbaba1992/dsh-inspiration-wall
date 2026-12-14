/**
 * Client 半区自测：不靠浏览器，用假的 window.__ModuleLoader__ + 极简 React 垫片
 * 把 client.js 真跑一遍。
 *
 *   node scripts/client-smoke.mjs
 *
 * 能抓到：注册点少了 / 组件首渲抛错 / 用了未定义的标识符 / 便利贴纸色没落到 DOM 上。
 * 抓不到：真实布局、hover 动画、CSS 优先级——这些只能在浏览器里看。
 */
import assert from 'node:assert/strict'

const PACKAGE_ID = 'dsh-inspiration-wall'
let registration = null

globalThis.window = {
  __ModuleLoader__: {
    load(entry) {
      registration = entry
    },
  },
  addEventListener() {},
  removeEventListener() {},
  setTimeout: (...args) => setTimeout(...args),
  clearTimeout: (...args) => clearTimeout(...args),
}
globalThis.document = { addEventListener() {}, removeEventListener() {}, createElement: () => ({ style: {}, setAttribute() {} }), head: { appendChild() {} } }

/* ── 极简 React 垫片 ───────────────────────────────────────────── */

let hookStates = []
let hookIndex = 0

const React = {
  Fragment: Symbol('Fragment'),
  memo: component => component,
  createElement(type, props, ...children) {
    const flat = []
    for (const child of children) {
      if (Array.isArray(child)) flat.push(...child)
      else flat.push(child)
    }
    return { type, props: props && typeof props === 'object' ? props : {}, children: flat }
  },
  useState(initial) {
    const index = hookIndex++
    const set = value => {
      hookStates[index] = typeof value === 'function' ? value(hookStates[index]) : value
    }
    // 插件里只有「模块级 store 的 getter」和懒初始化用函数形式：
    // 前者每次渲染现算才能反映 store 变化，后者每次调用也无害。
    if (typeof initial === 'function') return [initial(), set]
    if (!(index in hookStates)) hookStates[index] = initial
    return [hookStates[index], set]
  },
  useEffect(fn, deps) {
    const slot = hookIndex++
    const previous = hookStates[slot]
    if (previous && deps && previous.length === deps.length && previous.every((value, i) => Object.is(value, deps[i]))) return
    hookStates[slot] = deps
    if (typeof fn === 'function') fn()
  },
  useCallback(fn) {
    return fn
  },
  useMemo(fn) {
    return fn()
  },
  useRef(value) {
    const index = hookIndex++
    if (!(index in hookStates)) hookStates[index] = { current: value }
    return hookStates[index]
  },
  useId() {
    return 'test-id'
  },
}

/* ── 渲染器 ──────────────────────────────────────────────────── */

const rendered = { text: [], styles: [], tags: [] }

function render(node) {
  if (node === null || node === undefined || node === true || node === false) return null
  if (Array.isArray(node)) return node.map(render)
  if (typeof node === 'string' || typeof node === 'number') {
    rendered.text.push(String(node))
    return String(node)
  }
  const { type, props, children } = node
  const kids = children.length > 0 ? children : props && props.children !== undefined ? [].concat(props.children) : []
  if (type === React.Fragment) return kids.map(render)
  if (typeof type === 'function') {
    return render(type(Object.assign({}, props, { children: kids.length === 1 ? kids[0] : kids })))
  }
  if (props && props.style && typeof props.style === 'object') {
    for (const value of Object.values(props.style)) if (typeof value === 'string') rendered.styles.push(value)
  }
  rendered.tags.push(String(type))
  return { tag: type, props, children: kids.map(render) }
}

/** 顶层渲染：重置 hook 序号，让多次渲染能对上同一批 hook 槽位。 */
const renderPage = node => {
  hookIndex = 0
  return render(node)
}

/** 在渲染结果里找第一个按钮：可按 title 或标签文字。 */
const findButton = (tree, match) => findNodes(tree, node => node.tag === 'button' && match(node))[0]
const buttonByTitle = (tree, title) => findButton(tree, node => node.props && node.props.title === title)
const buttonByLabel = (tree, label) => findButton(tree, node => Array.isArray(node.children) && node.children.includes(label))

/** 在渲染结果里按标签找节点，用来拿 onClick。 */
function findNodes(node, predicate, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, predicate, out)
    return out
  }
  if (node === null || typeof node !== 'object') return out
  if (node.tag !== undefined && predicate(node)) out.push(node)
  if (Array.isArray(node.children)) for (const child of node.children) findNodes(child, predicate, out)
  return out
}

/* ── 假的 Host 响应 ───────────────────────────────────────────── */

/** 固定成 2026-11-07 10:52（本地时间），用来验小票抬头不是渲染时刻。 */
const FIXED_AT = new Date(2026, 10, 7, 10, 52, 0).getTime()

const NOTE = {
  id: 'note-1',
  text: '写一句此刻的想法',
  createdAt: FIXED_AT,
  updatedAt: FIXED_AT,
  color: 'mint',
  sessionId: 'session-x',
  sessionTitle: '会话 X',
  cwd: '/tmp/x',
  example: false,
}

/** 第二、三、四张：不同纸色，用来验证一墙有颜色而不是全黄。 */
const NOTES = [
  Object.assign({}, NOTE, { id: 'note-5', text: '置顶的那条', color: 'cream', pinned: true }),
  NOTE,
  Object.assign({}, NOTE, { id: 'note-2', text: '第二张', color: 'sky' }),
  Object.assign({}, NOTE, { id: 'note-3', text: '第三张', color: 'peach', sessionId: '' }),
  Object.assign({}, NOTE, { id: 'note-4', text: '第四张', color: 'lilac' }),
]

const posted = []
globalThis.fetch = async (url, init = {}) => {
  if (typeof init.body === 'string') posted.push(JSON.parse(init.body))
  return {
    ok: true,
    status: 200,
    json: async () => ({
      ok: true,
      removed: 2,
      notes: NOTES,
      context: { id: 'session-x', title: '会话 X', cwd: '/tmp/x', live: true },
      store: { file: '/tmp/notes.json', noteCount: NOTES.length, byteSize: 64, damaged: false },
    }),
  }
}

/* ── 跑起来 ──────────────────────────────────────────────────── */

await import('../client.js')

console.log('Client 半区自测')

assert.ok(registration !== null, 'window.__ModuleLoader__.load 没有被调用')
assert.equal(registration.id, PACKAGE_ID)
console.log('  ✓ 模块注册 id 正确')

const api = registration.factory(specifier => {
  if (specifier === 'react') return React
  throw new Error(`意外的 require: ${specifier}`)
})

assert.ok(Array.isArray(api.inject), '导出缺少 inject')
assert.deepEqual([...api.inject].sort(), ['locale', 'slots'])
assert.equal(typeof api.apply, 'function')
console.log('  ✓ 导出 inject(slots/locale) 与 apply')

/* 假 ctx：收集 slot 注册 */
const registrations = new Map()
const ctx = {
  locale: {
    register() {
      return () => {}
    },
    bind() {
      return key => key
    },
  },
  effect(fn) {
    fn()
    return () => {}
  },
  slots: {
    inject(owner, callback) {
      callback()
      return () => {}
    },
    register(options, component) {
      registrations.set(options.name, { options, component })
      return () => {}
    },
  },
}

const dispose = api.apply(ctx)
assert.equal(typeof dispose, 'function', 'apply 应返回清理函数')
console.log('  ✓ apply 执行成功并返回清理函数')

const expectedSlots = ['conversation.view']
for (const slot of expectedSlots) assert.ok(registrations.has(slot), `缺少槽位注册：${slot}`)
assert.equal(registrations.size, expectedSlots.length, '只应该注册一个会话页签，不占左侧栏 / 标题栏 / 输入框')
console.log(`  ✓ 只注册了 ${expectedSlots.length} 个槽位：${expectedSlots.join(' / ')}`)

/* 页签首渲：挂载时读一次 Host，整面小票墙铺开 */
const view = registrations.get('conversation.view')
assert.equal(view.options.order, 5, '页签应紧跟「对话」(order 0)、排在「轨迹」(order 10) 之前')

const drawPage = () => {
  rendered.text.length = 0
  rendered.styles.length = 0
  return renderPage(view.component({ sessionId: 'session-x', t: key => key }))
}

drawPage()
await new Promise(resolve => setTimeout(resolve, 30))
const pageTree = drawPage()
assert.ok(pageTree !== null, '页签首渲返回 null')
assert.ok(rendered.text.some(text => text === 'pageTitle'), '页签没有出现标题')
assert.ok(rendered.text.some(text => text.includes('写一句此刻的想法')), '页签里没有出现便利贴正文')
assert.ok(rendered.text.some(text => text.includes('第四张')), '页签里没有出现第 4 张便利贴')
assert.ok(rendered.text.some(text => text.includes('2026-11-07 10:52')), '小票抬头不是便签自己的创建时间')
for (const [color, hex] of [['薄荷', '#8ed6af'], ['天空', '#92c7f3'], ['蜜桃', '#f2b788'], ['丁香', '#b8a2f4']]) {
  assert.ok(rendered.styles.some(value => value.includes(hex)), `${color}色章没有落到样式上`)
}
const css = findNodes(pageTree, node => node.tag === 'style')[0].children.join('')
assert.match(css, /--iw-paper:#fffdf6/)
assert.match(css, /data-ds-dark-theme/)
assert.match(css, /@container iw/)
assert.match(css, /:focus-visible/)
assert.equal(findNodes(pageTree, node => node.tag === 'article' && node.props.style['--iw-color'] === '#8ed6af').length, 1)
assert.ok(rendered.styles.some(value => /polygon\(0\.00% 0px/.test(value)), '小票没有锯齿撕边')
assert.equal(findNodes(pageTree, node => node.tag === 'path' && node.props.shapeRendering === 'crispEdges').length, NOTES.length, '每张小票一条条码')
assert.ok(rendered.styles.some(value => String(value).includes('auto-fill')), '灵感墙缺少自适应列布局')
assert.match(css, /overflow:auto/)
assert.ok(!rendered.styles.some(value => value.includes('rotate(')), '小票不该有旋转')
console.log('  ✓ 会话页签铺开小票墙：标题/便利贴/时间戳/色章/锯齿/条码/网格/整页滚动都对')

/* 置顶：置顶的卡片有标记，按钮能把状态发回 Host */
assert.ok(rendered.text.some(text => text === 'pinned'), '置顶卡片没有「置顶」标记')
assert.equal(buttonByTitle(pageTree, 'unpin').props['aria-pressed'], true)
const unpinButton = buttonByTitle(pageTree, 'unpin')
assert.ok(unpinButton, '找不到取消置顶按钮')
posted.length = 0
unpinButton.props.onClick()
await new Promise(resolve => setTimeout(resolve, 30))
assert.ok(
  posted.some(body => body.action === 'pin' && body.id === 'note-5' && body.pinned === false),
  '取消置顶没有把 action=pin/pinned=false 发给 Host',
)
console.log('  ✓ 置顶：卡片有标记，按钮发出 action=pin 且 pinned=false')

/* 批量选择 + 批量删除 */
const bulkButton = buttonByTitle(pageTree, 'bulk')
assert.ok(bulkButton, '标题栏没有「批量」按钮')
bulkButton.props.onClick()
await new Promise(resolve => setTimeout(resolve, 20))
const selectingTree = drawPage()
assert.ok(rendered.text.some(text => text === 'bulkAll'), '选择模式没有「全选」')
assert.ok(rendered.text.some(text => text === 'bulkDelete'), '选择模式没有「删除」')
const checkboxes = findNodes(selectingTree, node => node.props && node.props.role === 'checkbox')
assert.equal(checkboxes.length, NOTES.length, '选择模式下每张卡片都该是可勾选项')
console.log('  ✓ 批量：进入选择模式后出现全选/删除，每张卡片变成勾选项')

posted.length = 0
checkboxes[0].props.onClick()
await new Promise(resolve => setTimeout(resolve, 20))
const checkedTree = drawPage()
assert.equal(findNodes(checkedTree, node => node.props['aria-checked'] === true).length, 1)
assert.ok(rendered.text.some(text => text === 'bulkSelected'), '标题栏没有「已选 N 条」')

const deleteButton = buttonByLabel(checkedTree, 'bulkDelete')
assert.ok(deleteButton, '找不到批量删除按钮')
deleteButton.props.onClick()
await new Promise(resolve => setTimeout(resolve, 20))
const confirmingTree = drawPage()
assert.ok(rendered.text.some(text => text === 'bulkConfirm'), '批量删除没有二次确认')
assert.equal(buttonByLabel(confirmingTree, 'cancel').props.autoFocus, true)
buttonByLabel(confirmingTree, 'cancel').props.onClick()
assert.ok(!posted.some(body => body.action === 'delete-many'))
buttonByLabel(drawPage(), 'bulkDelete').props.onClick()
const confirmButton = buttonByLabel(drawPage(), 'bulkConfirm')
assert.ok(confirmButton, '找不到确认删除按钮')
confirmButton.props.onClick()
await new Promise(resolve => setTimeout(resolve, 30))
const bulk = posted.find(body => body.action === 'delete-many')
assert.ok(bulk, '确认后没有发出 action=delete-many')
assert.deepEqual(bulk.ids, ['note-5'], '批量删除的 id 列表不对')
console.log('  ✓ 批量：勾选一张 → 删除 → 确认 → 发出 action=delete-many')

let filtered = drawPage()
const search = value => {
  findNodes(filtered, node => node.tag === 'input' && node.props.type === 'search')[0].props.onChange({ target: { value } })
  filtered = drawPage()
}
const pickColor = value => {
  findNodes(filtered, node => node.tag === 'select' && node.props['aria-label'] === 'filterColor')[0].props.onChange({ target: { value } })
  filtered = drawPage()
}
pickColor('sky')
assert.deepEqual(findNodes(filtered, node => node.tag === 'article').map(n => n.props.style['--iw-color']), ['#92c7f3'])
assert.ok(rendered.text.includes('第二张') && !rendered.text.includes('第三张'))
let copied = ''
Object.defineProperty(globalThis, 'navigator', {
  configurable: true, value: { clipboard: { writeText: async value => { copied = value } } },
})
await buttonByTitle(filtered, 'copy').props.onClick()
assert.equal(copied, '第二张')
console.log('  ✓ 按色章筛选并复制正文')
pickColor('')
search('第三张')
assert.ok(rendered.text.includes('第三张') && !rendered.text.includes('第二张'))
buttonByLabel(filtered, 'sessionOnly').props.onClick()
filtered = drawPage()
assert.ok(rendered.text.includes('noMatches'))
search('/TMP/X')
assert.ok(rendered.text.includes('第二张'))
buttonByLabel(filtered, 'pinnedOnly').props.onClick()
filtered = drawPage()
assert.ok(rendered.text.includes('置顶的那条') && !rendered.text.includes('第二张'))
buttonByTitle(filtered, 'bulk').props.onClick()
filtered = drawPage()
assert.equal(findNodes(filtered, node => node.props?.role === 'checkbox').length, 1)
assert.equal(findNodes(filtered, node => node.tag === 'input' && node.props.type === 'search').length, 0)
posted.length = 0
buttonByLabel(filtered, 'bulkAll').props.onClick()
buttonByLabel(drawPage(), 'bulkDelete').props.onClick()
buttonByLabel(drawPage(), 'bulkConfirm').props.onClick()
await new Promise(resolve => setTimeout(resolve, 30))
assert.deepEqual(posted.find(body => body.action === 'delete-many').ids, ['note-5'])
console.log('  ✓ 正文、目录、会话与置顶组合筛选，全选删除只包含可见项')

dispose()
console.log('\n全部通过：会话页签 + 整页滚动 + 置顶 + 批量删除，渲染与请求都对')
