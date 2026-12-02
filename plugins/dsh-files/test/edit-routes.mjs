// Local harness for files-plugin/index.js: a fake host context backed by a
// real temp directory, driving the HTTP routes with node:http-like fakes.
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve as presolve, sep, dirname } from 'node:path'
import { Readable } from 'node:stream'

const mod = await import('file:///D:/DSH/files-plugin/index.js')

const root = mkdtempSync(join(tmpdir(), 'dsh-edit-'))
const outside = mkdtempSync(join(tmpdir(), 'dsh-outside-'))
writeFileSync(join(root, 'a.md'), '# 标题\r\n\r\n正文 line 3\r\n')
writeFileSync(join(root, 'b.txt'), 'no trailing newline')
writeFileSync(join(outside, 'c.txt'), 'outside')
mkdirSync(join(root, 'sub'))
writeFileSync(join(root, 'sub', 'd.md'), 'nested')

const routes = new Map()
const targetOf = (p) => ({ targetKey: presolve(p), displayPath: p })

const ctx = {
  effect(fn) { const d = fn(); return d },
  connection: { requestRejection: () => undefined },
  webServer: { register(route) { routes.set(route.path, route); return () => {} } },
  sandboxPolicy: { workspaceRoot: root, resolve: () => ({ mode: 'workspace-write', workspaceRoot: root }) },
  fs: {
    resolve: async (p, opts) => {
      // Mirror the real seam: `resolve(path, { cwd })` takes a STRING plus a
      // string cwd. Handing it a resolved target object throws, exactly as
      // dsh-fs-local's resolveLocalTarget does.
      if (typeof p !== 'string') throw new TypeError('The "path" argument must be of type string. Received an instance of Object')
      const cwd = opts && opts.cwd
      if (cwd !== undefined && typeof cwd !== 'string') throw new TypeError('The "cwd" argument must be of type string. Received an instance of Object')
      const base = typeof cwd === 'string' ? cwd : root
      const abs = p === '.' ? base : (p.startsWith('/') || /^[A-Za-z]:/.test(p) ? p : presolve(base, p))
      return targetOf(presolve(abs))
    },
    stat: async (t) => {
      let s
      try { s = (await import('node:fs')).statSync(t.targetKey) } catch { return undefined }
      const { createHash } = await import('node:crypto')
      const version = s.isDirectory() ? undefined : 'v' + createHash('sha1').update(readFileSync(t.targetKey)).digest('hex')
      if (s.isDirectory()) return { type: 'directory', size: undefined }
      return { type: 'file', size: s.size, version }
    },
    contains: async (r, t) => t.targetKey === r.targetKey || t.targetKey.startsWith(r.targetKey + sep),
    processPath: (t) => t.targetKey,
    readText: async (t) => readFileSync(t.targetKey, 'utf8'),
    async *streamText(t) {
      const text = readFileSync(t.targetKey, 'utf8')
      for (let i = 0; i < text.length; i += 4) yield text.slice(i, i + 4)
    },
    writeText: async (t, content, expected) => {
      const { statSync } = await import('node:fs')
      const { createHash } = await import('node:crypto')
      const before = statSync(t.targetKey)
      const current = 'v' + createHash('sha1').update(readFileSync(t.targetKey)).digest('hex')
      if (expected && expected.kind === 'replaceIfVersion' && current !== expected.version) {
        throw Object.assign(new Error('stale'), { code: 'FS_STALE_VERSION' })
      }
      writeFileSync(t.targetKey, content)
      return { version: 'v' + createHash('sha1').update(content).digest('hex'), operation: 'update' }
    },
  },
}

mod.apply(ctx, {})

function fakeReq(method, url, body) {
  const stream = Readable.from(body === undefined ? [] : [Buffer.from(body)])
  stream.method = method
  stream.url = url
  stream.headers = body === undefined ? {} : { 'content-type': 'application/json' }
  return stream
}

function fakeRes() {
  const chunks = []
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) { res.headers[k] = v },
    end(chunk) { if (chunk) chunks.push(Buffer.from(chunk)); res._done = true },
    text() { return Buffer.concat(chunks).toString('utf8') },
    json() { return JSON.parse(res.text()) },
  }
  return res
}

async function call(path, method, url, body) {
  const res = fakeRes()
  await routes.get(path).handler(fakeReq(method, url, body), res)
  return res
}

