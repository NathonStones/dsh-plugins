window.__ModuleLoader__.load({
  id: '@local/dsh-files',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const LIST = 'dsh-files/list'
    const RAW = 'dsh-files/raw'
    const TEXT = 'dsh-files/text'
    const WRITE = 'dsh-files/write'

    /** Suffixes the preview's in-place editor opens; anything else stays read-only. */
    const EDITABLE = /\.(md|markdown|txt|text|log|csv|tsv|json|jsonc|ya?ml|toml|ini|conf|cfg|env|xml|svg|html?|css|scss|less|js|mjs|cjs|jsx|ts|mts|cts|tsx|vue|svelte|py|rb|go|rs|java|kt|kts|c|h|cpp|hpp|cs|php|sh|bash|zsh|ps1|bat|cmd|sql|lua|r|swift|gradle|properties|gitignore)$/i

    const css = [
      '.df-root{box-sizing:border-box;padding:16px 20px;font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;max-width:900px}',
      '.df-root *,.df-root *::before,.df-root *::after{box-sizing:border-box}',
      '.df-title{font-size:16px;font-weight:600;margin:0 0 4px}',
      '.df-sub{color:var(--dsw-alias-label-secondary);font-size:12px;margin:0 0 12px;word-break:break-all}',
      '.df-crumb{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 10px}',
      '.df-crumb button{font:inherit;font-size:12px;color:var(--dsw-alias-label-primary);background:transparent;border:1px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-sm);padding:2px 8px;cursor:pointer}',
      '.df-crumb .df-cur{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.df-row{display:flex;align-items:center;gap:10px;padding:7px 8px;border-bottom:1px solid var(--dsw-alias-border-l4)}',
      '.df-row.df-dir{cursor:pointer}',
      '.df-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.df-name.df-dirname{font-weight:500}',
      '.df-size{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums}',
      '.df-actions{flex:none;display:flex;gap:6px}',
      '.df-actions a{display:inline-flex;align-items:center;justify-content:center;width:24px;height:22px;padding:0;line-height:0;text-decoration:none;border-radius:var(--dsw-radius-sm);border:1px solid var(--dsw-alias-border-l4);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-interactive-bg-hover)}',
      '.df-actions a:hover{color:var(--dsw-alias-label-primary)}',
      '.df-actions a.df-dl{border-color:var(--dsw-alias-brand, #0f6b5f);color:var(--dsw-alias-brand, #0f6b5f)}',
      '.df-actions a svg{display:block;width:14px;height:14px}',
      '.df-empty{color:var(--dsw-alias-label-secondary);padding:12px 0}',
      '.df-error{color:var(--dsw-alias-label-danger, #c0392b);padding:12px 0}',
      '.df-hdr-dl{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:22px;padding:0;line-height:0;text-decoration:none;border-radius:var(--dsw-radius-sm);border:1px solid var(--dsw-alias-brand,#0f6b5f);color:var(--dsw-alias-brand,#0f6b5f);background:transparent;white-space:nowrap}',
      '.df-hdr-dl:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.df-hdr-dl svg{display:block;width:14px;height:14px}',
      '.df-ed-toggle{flex:none;display:inline-flex;align-items:center;justify-content:center;line-height:0;width:24px;height:22px;padding:0;border-radius:var(--dsw-radius-sm);border:1px solid var(--dsw-alias-border-l4);color:var(--dsw-alias-label-secondary);background:transparent;white-space:nowrap;cursor:pointer;font-family:inherit}',
      '.df-ed-toggle:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.df-ed-toggle.df-ed-on{border-color:var(--dsw-alias-brand,#0f6b5f);color:var(--dsw-alias-brand,#0f6b5f)}',
      '.df-ed-toggle:disabled{opacity:.45;cursor:not-allowed}',
      '.df-ed-root{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary,#1b1b1b);font-family:var(--dsw-font-family,ui-monospace,Menlo,Consolas,monospace)}',
      '.df-ed-root *{box-sizing:border-box}',
      '.df-ed-bar{flex:none;display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l4,#e5e5e5);font-size:12px;font-family:var(--dsw-font-family);flex-wrap:wrap}',
      '.df-ed-name{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46%;display:inline-flex;align-items:center;gap:5px}',
      '.df-ed-name-icon{display:inline-flex;flex:none;color:var(--dsw-alias-label-secondary)}',
      '.df-ed-name-icon svg{display:block;width:12px;height:12px}',
      '.df-ed-state{color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap}',
      '.df-ed-state.df-ed-dirty{color:var(--dsw-alias-label-warning,#b7791f)}',
      '.df-ed-state.df-ed-error{color:var(--dsw-alias-label-danger,#c0392b);white-space:normal;max-width:100%}',
      '.df-ed-spacer{flex:1}',
      // Icon-only toolbar buttons: square, quiet by default, brand-tinted when
      // active (wrap on) or primary (save). Labels live in title/aria-label.
      '.df-ed-iconbtn{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:22px;padding:0;line-height:0;border-radius:var(--dsw-radius-sm);border:1px solid var(--dsw-alias-border-l3,#ccc);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-family:inherit}',
      '.df-ed-iconbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.df-ed-iconbtn:disabled{opacity:.4;cursor:not-allowed}',
      '.df-ed-iconbtn.df-ed-iconon{border-color:var(--dsw-alias-brand,#0f6b5f);color:var(--dsw-alias-brand,#0f6b5f)}',
      '.df-ed-iconbtn.df-ed-iconprimary{border-color:var(--dsw-alias-brand,#0f6b5f);background:var(--dsw-alias-brand,#0f6b5f);color:#fff}',
      '.df-ed-iconbtn.df-ed-iconprimary:hover:not(:disabled){background:var(--dsw-alias-brand,#0f6b5f);color:#fff;opacity:.9}',
      '.df-ed-iconbtn svg{display:block;width:14px;height:14px}',
      '.df-ed-spin{display:block;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:df-ed-rotate .7s linear infinite}',
      // Soft wrap by default: long lines stay inside the pane instead of
      // forcing a horizontal scroll. `.df-ed-nowrap` is the opt-out.
      '.df-ed-area{flex:1;min-height:0;width:100%;margin:0;padding:10px 12px;border:0;outline:none;resize:none;background:transparent;color:inherit;font:inherit;font-size:12.5px;line-height:1.6;tab-size:2;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word}',
      '.df-ed-area.df-ed-nowrap{white-space:pre;overflow-wrap:normal;word-break:normal;overflow-x:auto}',
      '.df-ed-area:focus{outline:none}',
      '.df-ed-toggle svg{display:block;width:14px;height:14px}',
      // Keyframes last: a rule after them would be fragile in a build that
      // reorders or scopes declarations.
      '@keyframes df-ed-rotate{to{transform:rotate(360deg)}}',
    ].join('\n')

    if (typeof document !== 'undefined') {
      const tagId = '@local/dsh-files/style'
      if (document.querySelector('style[data-plugin-css="' + tagId + '"]') === null) {
        const tag = document.createElement('style')
        tag.dataset.plugin = '@local/dsh-files'
        tag.dataset.pluginCss = tagId
        tag.textContent = css
        document.head.appendChild(tag)
      }
    }

    function fmtSize(n) {
      if (n === null || n === undefined) return ''
      if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB'
      if (n >= 1024) return (n / 1024).toFixed(0) + ' KB'
      return n + ' B'
    }

    function rawUrl(path, download) {
      return RAW + '?path=' + encodeURIComponent(path) + (download ? '&download=1' : '')
    }

    function ServerFileIcon() {
      return h('svg', { width: '1em', height: '1em', viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z',
        }),
      )
    }

    /** Pencil glyph: the header button that opens the in-place editor. */
    function PencilIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l10.932-10.93Zm0 0L19.5 7.125',
        }),
      )
    }

    /** Eye glyph: shown while the editor is open, meaning "back to preview". */
    function EyeIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.964-7.178Z',
        }),
        h('circle', { cx: 12, cy: 12, r: 3, stroke: 'currentColor', strokeWidth: 1.7 }),
      )
    }

    /** Arrow in a circle: reload the file from disk, discarding local edits. */
    function ReloadIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M16.023 9.348h4.992V4.356m-4.992 0a9 9 0 1 1-3.11 1.94',
        }),
      )
    }

    /**
     * Floppy disk: save the current buffer back to disk. Deliberately distinct
     * from {@link DownloadIcon} — both would otherwise be a downward arrow.
     */
    function SaveIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M6.75 3.75h8.69c.597 0 1.169.237 1.591.659l2.559 2.559a2.25 2.25 0 0 1 .659 1.591v9.69a2.25 2.25 0 0 1-2.25 2.25H6.75a2.25 2.25 0 0 1-2.25-2.25V6a2.25 2.25 0 0 1 2.25-2.25Z',
        }),
        // the raised label area on top
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M8.25 3.75v4.5h7.5v-4.5',
        }),
        // the shutter at the bottom
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M8.25 12.75h7.5v7.5h-7.5z',
        }),
      )
    }

    /** Cross: close the editor and return to the preview. */
    function CloseIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M6 6l12 12M18 6 6 18',
        }),
      )
    }

    /** Wavy line: soft-wrap is on. */
    function WrapIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M3.75 6.75h16.5M3.75 12h11.25a3.75 3.75 0 1 1 0 7.5H12m0 0 2.25-2.25M12 19.5l2.25 2.25M3.75 17.25h3',
        }),
      )
    }

    /** Straight line with an arrow: no wrap, long lines scroll sideways. */
    function NoWrapIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M3.75 6.75h16.5M3.75 12h13.5m0 0 2.25-2.25M17.25 12l2.25 2.25M3.75 17.25h16.5',
        }),
      )
    }

    /** Arrow into a tray: download this file. */
    function DownloadIcon() {
      return h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none' },
        h('path', {
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          d: 'M12 3.75v10.5m0 0 3.75-3.75M12 14.25 8.25 10.5M4.5 15.75v2.25a2.25 2.25 0 0 0 2.25 2.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-2.25',
        }),
      )
    }

    function HeaderDownload(props) {
      const path = props && (props.absolutePath || props.path)
      if (!path || typeof path !== 'string') return null
      return h('a', {
        className: 'df-hdr-dl',
        href: rawUrl(path, true),
        target: '_blank',
        rel: 'noopener',
        title: '下载',
        'aria-label': '下载',
      }, h(DownloadIcon))
    }

    /** Whether the in-place editor handles this file. */
    function editablePath(path) {
      return typeof path === 'string' && EDITABLE.test(path)
    }

    /**
     * Whether the preview reported a usable absolute path. The owner prop is
     * supposed to carry one; a bare basename cannot be resolved by the host,
     * so the editor says so plainly instead of failing on a server error.
     */
    function absolutePathOk(path) {
      return /^([A-Za-z]:[\\/]|\/)/.test(path)
    }

    async function jsonOf(response) {
      let payload
      try {
        payload = await response.json()
      } catch {
        throw new Error(`HTTP ${response.status}`)
      }
      if (!response.ok || payload.ok !== true) throw new Error(payload && payload.error ? payload.error : `HTTP ${response.status}`)
      return payload
    }

    /**
     * Read one file's text for editing. `absolutePath` is the exact file the
     * preview shows; the host confines it to the browsable root.
     */
    async function openText(absolutePath) {
      const query = new URLSearchParams({ path: absolutePath })
      const res = await fetch(TEXT + '?' + query.toString(), { headers: { accept: 'application/json' } })
      return jsonOf(res)
    }

    async function saveText(absolutePath, text, version) {
      const res = await fetch(WRITE, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ absolutePath, text, version }),
      })
      return jsonOf(res)
    }

    /** The editor: a plain textarea over the file, saved back atomically. */
    function Editor(props) {
      const path = props.path
      const [doc, setDoc] = React.useState(null)
      const [draft, setDraft] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      // Soft wrap on by default: prose and long lines stay readable in a narrow
      // pane. The bar's toggle flips it off for column-aligned source.
      const [wrap, setWrap] = React.useState(true)
      const areaRef = React.useRef(null)
      const docRef = React.useRef(null)
      const draftRef = React.useRef('')

      docRef.current = doc
      draftRef.current = draft
      const dirty = doc !== null && draft !== doc.text
      const name = String(path).replace(/\\/g, '/').split('/').pop() || path

      const load = React.useCallback(() => {
        setBusy(true)
        setError(null)
        setNotice(null)
        if (!absolutePathOk(path)) {
          setBusy(false)
          setError('预览没有给出文件的绝对路径（当前只拿到「' + path + '」），无法定位磁盘上的文件')
          return
        }
        openText(path).then((payload) => {
          setDoc(payload)
          setDraft(payload.text)
          setBusy(false)
          if (areaRef.current) areaRef.current.focus()
        }).catch((err) => {
          setBusy(false)
          setError(err && err.message ? err.message : String(err))
        })
      }, [path])

      const save = React.useCallback(() => {
        const current = docRef.current
        if (current === null) return
        setBusy(true)
        setError(null)
        setNotice(null)
        saveText(path, draftRef.current, current.version).then((payload) => {
          setDoc({ ...current, version: payload.version, size: payload.bytes, lines: payload.lines, text: draftRef.current })
          setBusy(false)
          setNotice('已保存 ' + new Date().toLocaleTimeString())
        }).catch((err) => {
          setBusy(false)
          setError(err && err.message ? err.message : String(err))
        })
      }, [path])

      // Mount once per file: fetch the text the first time the editor opens.
      React.useEffect(() => { load() }, [load])

      // Ctrl/Cmd+S saves; Escape leaves the editor (confirming unsaved edits).
      React.useEffect(() => {
        const onKey = (ev) => {
          if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
            ev.preventDefault()
            ev.stopPropagation()
            save()
            return
          }
          if (ev.key === 'Escape') props.onClose()
        }
        window.addEventListener('keydown', onKey, true)
        return () => window.removeEventListener('keydown', onKey, true)
      }, [save, props.onClose])

      const close = () => {
        if (dirty && !window.confirm('有未保存的修改，确定关闭编辑器？')) return
        props.onClose()
      }

      const onAreaKey = (ev) => {
        if (ev.key !== 'Tab' || !areaRef.current) return
        ev.preventDefault()
        const area = areaRef.current
        const start = area.selectionStart
        const end = area.selectionEnd
        const next = draftRef.current.slice(0, start) + '  ' + draftRef.current.slice(end)
        setDraft(next)
        requestAnimationFrame(() => {
          area.selectionStart = area.selectionEnd = start + 2
        })
      }

      const stateText = error !== null
        ? (doc === null ? '读取失败：' : '保存失败：') + error
        : doc === null
          ? '读取中…'
          : draft !== doc.text
            ? '未保存修改'
            : notice
              ? notice
              : doc.writable
                ? '已保存 · ' + (doc.lines ?? 0) + ' 行'
                : '只读：该文件不在可写工作区内'

      return h('div', { className: 'df-ed-root', onClick: (ev) => ev.stopPropagation() },
        h('div', { className: 'df-ed-bar' },
          h('span', { className: 'df-ed-name', title: path },
            h('span', { className: 'df-ed-name-icon' }, h(PencilIcon)),
            name,
          ),
          h('span', {
            className: 'df-ed-state' + (error !== null ? ' df-ed-error' : dirty ? ' df-ed-dirty' : ''),
          }, stateText),
          h('span', { className: 'df-ed-spacer' }),
          h('button', {
            type: 'button',
            className: 'df-ed-iconbtn' + (wrap ? ' df-ed-iconon' : ''),
            onClick: () => setWrap((value) => !value),
            title: wrap ? '自动换行：开（点击关闭）' : '自动换行：关（点击开启）',
            'aria-label': wrap ? '关闭自动换行' : '开启自动换行',
            'aria-pressed': wrap,
          }, wrap ? h(WrapIcon) : h(NoWrapIcon)),
          h('button', {
            type: 'button',
            className: 'df-ed-iconbtn',
            disabled: busy,
            onClick: load,
            title: '重新载入（丢弃未保存的修改）',
            'aria-label': '重新载入',
          }, h(ReloadIcon)),
          h('button', {
            type: 'button',
            className: 'df-ed-iconbtn df-ed-iconprimary',
            disabled: busy || doc === null || !dirty || doc.writable === false,
            onClick: save,
            title: '保存（Ctrl/Cmd + S）',
            'aria-label': '保存',
          }, busy ? h('span', { className: 'df-ed-spin' }) : h(SaveIcon)),
          h('button', {
            type: 'button',
            className: 'df-ed-iconbtn',
            onClick: close,
            title: '关闭编辑器',
            'aria-label': '关闭编辑器',
          }, h(CloseIcon)),
        ),
        h('textarea', {
          ref: areaRef,
          className: 'df-ed-area' + (wrap ? '' : ' df-ed-nowrap'),
          value: draft,
          spellCheck: false,
          wrap: wrap ? 'soft' : 'off',
          disabled: doc === null,
          onChange: (ev) => setDraft(ev.target.value),
          onKeyDown: onAreaKey,
          placeholder: doc === null && error === null ? '读取中…' : '',
        }),
      )
    }

    /**
     * One document-header control: 「编辑」 opens the in-place editor over the
     * preview pane; it flips to 「预览」 while the editor is open. The owner prop
     * `absolutePath` is the exact file the preview is showing.
     */
    function DocumentEditAction(props) {
      const path = props && (props.absolutePath || props.path)
      const [open, setOpen] = React.useState(false)
      const host = React.useRef(null)
      const close = React.useCallback(() => setOpen(false), [])
      if (!path || typeof path !== 'string' || !editablePath(path)) return null

      // The editor floats over the preview's own pane, so the tab around it
      // stays live and closes it along with the tab.
      const place = (node) => {
        host.current = node
        if (node === null || open) return
        let anchor = node
        for (let i = 0; i < 12 && anchor.parentElement !== null; i += 1) {
          anchor = anchor.parentElement
          const rect = anchor.getBoundingClientRect()
          if (rect.width >= 320 && rect.height >= 240) break
        }
        if (getComputedStyle(anchor).position === 'static') anchor.style.position = 'relative'
        anchor.appendChild(node)
      }

      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'df-ed-toggle' + (open ? ' df-ed-on' : ''),
          onClick: () => setOpen((value) => !value),
          title: open ? '返回预览' : '编辑这个文件',
          'aria-label': open ? '返回预览' : '编辑这个文件',
          'aria-pressed': open,
        }, open ? h(EyeIcon) : h(PencilIcon)),
        h('div', { ref: place, style: { display: 'contents' } },
          open ? h(Editor, { path, onClose: close }) : null),
      )
    }

    /**
     * Hierarchical server-file browser, rendered as a plain-DOM modal.
     * `pick(path)` is invoked when a file is chosen.
     */
    function openFileBrowser(ctx, sessionId) {
      const pick = (path) => {
        try {
          const actx = ctx.sessions.scope(sessionId)
          if (actx === undefined) return
          const conversation = actx.get('conversation')
          if (conversation === undefined) return
          const shell = conversation.input.for(actx)
          const span = shell.actions.captureInsertion()
          shell.actions.insertText('请读取这个文件：' + path, span)
        } catch (e) { /* ignore */ }
      }

      const FONT = 'var(--dsw-font-family, -apple-system,"Segoe UI","Microsoft YaHei",sans-serif)'
      const overlay = document.createElement('div')
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px'
      const dialog = document.createElement('div')
      dialog.style.cssText = 'background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-primary,#1b1b1b);border:1px solid var(--dsw-alias-border-l4,#e5e5e5);border-radius:12px;width:min(640px,100%);max-height:72vh;display:flex;flex-direction:column;overflow:hidden;font:14px/1.5 ' + FONT
      overlay.appendChild(dialog)

      const header = document.createElement('div')
      header.style.cssText = 'padding:12px 16px;border-bottom:1px solid var(--dsw-alias-border-l4,#eee);display:flex;align-items:center;justify-content:space-between'
      const title = document.createElement('div')
      title.textContent = '选择服务端文件'
      title.style.cssText = 'font-weight:600'
      const closeBtn = document.createElement('button')
      closeBtn.type = 'button'
      closeBtn.textContent = '✕'
      closeBtn.style.cssText = 'border:none;background:none;font-size:16px;cursor:pointer;color:var(--dsw-alias-label-secondary,#888);padding:2px 6px'
      header.appendChild(title)
      header.appendChild(closeBtn)

      const crumb = document.createElement('div')
      crumb.style.cssText = 'padding:8px 16px;border-bottom:1px solid var(--dsw-alias-border-l4,#eee);display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--dsw-alias-label-secondary,#888);min-height:36px'

      const listEl = document.createElement('div')
      listEl.style.cssText = 'overflow:auto;flex:1;padding:4px 0'

      dialog.appendChild(header)
      dialog.appendChild(crumb)
      dialog.appendChild(listEl)

      let path = ''
      const close = () => {
        overlay.remove()
        document.removeEventListener('keydown', onKey)
      }
      const onKey = (ev) => { if (ev.key === 'Escape') close() }
      document.addEventListener('keydown', onKey)
      closeBtn.addEventListener('click', close)
      overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close() })

      const btnStyle = 'border:1px solid var(--dsw-alias-border-l4,#ddd);background:transparent;border-radius:6px;padding:1px 8px;cursor:pointer;font-size:12px;color:var(--dsw-alias-label-primary,#333)'

      const load = async (p) => {
        listEl.innerHTML = '<div style="padding:12px 16px;color:var(--dsw-alias-label-secondary,#888)">读取中…</div>'
        crumb.innerHTML = ''
        try {
          const res = await fetch('dsh-files/list?path=' + encodeURIComponent(p || ''), { headers: { accept: 'application/json' } })
          const json = await res.json()
          if (json.ok !== true) throw new Error(json.error || '读取失败')
          path = json.path || ''

          const rootBtn = document.createElement('button')
          rootBtn.type = 'button'
          rootBtn.textContent = '根目录'
          rootBtn.style.cssText = btnStyle
          rootBtn.addEventListener('click', () => load(''))
          const upBtn = document.createElement('button')
          upBtn.type = 'button'
          upBtn.textContent = '⬅ 上一级'
          upBtn.style.cssText = btnStyle
          upBtn.addEventListener('click', () => {
            const parts = path.split('/').filter(Boolean)
            parts.pop()
            load(parts.join('/'))
          })
          const cur = document.createElement('span')
          cur.textContent = path ? '/' + path : '/'
          if (path) crumb.appendChild(rootBtn)
          if (path) crumb.appendChild(upBtn)
          crumb.appendChild(cur)

          listEl.innerHTML = ''
          const entries = json.entries || []
          const dirs = entries.filter((e) => e.type === 'directory')
          const files = entries.filter((e) => e.type !== 'directory')
          const renderRow = (e) => {
            const row = document.createElement('div')
            row.style.cssText = 'padding:8px 16px;cursor:pointer;display:flex;align-items:center;gap:8px;border-bottom:1px solid var(--dsw-alias-border-l4,#f2f2f2);white-space:nowrap;overflow:hidden'
            const icon = document.createElement('span')
            icon.style.cssText = 'flex:none'
            icon.textContent = e.type === 'directory' ? '📁' : '📄'
            const name = document.createElement('span')
            name.style.cssText = 'overflow:hidden;text-overflow:ellipsis;min-width:0'
            name.textContent = e.name
            const size = document.createElement('span')
            size.style.cssText = 'margin-left:auto;color:var(--dsw-alias-label-secondary,#999);font-size:11px;flex:none'
            size.textContent = e.type === 'directory' ? '' : fmtSize(e.size)
            row.appendChild(icon)
            row.appendChild(name)
            row.appendChild(size)
            row.addEventListener('click', () => {
              if (e.type === 'directory') load(e.path)
              else { pick(e.path); close() }
            })
            return row
          }
          dirs.forEach((e) => listEl.appendChild(renderRow(e)))
          files.forEach((e) => listEl.appendChild(renderRow(e)))
          if (entries.length === 0) {
            listEl.innerHTML = '<div style="padding:12px 16px;color:var(--dsw-alias-label-secondary,#888)">（空目录）</div>'
          }
        } catch (err) {
          listEl.innerHTML = '<div style="padding:12px 16px;color:var(--dsw-alias-label-danger,#c0392b)">读取失败：' + (err && err.message ? err.message : err) + '</div>'
        }
      }

      document.body.appendChild(overlay)
      load('')
    }

    function Panel() {
      const [state, setState] = React.useState({ loading: true, error: null, data: null, path: '' })

      const load = React.useCallback((path) => {
        setState((s) => ({ ...s, loading: true, error: null }))
        fetch(LIST + '?path=' + encodeURIComponent(path || ''), { headers: { accept: 'application/json' } })
          .then((res) => res.json())
          .then((json) => {
            if (json.ok !== true) throw new Error(json.error || '未知错误')
            setState({ loading: false, error: null, data: json, path: json.path || '' })
          })
          .catch((error) => setState((s) => ({ ...s, loading: false, error: error instanceof Error ? error.message : String(error) })))
      }, [])

      React.useEffect(() => { load('') }, [load])

      const up = () => {
        const p = (state.path || '').split('/').filter(Boolean).slice(0, -1).join('/')
        load(p)
      }

      if (state.loading) return h('div', { className: 'df-root' }, h('div', { className: 'df-empty' }, '正在读取…'))
      if (state.error) return h('div', { className: 'df-root' },
        h('h1', { className: 'df-title' }, '文件下载'),
        h('div', { className: 'df-error' }, '读取失败：' + state.error),
      )

      const data = state.data
      const entries = data && data.entries ? data.entries : []
      const path = state.path || ''

      return h('div', { className: 'df-root' },
        h('h1', { className: 'df-title' }, '文件下载'),
        h('p', { className: 'df-sub' }, data.root || ''),
        h('div', { className: 'df-crumb' },
          path ? h('button', { onClick: () => load('') }, '根目录') : null,
          path ? h('button', { onClick: up }, '上一级') : null,
          h('span', { className: 'df-cur' }, path ? '/' + path : '/'),
        ),
        entries.length === 0 ? h('div', { className: 'df-empty' }, '（空目录）') : null,
        entries.map((e) => h('div', { className: 'df-row' + (e.type === 'directory' ? ' df-dir' : ''), key: e.path,
          onClick: e.type === 'directory' ? () => load(e.path) : undefined },
          h('div', { className: 'df-name' + (e.type === 'directory' ? ' df-dirname' : '') },
            (e.type === 'directory' ? '📁 ' : '📄 ') + e.name),
          e.type !== 'directory' ? h('div', { className: 'df-size' }, fmtSize(e.size)) : null,
          e.type !== 'directory' ? h('div', { className: 'df-actions', onClick: (ev) => ev.stopPropagation() },
            h('a', {
              href: rawUrl(e.path, false),
              target: '_blank',
              rel: 'noopener',
              title: '预览',
              'aria-label': '预览',
            }, h(EyeIcon)),
            h('a', {
              className: 'df-dl',
              href: rawUrl(e.path, true),
              target: '_blank',
              rel: 'noopener',
              title: '下载',
              'aria-label': '下载',
            }, h(DownloadIcon)),
          ) : null,
        )),
      )
    }

    return {
      inject: ['slots', 'sessions', 'commandUi'],
      apply(ctx) {
        ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
          name: 'sidebar.right.tab.document.actions',
          id: 'dsh-files-download',
          // Sits beside the editor, after the official external-app control,
          // so the header reads: path · external app · download · edit · files.
          order: 10,
        }, HeaderDownload))

        // Every document tab's header: 「编辑」 opens an in-place text editor
        // over the preview, saving back through POST /dsh-files/write.
        ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
          name: 'sidebar.right.tab.document.actions',
          id: 'dsh-files-edit',
          order: 20,
        }, DocumentEditAction))

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-files',
          order: 35,
          label: () => '文件下载',
        }, Panel))

        // slash command /files: open a hierarchical server-file browser
        ctx.effect(() => ctx.commandUi.register({
          name: 'files',
          label: () => '服务端文件',
          description: () => '浏览并读取宿主上的文件',
          icon: ServerFileIcon,
          available: () => true,
          ui: {
            kind: 'action',
            run: (session) => openFileBrowser(ctx, session.sessionId),
          },
        }), 'dsh-files: /files command')
      },
    }
  },
})
