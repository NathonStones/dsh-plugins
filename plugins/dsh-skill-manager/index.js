/**
 * Host half of the skill-manager bundle.
 *
 * Reads the skill catalog from the same registry the `/` menu uses: a live
 * Agent's preset-scoped `skills` service when one exists, otherwise the host
 * registry observed through the default preset scope. It flips one invocation
 * flag at a time by rewriting the matching frontmatter line in `SKILL.md` (or a
 * flat `<name>.md`), verifies the rewrite against a fresh catalog read, and
 * rolls back when the catalog does not agree.
 *
 * Cache invalidation uses a zero-skill control provider registered into the
 * same registry: `ctx.skills` hands `invalidate()` only to the owner of a
 * registration, and a provider that reports no candidates leaves every other
 * catalog untouched while still clearing the registry-wide cache.
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'

const name = 'skill-manager'
const inject = ['webServer', 'connection', 'skills']

const CONTROL_PROVIDER = 'skill-manager-control'
const MENU_KEY = 'user-invocable'
const MODEL_KEY = 'disable-model-invocation'

/** Locate the frontmatter block: opening line, header range, and body start. */
function frontmatterRange(text) {
  const open = /^---[ \t]*\r?\n/.exec(text)
  if (!open) return null
  const headerStart = open[0].length
  let lineStart = headerStart
  for (;;) {
    const newline = text.indexOf('\n', lineStart)
    const lineEnd = newline === -1 ? text.length : newline
    const line = text.slice(lineStart, lineEnd).replace(/\r$/, '')
    if (/^---[ \t]*$/.test(line)) {
      return { headerStart, headerEnd: lineStart, bodyStart: newline === -1 ? text.length : newline + 1 }
    }
    if (newline === -1) return null
    lineStart = newline + 1
  }
}

function readHeader(text, range) {
  const raw = text.slice(range.headerStart, range.headerEnd)
  return {
    eol: raw.includes('\r\n') ? '\r\n' : '\n',
    trailing: raw.endsWith('\n'),
    lines: raw === '' ? [] : raw.replace(/\r?\n$/, '').split(/\r?\n/),
  }
}

function joinHeader(header) {
  if (header.lines.length === 0) return ''
  return header.lines.join(header.eol) + (header.trailing ? header.eol : '')
}

/** Replace or remove one top-level frontmatter key; a null value removes it. */
function setHeaderKey(lines, key, value) {
  const matcher = new RegExp('^' + key + '\\s*:')
  const index = lines.findIndex((line) => matcher.test(line))
  if (value === null) {
    if (index !== -1) lines.splice(index, 1)
    return
  }
  const next = key + ': ' + value
  if (index !== -1) {
    lines[index] = next
    return
  }
  const nameAt = lines.findIndex((line) => /^name\s*:/.test(line))
  if (nameAt !== -1) lines.splice(nameAt + 1, 0, next)
  else lines.unshift(next)
}

function headerValue(lines, key) {
  const matcher = new RegExp('^' + key + '\\s*:')
  const line = lines.find((entry) => matcher.test(entry))
  if (line === undefined) return undefined
  let value = line.slice(line.indexOf(':') + 1).trim()
  if (value === '') return undefined
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1)
  }
  return value
}

function parseBoolean(value) {
  if (value === undefined) return undefined
  const lower = value.toLowerCase()
  if (lower === 'true' || lower === 'yes' || lower === 'on' || lower === '1') return true
  if (lower === 'false' || lower === 'no' || lower === 'off' || lower === '0') return false
  return undefined
}

function flagsOf(lines) {
  return {
    menuVisible: parseBoolean(headerValue(lines, MENU_KEY)) !== false,
    modelInvocable: parseBoolean(headerValue(lines, MODEL_KEY)) !== true,
  }
}

/**
 * Compute the rewritten file text for one toggle. Returns `{ ok, text }` or
 * `{ ok: false, error }`; it never touches the disk and refuses a rewrite that
 * would change the skill name or the other invocation flag.
 */
