import { useEffect, useRef, useState } from "react";
import type { Edge, WorkflowNode } from "../workflow/types";

type Message = {
  role: "user" | "assistant";
  content: string;
  actions?: ActionItem[];
};

type ActionItem = {
  name: string;
  params: Record<string, unknown>;
};

/* ══════════════════════════════════════════════
   1) AiPanel — لوحة الأتمتة الأصلية (بدون تغيير)
   ══════════════════════════════════════════════ */
type AiPanelProps = {
  nodes: WorkflowNode[];
  edges: Edge[];
  onAddNode: (type: string, text?: string, color?: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onRunWorkflow: () => void;
  onRunNode: (nodeId: string) => void;
};

const actionLabel: Record<string, (p: Record<string, unknown>) => string> = {
  add_node: (p) => `Added ${p.type} node${p.text ? ` — "${p.text}"` : ""}`,
  delete_node: (p) => `Deleted node ${String(p.node_id ?? p.node_type ?? "")}`,
  run_workflow: () => "Running workflow…",
  run_node: (p) => `Running node ${p.node_id}…`,
};

const API_BASE = (
  process.env.REACT_APP_API_BASE_URL ?? "http://localhost:8000/api"
).replace(/\/$/, "");

export function AiPanel({
  nodes,
  edges,
  onAddNode,
  onDeleteNode,
  onRunWorkflow,
  onRunNode,
}: AiPanelProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "أهلاً بك! أنا مساعدك الذكي. يمكنني مساعدتك في بناء وتشغيل السيرفرات. اطلب مني إضافة عقدة، حذفها، أو تشغيل المشروع بالكامل!",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const history = messages
      .slice(1)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      const resp = await fetch(`${API_BASE}/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          mode: "automation",
          history,
          workflow: { nodes, edges },
        }),
      });

      const data = (await resp.json()) as {
        reply?: string;
        actions?: ActionItem[];
        error?: string;
      };

      if (!resp.ok || data.error) {
        const errMsg = data.error ?? `Server error ${resp.status}`;
        setMessages((prev) => [
          ...prev.slice(0, -1),
          { role: "assistant", content: `❌ ${errMsg}` },
        ]);
        return;
      }

      const reply = data.reply ?? "";
      const actions = data.actions ?? [];

      for (const action of actions) {
        console.log(
          `%c🤖 AI Action: ${action.name}`,
          "color: #22c55e; font-weight: bold;",
          action.params
        );

        if (action.name === "add_node") {
          onAddNode(
            action.params.type as string,
            action.params.text as string | undefined,
            action.params.color as string | undefined
          );
        } else if (action.name === "delete_node") {
          if (action.params.node_id) {
            onDeleteNode(action.params.node_id as string);
          } else {
            const matchType = action.params.node_type as string | undefined;
            const matchText = action.params.node_text as string | undefined;
            const target = nodes.find(
              (n) =>
                (!matchType || n.type === matchType) &&
                (!matchText || n.text.toLowerCase().includes(matchText.toLowerCase()))
            );
            if (target) onDeleteNode(target.id);
          }
        } else if (action.name === "run_workflow") {
          console.log(
            "%c🚀 Executing Workflow by AI command...",
            "color: #3b82f6; font-weight: bold;"
          );
          onRunWorkflow();
        } else if (action.name === "run_node") {
          onRunNode(action.params.node_id as string);
        }
      }

      setMessages((prev) => [
        ...prev.slice(0, -1),
        {
          role: "assistant",
          content: reply,
          actions: actions.length > 0 ? actions : undefined,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: "assistant", content: `❌ ${msg}` },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  return (
    <aside className="ai-panel">
      <div className="ai-panel-header">
        <div className="ai-panel-header-left">
          <span className="ai-panel-title">🤖 AI Assistant</span>
          <span className="ai-panel-subtitle">Powered by Groq</span>
        </div>
      </div>

      <div className="ai-messages">
        {messages.map((msg, idx) => (
          <div key={idx} className={`ai-message ai-message-${msg.role}`}>
            <div className="ai-message-bubble">
              {msg.content ||
                (loading && idx === messages.length - 1 ? (
                  <span className="ai-typing">▌</span>
                ) : (
                  ""
                ))}
            </div>

            {msg.actions && msg.actions.length > 0 && (
              <div className="ai-actions-list">
                {msg.actions.map((action, aIdx) => (
                  <div key={aIdx} className="ai-action-item">
                    ✓{" "}
                    {(actionLabel[action.name] ?? (() => action.name))(
                      action.params
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="ai-input-area">
        <textarea
          ref={inputRef}
          className="ai-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            loading
              ? "الذكاء الاصطناعي يفكر..."
              : "اسأل أي شيء أو أعطِ أمراً... (Enter للارسال)"
          }
          disabled={loading}
          rows={3}
        />
        <button
          type="button"
          className="ai-send-btn"
          onClick={() => void sendMessage()}
          disabled={loading || !input.trim()}
        >
          {loading ? "⏳" : "إرسال"}
        </button>
      </div>
    </aside>
  );
}

/* ══════════════════════════════════════════════
   2) EstimatorPanel — لوحة FP/UCP الجديدة
   ══════════════════════════════════════════════ */
type EstimatorMessage = {
  role: "user" | "assistant";
  content: string;
};

type EstimatorData = Record<string, unknown>;

export function EstimatorPanel() {
  const [messages, setMessages] = useState<EstimatorMessage[]>([
    {
      role: "assistant",
      content:
        "مرحباً! أنا مساعدك لتقدير حجم وتكلفة المشاريع البرمجية بطريقتَي FP (Function Point) و UCP (Use Case Point).\n\nلنبدأ — ما اسم مشروعك وما وصفه العام؟",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [estimatorState, setEstimatorState] = useState<EstimatorData | null>(null);
  const [projectName, setProjectName] = useState("My Project");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const history = messages
      .slice(1)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      const resp = await fetch(`${API_BASE}/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          mode: "estimator",
          history,
          ...(estimatorState ? { estimatorState } : {}),
        }),
      });

      const data = (await resp.json()) as {
        reply?: string;
        estimatorData?: EstimatorData | null;
        error?: string;
      };

      if (!resp.ok || data.error) {
        setMessages((prev) => [
          ...prev.slice(0, -1),
          { role: "assistant", content: `❌ ${data.error ?? `Server error ${resp.status}`}` },
        ]);
        return;
      }

      if (data.estimatorData) {
        setEstimatorState(data.estimatorData);
        if ((data.estimatorData as Record<string, unknown>).projectName) {
          setProjectName(String((data.estimatorData as Record<string, unknown>).projectName));
        }
      }

      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: "assistant", content: data.reply ?? "" },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev.slice(0, -1),
        { role: "assistant", content: `❌ ${err instanceof Error ? err.message : "Unknown error"}` },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleGeneratePdf = async () => {
    if (!estimatorState) return;
    setGeneratingPdf(true);
    try {
      const resp = await fetch(`${API_BASE}/ai/generate-pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, estimatorData: estimatorState }),
      });
      const data = (await resp.json()) as { success: boolean; htmlContent: string };
      if (!data.success) throw new Error("PDF generation failed");

      const win = window.open("", "_blank");
      if (win) {
        win.document.write(data.htmlContent);
        win.document.close();
        setTimeout(() => win.print(), 600);
      }
    } catch (err) {
      alert("Failed to generate PDF: " + (err instanceof Error ? err.message : "Unknown"));
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const showPdfButton =
    estimatorState && (estimatorState as Record<string, unknown>).phase === "complete";

  return (
    <aside className="ai-panel estimator">
      <div className="ai-panel-header">
        <div className="ai-panel-header-left">
          <span className="ai-panel-title estimator">📊 FP / UCP Estimator</span>
          <span className="ai-panel-subtitle">Function Point & Use Case Point</span>
        </div>
        {showPdfButton && (
          <button
            type="button"
            className="btn-pdf"
            onClick={() => void handleGeneratePdf()}
            disabled={generatingPdf}
          >
            {generatingPdf ? "⏳..." : "📄 PDF"}
          </button>
        )}
      </div>

      <div className="ai-messages">
        {messages.map((msg, idx) => (
          <div key={idx} className={`ai-message ai-message-${msg.role}`}>
            <div className="ai-message-bubble">
              {msg.content ||
                (loading && idx === messages.length - 1 ? (
                  <span className="ai-typing">▌</span>
                ) : (
                  ""
                ))}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <div className="ai-input-area">
        <textarea
          ref={inputRef}
          className="ai-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={loading ? "جارٍ المعالجة..." : "أجب هنا... (Enter للإرسال)"}
          disabled={loading}
          rows={3}
        />
        <button
          type="button"
          className="ai-send-btn"
          onClick={() => void sendMessage()}
          disabled={loading || !input.trim()}
        >
          {loading ? "⏳" : "إرسال"}
        </button>
      </div>
    </aside>
  );
}
