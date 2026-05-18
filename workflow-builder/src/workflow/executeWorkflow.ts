import type { Edge, WorkflowNode } from "./types";

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

function evaluateCondition(expr: string): boolean {
  const eqMatch = expr.match(/^(.+)==(.+)$/);
  if (eqMatch) return eqMatch[1].trim() === eqMatch[2].trim();
  const neqMatch = expr.match(/^(.+)!=(.+)$/);
  if (neqMatch) return neqMatch[1].trim() !== neqMatch[2].trim();
  return false;
}

// أضفنا هذا النوع لتعريف وظيفة الوميض والطباعة
type NodeStartHandler = (node: WorkflowNode) => Promise<void>;

async function executeNodeLogic(
  node: WorkflowNode,
  adjacency: Map<string, string[]>,
  runNode: (id: string) => Promise<void>
): Promise<void> {
  // ملاحظة: الطباعة والوميض انتقلت إلى دالة runNode الرئيسية لضمان الترتيب
  if (node.type === "log") {
    // تم نقل الكونسول لوج للخارج ليكون موحداً
  } else if (node.type === "delay") {
    const ms = parseInt(node.text, 10);
    const wait = Number.isFinite(ms) && ms > 0 ? ms : 0;
    console.log(`delay: waiting ${wait}ms`);
    if (wait > 0) await sleep(wait);
  } else if (node.type === "condition") {
    const result = evaluateCondition(node.text);
    console.log(`condition (${node.text}) => ${result}`);
    const branches = adjacency.get(node.id) ?? [];
    const chosen = result ? branches[0] : branches[1];
    if (chosen) await runNode(chosen);
    return;
  } else if (node.type === "http") {
    const url = node.text.trim();
    if (!url) {
      console.error("http: missing URL");
    } else {
      try {
        const response = await fetch(url);
        const ct = response.headers.get("content-type") ?? "";
        const body = ct.includes("application/json")
          ? JSON.stringify(await response.json())
          : await response.text();
        console.log(`http ${response.status} ${response.statusText} -> ${url}`);
        console.log(body);
      } catch (err) {
        console.error(
          `http request failed for ${url}: ${
            err instanceof Error ? err.message : "unknown"
          }`
        );
      }
    }
  }
}

export async function executeWorkflow(
  nodes: WorkflowNode[],
  edges: Edge[],
  onNodeStart?: NodeStartHandler // إضافة البارامتر هنا
): Promise<void> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adjacency = new Map<string, string[]>();
  const incoming = new Map<string, number>();

  nodes.forEach((n) => {
    adjacency.set(n.id, []);
    incoming.set(n.id, 0);
  });
  edges.forEach((e) => {
    adjacency.get(e.from)?.push(e.to);
    incoming.set(e.to, (incoming.get(e.to) ?? 0) + 1);
  });

  const explicitStart = nodes.find((n) => n.type === "start");
  let entryNodes = explicitStart
    ? [explicitStart]
    : nodes.filter((n) => (incoming.get(n.id) ?? 0) === 0);

  const visited = new Set<string>();

  const runNode = async (nodeId: string): Promise<void> => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = nodeMap.get(nodeId);
    if (!node) return;

    // --- تشغيل الوميض والطباعة الملونة قبل تنفيذ المنطق ---
    if (onNodeStart) {
      await onNodeStart(node);
    }

    await executeNodeLogic(node, adjacency, runNode);
    if (node.type !== "condition") {
      for (const nextId of adjacency.get(nodeId) ?? []) await runNode(nextId);
    }
  };

  for (const node of entryNodes) await runNode(node.id);
}

/** نفس التعديل لـ executeSingleNode لدعم الوميض من الـ AI */
export async function executeSingleNode(
  nodeId: string,
  nodes: WorkflowNode[],
  edges: Edge[],
  onNodeStart?: NodeStartHandler
): Promise<void> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adjacency = new Map<string, string[]>();
  nodes.forEach((n) => adjacency.set(n.id, []));
  edges.forEach((e) => adjacency.get(e.from)?.push(e.to));

  const visited = new Set<string>();
  const runNode = async (id: string): Promise<void> => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = nodeMap.get(id);
    if (!node) return;

    if (onNodeStart) {
      await onNodeStart(node);
    }

    await executeNodeLogic(node, adjacency, runNode);
    if (node.type !== "condition") {
      for (const nextId of adjacency.get(id) ?? []) await runNode(nextId);
    }
  };

  await runNode(nodeId);
}