function applyToggle(source, field, enabled) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : ''
  const text = bom === '' ? source : source.slice(1)
  const range = frontmatterRange(text)
  if (range === null) return { ok: false, error: 'SKILL.md 缺少可解析的 frontmatter 块，无法在原文上改动' }
  const header = readHeader(text, range)
  const before = header.lines.slice()
  if (field === 'menuVisible') setHeaderKey(header.lines, MENU_KEY, enabled ? null : 'false')
  else setHeaderKey(header.lines, MODEL_KEY, enabled ? null : 'true')
  const next = text.slice(0, range.headerStart) + joinHeader(header) + text.slice(range.headerEnd)

  const nextRange = frontmatterRange(next)
  if (nextRange === null) return { ok: false, error: '改写后的 frontmatter 无法解析，已放弃保存' }
  const after = readHeader(next, nextRange).lines
  const beforeName = headerValue(before, 'name')
  const afterName = headerValue(after, 'name')
  if (beforeName !== afterName) return { ok: false, error: '技能名在改写中发生变化，已放弃保存' }
  const beforeFlags = flagsOf(before)
  const afterFlags = flagsOf(after)
  if (afterFlags[field] !== enabled) return { ok: false, error: '改写结果与请求的开关状态不一致，已放弃保存' }
  const other = field === 'menuVisible' ? 'modelInvocable' : 'menuVisible'
  if (afterFlags[other] !== beforeFlags[other]) return { ok: false, error: '改写会连带改变另一个开关，已放弃保存' }
  return { ok: true, text: bom + next }
}

/** Write through a sibling temp file so a partial write can never be visible. */
async function writeAtomic(file, content) {
  const directory = path.dirname(file)
  const temp = path.join(directory, '.' + path.basename(file) + '.skill-manager-' + process.pid + '-' + Date.now() + '.tmp')
  try {
    await fsp.writeFile(temp, content, 'utf8')
    await fsp.rename(temp, file)
  } catch (error) {
    await fsp.rm(temp, { force: true }).catch(() => {})
    throw error
  }
}

function isEditablePath(target) {
  if (typeof target !== 'string' || target === '') return false
  if (target.includes('.asar')) return false
  try {
    return fs.statSync(target).isFile()
  } catch {
    return false
  }
}

function summarize(skill) {
  const invocation = skill.invocation ?? {}
  return {
    name: skill.name,
    description: skill.description,
    whenToUse: skill.whenToUse,
    path: skill.path,
    source: skill.source,
    provider: skill.provider,
    menuVisible: invocation.userInvocable !== false,
    modelInvocable: invocation.modelInvocable !== false,
    editable: isEditablePath(skill.path),
  }
}

