import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  Position,
  Handle,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowLeft,
  Braces,
  ClipboardCopy,
  Database,
  Download,
  GitBranch,
  Globe,
  MessageSquareReply,
  MousePointerClick,
  Plus,
  RotateCcw,
  Save,
  Search,
  Slash,
  Trash2,
  Variable,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "mini-interactions-flow-v2";
const LEGACY_STORAGE_KEY = "mini-interactions-flow-v1";

type FieldType = "text" | "textarea" | "select";
type Field = { key: string; label: string; type: FieldType; placeholder?: string; options?: { value: string; label: string }[]; help?: string };
type Definition = { group: string; category: string; title: string; description: string; inputs: string[]; outputs: string[]; fields: Field[]; defaults: Record<string, string> };

const definitions: Record<string, Definition> = {
  "slash-command": {
    group: "Triggers", category: "trigger", title: "Slash Command", description: "Starts when a slash command is used.", inputs: [], outputs: ["next"],
    fields: [
      { key: "name", label: "Command name", type: "text", placeholder: "hello" },
      { key: "description", label: "Description", type: "text", placeholder: "Say hello" },
    ],
    defaults: { name: "hello", description: "Say hello" },
  },
  button: {
    group: "Triggers", category: "trigger", title: "Button", description: "Starts when a message button is pressed.", inputs: [], outputs: ["next"],
    fields: [{ key: "customId", label: "Custom ID", type: "text", placeholder: "confirm" }], defaults: { customId: "confirm" },
  },
  condition: {
    group: "Logic", category: "logic", title: "Condition", description: "Routes execution using a boolean expression.", inputs: ["input"], outputs: ["true", "false"],
    fields: [{ key: "expression", label: "Expression", type: "textarea", placeholder: "{{ interactionUser.bot }} === false", help: "Stored as configuration and emitted as a generated-code branch." }],
    defaults: { expression: "{{ interactionUser.bot }} === false" },
  },
  reply: {
    group: "Discord", category: "discord", title: "Reply", description: "Responds to the current interaction.", inputs: ["input"], outputs: [],
    fields: [
      { key: "content", label: "Message", type: "textarea", placeholder: "Hello!" },
      { key: "visibility", label: "Visibility", type: "select", options: [{ value: "public", label: "Public" }, { value: "ephemeral", label: "Ephemeral" }] },
    ],
    defaults: { content: "Hello from Mini Interactions!", visibility: "public" },
  },
  "http-request": {
    group: "Actions", category: "logic", title: "HTTP Request", description: "Calls an external HTTP endpoint.", inputs: ["input"], outputs: ["next"],
    fields: [
      { key: "url", label: "URL", type: "text", placeholder: "https://api.example.com" },
      { key: "method", label: "Method", type: "select", options: ["GET", "POST", "PUT", "PATCH", "DELETE"].map((value) => ({ value, label: value })) },
    ],
    defaults: { url: "https://api.example.com", method: "GET" },
  },
  "set-variable": {
    group: "Data", category: "data", title: "Set Variable", description: "Stores a value for later nodes.", inputs: ["input"], outputs: ["next"],
    fields: [
      { key: "name", label: "Variable name", type: "text", placeholder: "username" },
      { key: "value", label: "Value", type: "text", placeholder: "{{ interactionUser.username }}" },
    ],
    defaults: { name: "username", value: "{{ interactionUser.username }}" },
  },
  "database-get": {
    group: "Data", category: "data", title: "Database Get", description: "Reads a value from the configured database.", inputs: ["input"], outputs: ["next"],
    fields: [{ key: "key", label: "Key", type: "text", placeholder: "user:{{ interactionUser.id }}" }], defaults: { key: "user:{{ interactionUser.id }}" },
  },
};

const icons: Record<string, typeof Slash> = {
  "slash-command": Slash,
  button: MousePointerClick,
  condition: GitBranch,
  reply: MessageSquareReply,
  "http-request": Globe,
  "set-variable": Variable,
  "database-get": Database,
};

function createInitial() {
  return {
    name: "Hello command",
    nodes: [
      nodeFromDefinition("node-1", "slash-command", { x: 80, y: 130 }),
      nodeFromDefinition("node-2", "reply", { x: 440, y: 130 }),
    ],
    edges: [{ id: "edge-1", source: "node-1", sourceHandle: "next", target: "node-2", targetHandle: "input", animated: true, type: "smoothstep" }] as Edge[],
  };
}

function nodeFromDefinition(id: string, type: string, position: { x: number; y: number }): Node {
  const definition = definitions[type];
  return {
    id,
    type: "builder",
    position,
    data: { nodeType: type, title: definition.title, description: definition.description, category: definition.category, config: { ...definition.defaults } },
  };
}

