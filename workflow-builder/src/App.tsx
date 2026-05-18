import {
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type MouseEvent,
} from "react";
import "./App.css";
import { Toolbar } from "./components/Toolbar";
import { CanvasEdges } from "./components/CanvasEdges";
import { WorkflowNodeCard } from "./components/WorkflowNodeCard";
import { NodeSidebar, DRAG_NODE_TYPE_KEY } from "./components/NodeSidebar";
import { AiPanel, EstimatorPanel } from "./components/AiPanel";
import {
  type Edge,
  type NodeType,
  type WorkflowNode,
  initialNodes,
} from "./workflow/types";
import { executeWorkflow, executeSingleNode } from "./workflow/executeWorkflow";
import {
  createWorkflow,
  getWorkflow,
  listWorkflows,
  updateWorkflow,
} from "./api/workflows";

const LAST_WORKFLOW_ID_KEY = "workflow-builder:lastWorkflowId";

function App() {
  const [nodes, setNodes] = useState<WorkflowNode[]>(initialNodes);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [workflowId, setWorkflowId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState("Loading from backend...");
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [aiOpen, setAiOpen] = useState(true);
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [executingNodeId, setExecutingNodeId] = useState<string | null>(null);

  const nodeMap = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes]
  );

  const createNode = (type: NodeType, x: number, y: number): WorkflowNode => ({
    id: crypto.randomUUID(),
    type,
    x,
    y,
    text:
      type === "log"
        ? "New log message"
        : type === "color"
        ? "New styled message"
        : type === "name"
        ? "John Doe"
        : type === "email"
        ? "john@example.com"
        : type === "delay"
        ? "1000"
        : type === "condition"
        ? "name==John Doe"
        : type === "http"
        ? "https://jsonplaceholder.typicode.com/todos/1"
        : "",
    color: type === "color" ? "#22c55e" : "#94a3b8",
  });

  const hasStartNode = useMemo(
    () => nodes.some((node) => node.type === "start"),
    [nodes]
  );

  const addNode = (type: NodeType) => {
    setNodes((current) => {
      if (type === "start" && current.some((node) => node.type === "start")) {
        return current;
      }
      return [
        ...current,
        createNode(type, 80 + current.length * 24, 80 + current.length * 24),
      ];
    });
  };

  const addNodeAt = (type: NodeType, x: number, y: number) => {
    setNodes((current) => {
      if (type === "start" && current.some((node) => node.type === "start")) {
        return current;
      }
      return [...current, createNode(type, x, y)];
    });
  };

  const addNodeFromAi = (type: string, text?: string, color?: string) => {
    const nodeType = type as NodeType;
    setNodes((current) => {
      if (nodeType === "start" && current.some((n) => n.type === "start")) {
        return current;
      }
      const n = createNode(
        nodeType,
        80 + current.length * 28,
        80 + current.length * 28
      );
      return [
        ...current,
        { ...n, text: text ?? n.text, color: color ?? n.color },
      ];
    });
  };

  const removeNode = (id: string) => {
    setNodes((current) => current.filter((node) => node.id !== id));
    setEdges((current) =>
      current.filter((edge) => edge.from !== id && edge.to !== id)
    );
    setSelectedSource((current) => (current === id ? null : current));
    setDraggingId((current) => (current === id ? null : current));
  };

  const updateNode = (id: string, patch: Partial<WorkflowNode>) => {
    setNodes((current) =>
      current.map((node) => (node.id === id ? { ...node, ...patch } : node))
    );
  };

  const connectNodes = (from: string, to: string) => {
    if (from === to) return;
    setEdges((current) => {
      if (current.some((edge) => edge.from === from && edge.to === to)) {
        return current;
      }
      return [...current, { from, to }];
    });
  };

  const removeEdge = (from: string, to: string) => {
    setEdges((current) =>
      current.filter((edge) => !(edge.from === from && edge.to === to))
    );
  };

  const handleExecute = async () => {
    setSyncStatus("Running workflow...");
    await executeWorkflow(nodes, edges, async (node) => {
      setExecutingNodeId(node.id);
      if (node.type === "color") {
        console.log(
          `%c${node.text || "Color Node"}`,
          `color: ${node.color}; font-weight: bold; font-size: 14px;`
        );
      } else {
        console.log(`Node (${node.type}): ${node.text}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    });
    setExecutingNodeId(null);
    setSyncStatus("Execution finished");
  };

  const handleRunNode = (nodeId: string) => {
    void executeSingleNode(nodeId, nodes, edges, async (node) => {
      setExecutingNodeId(node.id);
      if (node.type === "color") {
        console.log(`%c${node.text}`, `color: ${node.color}; font-weight: bold;`);
      } else {
        console.log(`Node (${node.type}): ${node.text}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }).then(() => setExecutingNodeId(null));
  };

  const saveWorkflow = async () => {
    setIsSaving(true);
    setSyncStatus("Saving workflow...");
    const payload = {
      name: "Main Workflow",
      description: "Automation workflow from React canvas",
      nodes,
      edges,
    };

    try {
      if (workflowId === null) {
        const created = await createWorkflow(payload);
        setWorkflowId(created.id);
        localStorage.setItem(LAST_WORKFLOW_ID_KEY, String(created.id));
      } else {
        await updateWorkflow(workflowId, payload);
        localStorage.setItem(LAST_WORKFLOW_ID_KEY, String(workflowId));
      }
      setSyncStatus("Synced with backend");
    } catch (error) {
      setSyncStatus(
        error instanceof Error ? `Save failed: ${error.message}` : "Save failed"
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handlePointerDown = (
    event: MouseEvent<HTMLDivElement>,
    node: WorkflowNode
  ) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setDraggingId(node.id);
    setDragOffset({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  };

  const handleNodeClick = (node: WorkflowNode) => {
    if (selectedSource && selectedSource !== node.id) {
      connectNodes(selectedSource, node.id);
      setSelectedSource(null);
      return;
    }
    setSelectedSource(node.id);
  };

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!draggingId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    updateNode(draggingId, {
      x: Math.max(0, event.clientX - rect.left - dragOffset.x),
      y: Math.max(0, event.clientY - rect.top - dragOffset.y),
    });
  };

  const handleCanvasDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    const droppedType = event.dataTransfer.getData(DRAG_NODE_TYPE_KEY) as NodeType;
    const valid: NodeType[] = ["start","log","color","name","email","delay","condition","http"];
    if (!valid.includes(droppedType)) return;
    if (droppedType === "start" && hasStartNode) return;
    const rect = event.currentTarget.getBoundingClientRect();
    addNodeAt(droppedType, Math.max(0, event.clientX - rect.left - 110), Math.max(0, event.clientY - rect.top - 70));
  };

  // AI و Estimator لا يفتحان معاً
  const handleToggleAi = () => {
    setAiOpen((v) => !v);
    setEstimatorOpen(false);
  };

  const handleToggleEstimator = () => {
    setEstimatorOpen((v) => !v);
    setAiOpen(false);
  };

  const panelOpen = aiOpen || estimatorOpen;

  useEffect(() => {
    const loadWorkflow = async () => {
      try {
        const rememberedIdRaw = localStorage.getItem(LAST_WORKFLOW_ID_KEY);
        const rememberedId = rememberedIdRaw ? Number(rememberedIdRaw) : null;

        if (rememberedId && Number.isFinite(rememberedId)) {
          try {
            const rememberedWorkflow = await getWorkflow(rememberedId);
            setWorkflowId(rememberedWorkflow.id);
            setNodes(rememberedWorkflow.nodes);
            setEdges(rememberedWorkflow.edges);
            setSyncStatus(`Loaded workflow #${rememberedWorkflow.id}`);
            return;
          } catch {
            localStorage.removeItem(LAST_WORKFLOW_ID_KEY);
          }
        }

        const workflows = await listWorkflows();
        if (workflows.length === 0) {
          setSyncStatus("No saved workflow yet. Build and save one.");
          return;
        }

        const latestWorkflow = workflows[0];
        const fullWorkflow = await getWorkflow(latestWorkflow.id);
        setWorkflowId(fullWorkflow.id);
        setNodes(fullWorkflow.nodes);
        setEdges(fullWorkflow.edges);
        localStorage.setItem(LAST_WORKFLOW_ID_KEY, String(fullWorkflow.id));
        setSyncStatus(`Loaded workflow #${fullWorkflow.id}`);
      } catch (error) {
        setSyncStatus(
          error instanceof Error
            ? `Backend offline: ${error.message}`
            : "Backend offline"
        );
      } finally {
        setIsLoading(false);
      }
    };

    void loadWorkflow();
  }, []);

  return (
    <div className="app">
      <Toolbar
        onAddNode={addNode}
        onExecute={() => void handleExecute()}
        onSave={() => void saveWorkflow()}
        isSaving={isSaving}
        syncStatus={syncStatus}
        aiOpen={aiOpen}
        onToggleAi={handleToggleAi}
        estimatorOpen={estimatorOpen}
        onToggleEstimator={handleToggleEstimator}
      />

      <div className={`workspace${panelOpen ? " workspace--ai-open" : ""}`}>
        <NodeSidebar hasStartNode={hasStartNode} />

        <main
          className="canvas"
          onClick={() => setSelectedSource(null)}
          onMouseMove={handleMouseMove}
          onMouseUp={() => setDraggingId(null)}
          onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }}
          onDrop={handleCanvasDrop}
        >
          <CanvasEdges edges={edges} nodeMap={nodeMap} onRemoveEdge={removeEdge} />

          {!isLoading &&
            nodes.map((node) => (
              <WorkflowNodeCard
                key={node.id}
                node={node}
                selected={selectedSource === node.id}
                className={executingNodeId === node.id ? "node-executing" : ""}
                onNodeClick={handleNodeClick}
                onPointerDown={handlePointerDown}
                onUpdateNode={updateNode}
                onStartLink={setSelectedSource}
                onDeleteNode={removeNode}
              />
            ))}
        </main>

        {aiOpen && (
          <AiPanel
            nodes={nodes}
            edges={edges}
            onAddNode={addNodeFromAi}
            onDeleteNode={removeNode}
            onRunWorkflow={() => void handleExecute()}
            onRunNode={handleRunNode}
          />
        )}

        {estimatorOpen && <EstimatorPanel />}
      </div>
    </div>
  );
}

export default App;
