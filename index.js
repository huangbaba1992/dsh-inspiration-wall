/**
 * dsh-inspiration-wall —— Host 半区。
 *
 * 职责（三件，别扩张）：
 *  1. 会话启动感知：监听 `session/created` / `agent/created`，把当前会话的 id、标题、工作目录
 *     收进一份有上限的内存索引。插件随 profile 启动即激活，因此「会话一开始就已经在看着」，
 *     不需要用户手动触发任何东西。
 *  2. 持久化：便利贴落成一个 JSON 文件（原子写 + 写串行 + 失败回滚），不做会话事件、不碰模型上下文。
 *  3. 同源 HTTP 路由：给 Web 页签提供 `/state` 读与 `/notes` 写，写操作带同源校验。
 *
 * 失败语义：写盘失败时内存状态保持原样（先写盘成功后提交内存），并把明确错误回给页签；
 * 数据文件损坏时停止写入而不是覆盖用户数据。
 */
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

/** 路由前缀：Client 直接 fetch 这两条同源路由。 */
const ROUTE_BASE = '/api/dsh-inspiration-wall'
/**
 * 热重载时旧实例可能还占着 /api/dsh-inspiration-wall（同一进程里模块被换掉、路由没释放），
 * 这时退到 -2 / -3 继续服务，等进程重启后自然回到主路径。Client 会探测哪个路径是新的。
 */
const ROUTE_CANDIDATES = [ROUTE_BASE, `${ROUTE_BASE}-2`, `${ROUTE_BASE}-3`]
/** 数据文件格式版本；将来改字段时用它决定迁移。 */
const STORE_VERSION = 1
/** 单条便利贴上限（字符）；既是输入校验也是文件大小的上限。 */
const MAX_TEXT_CHARS = 2000
const MAX_TITLE_CHARS = 120
const MAX_CWD_CHARS = 400
const MAX_ID_CHARS = 120
/** 达到容量后只允许编辑、置顶和删除，禁止静默淘汰。 */
const MAX_NOTES = 500
/** POST 体积上限：便利贴只有文本，64KB 足够。 */
const MAX_BODY_BYTES = 64 * 1024
/** 会话索引容量：只为「会话已经关掉但便利贴还指着它」兜底。 */
const SESSION_INDEX_LIMIT = 50
/** 便利贴纸色：卡片的颜色由这里决定，Host 只存 id，具体色值属于 Client 的美术。 */
const NOTE_COLORS = ['yellow', 'peach', 'pink', 'mint', 'sky', 'lilac', 'cream']

/** Host 侧需要 Web 路由能力；没有 webServer 的组合里插件保持不激活，而不是抛错。 */
export const inject = ['webServer']

/* ────────────────────────────── 基础工具 ────────────────────────────── */

class WallError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'WallError'
    this.status = status
    this.code = code
  }
}

function errorMessage(error) {
  if (error instanceof Error && typeof error.message === 'string' && error.message !== '') return error.message
  return String(error)
}

function safeService(ctx, name) {
  try {
    return ctx.get(name)
  } catch {
    return undefined
  }
}

function finiteNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : undefined
}

function clip(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

/** 便利贴正文：保留换行，去掉首尾空白；空正文由调用方拒绝。 */
function cleanText(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\r\n/g, '\n').slice(0, MAX_TEXT_CHARS).trim()
}

/** 纸色：只认调色板里的 id，别的一律当没填。 */
function cleanColor(value) {
  return typeof value === 'string' && NOTE_COLORS.includes(value) ? value : ''
}

/** 没指定颜色时按 id 稳定派生一个，保证同一条便利贴每次看到的颜色一致。 */
function autoColor(id) {
  let sum = 0
  for (let index = 0; index < id.length; index += 1) sum += id.charCodeAt(index)
  return NOTE_COLORS[sum % NOTE_COLORS.length]
}

/**
 * 数据目录：默认 `$DSH_HOME/storages/inspiration-wall`，没有 DSH_HOME 时退回 `~/.dsh`。
 * storages 是 DSH 自己放持久数据的地方，卸载插件后留在原地、不会污染工作区。
 */
