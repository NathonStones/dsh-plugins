/**
 * Self-test for the persistent-auth bundle.
 *
 * Mocks the Cordis context and the credential service, then drives the route as
 * the web server would. The minted cookie is verified against a verbatim copy of
 * `client-connection`'s own verification logic, so a format drift fails here.
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// ── a temp Harness home so the sandbox is not involved ───────────────────────

const HOME = path.join(os.tmpdir(), `dsh-pa-selftest-${process.pid}`)
fs.rmSync(HOME, { recursive: true, force: true })
fs.mkdirSync(HOME, { recursive: true })
process.env.DSH_HOME = HOME

// ── verbatim from client-connection/lib/index.js (verification half) ─────────

const SECRET_BYTES = 32
const COOKIE_PREFIX = 'dsh-auth-'
const COOKIE_PAYLOAD_VERSION = 1
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]*$/

function encodeBase64Url(value) {
  return Buffer.from(value).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '')
}

function decodeBase64Url(value) {
  if (!BASE64URL_PATTERN.test(value) || value.length % 4 === 1) return void 0
  const padding = '='.repeat((4 - value.length % 4) % 4)
  const decoded = Buffer.from(value.replaceAll('-', '+').replaceAll('_', '/') + padding, 'base64')
  return encodeBase64Url(decoded) === value ? decoded : void 0
}

function signature(secret, body) {
  return createHmac('sha256', secret).update(body).digest()
}

function decodeCookie(value, secret) {
  const parts = value.split('.')
  const [version, body, encodedSignature] = parts
  if (parts.length !== 3 || (version !== 'v1' && version !== 'v2') || body === void 0 || encodedSignature === void 0) return
  const actualSignature = decodeBase64Url(encodedSignature)
  if (actualSignature === void 0) return void 0
  const expectedSignature = signature(secret, body)
  if (actualSignature.byteLength !== expectedSignature.byteLength || !timingSafeEqual(actualSignature, expectedSignature)) return void 0
  let decoded
  try {
    const bodyBytes = decodeBase64Url(body)
    if (bodyBytes === void 0) return void 0
    decoded = JSON.parse(bodyBytes.toString('utf8'))
  } catch {
    return
  }
  const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
  if (!isRecord(decoded) || (decoded.version !== COOKIE_PAYLOAD_VERSION && decoded.version !== 2) || version !== `v${decoded.version}`) return void 0
  if (typeof decoded.authority !== 'string' || typeof decoded.issuedAt !== 'number' || !Number.isSafeInteger(decoded.issuedAt)) return void 0
  if (typeof decoded.expiresAt !== 'number' || !Number.isSafeInteger(decoded.expiresAt)) return void 0
  return { version: decoded.version, authority: decoded.authority, issuedAt: decoded.issuedAt, expiresAt: decoded.expiresAt }
}

function cookieNameFor(authority) {
  return COOKIE_PREFIX + encodeBase64Url(createHash('sha256').update(authority).digest())
}

function cookieValue(headerValue, name) {
  for (const segment of headerValue.split(';')) {
    const at = segment.indexOf('=')
    if (at === -1 || segment.slice(0, at).trim() !== name) continue
    return segment.slice(at + 1).trim()
  }
}

/** `BrowserAuth.authenticate` / `isAuthenticated`, transcribed. */
function dshIsAuthenticated(headers, secret, secure, maxAgeMilliseconds) {
  const host = headers.host
  if (host === void 0) return false
  let authority
  try {
    const url = new URL(`${secure ? 'https:' : 'http:'}//${host}`)
    authority = secure ? url.origin : url.host
  } catch {
    return false
  }
  const rawCookie = headers.cookie
  if (rawCookie === void 0) return false
  const value = cookieValue(rawCookie, cookieNameFor(authority))
  if (value === void 0) return false
  const payload = decodeCookie(value, secret)
  if (payload === void 0 || payload.authority !== authority) return false
  const now = Date.now()
  if (payload.issuedAt > now || payload.expiresAt <= now || payload.expiresAt <= payload.issuedAt) return false
  if (payload.expiresAt - payload.issuedAt > maxAgeMilliseconds) return false
  return payload.version === COOKIE_PAYLOAD_VERSION
}

