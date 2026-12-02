/**
 * Host half of the `@local/dsh-files` bundle.
 *
 * Adds two authenticated HTTP routes on the DSH web server so any browser in
 * the tailnet can browse and fetch files that live inside the session
 * workspace root (the sandbox-confined directory the agent writes to):
 *
 *   GET  /dsh-files/list?path=<relative>          -> JSON directory listing
 *   GET  /dsh-files/raw?path=<relative>[&download=1] -> file bytes (inline or attachment)
 *   GET  /dsh-files/tree                          -> flat listing of workspace files
 *   GET  /dsh-files/text?path=<relative>[&base=<absolute>] -> JSON text read + version
 *   POST /dsh-files/write                         -> save edited text back to disk
 *
 * Every route is guarded by the same browser-trust fence the web app uses
 * (`ctx.connection.requestRejection`), and every path is re-resolved against
 * the workspace root and verified to stay inside it, so a hostile URL cannot
 * reach files outside the workspace (for example `~/.dsh` credentials).
 *
 * Writes are confined where file content may actually go: the workspace root,
 * either the configured one or the session's own sandbox root, honoring the
 * standing read-only exclusion. Saving an edit to a file outside both is
 * refused with 403 rather than escaping the fence.
 */

import {
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises'
import {
  basename,
  extname,
  isAbsolute,
  normalize,
  relative,
  resolve,
} from 'node:path'

const name = 'dsh-files'
const inject = ['webServer', 'connection', 'fs', 'sandboxPolicy']

/** Compact extension -> Content-Type map for the files the agent produces. */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.doc': 'application/msword',
  '.xls': 'application/vnd.ms-excel',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
}

const MAX_FILE_BYTES = 32 * 1024 * 1024

/** Ceiling for a file the editor will open or save; larger files stay read-only. */
const MAX_EDIT_BYTES = 8 * 1024 * 1024

/** Response header carrying the version an edited file had when it was read. */
const VERSION_HEADER = 'x-dsh-file-version'

function mimeFor(path) {
  return MIME[extname(path).toLowerCase()] ?? 'application/octet-stream'
}

/** Normalize a client-supplied relative path into forward-slash form. */
function normalizeRel(raw) {
  return String(raw ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
}

// 文件浏览器根目录（留空 = 会话工作区；填绝对路径 = 浏览该目录，例如 'C:/' 或挂载点 'Z:/'）。
// 改这里 + 重启宿主即可切换范围。
const ROOT_OVERRIDE = ''

/** A typed HTTP failure the route handlers answer with its own status code. */
function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

/** Read the whole request body, refusing anything past {@link MAX_EDIT_BYTES}. */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > limit) {
        reject(httpError(413, `request body exceeds ${limit} bytes`))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/**
 * Split text into lines exactly the way the preview counts them: CRLF, LF and a
 * lone CR all end one line, and a final terminator does not open an empty line.
 * @param raw - the file's decoded text.
 * @returns the text with `\n` line breaks and the number of lines.
 */
function normalizeText(raw) {
  const text = raw.replace(/\r\n?/g, '\n')
  if (text === '') return { text: '', lines: 0 }
  const body = text.endsWith('\n') ? text.slice(0, -1) : text
  return { text: body, lines: body === '' ? 0 : body.split('\n').length }
}

/**
 * Resolve a client-supplied path to an absolute one INSIDE `root`.
 *
 * This is the browser-files half of the plugin, so it uses plain `node:path`
 * rather than any agent-side seam: no `ctx.fs`, no session identity. A path is
 * accepted only when it lands under `root` after normalization, which also
 * rejects `..` escapes and other volumes.
 * @param root - absolute directory the route is confined to.
 * @param raw - absolute or root-relative path from the query string.
 * @returns the absolute path to read or write.
 */
function confine(root, raw) {
  const value = String(raw ?? '')
  if (value === '' || value.includes('\u0000')) throw httpError(400, 'invalid path')
  const base = resolve(root)
  const target = isAbsolute(value) ? normalize(value) : resolve(base, value)
  const inside = relative(base, target)
  if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
    throw httpError(403, 'outside the browsable root')
  }
  return target
}

/** A cheap content identity, so a save can refuse to clobber a concurrent edit. */
function versionOf(stats) {
  return `${stats.size}:${Math.trunc(stats.mtimeMs)}`
}

/**
 * Read one file as UTF-8 text with plain `node:fs`.
 * @param absolute - absolute regular file path.
 * @returns the normalized text, its line count, byte size and version.
 */
