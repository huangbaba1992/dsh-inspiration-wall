# dsh-inspiration-wall · 灵感便利贴墙

会话页签中的小票墙。正文使用系统字体，时间与票号使用等宽字体，保留撕边、色章和条码。界面随 DSH 切换深浅主题，便签自动记录来源会话。

## 安装

仓库当前为私有仓库，本机需要能访问它的 GitHub 账号（以后若改为公开仓库，可跳过下面的 `gh auth` 两步）。需要可用的 DeepSeek Harness，并且当前会话能使用 `plugin_manager` 工具（标准、PTC、Creator 预设默认启用）。

先在终端配置 Git 凭据，让 pnpm 能克隆私有仓库：

```bash
gh auth login
gh auth setup-git
```

然后在 DSH 里直接说：

> 用 plugin_manager 的 install_bundle 安装 github:huangbaba1992/dsh-inspiration-wall

对应的工具参数是：

```json
{ "action": "install_bundle", "target": "github:huangbaba1992/dsh-inspiration-wall" }
```

也可以用本机的 `dsh` 命令行（把 `desktop` 换成你的 profile 名）：

```bash
dsh plugin --profile desktop add github:huangbaba1992/dsh-inspiration-wall
```

从本地源码目录安装（开发时）：

```bash
git clone https://github.com/huangbaba1992/dsh-inspiration-wall.git
```

然后在 DSH 里说：用 plugin_manager 的 install_bundle 安装 `/绝对路径/dsh-inspiration-wall`。

安装完成后，如果会话页签栏没有出现「灵感墙」，重启 DSH 桌面端或刷新页面。

## 用法

### 快速上手

1. 打开任意会话，在会话顶部的视图页签栏点「灵感墙」。
2. 在顶部输入区写下一句，按 ⌘/Ctrl + Enter 或点「贴上墙」；旁边的 7 个色点用来选色章。
3. 用搜索框按正文、会话标题、会话 ID 或工作目录查找；「置顶」「本会话」和颜色可以叠加筛选。
4. 每张小票右下可「编辑」或「删除」；标题栏点「批量」进入批量整理。

便签会自动记录来源会话，没有预置示例数据，装好就是一面空墙。

### 入口

- 会话顶部的视图页签栏（`对话 / 轨迹 / 画廊 / 统计 / 视频工作台 / …`）里多一个 **「灵感墙」**，
  注册点是 `conversation.view`（session 作用域的 list 槽），组件直接渲染在会话正文区。
- 不占左侧栏、不占会话标题栏、不加输入框按钮，也没有抽屉/浮层——页签本身就是整面墙。
- 整页一起滚：在会话正文区域滚动，筛选栏吸顶（`overscrollBehavior: contain`，滚到底不带动外层）。页面高度按「窗口底边 / 底部输入框上沿」量出，并在挂载、`resize`、`visibilitychange`、`ResizeObserver` 时重算。

### 交互

| 动作 | 怎么做 |
| --- | --- |
| 新建 | 在输入区写一句，`⌘/Ctrl + Enter` 或点「贴上墙」；7 个色点选色章 |
| 编辑 | 每张小票右下「编辑」→ 就地变输入框，可同时换色 |
| 置顶 | 每张卡片右上「置顶」/「取消置顶」；置顶的排在最前，卡片上加一枚「置顶」标记 |
| 删除 | 「删除」→ 就地二次确认「确认删除」 |
| 批量删除 | 标题栏「批量」→ 点卡片勾选（或「全选」）→「删除」→ 再点「确认删除 N 条」 |
| 刷新 | 页签右上角的刷新按钮（切回页签时也会自动重读一次） |

### 0.3.0 界面与交互

- 顶部输入框随内容增高，支持七种色章。小票按面板宽度排成一至四列，超过六行的正文可展开，复制按钮始终复制全文。
- 搜索、置顶、本会话和颜色可以同时筛选。选「全部」或「清除筛选」重置。新建成功后回到完整列表，编辑其他小票时保留筛选。
- 批量模式隐藏输入区并保留草稿，操作栏保持可见。全选只选当前结果，再按一次取消全选。确认删除时默认聚焦「取消」。Esc 可取消确认或退出选择模式。
- 小票按钮使用 Lucide 0.577.0 图标，许可声明在 client.js 内。运行时无需联网或新增依赖。

## 数据

