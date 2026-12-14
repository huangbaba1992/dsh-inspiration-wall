/**
 * dsh-inspiration-wall —— Client 半区。
 *
 * 整个插件就是会话里的一个页签「灵感墙」（`conversation.view`），像视频工作台那样：
 * 点页签直接铺开整面小票墙：新建、改字、换色、置顶、单删与批量删都在这一页里。
 * 不占左侧栏、不占标题栏、不加输入框按钮，也没有浮层。
 *
 * 视觉：小票是真纸色（PALETTE 里的字面色值属于「美术」，允许不用主题 token），
 * 每张按 id 稳定派生条码与编码；容器、按钮、文字仍走 --dsw-alias-* 令牌以贴合宿主主题。
 */
window.__ModuleLoader__.load({
  id: 'dsh-inspiration-wall',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-inspiration-wall'
    const BASE = '/api/dsh-inspiration-wall'
    const TEXTAREA_MAX_CHARS = 2000

    /* ────────────────────────── 文案 ────────────────────────── */

    const DICT = {
      zh: {
        pageTitle: '灵感墙',
        all: '全部',
        labelColor: '小票色章',
        filterColor: '按颜色筛选',
        allColors: '所有颜色',
        copy: '复制正文',
        copied: '已复制',
        copyFailed: '无法访问剪贴板，请选中正文手动复制。',
        expand: '展开全文',
        collapse: '收起',
        firstNote: '写第一条灵感',
        loading: '正在读取灵感…',
        bulkNone: '取消全选',
        notesCount: '{n} 条便利贴',
        search: '搜索正文、会话或目录',
        pinnedOnly: '置顶',
        sessionOnly: '本会话',
        reset: '清除筛选',
        noMatches: '没有符合条件的灵感。',
        damaged: '数据文件异常，已暂停写入。请检查 notes.json 后重试。',
        results: '显示 {n} / {total} 条',
        placeholder: '记一条灵感…（⌘/Ctrl + Enter 保存）',
        placeholderWall: '写下此刻的灵感…',
        save: '贴上墙',
        saving: '保存中…',
        saved: '已贴上墙',
        cancel: '取消',
        edit: '编辑',
        saveEdit: '保存',
        delete: '删除',
        pin: '置顶',
        unpin: '取消置顶',
        pinned: '置顶',
        bulk: '批量',
        bulkDone: '完成',
        bulkAll: '全选',
        bulkSelected: '已选 {n} 条',
        bulkDelete: '删除',
        bulkConfirm: '确认删除 {n} 条',
        bulkDeleted: '已删除 {n} 条',
        confirming: '删除后无法恢复。',
        confirmDelete: '确认删除',
        deleting: '删除中…',
        empty: '从第一条灵感开始',
        emptyHint: '选一个颜色，写一句想法。小票会自动记住来自哪个会话。',
        linked: '关联会话：{name}',
        thisSession: '本会话',
        example: '示例',
        loadFailed: '读取便利贴失败：{reason}',
        saveFailed: '保存失败：{reason}',
        deleteFailed: '删除失败：{reason}',
        updateFailed: '更新失败：{reason}',
        retry: '重试',
        refresh: '刷新',
        justNow: '刚刚',
        minutesAgo: '{n} 分钟前',
        yesterday: '昨天 {t}',
        color_yellow: '柠檬黄',
        color_peach: '蜜桃橙',
        color_pink: '樱花粉',
        color_mint: '薄荷绿',
        color_sky: '天空蓝',
        color_lilac: '丁香紫',
        color_cream: '米白',
      },
      en: {
        pageTitle: 'Idea wall',
        all: 'All',
        labelColor: 'Note color',
        filterColor: 'Filter by color',
        allColors: 'All colors',
        copy: 'Copy text',
        copied: 'Copied',
        copyFailed: 'Clipboard unavailable. Select the note text and copy it manually.',
        expand: 'Read more',
        collapse: 'Show less',
        firstNote: 'Write a note',
        loading: 'Loading notes…',
        bulkNone: 'Deselect all',
        notesCount: '{n} notes',
        search: 'Search notes, sessions or folders',
        pinnedOnly: 'Pinned only',
        sessionOnly: 'This session',
        reset: 'Clear filters',
        noMatches: 'No matching notes.',
        damaged: 'Writes paused. Check notes.json and retry.',
        results: 'Showing {n} of {total}',
        placeholder: 'Jot an idea… (⌘/Ctrl + Enter to save)',
        placeholderWall: 'Write one thought and stick it on the wall…',
        save: 'Stick it',
        saving: 'Saving…',
        saved: 'On the wall',
        cancel: 'Cancel',
        edit: 'Edit',
        saveEdit: 'Save',
        delete: 'Delete',
        pin: 'Pin',
        unpin: 'Unpin',
        pinned: 'Pinned',
        bulk: 'Select',
        bulkDone: 'Done',
        bulkAll: 'All',
        bulkSelected: '{n} selected',
        bulkDelete: 'Delete',
        bulkConfirm: 'Delete {n}',
        bulkDeleted: 'Deleted {n}',
        confirming: 'This cannot be undone.',
        confirmDelete: 'Delete',
        deleting: 'Deleting…',
        empty: 'Start with your first idea',
        emptyHint: 'Pick a color and jot down an idea. Notes remember their source session.',
        linked: 'Session: {name}',
        thisSession: 'this session',
        example: 'example',
        loadFailed: 'Could not load notes: {reason}',
        saveFailed: 'Save failed: {reason}',
        deleteFailed: 'Delete failed: {reason}',
        updateFailed: 'Update failed: {reason}',
        retry: 'Retry',
        refresh: 'Refresh',
        justNow: 'just now',
        minutesAgo: '{n} min ago',
        yesterday: 'yesterday {t}',
        color_yellow: 'Lemon',
        color_peach: 'Peach',
        color_pink: 'Blossom',
        color_mint: 'Mint',
        color_sky: 'Sky',
        color_lilac: 'Lilac',
        color_cream: 'Cream',
      },
    }

    /* ────────────────────────── 纸色 ────────────────────────── */

    // 色章的 id 与 Host 一致。
    const PALETTE = [
      { id: 'yellow', edge: '#f3cf63' },
      { id: 'peach', edge: '#f2b788' },
      { id: 'pink', edge: '#f4a2b9' },
      { id: 'mint', edge: '#8ed6af' },
      { id: 'sky', edge: '#92c7f3' },
      { id: 'lilac', edge: '#b8a2f4' },
      { id: 'cream', edge: '#e4d5ba' },
    ]

    const PALETTE_BY_ID = new Map(PALETTE.map(tone => [tone.id, tone]))
    const DEFAULT_COLOR = 'yellow'

    function toneOf(colorId) {
      return PALETTE_BY_ID.get(colorId) || PALETTE[0]
    }

    /** 便利贴纸色：Host 存了就用；老数据没有 color 时按 id 稳定派生，保证一墙都是彩色的。 */
    function colorOfNote(note) {
      const explicit = note && typeof note.color === 'string' ? note.color : ''
      if (PALETTE_BY_ID.has(explicit)) return explicit
      const id = note && typeof note.id === 'string' ? note.id : ''
      let sum = 0
      for (let index = 0; index < id.length; index += 1) sum += id.charCodeAt(index)
      return PALETTE[sum % PALETTE.length].id
    }

    /**
     * 稳定 hash（FNV-1a）：同一张便签每次刷新都得到同样的「手工痕迹」，不同便签之间又各不相同。
     * 别用 `sum*31+c` 那种线性累加——相邻 id 会算出相邻的角度，一墙便签会像扇子一样排开。
     */
    function hashOf(seed) {
      let hash = 2166136261
      const text = typeof seed === 'string' ? seed : ''
      for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
      }
      return hash >>> 0
    }

    /**
     * 小票的撕边：上下两条边各切出一排三角齿，用 clip-path 画。
     * 传的是「齿数 + 齿深」，齿深用 px、横坐标用 %，混合单位在 polygon 里是合法的。
     */
    function receiptClip(teeth = 26, depth = 5) {
      const points = []
      for (let index = 0; index <= teeth; index += 1) {
        const x = ((index / teeth) * 100).toFixed(2)
        points.push(`${x}% ${index % 2 === 0 ? 0 : depth}px`)
      }
      points.push(`100% calc(100% - ${depth}px)`)
      for (let index = teeth; index >= 0; index -= 1) {
        const x = ((index / teeth) * 100).toFixed(2)
        points.push(`${x}% calc(100% - ${index % 2 === 0 ? 0 : depth}px)`)
      }
      return `polygon(${points.join(', ')})`
    }

    /** 条码条：按 id 稳定生成一组宽窄不一的竖条（1~3px 条、1~3px 空）。 */
    function barcodePath(seed, count) {
      let state = hashOf(seed) || 1
      let width = 0
      let path = ''
      for (let index = 0; index < count; index += 1) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        const bar = 1 + state % 3
        path += 'M' + width + ' 0h' + bar + 'v13h-' + bar + 'z'
        width += bar + 1 + (state >>> 7) % 3
      }
      return { width, path }
    }

    /** 小票抬头的时间戳：用这张便签自己的时间，年月日时分，像真打印出来的。 */
    function stampOf(value) {
      const time = Number(value)
      const date = new Date(Number.isFinite(time) && time > 0 ? time : Date.now())
      const two = number => (number < 10 ? '0' + number : String(number))
      return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`
    }

    function codeOf(seed) {
      const h = hashOf(seed)
      const part = n => String(n % 10000).padStart(4, '0')
      return `${part(h)} ${part(h >>> 4)} ${part(h >>> 9)}`
    }

    /* ────────────────────────── 小工具 ────────────────────────── */

    function fallbackT(key) {
      const text = DICT.zh[key]
      return typeof text === 'string' ? text : key
    }

    function makeT(ctx) {
      const locale = ctx && ctx.locale
      if (locale && typeof locale.bind === 'function') {
        try {
          const bound = locale.bind(NS)
          if (typeof bound === 'function') return bound
        } catch {
          /* 走内置字典 */
        }
      }
      return fallbackT
    }

    function fill(template, params) {
      if (typeof template !== 'string') return ''
      return template.replace(/\{(\w+)\}/g, (match, key) =>
        params && params[key] !== undefined && params[key] !== null ? String(params[key]) : match,
      )
    }

    function pad2(value) {
      return value < 10 ? '0' + value : String(value)
    }

    function shortId(value) {
      const text = typeof value === 'string' ? value : ''
      return text.length > 12 ? text.slice(0, 8) : text
    }

    /** 会话显示名：优先标题，没有就用 id 前 8 位；拿不到上下文时返回空串。 */
    function sessionLabelOf(context) {
      if (context === null || typeof context !== 'object') return ''
      if (typeof context.title === 'string' && context.title !== '') return context.title
      return shortId(context.id)
    }

    /** 便利贴右下角那枚会话标签：本会话 > 会话标题 > id 前 8 位。 */
    function noteChipLabel(note, currentSession, t) {
      if (note.sessionId !== '' && note.sessionId === currentSession) return t('thisSession')
      if (typeof note.sessionTitle === 'string' && note.sessionTitle !== '') return note.sessionTitle
      return shortId(note.sessionId)
    }

    /** 读取失败的横幅（带重试）。 */
    function ErrorBanner(props) {
      const t = props.t
      return h(
        'div',
        { className: 'iw-status', role: 'alert' },
        h(Glyph, { name: 'alert', size: 12 }),
        h('span', null, fill(t('loadFailed'), { reason: props.message })),
        h('button', { type: 'button', className: 'iw-outline', onClick: props.onRetry }, t('retry')),
      )
    }

    /** 一次性操作反馈。 */
    function NoticeBar(props) {
      const notice = props.notice
      if (notice === null) return null
      const ok = notice.kind === 'ok'
      return h(
        'div',
        { className: 'iw-status', role: ok ? 'status' : 'alert', 'aria-live': 'polite' },
        h(Glyph, { name: ok ? 'check' : 'alert', size: 12 }),
        h('span', { className: 'iw-feedback' }, notice.text),
      )
    }

    function messageOf(error) {
      if (error && typeof error.message === 'string' && error.message.trim() !== '') return error.message.trim()
      return 'unknown'
    }

    const ROUTE_BASES = [BASE, BASE + '-2', BASE + '-3']
    let liveBase = ''

    /**
     * 探测哪个路径是「当前这一代」Host 注册的：
     * 热重载时旧实例可能还占着主路径，新实例会退到 -2/-3 并带上 build 标记。
     */
    async function ensureBase() {
      if (liveBase !== '') return liveBase
      let fallback = ''
      for (const base of ROUTE_BASES) {
        try {
          const response = await fetch(base + '/state', { credentials: 'same-origin', headers: { accept: 'application/json' } })
          if (!response.ok) continue
          const payload = await response.json()
          if (payload === null || typeof payload !== 'object' || payload.ok !== true) continue
          if (Number(payload.build) >= 3) {
            liveBase = base
            return liveBase
          }
          if (fallback === '') fallback = base
        } catch {
          /* 这个路径没有 Host 在听 */
        }
      }
      liveBase = fallback !== '' ? fallback : BASE
      return liveBase
    }

    async function api(path, options) {
      const opts = options && typeof options === 'object' ? options : {}
      const init = {
        method: typeof opts.method === 'string' ? opts.method : 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      }
      if (opts.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(opts.body)
      }
      const base = await ensureBase()
      let response
      try {
        response = await fetch(base + path, init)
      } catch {
        throw new Error('network')
      }
      let payload = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok || payload === null || payload.ok === false) {
        const message = payload && typeof payload.error === 'string' ? payload.error : ''
        if (response.status === 404 && !payload?.code) liveBase = ''
        throw new Error(message !== '' ? message : `HTTP ${response.status}`)
      }
      return payload
    }

    /** 「5 分钟前 / 14:03 / 昨天 14:03 / 2026-11-05 14:03」。 */
    function timeLabel(note, t) {
      const time = Number(note.updatedAt) || Number(note.createdAt) || 0
      if (time <= 0) return ''
      const date = new Date(time)
      const now = Date.now()
      const delta = Math.max(0, now - time)
      if (delta < 60_000) return t('justNow')
      if (delta < 3_600_000) return fill(t('minutesAgo'), { n: Math.floor(delta / 60_000) })
      const clock = pad2(date.getHours()) + ':' + pad2(date.getMinutes())
      if (new Date(now).toDateString() === date.toDateString()) return clock
      if (new Date(now - 86_400_000).toDateString() === date.toDateString()) return fill(t('yesterday'), { t: clock })
      return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) + ' ' + clock
    }

    /* ────────────────────────── 共享状态 ────────────────────────── */

    function createWallStore() {
      let state = { sessionId: '', notes: [], context: null, loaded: false, loading: false, error: '', store: null }
      const listeners = new Set()
      return {
        get: () => state,
        set(patch) {
          state = Object.assign({}, state, patch)
          for (const listener of [...listeners]) {
            try {
              listener()
            } catch {
              /* 一个订阅者崩了不该拖垮别人 */
            }
          }
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
      }
    }

    const wall = createWallStore()
    let loadSequence = 0

    function useWall() {
      const [value, setValue] = useState(wall.get)
      useEffect(() => wall.subscribe(() => setValue(wall.get())), [])
      return value
    }

    let latestRevision = 0
    function applyNotes(payload) {
      if (!Array.isArray(payload.notes) || payload.revision < latestRevision) return
      latestRevision = payload.revision ?? latestRevision
      wall.set({ notes: payload.notes, loaded: true, error: '' })
    }

    async function refreshWall(sessionId) {
      const revisionAtRequest = latestRevision
      const sequence = (loadSequence += 1)
      wall.set({ loading: true })
      try {
        const query = sessionId ? '?session=' + encodeURIComponent(sessionId) : ''
        const payload = await api('/state' + query)
        if (sequence !== loadSequence) return
        if (latestRevision !== revisionAtRequest && payload.revision < latestRevision) {
          wall.set({ loading: false, context: payload.context ?? null })
          return
        }
        latestRevision = payload.revision ?? latestRevision
        wall.set({
          notes: Array.isArray(payload.notes) ? payload.notes : [],
          context: payload.context !== undefined ? payload.context : null,
          store: payload.store !== undefined ? payload.store : null,
          loaded: true,
          loading: false,
          error: '',
        })
      } catch (error) {
        if (sequence !== loadSequence) return
        wall.set({ loading: false, loaded: true, error: messageOf(error) })
      }
    }

    /** 各自表面的临时提示（保存成功/失败），不放进共享状态。 */
    function useNotifier() {
      const [notice, setNotice] = useState(null)
      const timer = useRef(0)
      useEffect(
        () => () => {
          if (timer.current !== 0) window.clearTimeout(timer.current)
        },
        [],
      )
      const flash = useCallback((kind, text) => {
        setNotice({ kind, text })
        if (timer.current !== 0) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => {
          timer.current = 0
          setNotice(null)
        }, 4000)
      }, [])
      return [notice, flash]
    }

    /* ────────────────────────── 图标 ────────────────────────── */

    const SVG_BOX = {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.9,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      focusable: 'false',
      style: { display: 'block' },
    }

    function NoteGlyph(props) {
      const size = props && typeof props.size === 'number' && props.size > 0 ? props.size : 16
      return h(
        'svg',
        Object.assign({}, SVG_BOX, { width: size, height: size }),
        h('path', { key: 'paper', d: 'M5 4.8A1.8 1.8 0 0 1 6.8 3h6.4l5 5v11.2A1.8 1.8 0 0 1 16.4 21H6.8A1.8 1.8 0 0 1 5 19.2z' }),
        h('path', { key: 'fold', d: 'M13.2 3v5h5' }),
        h('path', { key: 'spark', d: 'M9.4 12.4l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z' }),
      )
    }

    /*! Lucide 0.577.0
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2026 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2026.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The MIT License (MIT) (for portions derived from Feather)

Copyright (c) 2013-2026 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

    */
    const ICONS = {
      trash: [ ["path", { d: "M10 11v6", key: "nco0om" }], ["path", { d: "M14 11v6", key: "outv1u" }], ["path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", key: "miytrc" }], ["path", { d: "M3 6h18", key: "d0wm0j" }], ["path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", key: "e791ji" }] ],
      pencil: [ [ "path", { d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", key: "1a8usu" } ], ["path", { d: "m15 5 4 4", key: "1mk7zo" }] ],
      refresh: [ ["path", { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8", key: "v9h5vc" }], ["path", { d: "M21 3v5h-5", key: "1q7to0" }], ["path", { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16", key: "3uifl3" }], ["path", { d: "M8 16H3v5", key: "1cv678" }] ],
      check: [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]],
      alert: [ [ "path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", key: "wmoenq" } ], ["path", { d: "M12 9v4", key: "juzpu7" }], ["path", { d: "M12 17h.01", key: "p32p05" }] ],
      pin: [ ["path", { d: "M12 17v5", key: "bb1du9" }], [ "path", { d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z", key: "1nkz8b" } ] ],
      select: [ ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", key: "afitv7" }], ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }] ],
      message: [ [ "path", { d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z", key: "18887p" } ] ],
      palette: [ [ "path", { d: "M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z", key: "e79jfc" } ], ["circle", { cx: "13.5", cy: "6.5", r: ".5", fill: "currentColor", key: "1okk4w" }], ["circle", { cx: "17.5", cy: "10.5", r: ".5", fill: "currentColor", key: "f64h9f" }], ["circle", { cx: "6.5", cy: "12.5", r: ".5", fill: "currentColor", key: "qy21gx" }], ["circle", { cx: "8.5", cy: "7.5", r: ".5", fill: "currentColor", key: "fotxhn" }] ],
      search: [ ["path", { d: "m21 21-4.34-4.34", key: "14j7rj" }], ["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }] ],
      plus: [ ["path", { d: "M5 12h14", key: "1ays0h" }], ["path", { d: "M12 5v14", key: "s699le" }] ],
      copy: [ ["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2", key: "17jyea" }], ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2", key: "zix9uf" }] ],
    }

    function Glyph({ name, size = 14 }) {
      return h('svg', { ...SVG_BOX, width: size, height: size },
        ICONS[name].map(([tag, attrs]) => h(tag, attrs)))
    }

    // 样式只作用于会话页签。按面板宽度排版，侧栏开合时也会重新分栏。
    const WALL_CSS = `
    .dsh-iw-scroll {
      --iw-bg:color-mix(in srgb,var(--dsw-alias-bg-base,#fff) 83%,#98917d);
      --iw-paper:#fffdf6; --iw-ink:#272522; --iw-muted:#6a665e; --iw-accent:#985016;
      --iw-soft:#efebe3; --iw-rule:rgba(80,67,49,.18); --iw-tint:15%;
      --iw-danger:#ac3026; --iw-ring:var(--dsw-alias-state-business-primary,#4176e6);
      --iw-mono:var(--ds-font-family-code,"SFMono-Regular",Menlo,monospace);
      --iw-panel:var(--dsw-alias-bg-layer-1,#fff);
      container:iw / inline-size; isolation:isolate; position:relative; min-height:0; width:100%; height:100%; box-sizing:border-box;
      overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; scroll-padding-top:76px;
      color:var(--iw-ink); background:var(--iw-bg); font:14px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif);
    }
    body[data-ds-dark-theme] .dsh-iw-scroll {
      --iw-bg:var(--dsw-alias-bg-base,#19191a); --iw-paper:#252526; --iw-ink:#f3f0eb; --iw-muted:#c1bfb9;
      --iw-accent:#ffc279; --iw-soft:#373635; --iw-rule:rgba(244,238,218,.19); --iw-tint:9%; --iw-danger:#ff9b91;
    }
    .dsh-iw-scroll * {box-sizing:border-box}
    .dsh-iw-scroll :is(button,input,textarea,select){font:inherit; color:inherit; border:0; margin:0; background:transparent}
    .dsh-iw-scroll :is(button,select){cursor:pointer; font-size:13px}
    .dsh-iw-scroll button {
      display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:30px;min-height:32px;
      padding:0 9px;border-radius:7px;font-weight:500;white-space:nowrap;transition:background-color .14s,color .14s;
    }
    .dsh-iw-scroll :is(button,select):disabled{opacity:.48;cursor:default}
    .dsh-iw-scroll button:enabled:hover{background-color:color-mix(in srgb,currentColor 8%,transparent)}
    .dsh-iw-scroll :is(button,input,select,textarea):focus-visible{outline:2px solid var(--iw-ring);outline-offset:2px}
    .dsh-iw-scroll :is(input,textarea)::placeholder{color:var(--iw-muted);opacity:.9}
    .dsh-iw-scroll svg{flex:none}
    .dsh-iw-scroll .iw-inner{max-width:1256px;margin:auto;padding:26px clamp(16px,3.3cqw,44px) 40px}
    .dsh-iw-scroll :is(.iw-head,.iw-tools,.iw-title,.iw-compose-foot,.iw-actions,.iw-info,.iw-search,.iw-filters,.iw-controls,.iw-mark,.iw-row,.iw-colors,.iw-footer){display:flex;align-items:center;gap:8px;min-width:0}
    .dsh-iw-scroll .iw-head{justify-content:space-between;margin-bottom:18px;gap:14px}
    .dsh-iw-scroll .iw-title{gap:11px}
    .dsh-iw-scroll .iw-title h1{font-size:22px;font-weight:650;letter-spacing:-.4px;line-height:1.35;margin:0;white-space:nowrap}
    .dsh-iw-scroll .iw-logo{display:grid;place-items:center;width:35px;height:35px;border-radius:10px;background:var(--iw-ink);color:var(--iw-paper);flex:none}
    .dsh-iw-scroll .iw-head .iw-meta{font-size:13px;padding-left:12px;border-left:1px solid var(--iw-rule)}
    .dsh-iw-scroll .iw-meta{font-size:12px;color:var(--iw-muted);font-variant-numeric:tabular-nums}
    .dsh-iw-scroll .iw-tools{flex:none;gap:6px;flex-wrap:wrap}
    .dsh-iw-scroll .iw-outline{border:1px solid var(--iw-rule);background:var(--iw-panel);padding:0 11px}
    .dsh-iw-scroll .iw-square{width:32px;padding:0}
    .dsh-iw-scroll .iw-compose{
      border-radius:13px;background:var(--iw-panel);border:1px solid var(--iw-rule);
      padding:15px 17px 12px;transition:border-color .15s;min-width:0;
    }
    .dsh-iw-scroll .iw-compose:focus-within{border-color:color-mix(in srgb,var(--iw-ink) 46%,transparent)}
    .dsh-iw-scroll .iw-compose textarea,.dsh-iw-scroll .iw-search input{outline:none;padding:0;min-width:0;flex:1;width:100%}
    .dsh-iw-scroll .iw-compose textarea{display:block;font-size:15px;line-height:23px;min-height:46px;max-height:210px;resize:vertical}
    .dsh-iw-scroll .iw-compose-foot{margin-top:10px;flex-wrap:wrap;gap:8px 14px}
    .dsh-iw-scroll .iw-colors{gap:0;flex-wrap:wrap}
    .dsh-iw-scroll button.iw-swatch{min-width:26px;min-height:30px;width:26px;padding:0}
    .dsh-iw-scroll .iw-swatch span{
      display:grid;place-items:center;width:17px;height:17px;border-radius:50%;
      background:var(--iw-color);border:1px solid #0001;color:#302f2b;
    }
    .dsh-iw-scroll .iw-swatch[aria-pressed=true] span{outline:1.5px solid var(--iw-ink);outline-offset:2px}
    .dsh-iw-scroll .iw-compose-foot .iw-meta{display:flex;align-items:center;gap:5px;min-width:0}
    .dsh-iw-scroll .iw-clip{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
    .dsh-iw-scroll .iw-source{max-width:29%;padding-left:14px;border-left:1px solid var(--iw-rule)}
    .dsh-iw-scroll .iw-submit{margin-left:auto;display:flex;align-items:center;gap:12px}
    .dsh-iw-scroll .iw-primary,.dsh-iw-scroll .iw-danger{border:0;padding:0 15px;background:var(--iw-ink);color:var(--iw-paper)}
    .dsh-iw-scroll .iw-primary:enabled:hover,.dsh-iw-scroll .iw-danger:enabled:hover{background:var(--iw-ink);opacity:.88}
    .dsh-iw-scroll button.iw-danger,.dsh-iw-scroll button.iw-danger:enabled:hover{background:#ae3128;color:white}
    .dsh-iw-scroll .iw-toolbar{position:sticky;z-index:4;top:0;background:var(--iw-bg);padding:16px 0 14px;min-height:66px}
    .dsh-iw-scroll .iw-controls,.dsh-iw-scroll .iw-filters{gap:6px;flex-wrap:wrap}
    .dsh-iw-scroll .iw-controls{justify-content:space-between;gap:10px}
    .dsh-iw-scroll .iw-filters button{color:var(--iw-muted);gap:6px;padding:0 11px}
    .dsh-iw-scroll .iw-filters [aria-pressed=true]{background:var(--iw-panel);color:var(--iw-ink);font-weight:600;box-shadow:inset 0 0 0 1px var(--iw-rule)}
    .dsh-iw-scroll .iw-filters small{font-size:11px;font-weight:500;opacity:.82;font-variant-numeric:tabular-nums}
    .dsh-iw-scroll .iw-search,.dsh-iw-scroll .iw-color-filter{border:1px solid var(--iw-rule);background:var(--iw-panel);border-radius:8px;min-height:34px;padding:0 10px;color:var(--iw-muted)}
    .dsh-iw-scroll .iw-color-filter{padding:0 5px 0 10px;max-width:100%;gap:4px}
    .dsh-iw-scroll .iw-color-filter select{height:32px;max-width:100%;outline-offset:0}
    .dsh-iw-scroll .iw-color-filter option{background:var(--iw-panel);color:var(--iw-ink)}
    .dsh-iw-scroll .iw-search{flex:1 1 180px;max-width:320px;margin-left:auto}
    .dsh-iw-scroll .iw-search:focus-within,.dsh-iw-scroll .iw-compose:has(textarea:focus-visible){outline:2px solid var(--iw-ring);outline-offset:1px}
    .dsh-iw-scroll .iw-search input{font-size:13px;color:var(--iw-ink);height:32px}
    .dsh-iw-scroll .iw-summary{display:flex;align-items:center;gap:8px;margin-top:6px;color:var(--iw-muted);font-size:12px}
    .dsh-iw-scroll .iw-summary button{min-height:26px;color:var(--iw-accent);font-size:12px}
    .dsh-iw-scroll .iw-toolbar .iw-tools{flex-wrap:wrap;min-height:36px}
    .dsh-iw-scroll .iw-push{margin-left:auto}
    .dsh-iw-scroll .iw-ticket{
      position:relative;padding:15px 17px 13px;min-height:205px;display:flex;flex-direction:column;gap:12px;min-width:0;
      background-color:var(--iw-paper);background-image:linear-gradient(to bottom,color-mix(in srgb,var(--iw-color) var(--iw-tint),transparent),transparent 70%);
      font-size:14px;line-height:1.65;scroll-margin-top:60px;
    }
    .dsh-iw-scroll .iw-ticket[role=checkbox]{cursor:pointer}
    .dsh-iw-scroll .iw-ticket[role=checkbox]:hover{background-color:color-mix(in srgb,var(--iw-paper) 88%,var(--iw-color))}
    .dsh-iw-scroll .iw-ticket[aria-checked=true]{box-shadow:inset 0 0 0 2px var(--iw-ink);background-color:color-mix(in srgb,var(--iw-paper) 82%,var(--iw-color))}
    .dsh-iw-scroll .iw-ticket:focus-visible{outline:3px solid var(--iw-ring);outline-offset:-7px}
    .dsh-iw-scroll .iw-mark{gap:8px;color:var(--iw-muted);font:11px var(--iw-mono);font-variant-numeric:tabular-nums;min-height:28px}
    .dsh-iw-scroll .iw-stamp{width:20px;height:10px;flex:none;border-radius:2px;background:var(--iw-color);border:1px solid #0001}
    .dsh-iw-scroll .iw-mark time{white-space:nowrap;overflow:hidden}
    .dsh-iw-scroll .iw-mark button{font:500 12px/1.2 var(--dsw-font-family,system-ui);min-height:28px;padding:0 6px;margin-left:auto;margin-right:-5px}
    .dsh-iw-scroll .iw-mark [aria-pressed=true]{color:var(--iw-accent);background:color-mix(in srgb,#e8a12c 16%,transparent)}
    .dsh-iw-scroll .iw-mark [aria-pressed=true] svg{fill:currentColor}
    .dsh-iw-scroll .iw-check{width:20px;height:20px;margin-left:auto;border:1px solid var(--iw-muted);border-radius:6px;display:grid;place-items:center}
    .dsh-iw-scroll [aria-checked=true] .iw-check{background:var(--iw-ink);color:var(--iw-paper);border-color:var(--iw-ink)}
    .dsh-iw-scroll .iw-body{font-size:15px;line-height:1.65;overflow-wrap:anywhere;white-space:pre-wrap;letter-spacing:.1px;min-height:52px}
    .dsh-iw-scroll .iw-info{margin-top:auto;color:var(--iw-muted);font-size:12px;gap:5px}
    .dsh-iw-scroll .iw-info time{white-space:nowrap;margin-left:auto;font-variant-numeric:tabular-nums}
    .dsh-iw-scroll .iw-footer{border-top:1px dashed var(--iw-rule);padding-top:9px;justify-content:space-between;flex-wrap:wrap;gap:4px}
    .dsh-iw-scroll .iw-code{font:9px/1.4 var(--iw-mono);letter-spacing:1.1px;color:var(--iw-muted);width:95px;max-width:100%;opacity:.8}
    .dsh-iw-scroll .iw-actions{gap:2px;margin-right:-5px}
    .dsh-iw-scroll .iw-actions button{padding:0;min-height:31px;width:31px;color:var(--iw-muted)}
    .dsh-iw-scroll .iw-remove:hover{color:var(--iw-danger)}
    .dsh-iw-scroll .iw-expand{font-size:12px;color:var(--iw-accent);padding:0;min-height:26px}
    .dsh-iw-scroll .iw-row{flex-wrap:wrap}
    .dsh-iw-scroll .iw-edit{resize:vertical;min-height:110px;text-align:start;width:100%;padding:8px 10px;line-height:1.6;border-radius:7px;border:1px solid var(--iw-rule);background:var(--iw-panel)}
    .dsh-iw-scroll .iw-status{display:flex;align-items:center;gap:7px;margin-top:8px;color:var(--iw-accent);font-size:13px;overflow-wrap:anywhere}
    .dsh-iw-scroll [role=alert]{color:var(--iw-danger);font-size:13px;overflow-wrap:anywhere}
    .dsh-iw-scroll .iw-empty{padding:clamp(30px,8cqw,92px) 10px;text-align:center;color:var(--iw-muted);display:grid;justify-items:center;gap:6px;font-size:13px}
    .dsh-iw-scroll .iw-empty strong{font-size:16px;color:var(--iw-ink);margin-top:8px}
    .dsh-iw-scroll .iw-empty button{margin-top:10px}
    @container iw (max-width:760px){
      .dsh-iw-scroll .iw-search{order:-1;flex-basis:100%;max-width:none}
      .dsh-iw-scroll .iw-compose-foot :is(.iw-source,.iw-shortcut){display:none}
      .dsh-iw-scroll .iw-controls{gap:8px}
      .dsh-iw-scroll .iw-inner{padding-top:18px}
      .dsh-iw-scroll .iw-filters{flex:1}
      .dsh-iw-scroll .iw-toolbar{padding:12px 0}
    }
    @container iw (max-width:490px){
      .dsh-iw-scroll .iw-inner{padding:15px 13px 28px}
      .dsh-iw-scroll .iw-head{gap:6px;margin-bottom:12px}
      .dsh-iw-scroll .iw-title{gap:8px}
      .dsh-iw-scroll .iw-title h1{font-size:19px}
      .dsh-iw-scroll .iw-head .iw-meta,.dsh-iw-scroll .iw-filters small{display:none}
      .dsh-iw-scroll .iw-logo{width:30px;height:30px}
      .dsh-iw-scroll .iw-compose{padding:12px}
      .dsh-iw-scroll .iw-compose-foot{gap:5px}
      .dsh-iw-scroll .iw-submit{gap:5px}
      .dsh-iw-scroll .iw-submit .iw-count-short{display:none}
      .dsh-iw-scroll .iw-submit .iw-primary{padding:0 10px}
      .dsh-iw-scroll .iw-filters{gap:1px;flex:auto}
      .dsh-iw-scroll .iw-filters button{padding:0 6px;gap:3px;font-size:12px}
      .dsh-iw-scroll .iw-color-filter{padding:0 3px;gap:0}
      .dsh-iw-scroll .iw-color-filter select{font-size:12px}
      .dsh-iw-scroll .iw-color-filter svg{display:none}
      .dsh-iw-scroll .iw-toolbar .iw-tools{gap:4px}
      .dsh-iw-scroll .iw-toolbar .iw-tools button{padding-inline:7px}
    }
    @media (prefers-reduced-motion: reduce){.dsh-iw-scroll *{transition:none!important}}
    `

    const clipPath = receiptClip(36, 5)

    function Barcode({ seed }) {
      const bars = useMemo(() => barcodePath(seed, 40), [seed])
      return h('div', { className: 'iw-code', 'aria-hidden': true },
        h('svg', { viewBox: '0 0 ' + bars.width + ' 13', preserveAspectRatio: 'none',
          style: { display: 'block', width: '100%', height: 11, marginBottom: 2, fill: 'currentColor' } },
          h('path', { d: bars.path, shapeRendering: 'crispEdges' })),
        codeOf(seed))
    }

    function ColorDots({ t, value, onPick, disabled }) {
      return h('div', { className: 'iw-colors', role: 'group', 'aria-label': t('labelColor') },
        PALETTE.map(({ id, edge }) => h('button', {
          type: 'button', key: id, title: t('color_' + id), 'aria-label': t('color_' + id),
          'aria-pressed': value === id, className: 'iw-swatch', style: { '--iw-color': edge },
          onClick: () => onPick(id), disabled,
        }, h('span', null, value === id ? h(Glyph, { name: 'check', size: 12 }) : null))))
    }

    // 仅在确实溢出时显示展开操作。宽度随 DSH 侧栏变化，不能只按字数判断。
    function NoteBody({ text, selecting, t }) {
      const body = useRef(null)
      const [expanded, setExpanded] = useState(false)
      const [overflow, setOverflow] = useState(false)
      useEffect(() => {
        const el = body.current
        if (!el || expanded) return
        const measure = () => setOverflow(el.scrollHeight > el.clientHeight + 1)
        measure()
        if (typeof ResizeObserver === 'undefined' || (text.length < 54 && !text.includes('\n'))) return
        const observer = new ResizeObserver(measure)
        observer.observe(el)
        return () => observer.disconnect()
      }, [text, expanded])
      return h('div', null,
        h('div', { className: 'iw-body', ref: body, style: expanded ? undefined : {
          display: '-webkit-box', WebkitLineClamp: 6, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        } }, text),
        (overflow || expanded) && !selecting && h('button', {
          type: 'button', className: 'iw-expand', 'aria-expanded': expanded,
          onClick: () => setExpanded(previous => !previous),
        }, t(expanded ? 'collapse' : 'expand')))
    }

    const NoteCard = React.memo(function NoteCard(props) {
      const t = props.t
      const note = props.note
      const currentSession = typeof props.sessionId === 'string' ? props.sessionId : ''
      const selecting = props.selecting === true
      const selected = props.selected === true
      const onToggleSelect = typeof props.onToggleSelect === 'function' ? props.onToggleSelect : null

      const [editing, setEditing] = useState(false)
      const editVersion = useRef(null)
      const onEditing = props.onEditing
      const [text, setText] = useState(note.text)
      const [colorId, setColorId] = useState(colorOfNote(note))
      const [confirming, setConfirming] = useState(false)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')

      useEffect(() => {
        if (selecting) setConfirming(false)
      }, [selecting])

      const tone = toneOf(editing ? colorId : colorOfNote(note))
      const chipLabel = noteChipLabel(note, currentSession, t)

      const togglePin = useCallback(async () => {
        if (busy) return
        setBusy(true)
        setError('')
        try {
          const payload = await api('/notes', {
            method: 'POST',
            body: { action: 'pin', id: note.id, pinned: note.pinned !== true },
          })
          applyNotes(payload)
        } catch (failure) {
          setError(fill(t('updateFailed'), { reason: messageOf(failure) }))
        } finally {
          setBusy(false)
        }
      }, [busy, note.id, note.pinned, t])

      const startEdit = useCallback(() => {
        setConfirming(false)
        setError('')
        setText(note.text)
        setColorId(colorOfNote(note))
        editVersion.current = note.updatedAt
        setEditing(true)
        onEditing(note.id, true)
      }, [note, onEditing])

      const cancelEdit = useCallback(() => {
        setEditing(false)
        onEditing(note.id, false)
        setError('')
      }, [note.id, onEditing])

      const save = useCallback(async () => {
        const next = text.trim()
        if (next === '' || busy) return
        setBusy(true)
        setError('')
        try {
          const payload = await api('/notes', { method: 'POST', body: { action: 'update', id: note.id, text: next, color: colorId, expectedUpdatedAt: editVersion.current } })
          applyNotes(payload)
          setEditing(false)
          onEditing(note.id, false)
          restoreFocus(editButton)
        } catch (failure) {
          setError(fill(t('updateFailed'), { reason: messageOf(failure) }))
        } finally {
          setBusy(false)
        }
      }, [text, colorId, busy, note.id, t, onEditing])

      const remove = useCallback(async () => {
        if (busy) return
        setBusy(true)
        setError('')
        try {
          const payload = await api('/notes', { method: 'POST', body: { action: 'delete', id: note.id } })
          applyNotes(payload)
          setConfirming(false)
        } catch (failure) {
          setError(fill(t('deleteFailed'), { reason: messageOf(failure) }))
        } finally {
          setBusy(false)
        }
      }, [busy, note.id, t])

      const [copied, setCopied] = useState(false)
      const copyTimer = useRef(0)
      const editButton = useRef(null)
      const deleteButton = useRef(null)
      useEffect(() => () => window.clearTimeout(copyTimer.current), [])

      const copyText = async () => {
        setError('')
        try {
          await navigator.clipboard.writeText(note.text)
          setCopied(true)
          window.clearTimeout(copyTimer.current)
          copyTimer.current = window.setTimeout(() => setCopied(false), 1600)
        } catch {
          setError(t('copyFailed'))
        }
      }
      const ticket = { clipPath, '--iw-color': tone.edge }
      const header = h('div', { className: 'iw-mark' },
        h('span', { className: 'iw-stamp', title: t('color_' + tone.id) }),
        h('time', null, stampOf(note.createdAt || note.updatedAt)),
        selecting
          ? h('span', { className: 'iw-check' }, selected && h(Glyph, { name: 'check', size: 15 }))
          : !editing && !confirming && h('button', {
              type: 'button', title: t(note.pinned ? 'unpin' : 'pin'), 'aria-label': t(note.pinned ? 'unpin' : 'pin'),
              'aria-pressed': !!note.pinned, disabled: busy, onClick: togglePin,
            }, h(Glyph, { name: 'pin', size: 15 }), note.pinned && t('pinned')))
      const failure = error && h('div', { role: 'alert' }, error)
      const restoreFocus = ref => window.setTimeout(() => ref.current?.focus({ preventScroll: true }), 0)

      if (editing) {
        const cancel = () => {
          if (busy) return
          cancelEdit()
          restoreFocus(editButton)
        }
        return h('article', { className: 'iw-ticket', style: ticket },
          header,
          h('textarea', {
            className: 'iw-edit', 'aria-label': t('edit'), value: text,
            maxLength: TEXTAREA_MAX_CHARS, autoFocus: true, readOnly: busy,
            onChange: event => setText(event.target.value),
            onKeyDown: event => {
              if (event.nativeEvent?.isComposing) return
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                void save()
              } else if (event.key === 'Escape') {
                event.stopPropagation()
                cancel()
              }
            },
          }),
          h(ColorDots, { value: colorId, onPick: setColorId, t, disabled: busy }),
          h('div', { className: 'iw-row' },
            h('span', { className: 'iw-meta' }, text.length + ' / ' + TEXTAREA_MAX_CHARS),
            h('button', { type: 'button', className: 'iw-push', onClick: cancel, disabled: busy }, t('cancel')),
            h('button', { type: 'button', className: 'iw-primary', onClick: save, disabled: busy || !text.trim() }, busy ? t('saving') : t('saveEdit'))),
          failure)
      }

      const interactive = selecting && onToggleSelect !== null
      const toggle = () => { if (!props.bulkBusy) onToggleSelect(note.id) }
      const cancelRemove = () => {
        if (busy) return
        setConfirming(false)
        restoreFocus(deleteButton)
      }
      const action = (label, name, onClick, ref, className) => h('button', {
        type: 'button', title: label, 'aria-label': label, onClick, ref, className, disabled: busy,
      }, h(Glyph, { name, size: 16 }))
      const detail = [note.sessionTitle, note.sessionId, note.cwd].filter(Boolean).join(' · ')
      return h('article', {
        className: 'iw-ticket', style: ticket, onClick: interactive ? toggle : undefined,
        role: interactive ? 'checkbox' : undefined, tabIndex: interactive ? 0 : undefined,
        'aria-checked': interactive ? selected : undefined, 'aria-label': interactive ? note.text : undefined,
        onKeyDown: event => {
          if (interactive && (event.key === ' ' || event.key === 'Enter')) {
            event.preventDefault()
            if (!event.repeat) toggle()
          } else if (confirming && event.key === 'Escape') {
            event.stopPropagation()
            cancelRemove()
          }
        },
      },
        header,
        h(NoteBody, { text: note.text, selecting, t }),
        h('div', { className: 'iw-info' },
          chipLabel && h(Glyph, { name: 'message', size: 13 }),
          chipLabel && h('span', { className: 'iw-clip', title: detail }, chipLabel),
          note.example && h('span', null, t('example')),
          h('time', { title: stampOf(note.updatedAt) }, timeLabel(note, t))),
        confirming && !selecting
          ? h('div', { className: 'iw-footer' },
              h('span', { className: 'iw-meta', role: 'alert' }, t('confirming')),
              h('div', { className: 'iw-row iw-push' },
                h('button', { type: 'button', autoFocus: true, onClick: cancelRemove, disabled: busy }, t('cancel')),
                h('button', { type: 'button', className: 'iw-danger', onClick: remove, disabled: busy }, busy ? t('deleting') : t('confirmDelete'))))
          : h('div', { className: 'iw-footer' },
              copied && !selecting ? h('span', { className: 'iw-meta', role: 'status' }, t('copied')) : h(Barcode, { seed: note.id }),
              !selecting && h('div', { className: 'iw-actions' },
                action(t(copied ? 'copied' : 'copy'), copied ? 'check' : 'copy', copyText),
                action(t('edit'), 'pencil', startEdit, editButton),
                action(t('delete'), 'trash', () => { setError(''); setConfirming(true) }, deleteButton, 'iw-remove'))),
        failure)
    })

    /* ────────────────────────── 新建输入 ────────────────────────── */

    function Composer(props) {
      const t = props.t
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
      const onSaved = typeof props.onSaved === 'function' ? props.onSaved : () => {}

      const [draft, setDraft] = useState('')
      const [colorId, setColorId] = useState(DEFAULT_COLOR)
      const [saving, setSaving] = useState(false)
      const [error, setError] = useState('')
      useEffect(() => {
        if (!draft && props.inputRef.current) props.inputRef.current.style.height = ''
      }, [draft, props.inputRef])

      const submit = useCallback(async () => {
        const text = draft.trim()
        if (text === '' || saving || props.damaged) return
        setSaving(true)
        setError('')
        try {
          const payload = await api('/notes', { method: 'POST', body: { action: 'create', text, color: colorId, sessionId } })
          applyNotes(payload)
          setDraft(current => current === draft ? '' : current)
          onSaved()
        } catch (failure) {
          setError(fill(t('saveFailed'), { reason: messageOf(failure) }))
        } finally {
          setSaving(false)
        }
      }, [draft, colorId, saving, sessionId, onSaved, t, props.damaged])

      return h('div', { className: 'iw-compose' },
        h('textarea', {
          ref: props.inputRef, value: draft, rows: 2, maxLength: TEXTAREA_MAX_CHARS,
          placeholder: t('placeholderWall'), 'aria-label': t('placeholder'), spellCheck: false,
          onChange: event => setDraft(event.target.value),
          onInput: event => {
            const input = event.currentTarget
            input.style.height = 'auto'
            input.style.height = Math.min(210, input.scrollHeight) + 'px'
          },
          onKeyDown: event => {
            if (!event.nativeEvent?.isComposing && !event.repeat && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              void submit()
            }
          },
        }),
        h('div', { className: 'iw-compose-foot' },
          h(ColorDots, { value: colorId, onPick: setColorId, t }),
          props.contextName && h('span', { className: 'iw-source iw-meta', title: fill(t('linked'), { name: props.contextName }) },
            h(Glyph, { name: 'message', size: 14 }), h('span', { className: 'iw-clip' }, props.contextName)),
          h('div', { className: 'iw-submit' },
            draft.length > 0 && h('span', { className: draft.length < 1800 ? 'iw-meta iw-count-short' : 'iw-meta' }, draft.length + ' / ' + TEXTAREA_MAX_CHARS),
            h('span', { className: 'iw-meta iw-shortcut' }, /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || '') ? '⌘ Enter' : 'Ctrl Enter'),
            h('button', {
              type: 'button', className: 'iw-primary', disabled: saving || !draft.trim() || props.damaged,
              title: t('save'), onClick: submit,
            }, h(Glyph, { name: 'plus', size: 16 }), saving ? t('saving') : t('save')))),
        error && h('div', { role: 'alert' }, error))
    }

    /* ────────────────────────── 整页：灵感墙 ────────────────────────── */

    function sessionIdOf(props) {
      if (!props || typeof props !== 'object') return ''
      if (typeof props.sessionId === 'string' && props.sessionId !== '') return props.sessionId
      if (props.inject && typeof props.inject.sessionId === 'string') return props.inject.sessionId
      if (props.session && typeof props.session.id === 'string') return props.session.id
      return ''
    }

    function SelectionTools({ t, count, total, busy, confirming, onSelectAll, onDelete, onExit, onCancel }) {
      return h('div', { className: 'iw-tools' },
        h('strong', { role: 'status' }, fill(t('bulkSelected'), { n: count })),
        h('button', { type: 'button', className: 'iw-outline', onClick: onSelectAll, disabled: busy || !total },
          t(count && count === total ? 'bulkNone' : 'bulkAll')),
        h('button', { key: confirming ? 'cancel' : 'exit', type: 'button', className: 'iw-push',
          autoFocus: confirming, onClick: confirming ? onCancel : onExit, disabled: busy },
          t(confirming ? 'cancel' : 'bulkDone')),
        h('button', { type: 'button', className: 'iw-danger', disabled: !count || busy, onClick: onDelete },
          h(Glyph, { name: 'trash', size: 15 }), busy ? t('deleting') : confirming ? fill(t('bulkConfirm'), { n: count }) : t('bulkDelete')))
    }

    function WallPage(props) {
      const t = props.t
      const sessionId = sessionIdOf(props)
      const state = useWall()
      const [notice, flash] = useNotifier()
      const pageRef = useRef(null)

      // 批量选择：打开后卡片只响应勾选，不再弹编辑/删除
      const [selecting, setSelecting] = useState(false)
      const [selectedIds, setSelectedIds] = useState([])
      const [bulkConfirm, setBulkConfirm] = useState(false)
      const [bulkBusy, setBulkBusy] = useState(false)
      const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

      // 页签的高度不一定是「确定高度」：百分比 height 会退化成内容高度，
      // 整页就没有可滚动的窗口（内容被 overflow 切掉，谁也滚不动）。
      // 这里按窗口底边量出像素高度，并在会改变可用高度的时机上重算。
      useEffect(() => {
        const el = pageRef.current
        if (el === null || typeof window === 'undefined') return undefined
        let timer = 0
        let observer = null

        const measure = () => {
          timer = 0
          if (el.isConnected === false) return
          const rect = el.getBoundingClientRect()
          if (rect.height === 0) return
          // 会话底部常驻输入框：有它就以它的上沿为底，别让卡片钻到输入框底下
          const seat = document.querySelector('[data-composer-seat]')
          const seatTop = seat === null ? Number.POSITIVE_INFINITY : seat.getBoundingClientRect().top
          const bottom = Math.min(window.innerHeight, seatTop)
          const available = Math.round(bottom - rect.top)
          if (available <= 0) return
          const current = parseFloat(el.style.height)
          // 2px 容差：避免我们改高度把布局推动后又被观察者叫回来，来回抖
          if (Number.isFinite(current) && Math.abs(current - available) < 2) return
          el.style.height = available + 'px'
        }
        // 合并同一帧里的多次触发（拖窗口、折叠侧栏都会连发）
        const schedule = () => {
          if (timer !== 0) return
          timer = window.setTimeout(measure, 16)
        }

        schedule()
        // 首帧可能还没把标题行/字体算进去，布局稳定后再补量一次
        const settle = window.setTimeout(schedule, 160)

        window.addEventListener('resize', schedule) // 窗口缩放、最大化、跨屏拖动、浏览器缩放
        document.addEventListener('visibilitychange', schedule) // 切走再切回来
        if (typeof ResizeObserver === 'function' && el.parentElement !== null) {
          // 上方的会话标题行换行、页签栏高度变化、底部输入框长高，都会改可用高度
          observer = new ResizeObserver(schedule)
          observer.observe(el.parentElement)
          observer.observe(document.documentElement)
          const seat = document.querySelector('[data-composer-seat]')
          if (seat !== null) observer.observe(seat)
        }

        return () => {
          if (timer !== 0) window.clearTimeout(timer)
          window.clearTimeout(settle)
          window.removeEventListener('resize', schedule)
          document.removeEventListener('visibilitychange', schedule)
          if (observer !== null) observer.disconnect()
        }
      }, [])

      // 页签按需渲染：每次切到这一页都读一次最新的墙。
      useEffect(() => {
        wall.set({ sessionId })
        void refreshWall(sessionId)
      }, [sessionId])

      // 切回这个页面（或从别的窗口回来）时再读一次，免得看到的是打开那一刻的旧墙。
      useEffect(() => {
        if (typeof document === 'undefined') return undefined
        const onVisible = () => {
          if (document.visibilityState === 'visible') void refreshWall(sessionId)
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => document.removeEventListener('visibilitychange', onVisible)
      }, [sessionId])

      // 筛选会卸载不匹配的卡片，编辑期间保留卡片，避免丢失未保存的文字。
      const [editingIds, setEditingIds] = useState([])
      const onEditing = useCallback((id, active) => {
        setEditingIds(ids => active ? [...ids, id] : ids.filter(item => item !== id))
      }, [])
      const [query, setQuery] = useState('')
      const [colorFilter, setColorFilter] = useState('')
      const [pinnedOnly, setPinnedOnly] = useState(false)
      const [sessionOnly, setSessionOnly] = useState(false)
      const resetFilters = () => {
        setQuery('')
        setColorFilter('')
        setPinnedOnly(false)
        setSessionOnly(false)
      }
      const needle = query.trim().toLowerCase()
      const filtered = !!needle || pinnedOnly || sessionOnly || !!colorFilter
      const notes = useMemo(() => state.notes.filter(note => {
        if (editingIds.includes(note.id)) return true
        if (colorFilter && colorOfNote(note) !== colorFilter) return false
        if (pinnedOnly && !note.pinned) return false
        if (sessionOnly && (!sessionId || note.sessionId !== sessionId)) return false
        return !needle || [note.text, note.sessionTitle, note.sessionId, note.cwd]
          .some(value => value && value.toLowerCase().includes(needle))
      }), [state.notes, needle, colorFilter, pinnedOnly, sessionOnly, sessionId, editingIds])
      const editing = state.notes.some(note => editingIds.includes(note.id))
      const toolbarRef = useRef(null)
      const innerRef = useRef(null)
      useEffect(() => {
        // 在吸顶工具栏里查找时让第一条结果可见，同时保留顶部输入区的位置。
        const panel = pageRef.current
        const toolbar = toolbarRef.current
        if (panel && toolbar && innerRef.current) {
          const top = innerRef.current.offsetTop + innerRef.current.offsetHeight
          if (panel.scrollTop > top) panel.scrollTop = top
        }
      }, [needle, colorFilter, pinnedOnly, sessionOnly])
      const filterButton = (label, active, onClick, count) => h('button', {
        type: 'button', disabled: editing, 'aria-pressed': active, onClick, title: label,
      }, label, h('small', null, count))
      const filterControls = h('div', { className: 'iw-controls' },
        h('div', { className: 'iw-filters' },
          filterButton(t('all'), !filtered, resetFilters, state.notes.length),
          filterButton(t('pinnedOnly'), pinnedOnly, () => setPinnedOnly(!pinnedOnly), state.notes.filter(n => n.pinned).length),
          sessionId && filterButton(t('sessionOnly'), sessionOnly, () => setSessionOnly(!sessionOnly), state.notes.filter(n => n.sessionId === sessionId).length)),
        h('label', { className: 'iw-search' },
          h(Glyph, { name: 'search', size: 16 }),
          h('input', {
            type: 'search', value: query, disabled: editing, placeholder: t('search'), 'aria-label': t('search'),
            onChange: event => setQuery(event.target.value),
            onKeyDown: event => {
              if (event.key === 'Escape' && !event.nativeEvent?.isComposing && query) {
                event.stopPropagation()
                setQuery('')
              }
            },
          })),
        h('label', { className: 'iw-color-filter iw-row' },
          h(Glyph, { name: 'palette', size: 15 }),
          h('select', { value: colorFilter, disabled: editing, 'aria-label': t('filterColor'), onChange: event => setColorFilter(event.target.value) },
            h('option', { value: '' }, t('allColors')),
            PALETTE.map(({ id }) => h('option', { key: id, value: id }, t('color_' + id))))))
      const contextName = sessionLabelOf(state.context)
      const errorBanner =
        state.error !== '' || state.store?.damaged
          ? h(ErrorBanner, { t, message: state.error || t('damaged'), onRetry: () => void refreshWall(sessionId) })
          : null
      const noticeBar = h(NoticeBar, { notice })

      // 选中态跟着数据走：删完/刷新后别留着一堆失效 id
      useEffect(() => {
        if (!selecting) return
        const alive = new Set(notes.map(note => note.id))
        setSelectedIds(previous => {
          const next = previous.filter(id => alive.has(id))
          return next.length === previous.length ? previous : next
        })
      }, [notes, selecting])

      const toggleSelect = useCallback(id => {
        setBulkConfirm(false)
        setSelectedIds(previous => (previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]))
      }, [])

      const exitSelect = useCallback(() => {
        setSelecting(false)
        setSelectedIds([])
        setBulkConfirm(false)
      }, [])

      // 刷新后即便 ID 没变，正文也可能已更新，重新核对所选内容再确认。
      useEffect(() => {
        if (selecting) setBulkConfirm(false)
      }, [state.notes, selecting])

      const selectAll = useCallback(() => {
        setBulkConfirm(false)
        setSelectedIds(previous => previous.length === notes.length ? [] : notes.map(note => note.id))
      }, [notes])

      const bulkDelete = useCallback(async () => {
        if (bulkBusy || selectedIds.length === 0) return
        if (!bulkConfirm) {
          setBulkConfirm(true)
          return
        }
        setBulkBusy(true)
        try {
          const visible = new Set(notes.map(note => note.id))
          if (selectedIds.some(id => !visible.has(id))) {
            setBulkConfirm(false)
            return
          }
          const payload = await api('/notes', { method: 'POST', body: { action: 'delete-many', ids: selectedIds } })
          applyNotes(payload)
          flash('ok', fill(t('bulkDeleted'), { n: payload.removed }))
          setSelecting(false)
          setSelectedIds([])
          setBulkConfirm(false)
        } catch (failure) {
          flash('err', fill(t('deleteFailed'), { reason: messageOf(failure) }))
        } finally {
          setBulkBusy(false)
        }
      }, [bulkBusy, selectedIds, bulkConfirm, t, flash, notes])

      const composerRef = useRef(null)
      const damaged = !!state.store?.damaged
      const openComposer = () => composerRef.current?.focus()
      const header = h('div', { className: 'iw-head' },
        h('div', { className: 'iw-title' },
          h('span', { className: 'iw-logo' }, h(NoteGlyph, { size: 21 })),
          h('h1', null, t('pageTitle')),
          h('span', { className: 'iw-meta' }, fill(t('notesCount'), { n: state.notes.length }))),
        h('div', { className: 'iw-tools' },
          h('button', { type: 'button', className: 'iw-outline', title: t('bulk'),
            disabled: editing || bulkBusy || !notes.length || damaged, 'aria-pressed': selecting,
            onClick: selecting ? exitSelect : () => setSelecting(true),
          }, h(Glyph, { name: 'select', size: 16 }), t('bulk')),
          h('button', { type: 'button', className: 'iw-outline iw-square', title: t('refresh'), 'aria-label': t('refresh'),
            disabled: state.loading || bulkBusy, onClick: () => void refreshWall(sessionId),
          }, h(Glyph, { name: 'refresh', size: 16 }))))

      const toolbar = h('div', { className: 'iw-toolbar', ref: toolbarRef },
        selecting ? h(SelectionTools, {
          t, count: selectedIds.length, total: notes.length, confirming: bulkConfirm,
          busy: bulkBusy, onSelectAll: selectAll, onDelete: bulkDelete, onExit: exitSelect, onCancel: () => setBulkConfirm(false),
        }) : filterControls,
        filtered && !selecting && notes.length > 0 && h('div', { className: 'iw-summary' },
          h('span', { role: 'status' }, fill(t('results'), { n: notes.length, total: state.notes.length })),
          h('button', { type: 'button', disabled: editing, onClick: resetFilters }, t('reset'))),
        bulkConfirm && h('div', { role: 'alert' }, t('confirming')),
        noticeBar)

      const empty = damaged || state.error ? null : !state.loaded
        ? h('div', { className: 'iw-empty', role: 'status' }, t('loading'))
        : h('div', { className: 'iw-empty', role: 'status' },
            filtered ? h(Glyph, { name: 'search', size: 27 }) : h(NoteGlyph, { size: 32 }),
            h('strong', null, t(filtered ? 'noMatches' : 'empty')),
            !filtered && h('span', null, t('emptyHint')),
            !selecting && h('button', { type: 'button', className: 'iw-outline', onClick: filtered ? resetFilters : openComposer },
              t(filtered ? 'reset' : 'firstNote')))

      return h('div', {
        ref: pageRef, className: 'dsh-iw-scroll', onKeyDown: event => {
          if (event.key !== 'Escape' || event.nativeEvent?.isComposing || !selecting || bulkBusy) return
          event.stopPropagation()
          if (bulkConfirm) setBulkConfirm(false)
          else exitSelect()
        },
      },
        h('style', null, WALL_CSS),
        h('div', { className: 'iw-inner' },
          header,
          h('div', { ref: innerRef, hidden: selecting, 'aria-hidden': selecting }, h(Composer, {
            key: sessionId, t, sessionId, contextName, inputRef: composerRef, damaged,
            onSaved: () => { if (!editing) resetFilters(); flash('ok', t('saved')) },
          })),
          errorBanner,
          toolbar,
          notes.length === 0 ? empty : h('div', {
            className: 'iw-grid', style: { display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill,minmax(min(100%,245px),1fr))' },
          }, notes.map(note => h(NoteCard, {
            key: note.id, t, note, sessionId, selecting, bulkBusy, selected: selectedSet.has(note.id),
            onToggleSelect: toggleSelect, onEditing,
          })))))
    }

    /* ────────────────────────── 注册 ─────────────────────────── */

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = makeT(ctx)
        const disposers = []

        ctx.effect(() => ctx.locale.register(NS, { zh: DICT.zh, en: DICT.en }), 'inspiration-wall: dictionaries')

        // 只注册一个会话页签：「灵感墙」。像视频工作台那样挂在会话视图栏里。
        disposers.push(
          ctx.slots.inject('conversation.view', () =>
            ctx.slots.register(
              {
                name: 'conversation.view',
                id: 'inspiration-wall',
                order: 5,
                label: () => t('pageTitle'),
                locale: NS,
              },
              ownerProps => h(WallPage, Object.assign({}, ownerProps && typeof ownerProps === 'object' ? ownerProps : {}, { t })),
            ),
          ),
        )

        return () => {
          for (const dispose of disposers) {
            try {
              if (typeof dispose === 'function') dispose()
            } catch {
              /* 已在别处释放 */
            }
          }
        }
      },
    }
  },
})
