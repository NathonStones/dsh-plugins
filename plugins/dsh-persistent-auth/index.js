/**
 * persistent-auth — durable bootstrap + cookie minting for DSH Web.
 *
 * Why this exists
 * ---------------
 * DSH mints one random launch token per process (`PROCESS_LAUNCH_TOKENS` is a
 * WeakMap), so the `?token=...` URL that `dsh web` prints dies with the process.
 * A device that never visited this Harness holds no cookie and gets
 * "401 dsh web authentication required" after every restart.
 *
 * How it works
 * ------------
 * The *cookie signing secret* is not process-scoped: `client-connection` keeps it
 * in the credential store under `client-connection/browser-session`, so it
 * survives restarts. This bundle reads that same secret and mints the same
 * signed session cookie the Harness would have minted itself, then redirects to
 * `./`. No launch token is involved, so restarts cannot break the entry point.
 *
 * Routes (registered on `webServer`, outside the `/api` fence)
 * -----------------------------------------------------------
 *   GET /persistent-auth?token=<code>  → verify the durable access code, set the
 *                                        signed cookie, 303 to `./`
 *   GET /persistent-auth               → with a valid cookie: a page showing the
 *                                        durable link (copy it to a new device)
 *                                      → without one: a form asking for the code
 *
 * The durable access code lives in `$DSH_HOME/persistent-auth-code.json` and has
 * a bounded lifetime. It is a bearer secret: anyone who can reach this route and
 * knows the code can mint a cookie, so keep the route behind the same network
 * gate as the listener (Tailscale, VPN, reverse-proxy auth).
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const name = 'persistent-auth'

/** The credential provider must be up before we can read the signing secret. */
export const inject = ['webServer', 'credentials']

const ROUTE = '/persistent-auth'
const AUTH_RECORD_KEY = 'client-connection/browser-session'
const COOKIE_PREFIX = 'dsh-auth-'
const COOKIE_VERSION = 1
const DAY_MS = 24 * 60 * 60 * 1e3
const SECRET_BYTES = 32
const CODE_BYTES = 18
const DEFAULT_COOKIE_DAYS = 30
const DEFAULT_CODE_DAYS = 90

// ── base64url ────────────────────────────────────────────────────────────────

function encodeBase64Url(buffer) {
  return Buffer.from(buffer)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/u, '')
}

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

function decodeBase64Url(text) {
  if (typeof text !== 'string' || !BASE64URL_PATTERN.test(text) || text.length % 4 === 1) return undefined
  const padding = '='.repeat((4 - (text.length % 4)) % 4)
  const buffer = Buffer.from(text.replaceAll('-', '+').replaceAll('_', '/') + padding, 'base64')
  return encodeBase64Url(buffer) === text ? buffer : undefined
}

// ── durable access code ──────────────────────────────────────────────────────

function harnessHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}

function codeFile() {
  return path.join(harnessHome(), 'persistent-auth-code.json')
}

function readCodeRecord(file) {
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
  if (parsed === null || typeof parsed !== 'object') return undefined
  if (typeof parsed.code !== 'string' || parsed.code.length === 0) return undefined
  return parsed
}

/** Load the durable access code, creating and persisting it when needed. */
function ensureCode(codeDays) {
  const file = codeFile()
  const existing = readCodeRecord(file)
  if (existing !== undefined) {
    const issuedAt = typeof existing.issuedAt === 'number' ? existing.issuedAt : 0
    const ttlDays = typeof existing.ttlDays === 'number' ? existing.ttlDays : codeDays
    if (Date.now() - issuedAt < ttlDays * DAY_MS) return existing.code
  }
  const record = {
    version: 1,
    code: encodeBase64Url(randomBytes(CODE_BYTES)),
    issuedAt: Date.now(),
    ttlDays: codeDays,
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(record, null, 2), 'utf8')
  return record.code
}

/** Constant-time comparison over fixed-size digests, so length never leaks. */
function codeMatches(actual, expected) {
  const a = createHash('sha256').update(actual, 'utf8').digest()
  const b = createHash('sha256').update(expected, 'utf8').digest()
  return timingSafeEqual(a, b)
}

// ── signing secret + cookie minting (mirrors client-connection) ──────────────

/**
 * Read the durable browser-session secret. `modifyRecord` returns the resulting
 * record, so a callback that declines to write is a read.
 */
async function readSigningSecret(credentials) {
  const record = await credentials.modifyRecord(AUTH_RECORD_KEY, () => Promise.resolve(undefined))
  if (record === undefined || record === null) {
    throw new Error(`credential record "${AUTH_RECORD_KEY}" is absent`)
  }
  if (record.kind !== 'grant' || record.payload === null || typeof record.payload !== 'object') {
    throw new Error(`credential record "${AUTH_RECORD_KEY}" has an unsupported shape`)
  }
  const secret = decodeBase64Url(record.payload.secret)
  if (secret === undefined || secret.byteLength !== SECRET_BYTES) {
    throw new Error(`credential record "${AUTH_RECORD_KEY}" holds no valid ${SECRET_BYTES}-byte secret`)
  }
  return secret
}