// ── fixtures ─────────────────────────────────────────────────────────────────

const secretBytes = randomBytes(SECRET_BYTES)
const secretText = encodeBase64Url(secretBytes)

/** Mirrors the credential provider contract: returning undefined keeps the record. */
const credentials = {
  async modifyRecord(key, decide) {
    if (key !== 'client-connection/browser-session') throw new Error(`unexpected key ${key}`)
    const current = { kind: 'grant', payload: { version: 1, secret: secretText } }
    const next = await decide(current)
    return next === undefined ? current : next
  },
}

const modules = await import('file:///D:/DSH/dsh-persistent-auth/index.js')

let registered = null
const ctx = {
  effect(fn) { return fn() },
  get(service) { return service === 'webServer' ? { protocol: 'http:' } : undefined },
  webServer: {
    register(route) { registered = route; return () => {} },
  },
  credentials,
  logger: { info: () => {}, warn: () => {} },
}

modules.apply(ctx, {})

// ── harness ──────────────────────────────────────────────────────────────────

let passed = 0
let failed = 0

function ok(label, condition, detail) {
  if (condition) {
    passed += 1
    console.log(`  PASS  ${label}`)
  } else {
    failed += 1
    console.log(`  FAIL  ${label}${detail === undefined ? '' : ` — ${detail}`}`)
  }
}

// 测试夹具用的假主机名。这个文件会随插件包发布出去，
// 绝对不要换成作者自己真实的 tailnet 域名。
const TEST_HOST = 'dsh-demo.example.ts.net'

async function call({ url, method = 'GET', host = TEST_HOST, cookie, headers = {} }) {
  const captured = { status: 0, headers: {}, body: '' }
  const req = { method, url, headers: { host, ...(cookie === undefined ? {} : { cookie }), ...headers } }
  const res = {
    writeHead(status, h) { captured.status = status; captured.headers = h ?? {} },
    end(body) { captured.body = typeof body === 'string' ? body : '' },
  }
  await registered.handler(req, res)
  return captured
}

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1e3

console.log('\n[1] route registration')
ok('kind is prefix', registered?.kind === 'prefix', String(registered?.kind))
ok('path is /persistent-auth', registered?.path === '/persistent-auth', String(registered?.path))

console.log('\n[2] unauthenticated visit asks for the code')
const challenge = await call({ url: '/persistent-auth' })
ok('status 401', challenge.status === 401, String(challenge.status))
ok('page has the code form', challenge.body.includes('name="token"'))
ok('page does not leak a code', !/token=[A-Za-z0-9_-]{10,}/.test(challenge.body))

console.log('\n[3] wrong code is refused')
const wrong = await call({ url: '/persistent-auth?token=nope' })
ok('status 401', wrong.status === 401, String(wrong.status))
ok('no cookie issued', wrong.headers['set-cookie'] === undefined)

console.log('\n[4] correct code mints a DSH-valid cookie')
const record = JSON.parse(fs.readFileSync(path.join(HOME, 'persistent-auth-code.json'), 'utf8'))
const code = record.code
ok('code file persisted', typeof code === 'string' && code.length > 10)
ok('code file has ttl', typeof record.ttlDays === 'number')

const login = await call({ url: `/persistent-auth?token=${code}` })
ok('status 303', login.status === 303, String(login.status))
ok('redirects to ./', login.headers.location === './', String(login.headers.location))
const setCookie = login.headers['set-cookie']
ok('Set-Cookie present', typeof setCookie === 'string')
ok('cookie is HttpOnly', setCookie.includes('HttpOnly'))
ok('cookie is SameSite=Strict', setCookie.includes('SameSite=Strict'))
ok('cookie is Path=/', setCookie.includes('Path=/'))
ok('cookie not Secure on a plain-HTTP listener', !setCookie.includes('Secure'))

