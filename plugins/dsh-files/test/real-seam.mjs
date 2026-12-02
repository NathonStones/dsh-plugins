// End-to-end check for the browser-side editor routes: plain node:fs only,
// no agent-side `ctx.fs`. Drives the real route handlers against a real
// temporary directory.
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { request as httpRequest, createServer } from 'node:http'

const mod = await import('file:///D:/DSH/files-plugin/index.js')

const root = mkdtempSync(join(tmpdir(), 'dsh-e2e-'))
const outside = mkdtempSync(join(tmpdir(), 'dsh-e2e-out-'))
writeFileSync(join(root, 'note.md'), '# 原始\r\n\r\n第二段\r\n')
writeFileSync(join(root, 'plain.txt'), 'no trailing newline')
writeFileSync(join(outside, 'other.txt'), 'outside')
mkdirSync(join(root, 'sub'))
writeFileSync(join(root, 'sub', 'deep.md'), 'nested')

const routes = new Map()
// Deliberately NO fs / sandboxPolicy services beyond the browser root: the
// editor routes must not depend on the agent-side seam at all.
const ctx = {
  effect: (fn) => fn(),
  connection: { requestRejection: () => undefined },
  webServer: { register(route) { routes.set(route.path, route); return () => {} } },
  sandboxPolicy: { workspaceRoot: root },
}
mod.apply(ctx, {})

function fakeRes() {
  const chunks = []
  return {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { this.headers[k] = v },
    end(c) { if (c) chunks.push(Buffer.from(c)) },
    json() { return JSON.parse(Buffer.concat(chunks).toString('utf8')) },
  }
}
function fakeReq(method, url, body) {
  const s = Readable.from(body === undefined ? [] : [Buffer.from(body)])
  s.method = method
  s.url = url
  s.headers = body === undefined ? {} : { 'content-type': 'application/json' }
  return s
}
async function call(path, method, url, body) {
  const res = fakeRes()
  await routes.get(path).handler(fakeReq(method, url, body), res)
  return res
}

const out = []
const check = (n, ok, d) => out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' -> ' + d}`)
const abs = join(root, 'note.md')
const q = (v) => '?path=' + encodeURIComponent(v)

// 1. read by absolute path
let r = await call('/dsh-files/text', 'GET', '/dsh-files/text' + q(abs))
let j = r.json()
check('GET /text 200', r.statusCode === 200, JSON.stringify(j))
check('GET /text normalizes CRLF', j.text === '# 原始\n\n第二段', JSON.stringify(j.text))
check('GET /text line count', j.lines === 3, String(j.lines))
check('GET /text absolutePath', j.absolutePath === abs, String(j.absolutePath))
const version = j.version

// 2. read by relative path
r = await call('/dsh-files/text', 'GET', '/dsh-files/text' + q('plain.txt'))
j = r.json()
check('GET /text relative path', r.statusCode === 200 && j.text === 'no trailing newline' && j.lines === 1, r.statusCode + ' ' + JSON.stringify(j))

// 3. save with a matching version
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: abs, text: '# 改过\r\n\r\n第二段', version }))
j = r.json()
check('POST /write 200', r.statusCode === 200, JSON.stringify(j))
check('POST /write wrote file', readFileSync(abs, 'utf8') === '# 改过\r\n\r\n第二段', JSON.stringify(readFileSync(abs, 'utf8')))
const v2 = j.version

// 4. stale version refused, file untouched
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: abs, text: 'stale', version }))
check('POST /write stale -> 409', r.statusCode === 409, r.statusCode + ' ' + JSON.stringify(r.json()))
check('POST /write stale kept file', readFileSync(abs, 'utf8') === '# 改过\r\n\r\n第二段', 'changed')

// 5. fresh version saves
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: abs, text: '# 改过\n\n第二段\n追加', version: v2 }))
check('POST /write fresh 200', r.statusCode === 200, JSON.stringify(r.json()))

// 6. temp file is gone after saving (clean rename, no leftovers)
const leftovers = (await import('node:fs')).readdirSync(root).filter((n) => n.includes('.tmp'))
check('POST /write leaves no staging file', leftovers.length === 0, leftovers.join(','))

// 7. outside the root refused
const absOut = join(outside, 'other.txt')
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: absOut, text: 'hacked' }))
check('POST /write outside -> 403', r.statusCode === 403, r.statusCode + ' ' + JSON.stringify(r.json()))
check('POST /write outside kept', readFileSync(absOut, 'utf8') === 'outside', 'changed')

// 8. .. escape refused
r = await call('/dsh-files/text', 'GET', '/dsh-files/text' + q(join(root, '..', 'escape.txt')))
check('GET /text .. escape -> 403', r.statusCode === 403, r.statusCode + ' ' + JSON.stringify(r.json()))

// 9. nested file reads fine
r = await call('/dsh-files/text', 'GET', '/dsh-files/text' + q('sub/deep.md'))
check('GET /text nested', r.statusCode === 200 && r.json().text === 'nested', r.statusCode + ' ' + JSON.stringify(r.json()))

// 10. a real HTTP round trip, text/plain body + version header
const server = createServer((req, res) => routes.get(req.url.split('?')[0]).handler(req, res))
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const port = server.address().port
const plainStats = statSync(join(root, 'plain.txt'))
const plainVersion = `${plainStats.size}:${Math.trunc(plainStats.mtimeMs)}`
const plain = await new Promise((ok, no) => {
  const req = httpRequest({
    host: '127.0.0.1',
    port,
    path: '/dsh-files/write' + q(join(root, 'plain.txt')),
    method: 'POST',
    headers: { 'x-dsh-file-version': plainVersion },
  }, (res) => {
    let data = ''
    res.on('data', (c) => { data += c })
    res.on('end', () => ok({ status: res.statusCode, data }))
  })
  req.on('error', no)
  req.end('plain body write')
})
check('POST /write text/plain + header', plain.status === 200, JSON.stringify(plain))
check('POST /write text/plain wrote', readFileSync(join(root, 'plain.txt'), 'utf8') === 'plain body write', readFileSync(join(root, 'plain.txt'), 'utf8'))

// 11. missing file is a clean 404
r = await call('/dsh-files/text', 'GET', '/dsh-files/text' + q(join(root, 'nope.md')))
check('GET /text missing -> 404', r.statusCode === 404, r.statusCode + ' ' + JSON.stringify(r.json()))

server.close()
console.log(out.join('\n'))
console.log(out.every((l) => l.startsWith('PASS')) ? 'ALL PASS' : 'SOME FAILED')