export function resolveDataDirectory(env = process.env) {
  const configured = typeof env.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  const root = configured !== '' ? configured : path.join(os.homedir(), '.dsh')
  return path.join(root, 'storages', 'inspiration-wall')
}

/* ────────────────────────────── 便利贴存储 ────────────────────────────── */

/** 兼容早期没有纸色和置顶字段的记录。 */
function normalizeNote(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const text = cleanText(value.text)
  if (text === '') return null
  const createdAt = finiteNumber(value.createdAt) ?? Date.now()
  const updatedAt = finiteNumber(value.updatedAt) ?? createdAt
  const id = clip(value.id, MAX_ID_CHARS) !== '' ? clip(value.id, MAX_ID_CHARS) : randomUUID()
  return {
    id,
    text,
    createdAt,
    updatedAt,
    color: cleanColor(value.color) !== '' ? cleanColor(value.color) : autoColor(id),
    example: value.example === true,
    pinned: value.pinned === true,
    sessionId: clip(value.sessionId, MAX_ID_CHARS),
    sessionTitle: clip(value.sessionTitle, MAX_TITLE_CHARS),
    cwd: clip(value.cwd, MAX_CWD_CHARS),
  }
}

/** 原子写：先写同目录临时文件再 rename，进程被杀也不会留下半个 JSON。 */
async function writeAtomic(file, value) {
  const directory = path.dirname(file)
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`
  const body = `${JSON.stringify(value, null, 2)}\n`
  try {
    await fsp.mkdir(directory, { recursive: true })
    await fsp.writeFile(temporary, body, { encoding: 'utf8', mode: 0o600 })
    await fsp.rename(temporary, file)
  } catch (error) {
    try {
      await fsp.unlink(temporary)
    } catch {
      /* 临时文件可能压根没写出来 */
    }
    throw new WallError(500, 'persist-failed', `保存便利贴失败：${errorMessage(error)}`)
  }
}

/**
 * 便利贴仓库。
 *  - 读：同步读内存快照（打开页签是本地操作，不该等磁盘）。
 *  - 写：串行排队；先在草稿上改 → 写盘成功 → 才替换内存，失败时内存一个字节都不动。
 */
const fileQueues = new Map()

export class NoteStore {
  constructor(directory) {
    this.directory = directory
    this.file = path.resolve(directory, 'notes.json')
    this.notes = []
    this.revision = 0
    /** 非空表示文件存在但读不动（JSON 坏了）：此时拒绝写入，避免把用户数据覆盖掉。 */
    this.fatal = ''
    this.load()
  }

  load() {
    try {
      const stat = fs.statSync(this.file, { bigint: true })
      const signature = [stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join('/')
      if (this.signature === signature) return
      const raw = fs.readFileSync(this.file, 'utf8')
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed?.notes) || (parsed.version !== undefined && parsed.version !== STORE_VERSION)) {
        throw new Error('不支持的便利贴文件格式或版本')
      }
      const notes = []
      const ids = new Set()
      for (const item of parsed.notes) {
        const note = normalizeNote(item)
        if (!note || note.id !== item.id || ids.has(note.id) || item.text.length > MAX_TEXT_CHARS) {
          throw new Error('便利贴记录有误或 ID 重复')
        }
        ids.add(note.id)
        notes.push(note)
      }
      this.signature = signature
      this.notes = notes
      this.revision = finiteNumber(parsed.updatedAt) ?? 0
      this.fatal = ''
    } catch (error) {
      this.signature = null
      const code = error !== null && typeof error === 'object' ? error.code : undefined
      if (code === 'ENOENT') {
        this.notes = []
        this.revision = 0
        this.fatal = ''
        return
      }
      this.notes = []
      this.fatal = errorMessage(error)
    }
  }

  get count() {
    return this.notes.length
  }

  /** 单调递增的毫秒戳：同一毫秒内连续新建/编辑也能稳定排出「最近在前」。 */
  nextStamp() {
    let latest = this.revision
    for (const note of this.notes) {
      const value = Number(note.updatedAt)
      if (Number.isFinite(value) && value > latest) latest = value
    }
    const now = Date.now()
    return now > latest ? now : latest + 1
  }

  /** 展示顺序：置顶的在最前；同一组里最近改过的排最前（新建/编辑都会推进 updatedAt）。 */
  list() {
    return [...this.notes]
      .sort((left, right) => {
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
        return right.updatedAt - left.updatedAt
      })
      .map(note => ({ ...note }))
  }

  /** 磁盘占用（字节），给页签显示「这个文件多大」用；读不到就报 0。 */
  byteSize() {
    try {
      return fs.statSync(this.file).size
    } catch {
      return 0
    }
  }

  /**
   * 串行提交一次变更。
   * @param mutator 接收内存副本、返回新数组；抛错则整次提交作废（内存与磁盘都不变）。
   */
  commit(mutator) {
    const run = async () => {
      // 同一路径的多个实例共用队列，写入前复核磁盘，避免沿用过期快照。
      this.load()
      if (this.fatal !== '') {
        throw new WallError(503, 'store-corrupt', `便利贴数据文件无法解析，已停止写入以免覆盖：${this.fatal}`)
      }
      const draft = this.notes.map(note => ({ ...note }))
      const next = mutator(draft)
      if (!Array.isArray(next)) throw new WallError(500, 'store-invalid', '内部错误：写入结果不是便利贴数组')
      const updatedAt = this.nextStamp()
      await writeAtomic(this.file, { version: STORE_VERSION, updatedAt, notes: next })
      this.signature = null
      this.notes = next
      this.revision = updatedAt
      return next
    }
    const previous = fileQueues.get(this.file) ?? Promise.resolve()
    const chained = previous.then(run, run)
    fileQueues.set(this.file, chained)
    const release = () => {
      if (fileQueues.get(this.file) === chained) fileQueues.delete(this.file)
    }
    chained.then(release, release)
    return chained
  }

  async create(input) {
    const text = cleanText(input?.text)
    if (text === '') throw new WallError(400, 'empty-text', '便利贴内容不能为空')
    if (input.text.length > MAX_TEXT_CHARS) throw new WallError(400, 'text-too-long', '便利贴超过 2000 字')
    const id = randomUUID()
    const note = {
      id,
      text,
      color: cleanColor(input?.color) !== '' ? cleanColor(input.color) : autoColor(id),
      example: input?.example === true,
      pinned: false,
      sessionId: clip(input?.sessionId, MAX_ID_CHARS),
      sessionTitle: clip(input?.sessionTitle, MAX_TITLE_CHARS),
      cwd: clip(input?.cwd, MAX_CWD_CHARS),
    }
    await this.commit(draft => {
      if (draft.length >= MAX_NOTES) throw new WallError(409, 'store-full', '灵感墙已满，请先整理旧便利贴，已保留所有记录。')
      note.createdAt = note.updatedAt = this.nextStamp()
      return [note, ...draft]
    })
    return { ...note }
  }

  async update(id, patch) {
    const key = clip(id, MAX_ID_CHARS)
    if (key === '') throw new WallError(400, 'missing-id', '缺少便利贴 id')
    const text = cleanText(patch?.text)
    if (text === '') throw new WallError(400, 'empty-text', '便利贴内容不能为空')
    const color = cleanColor(patch?.color)
    if (patch.text.length > MAX_TEXT_CHARS) throw new WallError(400, 'text-too-long', '便利贴超过 2000 字')
    let updated = null
    await this.commit(draft => {
      const index = draft.findIndex(note => note.id === key)
      if (index < 0) throw new WallError(404, 'note-not-found', '这条便利贴已经不在了（可能刚被删掉）')
      const current = draft[index]
      if (patch.expectedUpdatedAt !== undefined && patch.expectedUpdatedAt !== current.updatedAt) {
        throw new WallError(409, 'edit-conflict', '这条灵感已有新版本，请先复制草稿，再取消编辑并刷新。')
      }
      updated = { ...current, text, color: color !== '' ? color : current.color, updatedAt: this.nextStamp() }
      // 用户自己改过之后就不再是「示例」了。
      if (current.example === true && text !== current.text) updated.example = false
      draft[index] = updated
      return draft
    })
    return { ...updated }
  }

  /** 批量删除：一次落盘，返回实际删掉的条数。 */
  async removeMany(ids) {
    const wanted = new Set(
      (Array.isArray(ids) ? ids : []).map(id => clip(id, MAX_ID_CHARS)).filter(id => id !== ''),
    )
    if (wanted.size === 0) throw new WallError(400, 'missing-id', '没有选中要删除的便利贴')
    let removed = 0
    await this.commit(draft => {
      const next = draft.filter(note => !wanted.has(note.id))
      removed = draft.length - next.length
      if (removed === 0) throw new WallError(404, 'note-not-found', '这些便利贴已经不在了（可能刚被删掉）')
      return next
    })
    return removed
  }

  /** 置顶 / 取消置顶：只改 pinned，不动 updatedAt（置顶不等于「刚编辑过」）。 */
  async setPinned(id, pinned) {
    const key = clip(id, MAX_ID_CHARS)
    if (key === '') throw new WallError(400, 'missing-id', '缺少便利贴 id')
    let updated = null
    await this.commit(draft => {
      const index = draft.findIndex(note => note.id === key)
      if (index < 0) throw new WallError(404, 'note-not-found', '这条便利贴已经不在了（可能刚被删掉）')
      updated = { ...draft[index], pinned: pinned === true }
      draft[index] = updated
      return draft
    })
    return { ...updated }
  }

  async remove(id) {
    const key = clip(id, MAX_ID_CHARS)
    if (key === '') throw new WallError(400, 'missing-id', '缺少便利贴 id')
    let removed = null
    await this.commit(draft => {
      const index = draft.findIndex(note => note.id === key)
      if (index < 0) throw new WallError(404, 'note-not-found', '这条便利贴已经不在了（可能刚被删掉）')
      removed = draft[index]
      draft.splice(index, 1)
      return draft
    })
    return { ...removed }
  }

}

/* ────────────────────────────── 会话上下文 ────────────────────────────── */

/** 会话标题：标题服务可能在插件之后挂载，取不到就当没有，绝不抛。 */
function titleOf(ctx, session) {
  try {
    const titles = safeService(ctx, 'sessionTitle')
    if (titles === undefined || typeof titles.get !== 'function') return ''
    const snapshot = titles.get(session)
    const title = snapshot !== null && typeof snapshot === 'object' ? snapshot.title : undefined
    return clip(title, MAX_TITLE_CHARS)
  } catch {
    return ''
  }
}

/** 工作目录：先问 workingDirectory 服务，再退回 SessionHeader.cwd。 */
function cwdOf(ctx, session) {
  try {
    const workingDirectory = safeService(ctx, 'workingDirectory')
    if (workingDirectory !== undefined && typeof workingDirectory.get === 'function') {
      const value = workingDirectory.get(session)
      if (typeof value === 'string' && value !== '') return clip(value, MAX_CWD_CHARS)
    }
  } catch {
    /* 退到 header */
  }
  const header = session !== null && typeof session === 'object' ? session.header : undefined
  const cwd = header !== null && typeof header === 'object' ? header.cwd : undefined
  return clip(cwd, MAX_CWD_CHARS)
}

export function apply(ctx) {
  const store = new NoteStore(resolveDataDirectory())
  /** id → { id, title, cwd, seenAt }：会话关掉之后便利贴还能显示它来自哪儿。 */
  const sessionIndex = new Map()

  const remember = session => {
    if (session === null || typeof session !== 'object') return
    const id = clip(session.id, MAX_ID_CHARS)
    if (id === '') return
    sessionIndex.set(id, { id, title: titleOf(ctx, session), cwd: cwdOf(ctx, session), seenAt: Date.now() })
    // Map 保持插入顺序：超限就丢最早认得的那个会话。
    while (sessionIndex.size > SESSION_INDEX_LIMIT) {
      const oldest = sessionIndex.keys().next()
      if (oldest.done === true) break
      sessionIndex.delete(oldest.value)
    }
  }

  // 「会话启动即自动加载」的具体落点：新建会话、以及任何 agent（含恢复、fork）进入时都会命中。
  ctx.on('session/created', session => {
    remember(session)
  })
  ctx.on('agent/created', payload => {
    const agent = payload !== null && typeof payload === 'object' ? payload.agent : undefined
    const session = agent !== null && typeof agent === 'object' ? agent.session : undefined
    remember(session)
  })

  /** 解析某个会话的上下文；活会话优先，其次用启动时记下的快照，最后给个只有 id 的壳。 */
  const contextFor = id => {
    const key = clip(id, MAX_ID_CHARS)
    if (key === '') return null
    const sessions = safeService(ctx, 'sessions')
    let live
    if (sessions !== undefined && typeof sessions.get === 'function') {
      try {
        live = sessions.get(key)
      } catch {
        live = undefined
      }
    }
    if (live !== undefined && live !== null) {
      const facts = { id: key, title: titleOf(ctx, live), cwd: cwdOf(ctx, live), live: true }
      sessionIndex.set(key, { ...facts, seenAt: Date.now() })
      return facts
    }
    const remembered = sessionIndex.get(key)
    if (remembered !== undefined) return { id: key, title: remembered.title, cwd: remembered.cwd, live: false }
    return { id: key, title: '', cwd: '', live: false }
  }

  /* ── HTTP 读写 ── */

  /** Web 半区是否已经进了 boot 图——排查「装了但界面上看不到」时，这一项能一句话说清。 */
  const clientState = () => {
    try {
      const clientModules = safeService(ctx, 'clientModules')
      if (clientModules === undefined || typeof clientModules.graph !== 'function') return { composed: false, reason: 'no clientModules' }
      const graph = clientModules.graph()
      const entries = graph !== null && typeof graph === 'object' && Array.isArray(graph.entries) ? graph.entries : []
      return { composed: entries.some(entry => entry !== null && typeof entry === 'object' && entry.id === 'dsh-inspiration-wall') }
    } catch (error) {
      return { composed: false, reason: errorMessage(error) }
    }
  }

  /** 本次实际注册到的路径（热重载时可能是 -2/-3）；请求时告诉 Client。 */
  let activeBase = ROUTE_BASE

  const stateHandler = async (request, response) => {
    if (String(request.method ?? 'GET').toUpperCase() !== 'GET') {
      response.writeHead(405, { allow: 'GET' })
      response.end()
      return
    }
    try {
      const url = new URL(String(request.url ?? '/'), 'http://127.0.0.1')
      const sessionId = url.searchParams.get('session') ?? ''
      store.load()
      sendJson(response, 200, {
        ok: true,
        revision: store.revision,
        notes: store.list(),
        context: contextFor(sessionId),
        store: {
          file: store.file,
          directory: store.directory,
          noteCount: store.count,
          byteSize: store.byteSize(),
          damaged: store.fatal !== '',
        },
        client: clientState(),
        build: 3,
        base: activeBase,
      })
    } catch (error) {
      sendFailure(response, error)
    }
  }

  const notesHandler = async (request, response) => {
    if (String(request.method ?? 'GET').toUpperCase() !== 'POST') {
      response.writeHead(405, { allow: 'POST' })
      response.end()
      return
    }
    if (!sameOrigin(request)) {
      sendJson(response, 403, { ok: false, code: 'cross-origin', error: '只接受本机同源请求' })
      return
    }
    try {
      const body = await readJsonBody(request)
      const action = typeof body.action === 'string' ? body.action : ''

      if (action === 'create') {
        const context = body.sessionId !== undefined ? contextFor(body.sessionId) : null
        const note = await store.create({
          text: body.text,
          color: body.color,
          sessionId: typeof body.sessionId === 'string' ? body.sessionId : '',
          sessionTitle: context?.title ?? '',
          cwd: context?.cwd ?? '',
        })
        sendJson(response, 200, { ok: true, note, revision: store.revision, notes: store.list() })
        return
      }

      if (action === 'update') {
        const note = await store.update(body.id, { text: body.text, color: body.color, expectedUpdatedAt: body.expectedUpdatedAt })
        sendJson(response, 200, { ok: true, note, revision: store.revision, notes: store.list() })
        return
      }

      if (action === 'delete') {
        const note = await store.remove(body.id)
        sendJson(response, 200, { ok: true, note, revision: store.revision, notes: store.list() })
        return
      }

      if (action === 'delete-many') {
        const removed = await store.removeMany(body.ids)
        sendJson(response, 200, { ok: true, removed, revision: store.revision, notes: store.list() })
        return
      }

      if (action === 'pin') {
        const note = await store.setPinned(body.id, body.pinned === true)
        sendJson(response, 200, { ok: true, note, revision: store.revision, notes: store.list() })
        return
      }

      throw new WallError(400, 'unknown-action', `不认识的 action：${action === '' ? '(空)' : action}`)
    } catch (error) {
      sendFailure(response, error)
    }
  }

  /** 依次尝试主路径与退路；全部被占才抛错。 */
  const registerRoutes = () => {
    let lastError
    for (const base of ROUTE_CANDIDATES) {
      const disposers = []
      try {
        disposers.push(ctx.webServer.register({ kind: 'exact', path: `${base}/state`, handler: stateHandler }))
        disposers.push(ctx.webServer.register({ kind: 'exact', path: `${base}/notes`, handler: notesHandler }))
        return { base, dispose: () => disposeAll(disposers) }
      } catch (error) {
        lastError = error
        disposeAll(disposers)
      }
    }
    throw lastError ?? new Error('inspiration-wall: 没有可用的路由路径')
  }

  const routes = registerRoutes()
  activeBase = routes.base
  // 交给 fiber 持有：插件被禁用/热替换时路由会被真正释放，不会下次注册时撞车。
  ctx.effect(() => routes.dispose, 'inspiration-wall: routes')

  return routes.dispose
}

/* ────────────────────────────── HTTP 小工具 ────────────────────────────── */

/** 释放一组 disposer；单个失败不影响其余（可能已被别处释放）。 */
function disposeAll(disposers) {
  for (const dispose of disposers) {
    try {
      if (typeof dispose === 'function') dispose()
    } catch {
      /* 已在别处释放 */
    }
  }
}

function sendJson(response, statusCode, value) {
  if (response.headersSent) {
    response.end()
    return
  }
  const body = JSON.stringify(value)
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  response.end(body)
}

function sendFailure(response, error) {
  const status = error instanceof WallError ? error.status : 500
  const code = error instanceof WallError ? error.code : 'internal-error'
  sendJson(response, status, { ok: false, code, error: errorMessage(error) })
}

/** 只接受本机同源 POST（浏览器里别的站点不该能替你删便利贴）。 */
function sameOrigin(request) {
  const origin = request.headers.origin
  if (origin === undefined || origin === '') return true
  try {
    return new URL(origin).host === request.headers.host
  } catch {
    return false
  }
}

function readJsonBody(request, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let bytes = 0
    let settled = false
    request.on('data', chunk => {
      if (settled) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      bytes += buffer.length
      if (bytes > limit) {
        settled = true
        reject(new WallError(413, 'body-too-large', '请求内容过大'))
        return
      }
      chunks.push(buffer)
    })
    request.on('end', () => {
      if (settled) return
      settled = true
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (text === '') {
        resolve({})
        return
      }
      try {
        const parsed = JSON.parse(text)
        resolve(parsed !== null && typeof parsed === 'object' ? parsed : {})
      } catch {
        reject(new WallError(400, 'invalid-json', '请求体不是合法 JSON'))
      }
    })
    request.on('error', error => {
      if (settled) return
      settled = true
      reject(error instanceof Error ? error : new WallError(400, 'invalid-input', '读取请求失败'))
    })
  })
}

/** 本地自测出口：不经 HTTP 直接跑仓库逻辑（scripts/smoke.mjs 用它）。 */
export const __internals = { NoteStore, resolveDataDirectory, normalizeNote, cleanText }