/**
 * Cookie audience exactly as `client-connection` computes it: the full origin on
 * a TLS listener, the bare host:port on a plain-HTTP one.
 */
function requestAuthority(headers, secure) {
  const host = headers.host
  if (typeof host !== 'string' || host.length === 0) return undefined
  try {
    const url = new URL(`${secure ? 'https:' : 'http:'}//${host}`)
    return secure ? url.origin : url.host
  } catch {
    return undefined
  }
}

function cookieNameFor(authority) {
  return COOKIE_PREFIX + encodeBase64Url(createHash('sha256').update(authority).digest())
}

/** The `dsh-auth-…` cookie the Harness itself would have issued. */
function mintSessionCookie(secret, authority, maxAgeMs, secure) {
  const issuedAt = Date.now()
  const expiresAt = issuedAt + maxAgeMs
  const body = encodeBase64Url(Buffer.from(JSON.stringify({
    version: COOKIE_VERSION,
    authority,
    issuedAt,
    expiresAt,
  }), 'utf8'))
  const signature = encodeBase64Url(createHmac('sha256', secret).update(body).digest())
  const value = `v${COOKIE_VERSION}.${body}.${signature}`
  const attributes = [
    `${cookieNameFor(authority)}=${value}`,
    `Max-Age=${String(Math.floor(maxAgeMs / 1e3))}`,
    'Path=/',
    `Expires=${new Date(expiresAt).toUTCString()}`,
    'HttpOnly',
    'SameSite=Strict',
  ]
  if (secure) attributes.push('Secure')
  return attributes.join('; ')
}

/** Read one cookie value from a Cookie header without general decoding. */
function readCookie(headerValue, name) {
  for (const segment of headerValue.split(';')) {
    const at = segment.indexOf('=')
    if (at === -1) continue
    if (segment.slice(0, at).trim() === name) return segment.slice(at + 1).trim()
  }
  return undefined
}

/** Whether the request already carries an unexpired cookie for this authority. */
function hasSessionCookie(headers, secret, authority, maxAgeMs) {
  const raw = headers.cookie
  if (typeof raw !== 'string') return false
  const value = readCookie(raw, cookieNameFor(authority))
  if (value === undefined) return false
  const parts = value.split('.')
  if (parts.length !== 3) return false
  const [version, body, encodedSignature] = parts
  if (version !== `v${COOKIE_VERSION}`) return false
  const actual = decodeBase64Url(encodedSignature)
  if (actual === undefined) return false
  const expected = createHmac('sha256', secret).update(body).digest()
  if (actual.byteLength !== expected.byteLength || !timingSafeEqual(actual, expected)) return false
  const payloadBytes = decodeBase64Url(body)
  if (payloadBytes === undefined) return false
  let payload
  try {
    payload = JSON.parse(payloadBytes.toString('utf8'))
  } catch {
    return false
  }
  if (payload === null || typeof payload !== 'object') return false
  if (payload.version !== COOKIE_VERSION || payload.authority !== authority) return false
  const now = Date.now()
  if (typeof payload.issuedAt !== 'number' || typeof payload.expiresAt !== 'number') return false
  if (payload.issuedAt > now || payload.expiresAt <= now) return false
  if (payload.expiresAt - payload.issuedAt > maxAgeMs) return false
  return true
}

// ── HTML ─────────────────────────────────────────────────────────────────────

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const PAGE_STYLE = `
body{font-family:system-ui,sans-serif;max-width:640px;margin:72px auto;padding:0 20px;color:#222;line-height:1.6}
h1{font-size:21px;margin-bottom:4px}
.sub{color:#666;font-size:13px;margin-top:0}
.code{background:#f2f2f2;padding:14px;border-radius:8px;font-family:ui-monospace,monospace;word-break:break-all;margin:16px 0;font-size:13px}
button{padding:9px 20px;font-size:15px;cursor:pointer;border-radius:6px;border:1px solid #ccc;background:#fff}
button:hover{background:#e8e8e8}
input{width:100%;box-sizing:border-box;padding:10px 12px;font-size:15px;font-family:ui-monospace,monospace;border:1px solid #ccc;border-radius:6px;margin:12px 0}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.note{color:#666;font-size:13px;margin-top:28px}
.err{color:#b00;font-size:14px}
a{text-decoration:none;color:inherit}
`

