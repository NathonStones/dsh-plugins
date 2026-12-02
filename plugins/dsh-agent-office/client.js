window.__ModuleLoader__.load({
  id: '@local/dsh-agent-office',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const e = h;

    const SHAPE_COLOR = {
      robot: '#5b8def', fox: '#f6a06b', bunny: '#7cc7e8', frog: '#8cc56b',
      bear: '#d99a6c', owl: '#b18cd9', cat: '#f2c14e',
    };
    const WORKER_SHAPES = ['fox', 'bunny', 'frog', 'bear', 'owl', 'cat'];
    const SKIN = '#ffe3c8';
    const INK = '#3a342e'; // artwork only (dark eyes/pupils on the light avatar face)

    // Theme tokens: text / surface / border / status follow the host theme.
    const T = {
      text: 'var(--dsw-alias-label-primary)',
      text2: 'var(--dsw-alias-label-secondary)',
      surface: 'var(--dsw-alias-bg-layer-1)',
      border: 'var(--dsw-alias-border-l1)',
      border2: 'var(--dsw-alias-border-l2)',
      brand: 'var(--dsw-alias-brand-primary)',
      success: 'var(--dsw-alias-state-success-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      warn: 'var(--dsw-alias-state-warning-primary)',
    };

    const KIND = {
      user: { color: '#3b82f6', label: '用户' },
      tool: { color: '#8a7a6a', label: '工具' },
      'tool-result': { color: '#22a06b', label: '结果' },
      reply: { color: '#9a6fd0', label: '回复' },
      dispatch: { color: '#3b82f6', label: '派发' },
      handoff: { color: '#22a06b', label: '回收' },
      confirm: { color: 'var(--dsw-alias-state-warning-primary)', label: '待确认' },
      'confirm-done': { color: '#22a06b', label: '已回复' },
    };

    function truncate(text, n) {
      return typeof text === 'string' && text.length > n ? text.slice(0, n) + '…' : text;
    }

    // A token that flies along an arc from (x1,y1) to (x2,y2) once, then fades out.
    function flyingToken(key, x1, y1, x2, y2, color) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2 - 40;
      const path = 'M ' + x1 + ' ' + y1 + ' Q ' + mx + ' ' + my + ' ' + x2 + ' ' + y2;
      return e('circle', { key, r: 4.5, fill: color, opacity: 0 },
        e('animateMotion', { dur: '1.3s', path, fill: 'freeze' }),
        e('animate', { attributeName: 'opacity', values: '0;1;1;0', keyTimes: '0;.1;.7;1', dur: '1.3s', fill: 'freeze' }),
      );
    }

    function avatarShapes(shape, color) {
      const kids = [];
      kids.push(e('rect', { key: 'body', x: 8, y: 31, width: 24, height: 17, rx: 8, fill: color }));

      if (shape === 'robot') {
        kids.push(e('rect', { key: 'head', x: 9, y: 9, width: 22, height: 18, rx: 7, fill: color }));
        kids.push(e('rect', { key: 'screen', x: 13, y: 13, width: 14, height: 10, rx: 3, fill: '#eaf2ff' }));
        kids.push(e('circle', { key: 'e1', cx: 17, cy: 18, r: 1.4, fill: '#2f6fed' }));
        kids.push(e('circle', { key: 'e2', cx: 23, cy: 18, r: 1.4, fill: '#2f6fed' }));
        kids.push(e('line', { key: 'ant', x1: 20, y1: 9, x2: 20, y2: 3, stroke: color, strokeWidth: 2 }));
        kids.push(e('circle', { key: 'tip', cx: 20, cy: 2, r: 2.4, fill: '#ffd166' }));
      } else if (shape === 'frog') {
        kids.push(e('ellipse', { key: 'head', cx: 20, cy: 17, rx: 13, ry: 11, fill: color }));
        kids.push(e('circle', { key: 'eyel', cx: 13, cy: 8, r: 5, fill: '#ffffff' }));
        kids.push(e('circle', { key: 'eyer', cx: 27, cy: 8, r: 5, fill: '#ffffff' }));
        kids.push(e('circle', { key: 'p1', cx: 13, cy: 8, r: 2.2, fill: INK }));
        kids.push(e('circle', { key: 'p2', cx: 27, cy: 8, r: 2.2, fill: INK }));
        kids.push(e('path', { key: 'smile', d: 'M14 19 Q20 24 26 19', stroke: 'rgba(0,0,0,.3)', strokeWidth: 1.4, fill: 'none', strokeLinecap: 'round' }));
      } else if (shape === 'owl') {
        kids.push(e('circle', { key: 'head', cx: 20, cy: 19, r: 11, fill: color }));
        kids.push(e('polygon', { key: 'tuft1', points: '13,9 10,2 17,7', fill: color }));
        kids.push(e('polygon', { key: 'tuft2', points: '27,9 30,2 23,7', fill: color }));
        kids.push(e('circle', { key: 'eyel', cx: 15, cy: 18, r: 5.5, fill: '#ffffff' }));
        kids.push(e('circle', { key: 'eyer', cx: 25, cy: 18, r: 5.5, fill: '#ffffff' }));
        kids.push(e('circle', { key: 'p1', cx: 15, cy: 18, r: 2.2, fill: INK }));
        kids.push(e('circle', { key: 'p2', cx: 25, cy: 18, r: 2.2, fill: INK }));
        kids.push(e('polygon', { key: 'beak', points: '20,23 17,20 23,20', fill: '#f6a623' }));
      } else {
        kids.push(e('circle', { key: 'head', cx: 20, cy: 19, r: 10, fill: SKIN, stroke: 'rgba(0,0,0,.1)' }));
        kids.push(e('circle', { key: 'e1', cx: 16, cy: 19, r: 1.5, fill: INK }));
        kids.push(e('circle', { key: 'e2', cx: 24, cy: 19, r: 1.5, fill: INK }));

        if (shape === 'fox') {
          kids.push(e('polygon', { key: 'ear1', points: '11,11 12,2 18,8', fill: color }));
          kids.push(e('polygon', { key: 'ear2', points: '29,11 28,2 22,8', fill: color }));
          kids.push(e('ellipse', { key: 'muzzle', cx: 20, cy: 23, rx: 4.5, ry: 3, fill: '#ffffff' }));
          kids.push(e('circle', { key: 'nose', cx: 20, cy: 21, r: 1.1, fill: INK }));
        } else if (shape === 'bunny') {
          kids.push(e('ellipse', { key: 'ear1', cx: 14, cy: 7, rx: 3, ry: 9, fill: color }));
          kids.push(e('ellipse', { key: 'ear2', cx: 26, cy: 7, rx: 3, ry: 9, fill: color }));
          kids.push(e('circle', { key: 'nose', cx: 20, cy: 22, r: 1.2, fill: INK }));
        } else if (shape === 'bear') {
          kids.push(e('circle', { key: 'ear1', cx: 12, cy: 10, r: 4.5, fill: color }));
          kids.push(e('circle', { key: 'ear2', cx: 28, cy: 10, r: 4.5, fill: color }));
          kids.push(e('ellipse', { key: 'muzzle', cx: 20, cy: 23, rx: 5.5, ry: 4, fill: '#f3d9b8' }));
          kids.push(e('circle', { key: 'nose', cx: 20, cy: 21, r: 1.3, fill: INK }));
          kids.push(e('rect', { key: 'hat', x: 11, y: 3, width: 18, height: 5, rx: 2.5, fill: '#ffd166' }));
          kids.push(e('rect', { key: 'brim', x: 8, y: 6, width: 24, height: 2.5, rx: 1.2, fill: '#e8b13d' }));
        } else if (shape === 'cat') {
          kids.push(e('polygon', { key: 'ear1', points: '11,11 13,2 17,8', fill: color }));
          kids.push(e('polygon', { key: 'ear2', points: '29,11 27,2 23,8', fill: color }));
          kids.push(e('polygon', { key: 'nose', points: '20,22 18,19 22,19', fill: '#e8817f' }));
          kids.push(e('line', { key: 'w1', x1: 15, y1: 21, x2: 8, y2: 20, stroke: 'rgba(0,0,0,.25)', strokeWidth: 1 }));
          kids.push(e('line', { key: 'w2', x1: 25, y1: 21, x2: 32, y2: 20, stroke: 'rgba(0,0,0,.25)', strokeWidth: 1 }));
        }
      }
      return kids;
    }

    function deskGroup(key, name, shape, color, x, y, status) {
      const kids = [];
      if (status === 'working' || status === 'running') {
        kids.push(e('circle', {
          key: 'ring', cx: x, cy: y, r: 23, fill: 'none', stroke: T.brand, strokeWidth: 3,
          strokeLinecap: 'round',
        }, e('animate', { attributeName: 'opacity', values: '1;.45;1', dur: '1.2s', repeatCount: 'indefinite' })));
      }
      kids.push(e('g', { key: 'avatar', transform: 'translate(' + (x - 20) + ',' + (y - 26) + ')' },
        avatarShapes(shape, color)));
      if (status === 'done') {
        kids.push(e('circle', { key: 'done', cx: x + 17, cy: y - 18, r: 9, fill: T.success }));
        kids.push(e('path', {
          key: 'tick', d: 'M' + (x + 13) + ' ' + (y - 18) + ' l3 3 l5 -6',
          stroke: '#ffffff', strokeWidth: 2.4, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round',
        }));
      }
      if (status === 'idle') {
        kids.push(e('text', { key: 'z1', x: x + 18, y: y - 22, fontSize: 9, fill: T.text2 }, 'z'));
        kids.push(e('text', { key: 'z2', x: x + 24, y: y - 30, fontSize: 7, fill: T.text2 }, 'z'));
      }
      kids.push(e('text', {
        key: 'name', x, y: y + 33, textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: T.text,
      }, name));
      return e('g', { key }, kids);
    }

    function RingOffice(props) {
      const cx = 340, cy = 200;
      const slots = [20, 80, 140, 200, 260, 320];
      const running = props.status === 'running';
      const workers = props.workers.slice(0, 6);
      const currentLabel = props.currentLabel;
      const pendingConfirm = props.pendingConfirm;
      const active = running || workers.some((w) => w.status === 'working');

      const kids = [];
      kids.push(e('ellipse', {
        key: 'table-shadow', cx, cy: cy + 8, rx: 140, ry: 82, fill: 'rgba(120,100,70,.10)',
      }));
      kids.push(e('ellipse', {
        key: 'table', cx, cy, rx: 136, ry: 78, fill: T.surface, stroke: T.border2, strokeWidth: 3,
      }));

      // flow lines from 主控 to each occupied worker slot (marching ants only while active)
      for (let i = 0; i < workers.length; i++) {
        const ang = slots[i] * Math.PI / 180;
        const px = cx + 180 * Math.cos(ang);
        const py = cy + 115 * Math.sin(ang);
        const lineProps = { key: 'line' + i, x1: 100, y1: cy, x2: px, y2: py, stroke: T.border, strokeWidth: 1.5, strokeDasharray: '5 7' };
        kids.push(active
          ? e('line', lineProps, e('animate', { attributeName: 'stroke-dashoffset', from: 24, to: 0, dur: '1s', repeatCount: 'indefinite' }))
          : e('line', lineProps));
      }

      // pending-confirmation banner above 主控 (replaces the current-task bubble while pending)
      if (pendingConfirm) {
        const title = truncate(pendingConfirm.title || '需要确认', 12);
        const bw = 240;
        const bx = 100 - bw / 2;
        const by = 34;
        kids.push(e('g', { key: 'confirm' },
          e('line', { x1: 100, y1: by + 42, x2: 100, y2: 172, stroke: T.warn, strokeWidth: 1.5, strokeDasharray: '3 4' }),
          e('rect', { x: bx, y: by, width: bw, height: 42, rx: 10, fill: T.surface, stroke: T.warn, strokeWidth: 2 },
            e('animate', { attributeName: 'opacity', values: '1;.55;1', dur: '1.4s', repeatCount: 'indefinite' })),
          e('rect', { x: bx, y: by + 5, width: 4, height: 32, rx: 2, fill: T.warn }),
          e('text', { x: bx + 15, y: by + 19, fontSize: 12.5, fontWeight: 700, fill: T.text }, '⚠ 需要确认：' + title),
          e('text', { x: bx + 15, y: by + 34, fontSize: 10.5, fill: T.text2 }, '请在对话中作答'),
        ));
      } else if (currentLabel) {
        const t = truncate(currentLabel, 16);
        const bw = Math.max(56, t.length * 11 + 24);
        kids.push(e('g', { key: 'bubble' },
          e('rect', { x: 100 - bw / 2, y: cy - 80, width: bw, height: 24, rx: 10, fill: T.surface, stroke: T.border2 }),
          e('polygon', { points: (100 - 7) + ',' + (cy - 56) + ' ' + (100 + 7) + ',' + (cy - 56) + ' ' + 100 + ',' + (cy - 48), fill: T.surface }),
          e('text', { x: 100, y: cy - 63, textAnchor: 'middle', fontSize: 11, fill: T.text }, t),
        ));
      }

      kids.push(deskGroup('root', '主控', 'robot', SHAPE_COLOR.robot, 100, cy, running ? 'working' : 'idle'));

      for (let i = 0; i < workers.length; i++) {
        const w = workers[i];
        const ang = slots[i] * Math.PI / 180;
        const px = cx + 180 * Math.cos(ang);
        const py = cy + 115 * Math.sin(ang);
        const shape = WORKER_SHAPES[i % WORKER_SHAPES.length];
        kids.push(deskGroup(w.id || ('w' + i), w.label, shape, SHAPE_COLOR[shape], px, py, w.status));
        if (w.status === 'working') {
          kids.push(flyingToken('tok-in-' + (w.id || i), 100, cy, px, py, '#ffd166'));
        }
      }

      if (workers.length === 0) {
        kids.push(e('text', {
          key: 'hint', x: cx, y: cy + 4, textAnchor: 'middle', fontSize: 13, fill: T.text2,
        }, '还没有子智能体 —— 派发一个任务，工位就会亮起来'));
      }

      return e('svg', { viewBox: '0 0 640 400', preserveAspectRatio: 'xMidYMid meet', style: { display: 'block', width: '100%', height: 'auto', aspectRatio: '640 / 400' } }, kids);
    }

    function readOffice(props) {
      const office = props.useProjection('agent-office');
      const status = office && office.status ? office.status : 'idle';
      const activity = office && Array.isArray(office.activity) ? office.activity : [];
      const workers = office && Array.isArray(office.workers) ? office.workers : [];
      const pendingConfirm = office && office.pendingConfirm ? office.pendingConfirm : null;
      return { status, activity, workers, pendingConfirm };
    }

    function OfficeView(props) {
      const { status, activity, workers, pendingConfirm } = readOffice(props);
      const running = status === 'running';

      let currentLabel = null;
      if (running && activity.length) {
        const last = activity[activity.length - 1];
        currentLabel = last.kind === 'tool' ? '调用 ' + last.label : last.label;
      }

      const header = h('div', { style: headerStyle },
        h('span', { style: { ...dotStyle, background: running ? '#22a06b' : 'var(--dsw-alias-state-idle-primary)' } }),
        h('span', { style: { ...titleStyle, color: 'var(--dsw-alias-label-primary)' } }, '实时办公室'),
        h('span', { style: { ...statusStyle, color: 'var(--dsw-alias-label-secondary)' } }, running ? '运行中' : '空闲'),
      );

      const rows = [];
      for (let i = activity.length - 1; i >= 0; i--) {
        const entry = activity[i];
        const meta = KIND[entry.kind] || { color: '#8a8378', label: entry.kind || '' };
        rows.push(h('div', { key: entry.t + '-' + i, style: rowStyle },
          h('span', { style: { ...tagStyle, color: meta.color, borderColor: meta.color } }, meta.label),
          h('span', { style: { ...labelStyle, color: entry.error ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-primary)' } }, entry.label),
        ));
      }

      return h('div', { style: rootStyle },
        header,
        h(RingOffice, { status, workers, currentLabel, pendingConfirm }),
        activity.length ? h('div', { style: feedTitle }, '任务交接') : null,
        h('div', { style: feedList }, rows),
      );
    }

    function DockView(props) {
      const { status, activity } = readOffice(props);
      const running = status === 'running';
      const last = activity.length ? activity[activity.length - 1] : null;

      return h('div', { style: dockStyle },
        h('span', { style: { ...dockDot, background: running ? '#22a06b' : 'var(--dsw-alias-state-idle-primary)' } }),
        h('span', { style: { ...dockTitle, color: 'var(--dsw-alias-label-primary)' } }, '实时办公室'),
        h('span', { style: { ...dockStatus, color: 'var(--dsw-alias-label-secondary)' } }, running ? '运行中' : '空闲'),
        last ? h('span', { style: dockLast }, '· ' + last.label) : null,
      );
    }

    const rootStyle = { padding: '16px', width: '100%', maxWidth: '860px', margin: '0 auto', boxSizing: 'border-box' };
    const headerStyle = { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 };
    const dotStyle = { width: 10, height: 10, borderRadius: '50%', display: 'inline-block' };
    const titleStyle = { fontWeight: 700, fontSize: 15 };
    const statusStyle = { fontSize: 12 };
    const feedTitle = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', margin: '14px 0 6px' };
    const feedList = { maxHeight: '32vh', overflowY: 'auto' };
    const rowStyle = { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid var(--dsw-alias-border-l1)' };
    const tagStyle = { fontSize: 11, padding: '1px 6px', borderRadius: 6, border: '1px solid', whiteSpace: 'nowrap' };
    const labelStyle = { fontSize: 13, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

    const dockStyle = {
      display: 'flex', alignItems: 'center', gap: 7, padding: '6px 10px',
      borderRadius: 8, border: '1px solid var(--dsw-alias-border-l1)', fontSize: 12,
      background: 'var(--dsw-alias-bg-layer-1)',
    };
    const dockDot = { width: 8, height: 8, borderRadius: '50%', display: 'inline-block' };
    const dockTitle = { fontWeight: 700 };
    const dockStatus = { opacity: 0.8 };
    const dockLast = { opacity: 0.6, color: 'var(--dsw-alias-label-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: 'agent-office',
          order: 20,
          label: '实时办公室',
        }, OfficeView));

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'agent-office-dock',
          order: 5,
        }, DockView));
      },
    };
  },
});