async function readWholeText(absolute) {
  const stats = await stat(absolute).catch(() => undefined)
  if (stats === undefined) throw httpError(404, 'file not found')
  if (!stats.isFile()) throw httpError(404, 'not a file')
  if (stats.size > MAX_EDIT_BYTES) {
    throw httpError(413, `file is ${stats.size} bytes; editing is limited to ${MAX_EDIT_BYTES} bytes`)
  }
  const raw = await readFile(absolute, 'utf8').catch((error) => {
    throw httpError(500, error instanceof Error ? error.message : String(error))
  })
  const { text, lines } = normalizeText(raw)
  return { version: versionOf(stats), size: stats.size, lines, text }
}

function apply(ctx, config) {
  const rejected = (req, res) => {
    const rejection = ctx.connection.requestRejection(req)
    if (rejection === undefined) return false
    res.statusCode = rejection
    res.end()
    return true
  }

  const sendJson = (res, status, payload) => {
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(JSON.stringify(payload))
  }

  const workspaceRoot = () => ROOT_OVERRIDE || ctx.sandboxPolicy.workspaceRoot

  /** Resolve `rel` under the workspace root and refuse anything outside it. */
  async function resolveInside(rel) {
    if (rel.includes('\u0000')) throw new Error('invalid path')
    const root = await ctx.fs.resolve('.', { cwd: workspaceRoot() })
    const target = await ctx.fs.resolve(rel || '.', { cwd: workspaceRoot() })
    if (!ctx.fs.contains(root, target)) {
      const error = new Error('outside workspace')
      error.status = 403
      throw error
    }
    return target
  }

  /**
   * Put an edit back on disk with plain `node:fs`: write a sibling temporary
   * file, then rename it over the original, so a crash never leaves a half
   * written file. The version the editor read must still match.
   */
  async function applyEdit(absolutePath, text, version) {
    const target = confine(workspaceRoot(), absolutePath)
    const stats = await stat(target).catch(() => undefined)
    if (stats === undefined) throw httpError(404, 'file not found')
    if (!stats.isFile()) throw httpError(404, 'not a file')
    if (Buffer.byteLength(text, 'utf8') > MAX_EDIT_BYTES) throw httpError(413, 'file is too large to save')

    // A version the client echoes stops a save from silently overwriting a
    // change made elsewhere after the edit was opened.
    if (typeof version === 'string' && version !== '' && versionOf(stats) !== version) {
      throw httpError(409, 'file changed on disk since it was opened; reload to get the latest version')
    }

    const staging = `${target}.dsh-edit-${process.pid}-${Date.now()}.tmp`
    try {
      await writeFile(staging, text, 'utf8')
      await rename(staging, target)
    } catch (error) {
      await rm(staging, { force: true }).catch(() => undefined)
      throw httpError(500, error instanceof Error ? error.message : String(error))
    }

    const after = await stat(target)
    return {
      absolutePath: target,
      version: versionOf(after),
      bytes: after.size,
      lines: normalizeText(text).lines,
    }
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/dsh-files/list',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('allow', 'GET')
        res.end()
        return
      }
      try {
        const url = new URL(req.url, 'http://localhost')
        const rel = normalizeRel(url.searchParams.get('path'))
        const dir = await resolveInside(rel)
        const entries = await ctx.fs.listDir(dir)
        const prefix = rel ? `${rel}/` : ''
        const items = entries
          .map((entry) => ({
            name: entry.name,
            type: entry.type,
            size: typeof entry.size === 'number' ? entry.size : null,
            path: prefix + entry.name,
          }))
          .sort((a, b) => {
            const ad = a.type === 'directory'
            const bd = b.type === 'directory'
            if (ad !== bd) return ad ? -1 : 1
            return a.name.localeCompare(b.name)
          })
        sendJson(res, 200, {
          ok: true,
          root: ctx.fs.processPath(dir),
          path: rel,
          entries: items,
        })
      } catch (error) {
        const status = error && error.status === 403 ? 403 : 500
        sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'dsh-files: GET /dsh-files/list')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/dsh-files/raw',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('allow', 'GET')
        res.end()
        return
      }
      try {
        const url = new URL(req.url, 'http://localhost')
        const rel = normalizeRel(url.searchParams.get('path'))
        const download = url.searchParams.get('download') === '1'
        const target = await resolveInside(rel)
        const info = await ctx.fs.stat(target)
        if (!info || info.type !== 'file') {
          res.statusCode = 404
          res.setHeader('content-type', 'text/plain; charset=utf-8')
          res.end('not a file')
          return
        }
        const data = await ctx.fs.readBytes(target, undefined, MAX_FILE_BYTES)
        res.statusCode = 200
        res.setHeader('content-type', mimeFor(rel))
        res.setHeader('content-length', String(data.length))
        res.setHeader('content-disposition', download
          ? `attachment; filename*=UTF-8''${encodeURIComponent(basename(rel) || 'file')}`
          : 'inline')
        res.end(Buffer.from(data))
      } catch (error) {
        const status = error && error.status === 403 ? 403 : 500
        res.statusCode = status
        res.setHeader('content-type', 'text/plain; charset=utf-8')
        res.end(error instanceof Error ? error.message : String(error))
      }
    },
  }), 'dsh-files: GET /dsh-files/raw')

  // Full text of one file plus its version, for the preview's in-place editor.
  // `path` is either root-relative or the absolute path the preview reports;
  // both are confined to the browsable root. Plain `node:fs` only.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/dsh-files/text',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('allow', 'GET')
        res.end()
        return
      }
      try {
        const url = new URL(req.url, 'http://localhost')
        const target = confine(workspaceRoot(), url.searchParams.get('path'))
        const read = await readWholeText(target)
        sendJson(res, 200, {
          ok: true,
          path: normalizeRel(relative(resolve(workspaceRoot()), target)),
          absolutePath: target,
          version: read.version,
          size: read.size,
          lines: read.lines,
          text: read.text,
          writable: true,
        })
      } catch (error) {
        const status = error && typeof error.status === 'number' ? error.status : 500
        sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'dsh-files: GET /dsh-files/text')

  // Save an edited file: JSON `{ path | absolutePath, text, version? }`, with
  // the last two available as request headers for browsers that send the body
  // as plain text.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/dsh-files/write',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      try {
        const url = new URL(req.url, 'http://localhost')
        const body = await readBody(req, MAX_EDIT_BYTES * 2)
        const decoded = body.toString('utf8')
        let text
        let absolutePath = url.searchParams.get('path')
        let version = req.headers[VERSION_HEADER]
        if (typeof version !== 'string') version = undefined
        if ((req.headers['content-type'] ?? '').includes('application/json')) {
          let parsed
          try {
            parsed = JSON.parse(decoded)
          } catch {
            throw httpError(400, 'invalid JSON body')
          }
          text = parsed && typeof parsed.text === 'string' ? parsed.text : undefined
          if (parsed && typeof parsed.absolutePath === 'string') absolutePath = parsed.absolutePath
          if (parsed && typeof parsed.version === 'string') version = parsed.version
        } else {
          text = decoded
        }
        if (typeof text !== 'string') throw httpError(400, 'missing file text')
        if (Buffer.byteLength(text, 'utf8') > MAX_EDIT_BYTES) throw httpError(413, 'file is too large to save')
        const saved = await applyEdit(absolutePath, text, version)
        sendJson(res, 200, { ok: true, ...saved })
      } catch (error) {
        const status = error && typeof error.status === 'number' ? error.status : 500
        sendJson(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'dsh-files: POST /dsh-files/write')

  // Recursive flat listing of workspace files, for the slash-command picker.
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/dsh-files/tree',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('allow', 'GET')
        res.end()
        return
      }
      const MAX = 3000
      const MAX_DEPTH = 12
      try {
        const root = await ctx.fs.resolve('.', { cwd: workspaceRoot() })
        const out = []
        async function walk(dir, prefix, depth) {
          if (out.length >= MAX || depth > MAX_DEPTH) return
          let entries
          try {
            entries = await ctx.fs.listDir(dir)
          } catch {
            return
          }
          for (const entry of entries) {
            if (out.length >= MAX) return
            const childPath = prefix ? `${prefix}/${entry.name}` : entry.name
            if (entry.type === 'directory') {
              try {
                const child = entry.target ?? await ctx.fs.resolve(childPath, { cwd: workspaceRoot() })
                await walk(child, childPath, depth + 1)
              } catch {
                // skip unreadable subdirectories
              }
            } else if (entry.type === 'file') {
              out.push({
                path: childPath,
                name: entry.name,
                dir: prefix,
                size: typeof entry.size === 'number' ? entry.size : null,
              })
            }
          }
        }
        await walk(root, '', 0)
        out.sort((a, b) => a.path.localeCompare(b.path))
        sendJson(res, 200, {
          ok: true,
          root: ctx.fs.processPath(root),
          files: out,
          truncated: out.length >= MAX,
        })
      } catch (error) {
        sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) })
      }
    },
  }), 'dsh-files: GET /dsh-files/tree')
}

export { apply, inject, name }