const results = []
const check = (name, ok, detail) => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' -> ' + detail}`)

// 1. text read normalizes CRLF and counts lines like the preview
let r = await call('/dsh-files/text', 'GET', '/dsh-files/text?path=' + encodeURIComponent(join(root, 'a.md')) + '&base=' + encodeURIComponent(join(root, 'a.md')))
let j = r.json()
check('GET /text ok', r.statusCode === 200 && j.ok === true, r.text())
check('GET /text normalizes CRLF', j.text === '# 标题\n\n正文 line 3', JSON.stringify(j.text))
check('GET /text line count', j.lines === 3, String(j.lines))
check('GET /text writable', j.writable === true, String(j.writable))
check('GET /text has version', typeof j.version === 'string', String(j.version))
const version = j.version

// 2. no trailing newline file
r = await call('/dsh-files/text', 'GET', '/dsh-files/text?path=b.txt')
j = r.json()
check('GET /text no-trailing-newline', j.text === 'no trailing newline' && j.lines === 1, JSON.stringify([j.text, j.lines]))

// 3. write works with a matching version
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: join(root, 'a.md'), text: '# 新标题\n\n改过了', version }))
j = r.json()
check('POST /write ok', r.statusCode === 200 && j.ok === true, r.text())
check('POST /write wrote file', readFileSync(join(root, 'a.md'), 'utf8') === '# 新标题\n\n改过了', readFileSync(join(root, 'a.md'), 'utf8'))
const newVersion = j.version

// 4. stale version is refused
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: join(root, 'a.md'), text: 'stale', version }))
check('POST /write stale -> 409', r.statusCode === 409, r.statusCode + ' ' + r.text())
check('POST /write stale kept file', readFileSync(join(root, 'a.md'), 'utf8') === '# 新标题\n\n改过了', 'file changed')

// 5. outside the workspace is refused, even with the right version
r = await call('/dsh-files/write', 'POST', '/dsh-files/write', JSON.stringify({ absolutePath: join(outside, 'c.txt'), text: 'hacked' }))
check('POST /write outside -> 403', r.statusCode === 403, r.statusCode + ' ' + r.text())
check('POST /write outside kept file', readFileSync(join(outside, 'c.txt'), 'utf8') === 'outside', 'file changed')

// 6. read-only session declares the file unwritable and refuses the save
const beforeReadOnly = readFileSync(join(root, 'a.md'), 'utf8')
ctx.sandboxPolicy.resolve = () => ({ mode: 'read-only', workspaceRoot: root })
r = await call('/dsh-files/text', 'GET', '/dsh-files/text?path=a.md&session=s1')
check('GET /text read-only -> writable:false', r.json().writable === false, r.text())
r = await call('/dsh-files/write', 'POST', '/dsh-files/write?session=s1', JSON.stringify({ absolutePath: join(root, 'a.md'), text: 'x' }))
check('POST /write read-only -> 403', r.statusCode === 403, r.statusCode + ' ' + r.text())
check('POST /write read-only kept file', readFileSync(join(root, 'a.md'), 'utf8') === beforeReadOnly, 'file changed')
ctx.sandboxPolicy.resolve = () => ({ mode: 'workspace-write', workspaceRoot: root })

// 7. text/plain body with the version header
import { request as httpRequest } from 'node:http'
import { createServer } from 'node:http'
const server = createServer((req, res) => routes.get(req.url.split('?')[0]).handler(req, res))
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const port = server.address().port
const beforePlain = readFileSync(join(root, 'b.txt'), 'utf8')
const plainVersion = 'v' + (await import('node:crypto')).createHash('sha1').update(beforePlain).digest('hex')
const plain = await new Promise((ok, no) => {
  const req = httpRequest({ host: '127.0.0.1', port, path: '/dsh-files/write?path=' + encodeURIComponent(join(root, 'b.txt')), method: 'POST', headers: { 'x-dsh-file-version': plainVersion } }, (res) => {
    let data = ''
    res.on('data', (c) => { data += c })
    res.on('end', () => ok({ status: res.statusCode, data }))
  })
  req.on('error', no)
  req.end('plain body write')
})
check('POST /write text/plain + header', plain.status === 200, JSON.stringify(plain))
check('POST /write text/plain wrote', readFileSync(join(root, 'b.txt'), 'utf8') === 'plain body write', readFileSync(join(root, 'b.txt'), 'utf8'))

// 8. nested file outside the browser root is still editable via ?base
r = await call('/dsh-files/text', 'GET', '/dsh-files/text?path=' + encodeURIComponent(join(root, 'sub', 'd.md')) + '&base=' + encodeURIComponent(join(root, 'sub', 'd.md')))
check('GET /text nested via base', r.statusCode === 200 && r.json().text === 'nested', r.text())

server.close()
console.log(results.join('\n'))
console.log(results.every((line) => line.startsWith('PASS')) ? 'ALL PASS' : 'SOME FAILED')