function loadStored() {
  const fresh = createInitial();
  try {
    const stored = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!stored) return fresh;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) return fresh;
    return { name: parsed.name || fresh.name, nodes: parsed.nodes, edges: parsed.edges };
  } catch {
    return fresh;
  }
}

function BuilderNodeView({ data, selected }: any) {
  const definition = definitions[data.nodeType];
  const Icon = icons[data.nodeType] ?? Braces;
  const firstKey = definition.fields[0]?.key;
  const preview = firstKey ? data.config?.[firstKey] : "";
  return (
    <div className={cn("builder-node", selected && "selected")}>
      {definition.inputs.map((input) => <Handle key={input} id={input} type="target" position={Position.Left} />)}
      <div className="builder-node-header">
        <span className={cn("builder-node-icon", definition.category)}><Icon className="size-4" /></span>
        <span className="min-w-0"><strong className="block truncate text-xs">{data.title}</strong><small className="text-[10px] uppercase tracking-wide text-muted-foreground">{definition.group}</small></span>
      </div>
      <div className="builder-node-body">
        {data.description}
        {preview && <div className="builder-node-preview">{String(preview)}</div>}
      </div>
      {definition.outputs.map((output, index) => (
        <Handle key={output} id={output} type="source" position={Position.Right} style={{ top: definition.outputs.length === 1 ? "50%" : `${38 + index * 42}%` }} />
      ))}
    </div>
  );
}

const nodeTypes = { builder: BuilderNodeView };

