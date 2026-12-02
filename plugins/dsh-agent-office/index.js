/** Host half of the Agent Office bundle.
 * Registers a client-visible session projection that folds the live session log
 * into an agent office: the root agent (主控), any spawned sub-agents (工位),
 * and a task-handoff activity feed. The Client reads it reactively via `useProjection`.
 */

const identitySchema = {
  parse(value) { return value; },
  safeParse(value) { return { success: true, data: value }; },
};

const MAX_ACTIVITY = 40;
const MAX_WORKERS = 12;

const SPAWN_TOOLS = new Set(["subagent", "subagent_fork", "workflow", "spawn_teammate"]);

function truncate(text, n) {
  return typeof text === "string" && text.length > n ? text.slice(0, n) + "…" : text;
}

function textOf(message) {
  const blocks = message && message.content;
  if (!Array.isArray(blocks)) return "";
  return blocks
    .filter((b) => b && b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
}

function labelOf(toolName, argumentsJson) {
  try {
    const args = JSON.parse(argumentsJson);
    if (args && typeof args.description === "string" && args.description) return truncate(args.description, 30);
    if (args && args.meta && typeof args.meta.description === "string") return truncate(args.meta.description, 30);
    if (args && args.request && typeof args.request.label === "string") return truncate(args.request.label, 30);
  } catch (_) { /* arguments may still be streaming or non-JSON */ }
  return toolName;
}

function confirmInfoOf(argumentsJson) {
  try {
    const args = JSON.parse(argumentsJson);
    const q = args && Array.isArray(args.questions) ? args.questions[0] : null;
    if (q && typeof q.question === "string") {
      return {
        title: truncate(q.question, 40),
        options: Array.isArray(q.options)
          ? q.options.map((o) => truncate((o && o.label) || "", 16)).slice(0, 6)
          : [],
      };
    }
  } catch (_) { /* non-JSON or still streaming */ }
  return { title: "需要确认", options: [] };
}

function pushActivity(state, entry) {
  const activity = state.activity.length >= MAX_ACTIVITY
    ? state.activity.slice(state.activity.length - MAX_ACTIVITY + 1)
    : state.activity.slice();
  activity.push(entry);
  return { ...state, activity };
}

function markWorkerDone(state, workerId, t) {
  const workers = state.workers.map((w) => (w.id === workerId ? { ...w, status: "done" } : w));
  return { ...state, workers };
}

const definition = {
  key: "agent-office",
  stateVersion: 4,
  stateSchema: identitySchema,
  init() {
    return { status: "idle", activity: [], pendingTools: {}, workers: [], pendingSpawn: {}, pendingConfirm: null };
  },
  apply(state, event) {
    switch (event.type) {
      case "user/message": {
        const text = textOf(event.data).trim();
        if (!text) return state;
        return pushActivity(state, { kind: "user", label: truncate(text, 80), t: event.time });
      }
      case "turn/start":
        // A new turn starts a fresh workspace: drop the previous round's sub-agents.
        return { ...state, status: "running", workers: [], pendingSpawn: {}, pendingConfirm: null };
      case "turn/end":
        return { ...state, status: "idle" };
      case "tool/call": {
        const callId = event.data.callId;
        const name = event.data.name || "工具";
        if (name === "ask_user_question") {
          const info = confirmInfoOf(event.data.arguments);
          const pendingConfirm = { callId, kind: "confirm", title: info.title, options: info.options, t: event.time };
          return pushActivity({ ...state, pendingConfirm }, {
            kind: "confirm", label: "需要确认：" + info.title, t: event.time,
          });
        }
        if (SPAWN_TOOLS.has(name)) {
          const label = labelOf(name, event.data.arguments);
          const id = "w" + callId;
          const workers = state.workers.length >= MAX_WORKERS
            ? [...state.workers.slice(1), { id, label, status: "working", t: event.time }]
            : [...state.workers, { id, label, status: "working", t: event.time }];
          const pendingSpawn = { ...state.pendingSpawn, [callId]: id };
          return pushActivity({ ...state, workers, pendingSpawn }, {
            kind: "dispatch", label: "派发 → " + label, t: event.time,
          });
        }
        const pendingTools = { ...state.pendingTools, [callId]: name };
        return pushActivity({ ...state, pendingTools }, { kind: "tool", label: name, t: event.time });
      }
      case "tool/result": {
        const callId = event.data.message && event.data.message.toolCallId;
        const err = !!(event.data.error || (event.data.message && event.data.message.isError));
        if (callId && state.pendingConfirm && state.pendingConfirm.callId === callId) {
          return pushActivity({ ...state, pendingConfirm: null }, {
            kind: "confirm-done", label: "已回复", t: event.time,
          });
        }
        if (callId && state.pendingSpawn[callId]) {
          const workerId = state.pendingSpawn[callId];
          const worker = state.workers.find((w) => w.id === workerId);
          const pendingSpawn = { ...state.pendingSpawn };
          delete pendingSpawn[callId];
          const next = markWorkerDone({ ...state, pendingSpawn }, workerId, event.time);
          return pushActivity(next, {
            kind: "handoff", label: "回收 ← " + (worker ? worker.label : ""), t: event.time, error: err,
          });
        }
        const name = (callId && state.pendingTools[callId]) || "";
        const pendingTools = { ...state.pendingTools };
        if (callId) delete pendingTools[callId];
        return pushActivity({ ...state, pendingTools }, {
          kind: "tool-result", label: (err ? "失败 " : "完成 ") + name, t: event.time, error: err,
        });
      }
      case "subagent/start": {
        // durable subagent lifecycle event, if present in the parent log
        const id = "sub" + (event.data && (event.data.id || event.data.runId || event.seq));
        const label = (event.data && event.data.label) || "子智能体";
        const workers = [...state.workers, { id, label: truncate(String(label), 30), status: "working", t: event.time }];
        return pushActivity({ ...state, workers }, { kind: "dispatch", label: "派发 → " + label, t: event.time });
      }
      case "subagent/end": {
        const id = "sub" + (event.data && (event.data.id || event.data.runId || event.seq));
        return pushActivity(markWorkerDone(state, id, event.time), { kind: "handoff", label: "回收", t: event.time });
      }
      case "assistant/message":
        return pushActivity(state, { kind: "reply", label: "回复", t: event.time });
      default:
        return state;
    }
  },
  wire: {
    viewSchema: identitySchema,
    view(state) {
      return {
        status: state.status,
        activity: state.activity.slice(-20),
        workers: state.workers,
        pendingConfirm: state.pendingConfirm,
      };
    },
  },
};

export const inject = ["sessionProjections"];

export function apply(ctx) {
  ctx.sessionProjections
    .register(definition)
    .then((handle) => {
      ctx.effect(() => () => { handle.dispose(); });
    })
    .catch((error) => {
      const warn = ctx.logger && ctx.logger.warn ? ctx.logger.warn : console.warn;
      warn("agent-office: projection registration failed: " + String(error));
    });
}
