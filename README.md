# dsh-plugins

四个我自己写的 DeepSeek Harness（DSH）客户端插件，打包在一起发布。

每个插件都在 `plugins/` 下独立成目录，可以单独安装，互不依赖。

| 插件 | 干什么 | 有没有 UI |
| --- | --- | --- |
| [`dsh-files`](plugins/dsh-files/) | 给 DSH Web 加一组带鉴权的文件路由，让同网段的浏览器能浏览、读取、编辑工作区里的文件 | 设置页里有 |
| [`dsh-persistent-auth`](plugins/dsh-persistent-auth/) | 解决 DSH 每次重启后 `?token=…` 链接失效的问题，提供一个不会变的常驻入口 | 无（一个页面） |
| [`dsh-agent-office`](plugins/dsh-agent-office/) | 会话区多一个「实时办公室」视图，把主控和子智能体的活动画成环形工位 | 有 |
| [`dsh-skill-manager`](plugins/dsh-skill-manager/) | 图形化管理技能目录，切换技能的调用开关 | 设置页里有 |

## 下载

**先看，再下。** 这个仓库页面本身就是内容预览：上面的表格能点进每个插件目录，代码带语法高亮，`index.js` 开头的注释块写清了它到底注册了哪些路由、边界在哪。想判断值不值得用，不用先下载任何东西。

看完想拿走，三种方式按你的情况选：

| 你的情况 | 用什么 |
| --- | --- |
| 只想拿代码，不装任何东西 | 下 [当前源码包](https://github.com/NathonStones/dsh-plugins/archive/refs/heads/main.zip)，解压出来是一个带版本目录名的文件夹，不会摊得到处都是 |
| 想要版本说明和下载计数 | [Releases 页面](https://github.com/NathonStones/dsh-plugins/releases) |
| 是开发者，要跟后续更新 | `git clone https://github.com/NathonStones/dsh-plugins.git` |

要锁定某个历史版本，地址规律是 `archive/refs/tags/<tag名>.zip`，例如 `archive/refs/tags/v1.0.0.zip`。tag 一推上去就生效，不需要额外发布 Release。

## 安装

**Windows 可以一键装。** 解压后在包目录里依次执行：

```powershell
Unblock-File .\install.ps1        # 从网上下载的脚本会被 Windows 标记，先解除
.\install.ps1 -DryRun             # 先看它打算改什么，不写盘
.\install.ps1                     # 确认没问题再真装
```

它做三件事：把插件复制进 `~\.dsh\local-plugins\`、把条目登记进 profile 的 `package.json`（改前自动备份，**已经登记过的会自动跳过，重复跑没有副作用**）、执行 `dsh plugin install`。装完重启 dsh，浏览器 `Ctrl+Shift+R` 强刷。

```powershell
.\install.ps1 -Only dsh-files,dsh-skill-manager   # 只装其中几个
.\install.ps1 -Profile default                    # 换 profile
.\install.ps1 -Uninstall                          # 撤销本脚本装进去的条目
```

**非 Windows，或者不想让脚本碰你的 profile**，就手工装。对每个插件：

```text
plugin_manager: install_bundle, target = <该插件目录的绝对路径>
```

或者把 `plugins/<名字>` 整个拷进你的 profile 插件目录，再重启应用。

> 关于实测范围：`dsh-files` 和 `dsh-persistent-auth` 在 DSH `0.2.2-rc.1` / win32-x64 / Node 24.21.0 上跑过完整流程。`dsh-agent-office` 和 `dsh-skill-manager` 是这次新纳入一键安装的，登记逻辑已经过 `-DryRun` 验证，但还没在一台干净的机器上走完整个流程。卡住了就退回上面的手工方式，或用 `-Uninstall` 撤销。

改动 `index.js`（Host 侧）需要**重启应用**才生效，因为它在进程内加载；只改 `client.js`（Client 侧）刷新页面就够了。

## 启动脚本与图文说明

- [`launcher/start-dsh-web.ps1`](launcher/start-dsh-web.ps1) —— 把 dsh web 起成常驻服务并配好 tailnet 访问。三种模式 `serve` / `lan` / `tailscale`，工作区默认取当前目录，也支持 `-DryRun` 只解析不启动。
- [`docs/multi-device-guide.md`](docs/multi-device-guide.md) —— 带 5 张界面截图的功能说明，讲清每个入口在界面上具体长什么样、点哪里。想知道装完之后该看到什么，看这份。

## ⚠️ 装之前请读这一段

这两个插件会**明显扩大你机器的暴露面**，我不建议在没搞清网络边界的情况下装：

- **`dsh-files`** 注册了 `/dsh-files/write`，也就是说**能访问到这个端口的人可以改你工作区里的文件**。代码里做了两件事降低风险：每条路由都过 DSH Web 同一套 browser-trust 鉴权（`ctx.connection.requestRejection`），每个路径都重新解析并校验必须落在工作区根以内，越界（比如去够 `~/.dsh` 里的凭据）直接 403。但这不等于可以被公网访问。
- **`dsh-persistent-auth`** 铸造的访问码是 **bearer secret**——知道码的人就能拿到会话 cookie，不需要别的凭证。码存在 `$DSH_HOME/persistent-auth-code.json`，有有效期。它存在的意义是「常驻链接」，代价是「泄露即失守」。

**所以：这两个插件的路由必须只待在 Tailscale / VPN / 反代鉴权后面，绝对不要映射到公网，也不要用 Tailscale Funnel 指过去。** 我的部署里 DSH Web 只监听在 tailnet 域名上，公网扫不到。

`dsh-agent-office` 和 `dsh-skill-manager` 是纯本地 UI，没有网络暴露问题。

## 已知边界

- `dsh-agent-office`：子智能体工位只在主控真的派发子智能体（`subagent` / `subagent_fork` / `workflow`）时出现；子智能体内部的工具调用还没上墙；「待确认」横幅目前只捕获 `ask_user_question` 这一个真实工具。
- `dsh-skill-manager`：靠改写 `SKILL.md`（或扁平的 `<name>.md`）frontmatter 里的一行开关来生效，每次改写后会重新读一遍目录做校验，校验不过就回滚。
- `dsh-files`：写操作被限制在工作区根内，且遵守只读排除区；越界的保存请求返回 403 而不是放行。

## 许可

MIT。见 [LICENSE](LICENSE)。
