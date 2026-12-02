window.__ModuleLoader__.load({
  id: '@local/dsh-skill-manager',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const LIST = '/skill-manager/list'.slice(1)
    const SET = '/skill-manager/set'.slice(1)
    const REFRESH = '/skill-manager/refresh'.slice(1)

    const css = [
      '.sm-root{box-sizing:border-box;padding:16px 20px;font-family:var(--dsw-font-family);color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;max-width:980px}',
      '.sm-root *,.sm-root *::before,.sm-root *::after{box-sizing:border-box}',
      '.sm-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}',
      '.sm-title{font-size:16px;font-weight:600;margin:0 0 4px}',
      '.sm-sub{color:var(--dsw-alias-label-secondary);font-size:12px;margin:0}',
      '.sm-tools{display:flex;gap:8px;align-items:center;flex:none;margin-top:2px}',
      '.sm-search{background:transparent;color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);padding:4px 8px;font-size:12px;font-family:var(--dsw-font-family);width:180px;outline:none}',
      '.sm-search:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.sm-btn{background:transparent;color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm, 6px);padding:4px 10px;font-size:12px;font-family:var(--dsw-font-family);cursor:pointer;white-space:nowrap}',
      '.sm-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.sm-btn:disabled{opacity:.5;cursor:default}',
      '.sm-group{margin-top:20px}',
      '.sm-group-head{display:flex;align-items:baseline;gap:8px;margin:0 0 4px}',
      '.sm-group-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.sm-count{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.sm-row{display:flex;align-items:flex-start;gap:14px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md, 8px);margin-top:8px;background:var(--dsw-alias-bg-layer-1)}',
      '.sm-main{min-width:0;flex:1}',
      '.sm-name-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.sm-name{font-family:var(--dsw-font-family-mono, ui-monospace, monospace);font-weight:600;font-size:13px;word-break:break-all}',
      '.sm-badge{font-size:10px;line-height:14px;padding:1px 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l4);color:var(--dsw-alias-label-secondary);white-space:nowrap}',
      '.sm-desc{color:var(--dsw-alias-label-secondary);font-size:12px;margin-top:3px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
      '.sm-flags{display:flex;align-items:center;gap:16px;flex:none}',
      '.sm-flag{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;color:var(--dsw-alias-label-secondary);width:44px}',
      '.sm-switch{position:relative;width:32px;height:18px;padding:0;border-radius:999px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-interactive-bg-hover-solid);cursor:pointer;transition:background .15s ease,border-color .15s ease}',
      '.sm-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
      '.sm-switch:disabled{opacity:.45;cursor:default}',
      '.sm-knob{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground);transition:transform .15s ease}',
      '.sm-switch[aria-checked="true"] .sm-knob{transform:translateX(14px)}',
      '.sm-row-tools{display:flex;flex-direction:column;align-items:stretch;gap:6px;flex:none;width:96px}',
      '.sm-note{color:var(--dsw-alias-label-tertiary);font-size:11px;margin-top:14px}',
      '.sm-toast{margin-top:12px;padding:6px 10px;border-radius:var(--dsw-radius-sm, 6px);font-size:12px;border:1px solid var(--dsw-alias-border-l4)}',
      '.sm-toast-ok{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}',
      '.sm-toast-error{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}',
      '.sm-empty{color:var(--dsw-alias-label-secondary);padding:16px 0}',
    ].join('\n')

    if (typeof document !== 'undefined') {
      const tagId = '@local/dsh-skill-manager/style'
      if (document.querySelector('style[data-plugin-css="' + tagId + '"]') === null) {
        const tag = document.createElement('style')
        tag.dataset.plugin = '@local/dsh-skill-manager'
        tag.dataset.pluginCss = tagId
        tag.textContent = css
        document.head.appendChild(tag)
      }
    }

    const SOURCE_LABELS = {
      'user-dsh': '用户',
      'user-agents': '用户',
      'project-dsh': '项目',
      'project-agents': '项目',
      custom: '自定义',
      runtime: '运行时',
      bundled: '内置',
    }

    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    function sourceLabel(skill) {
      return SOURCE_LABELS[skill.source] || skill.provider || '未知'
    }

    async function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text)
        return
      }
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.top = '-1000px'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      document.body.removeChild(area)
    }

    function Switch(props) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': props.checked,
        'aria-label': props.label,
        title: props.title,
        disabled: props.disabled === true,
        className: 'sm-switch',
        onClick: () => props.onChange(!props.checked),
      }, h('span', { className: 'sm-knob' }))
    }

    function Row(props) {
      const skill = props.skill
      const busy = props.pending === skill.name + ':menuVisible' || props.pending === skill.name + ':modelInvocable'
      const menuBusy = props.pending === skill.name + ':menuVisible'
      const modelBusy = props.pending === skill.name + ':modelInvocable'
      const disabled = skill.editable !== true
      const copy = () => props.onCopy(skill)
      return h('div', { className: 'sm-row' },
        h('div', { className: 'sm-main' },
          h('div', { className: 'sm-name-line' },
            h('span', { className: 'sm-name' }, skill.name),
            h('span', { className: 'sm-badge' }, sourceLabel(skill)),
            disabled ? h('span', { className: 'sm-badge' }, '只读') : null,
          ),
          skill.description ? h('div', { className: 'sm-desc', title: skill.description }, skill.description) : null,
        ),
        h('div', { className: 'sm-flags' },
          h('div', { className: 'sm-flag' },
            h(Switch, {
              checked: skill.menuVisible,
              disabled: disabled || busy,
              label: skill.name + '：/ 菜单可见',
              title: disabled ? '内置技能不可编辑' : '控制是否出现在 / 菜单',
              onChange: (value) => props.onToggle(skill, 'menuVisible', value),
            }),
            h('span', null, menuBusy ? '…' : '菜单'),
          ),
          h('div', { className: 'sm-flag' },
            h(Switch, {
              checked: skill.modelInvocable,
              disabled: disabled || busy,
              label: skill.name + '：允许模型自动调用',
              title: disabled ? '内置技能不可编辑' : '控制模型能否自动加载这个技能',
              onChange: (value) => props.onToggle(skill, 'modelInvocable', value),
            }),
            h('span', null, modelBusy ? '…' : '模型'),
          ),
        ),
        h('div', { className: 'sm-row-tools' },
          h('button', { type: 'button', className: 'sm-btn', onClick: copy, title: '复制斜杠命令，粘贴到输入框即可调用' }, '复制 /' + skill.name),
        ),
      )
    }

    function Panel() {
      const [state, setState] = React.useState({ loading: true, error: null, skills: [] })
      const [query, setQuery] = React.useState('')
      const [pending, setPending] = React.useState(null)
      const [toast, setToast] = React.useState(null)
      const [reloading, setReloading] = React.useState(false)
      const toastTimer = React.useRef(null)

      const notify = React.useCallback((text, kind) => {
        setToast({ text, kind: kind || 'ok' })
        if (toastTimer.current !== null) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => {
          toastTimer.current = null
          setToast(null)
        }, 3600)
      }, [])

      React.useEffect(() => () => {
        if (toastTimer.current !== null) clearTimeout(toastTimer.current)
      }, [])

      const load = React.useCallback(async (announce) => {
        setState((previous) => ({ ...previous, loading: true, error: null }))
        try {
          const response = await fetch(LIST, { headers: { accept: 'application/json' } })
          const json = await response.json().catch(() => null)
          if (response.ok !== true || json === null || json.ok !== true) {
            throw new Error((json && json.error) || 'HTTP ' + response.status)
          }
          setState({ loading: false, error: null, skills: json.skills || [] })
          if (announce) notify('已重新扫描技能目录')
        } catch (error) {
          setState({ loading: false, error: messageOf(error), skills: [] })
        }
      }, [notify])

      React.useEffect(() => {
        load(false)
      }, [load])

      const refresh = async () => {
        setReloading(true)
        try {
          const response = await fetch(REFRESH, { method: 'POST', headers: { accept: 'application/json' } })
          const json = await response.json().catch(() => null)
          if (response.ok !== true || json === null || json.ok !== true) {
            throw new Error((json && json.error) || 'HTTP ' + response.status)
          }
          setState({ loading: false, error: null, skills: json.skills || [] })
          notify('已重新扫描技能目录')
        } catch (error) {
          notify(messageOf(error), 'error')
        } finally {
          setReloading(false)
        }
      }

      const onToggle = async (skill, field, value) => {
        setPending(skill.name + ':' + field)
        try {
          const response = await fetch(SET, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ name: skill.name, field, value }),
          })
          const json = await response.json().catch(() => null)
          if (response.ok !== true || json === null || json.ok !== true) {
            throw new Error((json && json.error) || 'HTTP ' + response.status)
          }
          setState((previous) => ({
            ...previous,
            skills: previous.skills.map((entry) => (entry.name === json.skill.name ? json.skill : entry)),
          }))
          const label = field === 'menuVisible'
            ? (value ? '已加入 / 菜单' : '已从 / 菜单隐藏')
            : (value ? '已允许模型自动调用' : '已禁止模型自动调用')
          notify(skill.name + '：' + label)
        } catch (error) {
          notify(messageOf(error), 'error')
        } finally {
          setPending(null)
        }
      }

      const onCopy = async (skill) => {
        try {
          await copyText('/' + skill.name)
          notify('已复制 /' + skill.name + '，粘贴到输入框即可调用')
        } catch (error) {
          notify('复制失败：' + messageOf(error), 'error')
        }
      }

      const skills = state.skills || []
      const keyword = query.trim().toLowerCase()
      const matches = (skill) => keyword === '' ||
        skill.name.toLowerCase().includes(keyword) ||
        (skill.description || '').toLowerCase().includes(keyword)
      const visible = skills.filter((skill) => skill.menuVisible && matches(skill))
      const hidden = skills.filter((skill) => !skill.menuVisible && matches(skill))

      return h('div', { className: 'sm-root' },
        h('div', { className: 'sm-head' },
          h('div', null,
            h('h1', { className: 'sm-title' }, '技能管理'),
            h('p', { className: 'sm-sub' }, '控制哪些技能出现在 / 菜单、哪些允许模型自动调用。改动直接写入 SKILL.md，保存后立即刷新技能目录。'),
          ),
          h('div', { className: 'sm-tools' },
            h('input', {
              className: 'sm-search',
              type: 'search',
              placeholder: '搜索技能…',
              value: query,
              onChange: (event) => setQuery(event.target.value),
            }),
            h('button', { type: 'button', className: 'sm-btn', disabled: reloading || state.loading, onClick: refresh }, reloading ? '扫描中…' : '重新扫描'),
          ),
        ),

        state.loading ? h('div', { className: 'sm-empty' }, '正在读取技能目录…') : null,
        state.error ? h('div', { className: 'sm-empty' }, '读取失败：' + state.error) : null,

        toast ? h('div', { className: 'sm-toast ' + (toast.kind === 'error' ? 'sm-toast-error' : 'sm-toast-ok'), role: 'status' }, toast.text) : null,

        !state.loading && !state.error && visible.length > 0
          ? h('div', { className: 'sm-group' },
              h('div', { className: 'sm-group-head' },
                h('span', { className: 'sm-group-title' }, '菜单可见（输入 / 即可选择）'),
                h('span', { className: 'sm-count' }, String(visible.length)),
              ),
              visible.map((skill) => h(Row, { key: skill.name, skill, pending, onToggle, onCopy })),
            )
          : null,

        !state.loading && !state.error && hidden.length > 0
          ? h('div', { className: 'sm-group' },
              h('div', { className: 'sm-group-head' },
                h('span', { className: 'sm-group-title' }, '已隐藏（不进 / 菜单，仍可被模型调用）'),
                h('span', { className: 'sm-count' }, String(hidden.length)),
              ),
              hidden.map((skill) => h(Row, { key: skill.name, skill, pending, onToggle, onCopy })),
            )
          : null,

        !state.loading && !state.error && visible.length === 0 && hidden.length === 0
          ? h('div', { className: 'sm-empty' }, keyword === '' ? '没有发现任何技能。' : '没有匹配 “' + query.trim() + '” 的技能。')
          : null,

        h('p', { className: 'sm-note' }, '「菜单」对应 frontmatter 的 user-invocable，「模型」对应 disable-model-invocation。内置技能来自程序包，无法编辑。'),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'skill-manager',
          order: 31,
          label: () => '技能管理',
        }, Panel))
      },
    }
  },
})