/** Page shown to a client that already holds a valid cookie. */
function pageAuthenticated(bootstrapUrl) {
  const href = escapeHtml(bootstrapUrl)
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DSH — 设备接入链接</title><style>${PAGE_STYLE}</style></head>
<body>
<h1>DSH Web 设备接入</h1>
<p class="sub">当前设备已通过认证。把下面的链接复制到新设备打开一次即可完成接入。</p>
<div class="code" id="code">${href}</div>
<div class="row">
  <a href="${href}"><button>直接打开</button></a>
  <button id="copy">复制链接</button>
</div>
<p class="note">该链接包含持久接入码，请勿公开分享。接入码保存在服务端 <code>persistent-auth-code.json</code>，过期后会自动轮换。</p>
<script>
document.getElementById('copy').addEventListener('click', function () {
  var text = document.getElementById('code').textContent;
  if (navigator.clipboard) { navigator.clipboard.writeText(text).then(function(){ alert('已复制'); }); }
  else { var t=document.createElement('textarea'); t.value=text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); alert('已复制'); }
});
</script>
</body></html>`
}

/** Page shown to a client with no cookie; asks for the durable access code. */
function pageChallenge(errorText) {
  const error = errorText === undefined ? '' : `<p class="err">${escapeHtml(errorText)}</p>`
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DSH — 输入接入码</title><style>${PAGE_STYLE}</style></head>
<body>
<h1>DSH Web 认证</h1>
<p class="sub">该设备还没有访问凭证，请输入接入码。</p>
${error}
<form method="GET" action="${ROUTE}">
  <input name="token" type="text" placeholder="接入码" autocomplete="off" autofocus>
  <button type="submit">认证</button>
</form>
<p class="note">
  接入码位于服务端的 <code>.dsh/persistent-auth-code.json</code>（字段 <code>code</code>）。<br>
  也可以在已认证的设备上打开 <code>${ROUTE}</code> 复制完整接入链接。
</p>
</body></html>`
}

// ── plugin ───────────────────────────────────────────────────────────────────

export function apply(ctx, config) {
  const cookieDays = Number.isSafeInteger(config?.cookieMaxAgeDays) && config.cookieMaxAgeDays > 0
    ? config.cookieMaxAgeDays
    : DEFAULT_COOKIE_DAYS
  const codeDays = Number.isSafeInteger(config?.codeMaxAgeDays) && config.codeMaxAgeDays > 0
    ? config.codeMaxAgeDays
    : DEFAULT_CODE_DAYS
  const cookieMaxAgeMs = cookieDays * DAY_MS

  /** The listener's own protocol decides `Secure` and the audience shape. */
  const listenerSecure = () => ctx.get('webServer')?.protocol === 'https:'

  /** Send an HTML response; a HEAD reply carries the headers but no body. */
  const sendHtml = (res, status, html, head = false, extraHeaders) => {
    res.writeHead(status, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      ...extraHeaders,
    })
    res.end(head ? undefined : html)
  }
  const bootstrapUrlFor = (headers, secure) => {
    const host = headers.host ?? '127.0.0.1:3080'
    const forwarded = headers['x-forwarded-proto']
    const loopback = /^(127\.|localhost|\[::1\])/i.test(host)
    const scheme = typeof forwarded === 'string' && forwarded.length > 0
      ? forwarded.split(',')[0].trim()
      : (secure || !loopback) ? 'https' : 'http'
    const code = ensureCode(codeDays)
    return `${scheme}://${host}${ROUTE}?token=${encodeURIComponent(code)}`
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    handler: async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://dsh.invalid')

      if (url.pathname !== ROUTE && url.pathname !== `${ROUTE}/`) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('not found\n')
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { allow: 'GET, HEAD', 'content-type': 'text/plain; charset=utf-8' })
        res.end('method not allowed\n')
        return
      }

      const head = req.method === 'HEAD'
      const secure = listenerSecure()
      const authority = requestAuthority(req.headers, secure)
      if (authority === undefined) {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('missing or malformed Host header\n')
        return
      }

      let secret
      try {
        secret = await readSigningSecret(ctx.credentials)
      } catch (error) {
        sendHtml(res, 500, `<pre>persistent-auth: ${escapeHtml(String(error))}</pre>`, head)
        return
      }

      const supplied = url.searchParams.getAll('token')

      if (supplied.length > 1) {
        sendHtml(res, 400, pageChallenge('接入码只能提供一个。'), head)
        return
      }

      if (supplied.length === 1) {
        const expected = ensureCode(codeDays)
        if (!codeMatches(supplied[0], expected)) {
          sendHtml(res, 401, pageChallenge('接入码不正确。'), head)
          return
        }
        const cookie = mintSessionCookie(secret, authority, cookieMaxAgeMs, secure)
        res.writeHead(303, {
          'cache-control': 'no-store',
          'referrer-policy': 'no-referrer',
          location: './',
          'set-cookie': cookie,
        })
        res.end()
        return
      }

      // No code supplied: show the link when this client is already admitted,
      // otherwise ask for the code. Never hand the code to a stranger.
      if (hasSessionCookie(req.headers, secret, authority, cookieMaxAgeMs)) {
        sendHtml(res, 200, pageAuthenticated(bootstrapUrlFor(req.headers, secure)), head)
      } else {
        sendHtml(res, 401, pageChallenge(), head)
      }
    },
  }), `persistent-auth: public ${ROUTE} bootstrap route`)

  try {
    const code = ensureCode(codeDays)
    ctx.logger?.info?.(
      `persistent-auth: access code ready (${codeDays}d) in ${codeFile()}; entry ${ROUTE}`,
    )
  } catch (error) {
    ctx.logger?.warn?.(`persistent-auth: could not prepare access code: ${String(error)}`)
  }
}