async function readJsonBody(req, limit = 64 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > limit) throw new Error('请求体超过 64 KB 上限')
    chunks.push(chunk)
  }
  if (total === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function apply(ctx, config) {
  const configuredCwd = config && typeof config.cwd === 'string' ? config.cwd : undefined
  /** Unique suffix for the transient control providers that clear catalog caches. */
  let controlSeq = 0

  const cwdFor = (live) => {
    if (configuredCwd !== undefined) return configuredCwd
    try {
      const fromSession = live && live.session && live.session.header ? live.session.header.cwd : undefined
      if (typeof fromSession === 'string' && fromSession !== '') return fromSession
    } catch {
      // Fall through to the working-directory service.
    }
    const workingDirectory = ctx.get('workingDirectory')
    if (workingDirectory && typeof workingDirectory.defaultDirectory === 'string') return workingDirectory.defaultDirectory
    return process.cwd()
  }

  /**
   * Resolve the registry a session actually sees. Mirrors the Session skill
   * catalog: a live Agent's preset-scoped `skills` service, else the host
   * registry read through the default preset's scope.
   */
  const resolveCatalog = async (requestedSessionId) => {
    const agents = ctx.get('agents')
    const presets = ctx.get('agentPresets')
    let live
    if (agents !== undefined && typeof agents.get === 'function') {
      try {
        if (typeof requestedSessionId === 'string' && requestedSessionId !== '') live = agents.get(requestedSessionId)
        if (live === undefined && typeof agents.list === 'function') live = agents.list()[0]
      } catch {
        live = undefined
      }
    }
    if (live !== undefined) {
      let registry = ctx.skills
      try {
        const scoped = presets && typeof presets.serviceFor === 'function' ? presets.serviceFor(live, 'skills') : undefined
        if (scoped !== undefined) registry = scoped
      } catch {
        registry = ctx.skills
      }
      return { registry, scope: live, cwd: cwdFor(live), release: async () => {} }
    }
    if (presets !== undefined && typeof presets.acquireScope === 'function') {
      try {
        const lease = await presets.acquireScope(undefined)
        return {
          registry: ctx.skills,
          scope: lease ? lease.key : undefined,
          cwd: cwdFor(undefined),
          release: async () => {
            try {
              if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose]()
            } catch {
              // The lease may already be released.
            }
          },
        }
      } catch {
        // Fall through to the host registry alone.
      }
    }
    return { registry: ctx.skills, scope: undefined, cwd: cwdFor(undefined), release: async () => {} }
  }

  /**
   * Clear one registry's catalog cache by registering a zero-skill provider and
   * disposing it again. Registration itself invalidates the cache, so the
   * returned scope holds the disposer rather than an invalidate handle; the
   * provider reports no candidates, so no catalog ever gains an entry.
   */
  const bumpCatalog = (registry) => {
    let dispose
    try {
      controlSeq += 1
      const providerName = CONTROL_PROVIDER + '-' + controlSeq
      dispose = registry.registerProvider(() => ({
        name: providerName,
        list: () => ({ candidates: [], complete: true }),
        get: () => undefined,
      }))
    } catch {
      dispose = undefined
    }
    return () => {
      try {
        if (typeof dispose === 'function') dispose()
      } catch {
        // The registry may already be disposed.
      }
    }
  }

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

  const fail = (res, status, message) => sendJson(res, status, { ok: false, error: message })
  const messageOf = (error) => (error instanceof Error ? error.message : String(error))

  const queryOf = (req) => {
    try {
      return new URL(req.url ?? '/', 'http://localhost').searchParams
    } catch {
      return new URLSearchParams()
    }
  }

  const readCatalog = async (catalog) => {
    const skills = await catalog.registry.list({ cwd: catalog.cwd, scope: catalog.scope })
    return skills.map(summarize).sort((left, right) => left.name.localeCompare(right.name))
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/skill-manager/list',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('allow', 'GET')
        res.end()
        return
      }
      const params = queryOf(req)
      const catalog = await resolveCatalog(params.get('sessionId') ?? undefined)
      try {
        sendJson(res, 200, { ok: true, cwd: catalog.cwd, skills: await readCatalog(catalog) })
      } catch (error) {
        fail(res, 500, messageOf(error))
      } finally {
        await catalog.release()
      }
    },
  }), 'skill-manager: GET /skill-manager/list')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/skill-manager/set',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      let payload
      try {
        payload = await readJsonBody(req)
      } catch (error) {
        fail(res, 400, messageOf(error))
        return
      }
      const skillName = typeof payload.name === 'string' ? payload.name : ''
      const field = payload.field === 'menuVisible' ? 'menuVisible' : payload.field === 'modelInvocable' ? 'modelInvocable' : null
      const enabled = payload.value === true ? true : payload.value === false ? false : null
      if (skillName === '' || field === null || enabled === null) {
        fail(res, 400, '参数不完整：需要 name、field（menuVisible|modelInvocable）与布尔 value')
        return
      }
      const catalog = await resolveCatalog(typeof payload.sessionId === 'string' ? payload.sessionId : undefined)
      try {
        const before = await readCatalog(catalog)
        const skill = before.find((entry) => entry.name === skillName)
        if (skill === undefined) {
          fail(res, 404, '技能目录里没有名为 ' + skillName + ' 的技能（可能已被删除或改名）')
          return
        }
        if (skill.editable !== true) {
          fail(res, 409, '该技能不可编辑：它来自程序包内部或不在磁盘上')
          return
        }
        const original = await fsp.readFile(skill.path, 'utf8')
        const edit = applyToggle(original, field, enabled)
        if (edit.ok !== true) {
          fail(res, 422, edit.error)
          return
        }
        if (edit.text === original) {
          sendJson(res, 200, { ok: true, unchanged: true, skill })
          return
        }
        await writeAtomic(skill.path, edit.text)
        const release = bumpCatalog(catalog.registry)
        let after
        try {
          after = await readCatalog(catalog)
        } finally {
          release()
        }
        const updated = after.find((entry) => entry.name === skillName)
        const applied = updated !== undefined && (field === 'menuVisible'
          ? updated.menuVisible === enabled
          : updated.modelInvocable === enabled)
        if (!applied) {
          await writeAtomic(skill.path, original)
          const undo = bumpCatalog(catalog.registry)
          try {
            await readCatalog(catalog)
          } finally {
            undo()
          }
          fail(res, 500, '文件已写入但技能目录没有按预期刷新，已回滚原文件')
          return
        }
        sendJson(res, 200, { ok: true, skill: updated })
      } catch (error) {
        fail(res, 500, messageOf(error))
      } finally {
        await catalog.release()
      }
    },
  }), 'skill-manager: POST /skill-manager/set')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/skill-manager/refresh',
    handler: async (req, res) => {
      if (rejected(req, res)) return
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'POST')
        res.end()
        return
      }
      const catalog = await resolveCatalog(queryOf(req).get('sessionId') ?? undefined)
      try {
        const release = bumpCatalog(catalog.registry)
        try {
          sendJson(res, 200, { ok: true, cwd: catalog.cwd, skills: await readCatalog(catalog) })
        } finally {
          release()
        }
      } catch (error) {
        fail(res, 500, messageOf(error))
      } finally {
        await catalog.release()
      }
    },
  }), 'skill-manager: POST /skill-manager/refresh')
}

export { apply, inject, name, applyToggle, frontmatterRange }