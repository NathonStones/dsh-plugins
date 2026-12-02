# DSH 多端增强包

> **一句话**：DSH 的产物在宿主上，手机和平板只是浏览器——`dsh-files` 和 `dsh-persistent-auth` 这两个插件把「看得到」变成「拿得走、改得了、挑得出」。

本文只讲这两个。仓库里另外两个插件 [`dsh-agent-office`](../plugins/dsh-agent-office/README.md) 和 [`dsh-skill-manager`](../plugins/dsh-skill-manager/) 是纯本地 UI，跟多端访问无关，看[主 README](../README.md)。

装完后你在手机 / 平板 / 公司电脑的浏览器里能多做三件事：

| | 功能 | 入口 |
|---|---|---|
| ① | **下载与就地编辑**：预览 md / 代码 / 配置时直接下载，或点开编辑器改完存回宿主 | 右侧文档预览头部两个图标 |
| ② | **服务端文件选择**：逐级翻宿主的目录树挑一个文件，自动写成「请读取这个文件：<路径>」 | 输入框敲 `/` →「服务端文件」 |
| ③ | **不随重启失效的接入入口**：新设备打开一次链接就拿到 30 天 Cookie，不用再回服务器抄 `?token=` | `https://<你的域名>/persistent-auth` |

验证环境：DSH `0.2.2-rc.1` / win32-x64 / Node 24.21.0。2026-11-30 在全新浏览器上实测通过（清单见下）。

---

## ① 下载 + 就地编辑

文档预览头部，官方「用其他应用打开」右边是我们的两个图标——下载（品牌色描边）与编辑（铅笔）：

![预览头部的下载与编辑图标](img/04-preview-header-buttons.png)

点铅笔进入就地编辑器，顶栏四个图标依次是 自动换行 / 重新载入（丢弃未保存修改）/ 保存（Ctrl 或 Cmd + S）/ 关闭：

![就地文本编辑器](img/05-inplace-editor.png)

设置里还有一整页「文件下载」，把工作区当网盘用：左侧目录树逐级翻，右侧每行一个文件，带体积和一对 预览 / 下载 图标，可以直接在浏览器里把宿主上的东西捞下来。

> 这里原本放了一张真实面板的截图，发布前删掉了——截图里能看清作者工作区的目录结构和一批未发布稿件的文件名。代码和界面本身没什么可藏的，但工作区文件列表属于另一个人的私事。

细节、限制与可改点见 [`plugins/dsh-files/README.md`](../plugins/dsh-files/README.md)；路由与围栏规则的源码级说明在 [`index.js`](../plugins/dsh-files/index.js) 开头的注释块，行为断言见 [`test/real-seam.mjs`](../plugins/dsh-files/test/real-seam.mjs)。

## ② 服务端文件选择

`/` 菜单里带描边文件夹图标的一条命令（输入 `/服务端` 可直接筛出）：

![斜杠菜单里的服务端文件命令](img/02-slash-command-files.png)

点开是逐级浏览弹窗——根目录 / 上一级 / 面包屑，目录在前、文件在后、带体积；点文件即向输入框插入 `请读取这个文件：<相对路径>`：

![服务端文件浏览弹窗](img/03-file-browser-dialog.png)

## ③ 设备接入入口

`dsh web` 每次启动生成的 launch token 是**进程级一次性**的：重启即失效，所以任何没拿到 Cookie 的设备只会看到 `authentication required`。这个插件改用「持久接入码 + 直接铸出官方同款签名 Cookie」，入口不再随重启变化。

已认证设备上打开 `/persistent-auth`，会给你一条可以复制到新设备的链接（真实接入码已打码）：

![设备接入页](img/01-persistent-auth-entry.png)

机制、配置项与安全边界见 [`plugins/dsh-persistent-auth/README.md`](../plugins/dsh-persistent-auth/README.md)；31 条自测在 [`selftest.mjs`](../plugins/dsh-persistent-auth/selftest.mjs)。

---

## 前置条件

- DSH ≥ `0.2.2-rc.1`（`0.3.x` 未验证）
- **用 web profile 起的服务端**（`dsh web`）。桌面版没有右侧文档预览插槽，①② 无处挂载
- Node ≥ 20（DSH 自带运行时即可）
- 想在外网用：Tailscale（同一 tailnet）或你自己的 VPN / 反代

## 安装

**一键（推荐）**

```powershell
cd <这个目录>
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1            # 装进 web profile
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -DryRun    # 先看会改什么
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall # 撤销
```

脚本做三件事：把 `plugins\` 下选中的插件复制到 `~\.dsh\local-plugins\`、在 profile 的 `package.json` 里补 `dependencies` 与 `dsh.profile.bundles`（幂等，改前备份为 `package.json.bak-dsh-plugins`）、跑一次 `dsh plugin --profile web install`。**不会动你已有的其它插件条目。**

仓库现在有四个插件，这个脚本默认四个全装。只要其中几个用 `-Only`：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Only dsh-files,dsh-persistent-auth
```

本文下面讲的功能只涉及 `dsh-files` 和 `dsh-persistent-auth`，另两个装不装不影响 ①②③。

**手工**

