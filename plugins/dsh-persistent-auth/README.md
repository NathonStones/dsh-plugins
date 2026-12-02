# dsh-persistent-auth — 重启不再把新设备挡在门外

## 要解决的问题

`dsh web` 每次启动生成一个**进程级随机 launch token**（存在 WeakMap 里），打印成 `https://<host>/?token=…`。这个 token：

- 随进程消失——重启服务，之前发出去的链接全部失效；
- 是一次性交换凭证——换到 Cookie 之后就没用了。

结果就是：手机、平板、公司电脑任何一台**没拿到 Cookie** 的设备（换浏览器、清 Cookie、30 天到期、服务刚重启），访问裸域名只会看到

```
dsh web authentication required; reopen the URL printed by dsh web.
```

而「去服务器上看打印的 URL」这件事，恰恰是远程设备做不到的。

## 做法

Cookie 的**签名密钥不是进程级的**：`client-connection` 把它存在凭据库 `client-connection/browser-session` 里，跨重启不变。本插件读出这同一个密钥，直接铸出 Harness 自己会铸的那枚 Cookie，然后 303 回 `./`。全程不涉及 launch token，所以重启打不断入口。

铸出的 Cookie 与官方完全同构：

| 项 | 值 |
|---|---|
| 名字 | `dsh-auth-` + base64url(sha256(authority)) |
| 值 | `v1.<base64url(JSON)>.<base64url(HMAC-SHA256(body))>` |
| body | `{ version, authority, issuedAt, expiresAt }` |
| authority | HTTPS 监听 = 完整 origin；HTTP 监听 = `host:port` |
| 属性 | `Path=/`、`HttpOnly`、`SameSite=Strict`，HTTPS 下再加 `Secure`，默认 30 天 |

## 路由

| 请求 | 结果 |
|---|---|
| `GET /persistent-auth?token=<接入码>` | 校验通过 → `Set-Cookie` → 303 `./`；不通过 → 401 输入码页面 |
| `GET /persistent-auth`（已认证） | 显示完整接入链接，一键复制或直接打开 |
| `GET /persistent-auth`（未认证） | 只显示「输入接入码」表单，**不会把码泄露给陌生人** |

接入码存于 `$DSH_HOME/persistent-auth-code.json`（`{ version, code, issuedAt, ttlDays }`，18 字节 base64url，默认 90 天，过期自动轮换）。比较走 SHA-256 摘要 + `timingSafeEqual`，长度不泄露。

![已认证设备上显示的接入链接（真实码已打码）](../../docs/img/01-persistent-auth-entry.png)

## 配置

`apply(ctx, config)` 读两个键，缺省即可直接用：

| 键 | 默认 | 含义 |
|---|---|---|
| `cookieMaxAgeDays` | 30 | 铸出的 Cookie 有效期 |
| `codeMaxAgeDays` | 90 | 接入码有效期，过期自动换新 |

## ⚠️ 安全须知

路由注册在 `webServer` 上、**不在 `/api` 认证围栏之内**——这是设计前提：它服务的正是「一个 Cookie 都没有」的客户端。因此：

1. **接入码 = 持有即有效的凭证。** 知道码 + 能连到这个端口 = 拿到一台新设备的完整访问权。
2. 必须让它待在和监听器同一道网络闸门后面：Tailscale tailnet、VPN、或带认证的反代。**不要把它暴露到公网。**
3. 不要把带 `?token=` 的链接发到群里、截图也别外传（本包里那张图已经打码）。
4. 泄露后的处置：删掉 `persistent-auth-code.json` 重启即换码；但**已发出去的 Cookie 仍会活到自己的 30 天**——要立刻断掉所有设备，得轮换 `client-connection/browser-session` 里的签名密钥。

## 自检

```powershell
node selftest.mjs
```

用假 Cordis 上下文和假凭据服务驱动整条路由，并把铸出的 Cookie 交给**从 `client-connection` 原样抄来的校验逻辑**验证——格式一漂移就会在这里失败。2026-11-30 实测 `ALL PASS — 31 passed, 0 failed`，覆盖：正确码换 Cookie、错码 401、无码页面不泄露码、跨 authority 的 Cookie 不被认、过期码被拒并自动轮换、伪造签名被拒、未知子路径 404、双码 400、POST 405、缺 Host 400。

## 已知边界

- 铸出的 Cookie 与官方无法区分，所以**做不到「只吊销某一台设备」**。
- 只在 HTTPS（`tailscale serve`）与明文 HTTP 两种监听下按 `x-forwarded-proto` / Host 推断 scheme；反代改写规则特殊的话，需要自己确认 authority 算得对。
- 不处理账号密码 / 短信验证码登录——那是另一套东西，本插件只解决「入口摩擦」。