const cookiePair = setCookie.split(';')[0]
const cookieHeader = cookiePair
ok(
  'client-connection acceptet the minted cookie',
  dshIsAuthenticated({ host: TEST_HOST, cookie: cookieHeader }, secretBytes, false, MAX_AGE_MS),
)

console.log('\n[5] authenticated visit shows the copyable link')
const authed = await call({ url: '/persistent-auth', cookie: cookieHeader })
ok('status 200', authed.status === 200, String(authed.status))
ok('page contains the durable link', authed.body.includes('persistent-auth?token='))
ok('page contains the code', authed.body.includes(code.slice(0, 8)))

console.log('\n[6] mismatched authority is not trusted')
ok(
  'cookie from another host is rejected',
  !dshIsAuthenticated({ host: 'evil.example', cookie: cookieHeader }, secretBytes, false, MAX_AGE_MS),
)
const crossHost = await call({ url: '/persistent-auth', host: 'evil.example', cookie: cookieHeader })
ok('cross-host visit falls back to the challenge', crossHost.status === 401, String(crossHost.status))

console.log('\n[7] edge cases')
const subpath = await call({ url: '/persistent-auth/nope' })
ok('unknown subpath 404', subpath.status === 404, String(subpath.status))
const multi = await call({ url: `/persistent-auth?token=${code}&token=${code}` })
ok('two codes 400', multi.status === 400, String(multi.status))
const post = await call({ url: '/persistent-auth', method: 'POST' })
ok('POST 405', post.status === 405, String(post.status))
const head = await call({ url: '/persistent-auth', method: 'HEAD' })
ok('HEAD 401 with empty body', head.status === 401 && head.body === '')
const noHost = await call({ url: '/persistent-auth', host: '' })
ok('missing Host 400', noHost.status === 400, String(noHost.status))

console.log('\n[8] secret tampering is detected')
const forgedBody = encodeBase64Url(Buffer.from(JSON.stringify({
  version: 1,
  authority: TEST_HOST,
  issuedAt: Date.now(),
  expiresAt: Date.now() + MAX_AGE_MS,
}), 'utf8'))
const bogusSig = encodeBase64Url(createHmac('sha256', randomBytes(32)).update(forgedBody).digest())
const forged = `${cookieNameFor(TEST_HOST)}=v1.${forgedBody}.${bogusSig}`
ok('forged signature rejected', !dshIsAuthenticated({ host: TEST_HOST, cookie: forged }, secretBytes, false, MAX_AGE_MS))

console.log('\n[9] code rotation')
const firstCode = code
const recordPath = path.join(HOME, 'persistent-auth-code.json')
const expired = { ...record, issuedAt: Date.now() - (record.ttlDays + 1) * 24 * 60 * 60 * 1e3 }
fs.writeFileSync(recordPath, JSON.stringify(expired), 'utf8')
const afterExpiry = await call({ url: `/persistent-auth?token=${firstCode}` })
ok('expired code refused', afterExpiry.status === 401, String(afterExpiry.status))
const rotated = JSON.parse(fs.readFileSync(recordPath, 'utf8'))
ok('a fresh code was issued', rotated.code.length > 10 && rotated.code !== firstCode)
const afterRotation = await call({ url: `/persistent-auth?token=${rotated.code}` })
ok('rotated code works', afterRotation.status === 303, String(afterRotation.status))

fs.rmSync(HOME, { recursive: true, force: true })

console.log(`\n${failed === 0 ? 'ALL PASS' : 'FAILURES'} — ${passed} passed, ${failed} failed\n`)
process.exit(failed === 0 ? 0 : 1)