function FlowEditor() {
  const initial = useMemo(loadStored, []);
  const [flowName, setFlowName] = useState(initial.name);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initial.edges);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [desktopCanvas, setDesktopCanvas] = useState(() => window.innerWidth >= 1024);
  const { screenToFlowPosition, fitView } = useReactFlow();

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktopCanvas(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target || connection.source === connection.target) return;
    setEdges((current) => addEdge({ ...connection, animated: true, type: "smoothstep" }, current.filter((edge) => !(edge.source === connection.source && edge.sourceHandle === connection.sourceHandle))));
  }, []);

  const addNode = useCallback((type: string, position?: { x: number; y: number }) => {
    const id = `node-${crypto.randomUUID()}`;
    setNodes((current) => {
      const pane = document.querySelector(".react-flow")?.getBoundingClientRect();
      const fallback = screenToFlowPosition({ x: (pane?.left ?? 0) + (pane?.width ?? window.innerWidth) / 2, y: (pane?.top ?? 0) + (pane?.height ?? window.innerHeight) / 2 });
      const rightEdge = Math.max(...current.map((item) => item.position.x + 230), fallback.x - 115);
      const candidate = position ?? { x: rightEdge + 90, y: fallback.y - 55 };
      const node = nodeFromDefinition(id, type, candidate);
      return [...current.map((item) => ({ ...item, selected: false })), { ...node, selected: true }];
    });
    window.setTimeout(() => fitView({ nodes: [{ id }], padding: 0.35, duration: 200 }), 50);
    toast.success(`${definitions[type].title} added`);
  }, [screenToFlowPosition, fitView]);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/mini-interaction-node");
    if (!type || !definitions[type]) return;
    addNode(type, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  }, [addNode, screenToFlowPosition]);

  const selectedNode = nodes.find((node) => node.selected);
  const selectedDefinition = selectedNode ? definitions[(selectedNode.data as any).nodeType] : null;

  function updateSelected(key: string, value: string) {
    if (!selectedNode) return;
    setNodes((current) => current.map((node) => node.id === selectedNode.id ? { ...node, data: { ...node.data, config: { ...(node.data as any).config, [key]: value } } } : node));
  }

  function deleteSelected() {
    if (!selectedNode) return;
    setNodes((current) => current.filter((node) => node.id !== selectedNode.id));
    setEdges((current) => current.filter((edge) => edge.source !== selectedNode.id && edge.target !== selectedNode.id));
    toast.success("Node deleted");
  }

  function saveFlow() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: flowName, nodes, edges }));
    toast.success("Flow saved locally");
  }

  function resetFlow() {
    if (!window.confirm("Reset this flow and discard the saved local copy?")) return;
    const fresh = createInitial();
    setFlowName(fresh.name);
    setNodes(fresh.nodes);
    setEdges(fresh.edges);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    toast.success("Flow reset");
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("Clipboard unavailable");
    }
  }

  function exportFlow() {
    const payload = JSON.stringify({ version: 2, name: flowName, nodes, edges }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${flowName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "mini-interaction-flow"}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success("Flow JSON downloaded");
  }

  const generated = useMemo(() => generateTypeScript(nodes, edges), [nodes, edges]);
  const grouped = useMemo(() => {
    const query = libraryQuery.trim().toLowerCase();
    const result = new Map<string, [string, Definition][]>();
    for (const entry of Object.entries(definitions)) {
      const [, definition] = entry;
      const haystack = `${definition.title} ${definition.description} ${definition.group}`.toLowerCase();
      if (query && !haystack.includes(query)) continue;
      result.set(definition.group, [...(result.get(definition.group) ?? []), entry]);
    }
    return [...result.entries()];
  }, [libraryQuery]);

  return (
    <div className="flex min-h-screen flex-col bg-background lg:h-screen lg:overflow-hidden">
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-sidebar-border bg-sidebar px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button asChild variant="ghost" size="icon" className="rounded-md hover:bg-accent" aria-label="Back to documentation"><a href="#/docs/overview"><ArrowLeft className="size-5" /></a></Button>
          <img src="/assets/mini-interaction.svg" alt="" className="h-5 w-auto shrink-0" />
          <div className="min-w-0">
            <Input value={flowName} onChange={(event) => setFlowName(event.target.value)} className="h-7 w-52 border-transparent bg-transparent px-0 text-[13px] font-semibold shadow-none focus-visible:ring-1" />
            <p className="text-[11px] text-muted-foreground">Visual HTTP interaction builder</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-border bg-card text-muted-foreground"><span className="mr-1 size-1.5 rounded-full bg-muted-foreground/60" /> Local prototype</Badge>
          <Button variant="outline" size="sm" onClick={resetFlow}><RotateCcw /> Reset</Button>
          <Button variant="outline" size="sm" onClick={saveFlow}><Save /> Save</Button>
          <Button variant="outline" size="sm" onClick={exportFlow}><Download /> Export JSON</Button>
          <Button size="sm" onClick={() => copyText(generated, "TypeScript copied")}><ClipboardCopy /> Copy TypeScript</Button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[280px_minmax(0,1fr)_320px]">
        <aside className="order-2 flex max-h-80 min-h-0 flex-col border-r border-sidebar-border bg-sidebar lg:order-none lg:max-h-none">
          <div className="p-4 pb-3">
            <div className="mb-3 flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Library</span><Badge variant="secondary" className="bg-secondary text-muted-foreground">{Object.keys(definitions).length}</Badge></div>
            <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="Search nodes" autoCorrect="off" autoCapitalize="none" spellCheck={false} className="border-input bg-background pl-9 shadow-none" /></div>
          </div>
          <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
            {grouped.map(([group, items]) => (
              <div key={group} className="mb-5">
                <h2 className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{group}</h2>
                <div className="grid gap-2">
                  {items.map(([type, definition]) => {
                    const Icon = icons[type] ?? Braces;
                    return (
                      <button key={type} type="button" draggable onDragStart={(event) => event.dataTransfer.setData("application/mini-interaction-node", type)} onClick={() => addNode(type)} className="flex items-center gap-3 rounded-lg border border-transparent bg-transparent p-2.5 text-left transition hover:border-border hover:bg-accent">
                        <span className={cn("builder-node-icon", definition.category)}><Icon className="size-4" /></span>
                        <span className="min-w-0"><strong className="block text-xs">{definition.title}</strong><small className="block truncate text-[10px] text-muted-foreground">{definition.description}</small></span>
                        <Plus className="ml-auto size-4 text-muted-foreground" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </ScrollArea>
        </aside>

        <main className="order-first relative min-h-[360px] min-w-0 lg:order-none lg:min-h-[420px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onDrop={onDrop}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
            isValidConnection={(connection) => connection.source !== connection.target}
            deleteKeyCode={["Backspace", "Delete"]}
            preventScrolling={desktopCanvas}
            panOnDrag={desktopCanvas}
            fitView
            proOptions={{ hideAttribution: false }}
          >
            <Background gap={22} size={1} color="rgba(255,255,255,.11)" />
            <Controls />
            <MiniMap pannable zoomable nodeColor="#d8d8d5" maskColor="rgba(20,20,20,.72)" />
          </ReactFlow>
          <div className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 rounded-full border border-border bg-card/95 px-4 py-2 text-xs text-muted-foreground shadow-sm sm:block">Drag nodes, connect outputs to inputs, then select a node to edit it. Delete removes selection.</div>
        </main>

        <aside className="order-3 flex max-h-96 min-h-0 flex-col border-l border-sidebar-border bg-sidebar lg:order-none lg:max-h-none">
          <div className="p-4 pb-3">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Properties</div>
            <h2 className="text-base font-semibold">Inspector</h2>
          </div>
          <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
            {selectedNode && selectedDefinition ? (
              <div className="grid gap-4">
                <Card className="border-border bg-accent/50 py-3 shadow-none">
                  <CardContent className="flex items-center gap-3 px-3 py-0">
                    <span className={cn("builder-node-icon", selectedDefinition.category)}>{(() => { const Icon = icons[(selectedNode.data as any).nodeType] ?? Braces; return <Icon className="size-4" />; })()}</span>
                    <div><strong className="text-sm">{selectedDefinition.title}</strong><p className="text-xs text-muted-foreground">{selectedDefinition.description}</p></div>
                  </CardContent>
                </Card>
                {selectedDefinition.fields.map((field) => {
                  const value = String((selectedNode.data as any).config?.[field.key] ?? "");
                  return (
                    <div key={field.key} className="grid gap-2">
                      <Label htmlFor={`field-${field.key}`}>{field.label}</Label>
                      {field.type === "textarea" ? <Textarea id={`field-${field.key}`} value={value} placeholder={field.placeholder} onChange={(event) => updateSelected(field.key, event.target.value)} className="min-h-24" /> : field.type === "select" ? (
                        <Select value={value} onValueChange={(next) => updateSelected(field.key, next)}>
                          <SelectTrigger id={`field-${field.key}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{field.options?.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                        </Select>
                      ) : <Input id={`field-${field.key}`} value={value} placeholder={field.placeholder} onChange={(event) => updateSelected(field.key, event.target.value)} />}
                      {field.help && <p className="text-xs leading-relaxed text-muted-foreground">{field.help}</p>}
                    </div>
                  );
                })}
                <Button variant="destructive" onClick={deleteSelected}><Trash2 /> Delete node</Button>
              </div>
            ) : (
              <div className="grid place-items-center rounded-xl border border-dashed border-input bg-card py-16 text-center">
                <div><MousePointerClick className="mx-auto mb-4 size-8 text-primary" /><strong className="text-sm">Select a node</strong><p className="mt-1 px-6 text-xs text-muted-foreground">Its configuration will appear here.</p></div>
              </div>
            )}
            <Separator className="my-5" />
            <Card className="border-border bg-card py-3 shadow-none">
              <CardHeader className="px-3 py-0"><CardTitle className="text-sm">Generated command preview</CardTitle></CardHeader>
              <CardContent className="px-3 pb-0"><pre className="max-h-64 w-[260px] max-w-full overflow-auto whitespace-pre rounded-lg border border-border bg-muted p-3 text-[10px] leading-relaxed text-muted-foreground">{generated}</pre></CardContent>
            </Card>
          </ScrollArea>
        </aside>
      </div>
    </div>
  );
}

function findMergeNode(trueStart: string | undefined, falseStart: string | undefined, edges: Edge[]) {
  if (!trueStart || !falseStart) return undefined;
  const distances = (start: string) => {
    const seen = new Map([[start, 0]]);
    const queue = [start];
    for (let index = 0; index < queue.length; index++) {
      const id = queue[index];
      for (const edge of edges.filter((item) => item.source === id)) {
        if (!seen.has(edge.target)) {
          seen.set(edge.target, (seen.get(id) ?? 0) + 1);
          queue.push(edge.target);
        }
      }
    }
    return seen;
  };
  const trueDistances = distances(trueStart);
  const falseDistances = distances(falseStart);
  let merge: string | undefined;
  let mergeDistance = Number.POSITIVE_INFINITY;
  for (const [id, trueDistance] of trueDistances) {
    const falseDistance = falseDistances.get(id);
    if (falseDistance === undefined) continue;
    const total = trueDistance + falseDistance;
    if (total < mergeDistance) {
      merge = id;
      mergeDistance = total;
    }
  }
  return merge;
}

function generateTypeScript(nodes: Node[], edges: Edge[]) {
  const triggers = nodes.filter((node) => ["slash-command", "button"].includes((node.data as any).nodeType));
  const startNode = triggers.find((node) => edges.some((edge) => edge.source === node.id)) ?? triggers.find((node) => (node.data as any).nodeType === "slash-command") ?? triggers.find((node) => (node.data as any).nodeType === "button");
  if (!startNode) return "// Add a Slash Command or Button trigger to generate TypeScript.";
  const startType = (startNode.data as any).nodeType;
  const trigger = (startNode.data as any).config ?? {};
  const body: string[] = [];

  const edgeFrom = (nodeId: string, handles: string[]) => edges.find((edge) => edge.source === nodeId && handles.includes(edge.sourceHandle ?? "next"));
  const emitChain = (nodeId: string | undefined, depth: number, inherited: Set<string>, stopId?: string) => {
    const path = new Set(inherited);
    let current = nodes.find((node) => node.id === nodeId);
    while (current && current.id !== stopId && !path.has(current.id)) {
      path.add(current.id);
      const type = (current.data as any).nodeType;
      const config = (current.data as any).config ?? {};
      const pad = "    ".repeat(depth);
      if (type === "reply") {
        body.push(`${pad}return interaction.reply({`, `${pad}  content: ${templateCode(config.content || "Hello!")},`);
        if (config.visibility === "ephemeral") body.push(`${pad}  flags: MessageFlags.Ephemeral,`);
        body.push(`${pad}});`);
        return;
      }
      if (type === "set-variable") body.push(`${pad}const ${camel(config.name || "value")} = ${templateCode(config.value || "")};`);
      if (type === "database-get") body.push(`${pad}const storedValue = await database.get(${templateCode(config.key || "key")});`);
      if (type === "http-request") body.push(`${pad}const response = await fetch(${templateCode(config.url || "https://api.example.com")}, { method: ${JSON.stringify(config.method || "GET")} });`);
      if (type === "condition") {
        const trueEdge = edgeFrom(current.id, ["true"]);
        const falseEdge = edgeFrom(current.id, ["false"]);
        const mergeId = findMergeNode(trueEdge?.target, falseEdge?.target, edges);
        body.push(`${pad}if (${expressionCode(config.expression || "true")}) {`);
        emitChain(trueEdge?.target, depth + 1, path, mergeId);
        body.push(`${pad}} else {`);
        emitChain(falseEdge?.target, depth + 1, path, mergeId);
        body.push(`${pad}}`);
        if (!mergeId) return;
        current = nodes.find((node) => node.id === mergeId);
        continue;
      }
      current = nodes.find((node) => node.id === edgeFrom(current!.id, ["next", ""])?.target);
    }
  };
  emitChain(edgeFrom(startNode.id, ["next", ""])?.target, 1, new Set([startNode.id]));
  if (!body.some((line) => line.startsWith("    return interaction.reply"))) body.push('    return interaction.reply({ content: "Configure this generated flow before production use." });');
  if (body.some((line) => line.includes("interactionUser"))) body.unshift("    const interactionUser = interaction.user ?? interaction.member?.user;");
  const messageFlagsImport = body.some((line) => line.includes("MessageFlags.")) ? ", MessageFlags" : "";

  if (startType === "button") {
    return [
      `import { component${messageFlagsImport} } from "mini-interactions";`,
      "",
      "export const generatedButton = component(",
      `  ${JSON.stringify(trigger.customId || "generated_button")},`,
      "  async (interaction) => {",
      ...body,
      "  },",
      ");",
    ].join("\n");
  }

  return [
    `import { command, CommandBuilder${messageFlagsImport} } from "mini-interactions";`,
    "",
    `export const ${camel(trigger.name || "generated")}Command = command(`,
    "  new CommandBuilder()",
    `    .setName(${JSON.stringify(trigger.name || "generated")})`,
    `    .setDescription(${JSON.stringify(trigger.description || "Generated command")}),`,
    "  async (interaction) => {",
    ...body,
    "  },",
    ");",
  ].join("\n");
}

function normalizeExpression(value: string) {
  return value.replace(/\binteraction\.user\b/g, "interactionUser");
}

function expressionCode(value: string) {
  return normalizeExpression(value.replace(/{{\s*(.*?)\s*}}/g, "$1")) || "true";
}

function templateCode(value: string) {
  const pattern = /{{\s*(.*?)\s*}}/g;
  const parts: string[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value))) {
    const text = value.slice(lastIndex, match.index);
    if (text) parts.push(JSON.stringify(text));
    if (match[1]) parts.push(`String((${normalizeExpression(match[1])}) ?? "")`);
    lastIndex = match.index + match[0].length;
  }
  if (!parts.length) return JSON.stringify(value);
  const tail = value.slice(lastIndex);
  if (tail) parts.push(JSON.stringify(tail));
  return parts.join(" + ");
}

function camel(value: string) {
  const result = value.replace(/[^a-zA-Z0-9]+(.)/g, (_, char) => char.toUpperCase()).replace(/^[A-Z]/, (char) => char.toLowerCase());
  return /^[a-zA-Z_$]/.test(result) ? result : "generated";
}

export default function BuilderPage() {
  return <ReactFlowProvider><FlowEditor /></ReactFlowProvider>;
}