```
$DSH_HOME/storages/inspiration-wall/notes.json     # 默认 ~/.dsh/storages/inspiration-wall/notes.json
```

```json
{ "version": 1, "updatedAt": 0,
  "notes": [ { "id": "…", "text": "…", "createdAt": 0, "updatedAt": 0,
               "color": "mint", "example": false, "pinned": false,
               "sessionId": "…", "sessionTitle": "…", "cwd": "…" } ] }
```

- 纸色只存 id（`yellow/peach/pink/mint/sky/lilac/cream`），具体色值属于 Client 的美术。
  老数据没有 `color` 时，Client 按 id 稳定派生一个，界面不会一夜变黄。
- 排序：`pinned` 为真的排最前，其余按 `updatedAt` 倒序；`updatedAt` 用单调戳（`nextStamp()`），
  同一毫秒内连续新建/编辑也能稳定排序。
- 接口动作：`create` / `update` / `delete` / `delete-many`（批量，一次落盘）/ `pin`（只改 pinned，不动 updatedAt）。
- 单条 2000 字，最多 500 条；写盘「临时文件 + rename」，失败时内存不变、界面报错，不产生脏数据；
  文件损坏时停止写入并报 `store-corrupt`。
- 不预置任何示例数据：装好就是一面空墙，可直接使用「写第一条灵感」定位到输入框。

## 边界与降级

- 拿不到会话上下文：输入区不显示会话标题，便利贴照常新建（只是不带会话信息）。
- 历史为空：墙上显示新建引导。
- 没有 `webServer` 的极简组合：插件保持不激活（`inject: ['webServer']`），不抛错。
- 热重载撞路由：自动退到 `-2`/`-3` 并带 `build` 标记，Client 优先选带标记的那个。

## 文件清单与职责

| 文件 | 职责 |
| --- | --- |
| `package.json` | 包清单。`dsh.bundle.patch` 声明 Host 行；`dsh.client` 声明 Web 半区（`immediately: true`）。 |
| `cordis.patch.yml` | Loader 补丁：插入一行 `inspiration-wall`。 |
| `index.js` | **Host**。① 监听 `session/created` / `agent/created` 收会话上下文；② `NoteStore` 用 JSON 文件持久化（原子写、写串行、失败回滚、坏文件拒写）；③ 注册 `/api/dsh-inspiration-wall{-2,-3}/{state,notes}`（热重载退路）。 |
| `client.js` | **Client**。只注册一个 `conversation.view` 页签（id `inspiration-wall`）：整面小票墙、调色盘、编辑/删除都在这一页。不占左侧栏 / 标题栏，没有浮层。 |
| `locale/*.json` | 插件页显示的 `meta.title` / `meta.description`。 |
| `icon.svg` | 自绘图标。 |
| `scripts/smoke.mjs` | Host 侧自测（14 项）：持久化、回滚、坏文件、置顶排序、批量删除、路由常量。 |
| `scripts/client-smoke.mjs` | **不靠浏览器**跑 Client：假 `window.__ModuleLoader__` + 极简 React 垫片（带可复现的 hook 槽位），验证只注册 conversation.view、页签首渲、纸色/锯齿/条码、置顶请求、批量勾选与删除请求。 |

## 验证

```bash
npm test                        # 运行两组测试
node scripts/smoke.mjs          # Host：14 项
node scripts/client-smoke.mjs   # Client：conversation.view 页签/纸色/锯齿/条码
curl -s http://127.0.0.1:<当前 Web 端口>/api/dsh-inspiration-wall/state | head -c 300
```

升级后重启 DSH 桌面端，确保 Host 和 Client 同步加载。热重载时优先探测 build ≥ 3 的路由。

## 更新记录

### 0.2.0 更新

- 在搜索框输入正文、会话标题、会话 ID 或工作目录，可叠加「置顶」和「本会话」。批量全选只选当前可见结果。编辑或批量操作时暂时锁定筛选条件。
- 达到 500 条时会停止新增并保留输入和旧记录。删除部分便签后可再次保存。结构损坏、重复 ID 或不支持的文件版本会阻止写入，修好文件后刷新即可。
- 同一 Host 模块内按文件排队写入。新版客户端编辑时提交原更新时间，出现冲突会保留当前草稿，先复制再取消编辑并刷新。
- 每张小票用一条 SVG 路径绘制条码，减少大墙上的 DOM 节点。存储格式仍为版本 1。
