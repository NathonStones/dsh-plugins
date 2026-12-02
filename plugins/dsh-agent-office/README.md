# Agent Office · 实时办公室（DSH 客户端插件）

把当前会话的智能体活动**实时可视化**：环形工位 + 卡通形象 + 任务派发/回收 + 待确认横幅。这是一个安装在 DeepSeek Harness profile 里的 **Host + Client** bundle。

## 效果

- 会话区多出一个「实时办公室」视图（在「对话 / 轨迹」旁边），以及输入框下方一条常驻状态条。
- **环形工位**：主控（机器人，左侧）+ 子智能体工位围成一圈（狐狸/兔子/青蛙/小熊/猫头鹰/小猫轮换形象）。
- **状态**：工作=蓝色呼吸环、完成=绿色 ✓、空闲=头顶 z z。
- **任务交接**：派发子智能体时黄点沿弧线飞向工位，回收时绿点飞回主控；活动流按类型着色（派发/工具/结果/回收/待确认）。
- **待确认/授权**：当主控调用 `ask_user_question` 时，主控头顶弹出橙色脉冲横幅「⚠ 需要确认：…」，回答后变「已回复」。
- 深浅色主题自适应（用 `--dsw-alias-*` 主题令牌；形象配色为固定美术色）。

## 架构

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host 半：用 `ctx.sessionProjections.register` 注册名为 `agent-office` 的日志投影，折叠 `tool/call`、`tool/result`、`turn/*`、`subagent/*` 事件，产出 `{ status, activity, workers, pendingConfirm }` |
| `client.js` | Client 半：在 `conversation.view` 注册「实时办公室」视图、在 `conversation.composer.dock` 注册常驻状态条；用标准 hook `useProjection('agent-office')` 订阅投影，React + SVG 渲染环形办公室 |
| `cordis.patch.yml` | 插入插件行 |
| `locale/*.json` | 元数据标题/描述（中英） |
| `icon.svg` | 插件图标（原创机器人） |

数据通路：Host 投影在 Host 侧算好 → Client 只订阅渲染（符合 Harness「框架驱动、插件计算」约定）。

## 安装

```text
plugin_manager: install_bundle, target = <本目录绝对路径>
```

改动 Host `index.js` 后需**重启应用**（Host 模块进程内加载）；改动 `client.js` 刷新页面即可。

## 验证要点

- 槽位：`conversation.view` 出现 `agent-office`、`conversation.composer.dock` 出现 `agent-office-dock`。
- 数据：发指令 → 主控「运行中」；派发子智能体 → 工位出现 + 「派发 → …」；子智能体结束 → 绿 ✓ + 「回收 ← …」。
- 待确认：主控调用 `ask_user_question` → 橙色横幅；回答后 → 「已回复」。

## 已知边界

- 子智能体工位只在**主控真正派发子智能体**（`subagent`/`subagent_fork`/`workflow`）时出现。
- 子智能体**内部的工具调用**暂未上墙（需要跨会话实时事件，二期）。
- 「待确认」目前只捕获 `ask_user_question` 这一真实工具；审批/授权走 `approval/request`、`authorization/*` 等非工具信号，二期可再接 `userQuestions.answer` / `actionCards.act`。