1. 复制 `plugins\dsh-files` 和 `plugins\dsh-persistent-auth` 到任意目录，例如 `~\.dsh\local-plugins\`
2. 编辑 `~\.dsh\profiles\web\package.json`，在 `dependencies` 里各加一行（路径用正斜杠）：

   ```json
   "@local/dsh-files": "file:C:/Users/<你>/.dsh/local-plugins/dsh-files",
   "@local/dsh-persistent-auth": "file:C:/Users/<你>/.dsh/local-plugins/dsh-persistent-auth"
   ```

   并在 `dsh.profile.bundles` 数组里追加同样的两个名字。
3. `dsh plugin --profile web install`
4. 重启 `dsh web`；客户端界面部分只需浏览器 `Ctrl+Shift+R` 强刷

> `@local/` 只是本地作用域，不是 npm org，不会去 registry 找包。已验证 pnpm 能离线从目录安装这两个包（`pnpm add file:…`，162 ms，装出来的内容与 `files` 字段一致）。

## 验证清单

按顺序过一遍，全绿就装好了：

- [ ] 会话里敲 `/` → 出现带文件夹图标的「服务端文件」
- [ ] 点开 → 能逐级进目录，点一个文件 → 输入框出现 `请读取这个文件：…`
- [ ] 打开任意 md / js 文件的预览 → 头部有下载（品牌色）和铅笔两个图标
- [ ] 点铅笔 → 编辑器打开；改一个字 → 顶栏状态从「已保存」变脏；`Ctrl+S` 存回；宿主上文件真的变了
- [ ] 同一文件在别处被改过时再保存 → 报 `409 file changed on disk…` 而不是静默覆盖
- [ ] 手机浏览器访问 `https://<你的域名>/persistent-auth?token=<接入码>` → 303 落到首页并拿到 Cookie；之后裸域名直接进
- [ ] `node plugins\dsh-persistent-auth\selftest.mjs` → `ALL PASS — 31 passed, 0 failed`
- [ ] `node plugins\dsh-files\test\real-seam.mjs` → `ALL PASS`（含越界写 403、并发覆盖 409 这些拒绝路径）

两条都在 DSH 自带运行时 Node `v24.21.0` 上跑过，不需要联网、不需要起服务。

## ⚠️ 安全须知

1. **`/persistent-auth` 是公开路由**（设计前提：它服务的就是「一个 Cookie 都没有」的客户端）。知道接入码 + 能连到端口 = 一台新设备的完整访问权。**只在 tailnet / VPN / 带认证的反代后面开**。
2. **接入码是 bearer 凭证**：别发群、别外传截图（本包的截图已把接入码打码、工作区路径遮盖）。泄露后删 `~\.dsh\persistent-auth-code.json` 重启即换码，但已发出的 Cookie 仍会活到自己的 30 天。
3. **dsh-files 的写接口受 Cookie 保护**，可一旦某个浏览器被认证，它就能读写浏览根内的文本文件——这是编辑功能的必然结果。所以浏览根保持默认（会话工作区），**不要把工作区设在放密钥的目录**。
4. 把 `ROOT_OVERRIDE` 改成整盘或挂载点之前，先想清楚第 3 条。

## 已知边界

- 编辑器是纯 `<textarea>`：有自动换行、Tab 缩进、Ctrl+S，**没有语法高亮**（预览态有颜色，进编辑态就没有）。补高亮要引编辑器库，没做。
- `/files` 只列文件不列目录，插入的是路径文本而不是附件。
- 做不到「只吊销某一台设备」——铸出的 Cookie 与官方无法区分。
- 只测了 Windows + web profile；桌面版 / macOS / Linux 未验证。
- `launcher\start-dsh-web.ps1` 是可选便利脚本（去掉作者本机写死路径的通用版），不是插件的一部分。

## 目录结构

```
dsh-plugins/
├─ README.md                     仓库总览 + 四个插件一览表 + 一键安装用法
├─ LICENSE                       MIT
├─ install.ps1                   注册 / 撤销，幂等，自动备份，支持 -Only / -DryRun
├─ docs/
│  ├─ multi-device-guide.md      本文件
│  └─ img/                       5 张界面截图（接入码与工作区路径均已脱敏）
├─ launcher/
│  └─ start-dsh-web.ps1          通用启动脚本（可选，非插件的一部分）
└─ plugins/
   ├─ dsh-files/                 index.js · client.js · cordis.patch.yml · package.json · test/
   ├─ dsh-persistent-auth/       index.js · cordis.patch.yml · selftest.mjs · package.json
   ├─ dsh-agent-office/          index.js · client.js · README.md · icon.svg · locale/
   └─ dsh-skill-manager/         index.js · client.js · icon.svg · locale/ · package.json
```

四个插件里三个带 `README.md`（`dsh-files`、`dsh-persistent-auth`、`dsh-agent-office`），`dsh-skill-manager` 没有——它的说明在 `index.js` 头部注释里。

## 来源与再打包

源码逐文件都在 `plugins/` 下，无构建步骤、无第三方依赖，下载即可读。

作者本机维护这套东西的流程在仓库之外：真源是工作区里那四个正在跑的插件目录，改完跑一个发布脚本单向同步到这里，做体检、提交、打 tag、推送。所以**在 `plugins/` 里直接改代码不会被同步回本机**，那只是发布副本。

许可为 MIT，见 [LICENSE](../LICENSE)。
