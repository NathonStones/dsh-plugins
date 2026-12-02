# dsh-files — 预览即下载，预览即编辑

DSH 的产物都在**宿主**上。手机和平板只是浏览器，看到 `output/xxx.html` 这种路径时，原来只能抄文件名、切设备、再想办法。这个插件补上三件事。

| 能力 | 入口 | 解决的问题 |
|---|---|---|
| 下载 / 预览 | 右侧文档预览头部图标；设置 →「文件下载」面板每行图标 | 端上直接取走宿主文件 |
| 就地编辑 | 文档预览头部铅笔图标 → 编辑器浮层 | 手机上改 md / 配置 / 代码，不必回到电脑 |
| 服务端文件选择 | `/` 菜单 →「服务端文件」 | 逐级翻目录挑一个文件塞进输入框 |

## 界面在哪

**① 预览头部两个图标**（下载 = 品牌色描边，编辑 = 铅笔）

![预览头部的下载与编辑图标](../../docs/img/04-preview-header-buttons.png)

**② 就地编辑器**：顶栏四个图标依次是 自动换行 / 重新载入（丢弃未保存修改）/ 保存（Ctrl 或 Cmd + S）/ 关闭。标题栏显示 `已保存 · 722 行` 这类状态。

![就地文本编辑器](../../docs/img/05-inplace-editor.png)

**③ `/files` 命令**：带描边文件夹图标，输入 `/服务端` 也能筛出来。

![斜杠菜单里的服务端文件命令](../../docs/img/02-slash-command-files.png)

选中后打开逐级浏览弹窗（根目录 / 上一级 / 面包屑 / 目录在前文件在后 / 文件大小），点文件即向输入框插入：

```
请读取这个文件：<相对路径>
```

![服务端文件浏览弹窗](../../docs/img/03-file-browser-dialog.png)

**④ 设置 →「文件下载」**：一份完整的工作区文件列表，每行 预览（新标签内联打开）+ 下载（attachment）。

这一屏没有配图：截图里能看清作者工作区的完整文件列表和一批未发布稿件的标题，属于个人事务，公开发布前删掉了。面板本身长上面 ①② 那样的一行行图标，功能与预览头部的下载/编辑一致。

## 服务端接口

全部注册在 `webServer` 上，先过 `ctx.connection.requestRejection(req)`——**没登录的浏览器一律 401**，然后每个路径都重新解析并校验是否落在浏览根之内。

| 路由 | 方法 | 作用 |
|---|---|---|
| `/dsh-files/list?path=` | GET | 单层目录列表，目录优先、名称排序 |
| `/dsh-files/raw?path=&download=1` | GET | 文件字节；`download=1` 走 attachment，否则 inline |
| `/dsh-files/tree` | GET | 递归扁平列表（上限 3000 个文件、深度 12） |
| `/dsh-files/text?path=` | GET | 文本 + `version`，供编辑器读取 |
| `/dsh-files/write` | POST | 保存编辑，带乐观锁 |

## 硬限制

- **浏览根**：默认取会话工作区根（`ctx.sandboxPolicy.workspaceRoot`）。越界路径返回 `403 outside the browsable root`，`..` 和其他盘符都进不去。
- **编辑白名单**：一条正则，57 个分支、覆盖 59 个后缀（md / txt / log / json / yaml / toml / ini / env / xml / svg / html / css / js / ts / jsx / tsx / vue / svelte / py / rb / go / rs / java / kt / c / cpp / cs / php / sh / ps1 / bat / cmd / sql / lua / r / swift / gradle / properties / gitignore）。不在名单里（pdf、docx、图片等二进制）不显示铅笔按钮——文本编辑器改它们只会损坏文件。
- **大小**：编辑 8 MiB，预览/下载 32 MiB，超出分别返回 413。
- **并发**：读取时返回 `version = size:mtimeMs`；保存时若磁盘上已变化，返回 `409 file changed on disk since it was opened`，不会静默覆盖。
- **原子写**：先写同目录 `.dsh-edit-<pid>-<时间戳>.tmp`，再 `rename` 覆盖，中途崩溃不会留下半截文件。

## 想改的东西

| 想改什么 | 改哪里 |
|---|---|
| 浏览整个盘或挂载点 | `index.js` 第 103 行 `const ROOT_OVERRIDE = ''` 填绝对路径，重启宿主。**同时自己承担放开围栏的后果** |
| 编辑白名单 | `client.js` 的 `EDITABLE` 正则 |
| 大小上限 | `index.js` 的 `MAX_EDIT_BYTES` / `MAX_FILE_BYTES` |
| 按钮顺序 | `client.js` 里两个 `ctx.slots.register` 的 `order`（下载 10、编辑 20；官方「用其他应用打开」在它们左边） |
| 命令名与图标 | `client.js` 的 `commandUi.register`（`name` 会进 `/` 菜单，`icon` 是一个返回 SVG 的 React 组件） |

## 依赖的扩展点

`sidebar.right.tab.document.actions`（插槽，渲染时传入 `{ absolutePath }`）、`settings.section`、`ctx.commandUi.register`、`ctx.webServer.register`、`ctx.connection.requestRejection`、`ctx.sandboxPolicy.workspaceRoot`。

刻意**不使用 agent 侧接口**（`ctx.fs` 走的是宿主进程自身的文件权限，不掺会话身份），这样浏览器端的读写边界只由这个插件自己决定，不受 agent 权限模式影响。

## 已知边界

- 编辑器是纯 `<textarea>`：自动换行、Tab 缩进、Ctrl+S 都有，但**没有语法高亮**——预览态有颜色，进入编辑态就没了。要补高亮得引入编辑器库，目前没做。
- `/files` 只列文件，不能选目录；插入的是路径文本，不是附件。
- 客户端代码改动只需强刷页面（Ctrl+Shift+R）；服务端 `index.js` 改动要重启宿主。
