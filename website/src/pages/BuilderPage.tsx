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
  Clock,
  Database,
  Download,
  FileText,
  GitBranch,
  Globe,
  List,
  MessageSquare,
  MessageSquareReply,
  MousePointerClick,
  PanelTop,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Slash,
  Trash2,
  User,
  Variable,
} from "lucide-react";
import { toast } from "sonner";
import BuilderInteractionPreview from "@/components/BuilderInteractionPreview";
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
type Field = { key: string; label: string; type: FieldType; placeholder?: string; options?: { value: string; label: string }[]; help?: string; advanced?: boolean };
type Definition = { group: string; category: string; title: string; description: string; inputs: string[]; outputs: string[]; fields: Field[]; defaults: Record<string, string> };

const definitions: Record<string, Definition> = {
  "slash-command": {
    group: "Triggers", category: "trigger", title: "Slash Command", description: "Starts when a slash command is used.", inputs: [], outputs: ["next"],
    fields: [
      { key: "name", label: "Command name", type: "text", placeholder: "hello" },
      { key: "description", label: "Description", type: "text", placeholder: "Say hello" },
      {
        key: "options",
        label: "Options JSON",
        type: "textarea",
        placeholder: '[{"type":"string","name":"text","description":"Text to echo","required":true}]',
        help: "Array of string, number, attachment, user, role, mentionable, channel, subcommand, or subcommand_group options. Nested options, choices, autocomplete, min/max values, and channelTypes are supported.",
      },
      { key: "defaultMemberPermissions", label: "Default member permissions", type: "text", placeholder: "8", help: "Optional permission bitfield string, or null.", advanced: true },
      { key: "dmPermission", label: "DM permission", type: "select", options: [{ value: "default", label: "Default" }, { value: "true", label: "Allowed" }, { value: "false", label: "Disabled" }], advanced: true },
      { key: "nsfw", label: "NSFW", type: "select", options: [{ value: "default", label: "Default" }, { value: "true", label: "True" }, { value: "false", label: "False" }], advanced: true },
      { key: "contexts", label: "Contexts", type: "text", placeholder: "guild,bot,dm", help: "Comma-separated command contexts.", advanced: true },
      { key: "integrationTypes", label: "Integration types", type: "text", placeholder: "guild,user", help: "Comma-separated install types.", advanced: true },
      { key: "nameLocalizations", label: "Name localizations JSON", type: "textarea", placeholder: '{"tr":"merhaba"}', advanced: true },
      { key: "descriptionLocalizations", label: "Description localizations JSON", type: "textarea", placeholder: '{"tr":"Merhaba de"}', advanced: true },
    ],
    defaults: { name: "hello", description: "Say hello", options: "", defaultMemberPermissions: "", dmPermission: "default", nsfw: "default", contexts: "", integrationTypes: "", nameLocalizations: "", descriptionLocalizations: "" },
  },
  button: {
    group: "Triggers", category: "trigger", title: "Button", description: "Starts when a message button is pressed.", inputs: [], outputs: ["next"],
    fields: [{ key: "customId", label: "Custom ID", type: "text", placeholder: "confirm" }], defaults: { customId: "confirm" },
  },
  "select-menu": {
    group: "Triggers", category: "trigger", title: "Select Menu", description: "Starts when a select menu value is submitted.", inputs: [], outputs: ["next"],
    fields: [{ key: "customId", label: "Custom ID", type: "text", placeholder: "choose_action" }], defaults: { customId: "choose_action" },
  },
  "modal-submit": {
    group: "Triggers", category: "trigger", title: "Modal Submit", description: "Starts when a modal is submitted.", inputs: [], outputs: ["next"],
    fields: [{ key: "customId", label: "Custom ID", type: "text", placeholder: "feedback_modal" }], defaults: { customId: "feedback_modal" },
  },
  "user-command": {
    group: "Triggers", category: "trigger", title: "User Command", description: "Starts from a user context menu.", inputs: [], outputs: ["next"],
    fields: [{ key: "name", label: "Command name", type: "text", placeholder: "Inspect User" }], defaults: { name: "Inspect User" },
  },
  "message-command": {
    group: "Triggers", category: "trigger", title: "Message Command", description: "Starts from a message context menu.", inputs: [], outputs: ["next"],
    fields: [{ key: "name", label: "Command name", type: "text", placeholder: "Report Message" }], defaults: { name: "Report Message" },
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
  "defer-reply": {
    group: "Discord", category: "discord", title: "Defer Reply", description: "Acknowledges the interaction before slower work.", inputs: ["input"], outputs: ["next"],
    fields: [{ key: "visibility", label: "Visibility", type: "select", options: [{ value: "public", label: "Public" }, { value: "ephemeral", label: "Ephemeral" }] }],
    defaults: { visibility: "public" },
  },
  "update-message": {
    group: "Discord", category: "discord", title: "Update Message", description: "Updates the component message in place.", inputs: ["input"], outputs: [],
    fields: [{ key: "content", label: "Message", type: "textarea", placeholder: "Updated!" }],
    defaults: { content: "Updated!" },
  },
  "show-modal": {
    group: "Discord", category: "discord", title: "Show Modal", description: "Opens a Discord modal with one text field.", inputs: ["input"], outputs: [],
    fields: [
      { key: "customId", label: "Modal custom ID", type: "text", placeholder: "feedback_modal" },
      { key: "title", label: "Modal title", type: "text", placeholder: "Send feedback" },
      { key: "inputLabel", label: "Input label", type: "text", placeholder: "Feedback" },
      { key: "inputCustomId", label: "Input custom ID", type: "text", placeholder: "feedback_text" },
    ],
    defaults: { customId: "feedback_modal", title: "Send feedback", inputLabel: "Feedback", inputCustomId: "feedback_text" },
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
  "select-menu": List,
  "modal-submit": FileText,
  "user-command": User,
  "message-command": MessageSquare,
  condition: GitBranch,
  reply: MessageSquareReply,
  "defer-reply": Clock,
  "update-message": Pencil,
  "show-modal": PanelTop,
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
const triggerNodeTypes = new Set(["slash-command", "button", "select-menu", "modal-submit", "user-command", "message-command"]);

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
    const type = event.dataTransfer.getData("application/mini-interactions-node");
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
    link.download = `${flowName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "mini-interactions-flow"}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    toast.success("Flow JSON downloaded");
  }

  const generated = useMemo(() => generateTypeScript(nodes, edges, selectedNode?.id), [nodes, edges, selectedNode?.id]);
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

  function renderField(field: Field) {
    const value = String((selectedNode?.data as any)?.config?.[field.key] ?? "");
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
  }

  function addOptionTemplate(type: string) {
    if (!selectedNode) return;
    const currentValue = String((selectedNode.data as any).config?.options ?? "");
    const parsed = parseJsonValue(currentValue);
    if (currentValue.trim() && !Array.isArray(parsed)) {
      toast.error("Fix Options JSON before adding another option");
      return;
    }
    const templates: Record<string, CommandOptionConfig> = {
      string: { type: "string", name: "text", description: "Text input", required: true },
      number: { type: "number", name: "count", description: "Number input", minValue: 0 },
      attachment: { type: "attachment", name: "file", description: "File input", required: true },
      user: { type: "user", name: "member", description: "Member input", required: true },
      role: { type: "role", name: "role", description: "Role input", required: true },
      mentionable: { type: "mentionable", name: "target", description: "Mentionable input", required: true },
      channel: { type: "channel", name: "channel", description: "Channel input", channelTypes: ["guild_text"] },
      subcommand: { type: "subcommand", name: "action", description: "Run an action", options: [{ type: "string", name: "value", description: "Action value", required: true }] },
      subcommand_group: { type: "subcommand_group", name: "admin", description: "Admin commands", options: [{ type: "subcommand", name: "action", description: "Run an admin action", options: [{ type: "user", name: "member", description: "Target member", required: true }] }] },
    };
    const template = templates[type];
    if (!template) return;
    const existing = Array.isArray(parsed) ? parsed : [];
    updateSelected("options", JSON.stringify([...existing, template], null, 2));
  }

  return (
    <div className="flex min-h-screen flex-col bg-background lg:h-screen lg:overflow-hidden">
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-sidebar-border bg-sidebar px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button asChild variant="ghost" size="icon" className="rounded-md hover:bg-accent" aria-label="Back to documentation"><a href="#/docs/overview"><ArrowLeft className="size-5" /></a></Button>
          <img src="/assets/mini-interactions.svg" alt="" className="h-5 w-auto shrink-0" />
          <div className="min-w-0">
            <Input value={flowName} onChange={(event) => setFlowName(event.target.value)} className="h-7 w-52 border-transparent bg-transparent px-0 text-[13px] font-semibold shadow-none focus-visible:ring-1" />
            <p className="text-[11px] text-muted-foreground">Visual Discord interaction builder</p>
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
                      <button key={type} type="button" draggable onDragStart={(event) => event.dataTransfer.setData("application/mini-interactions-node", type)} onClick={() => addNode(type)} className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.025] p-2.5 text-left shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] transition hover:border-[#5865f2]/45 hover:bg-[#5865f2]/10 hover:shadow-[0_10px_28px_rgba(0,0,0,0.22)] active:scale-[0.99]">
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
            <MiniMap pannable zoomable nodeColor="#495062" maskColor="rgba(20,20,20,.72)" />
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
                <BuilderInteractionPreview
                  nodeType={(selectedNode.data as any).nodeType}
                  title={selectedDefinition.title}
                  config={(selectedNode.data as any).config}
                />
                {selectedDefinition.fields.filter((field) => !field.advanced).map(renderField)}
                {(selectedNode.data as any).nodeType === "slash-command" && (
                  <div className="grid gap-2">
                    <Label>Add option template</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {["string", "number", "attachment", "user", "role", "mentionable", "channel", "subcommand", "subcommand_group"].map((type) => (
                        <button key={type} type="button" onClick={() => addOptionTemplate(type)} className="rounded-full border border-border bg-card px-2 py-1 text-[10px] font-medium text-muted-foreground transition hover:border-[#5865f2]/50 hover:bg-[#5865f2]/10 hover:text-foreground">
                          {type.replace("_", " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {selectedDefinition.fields.some((field) => field.advanced) && (
                  <details className="rounded-xl border border-border bg-card/60 px-3 py-2.5">
                    <summary className="cursor-pointer text-xs font-semibold text-foreground">Advanced command settings</summary>
                    <div className="mt-4 grid gap-4">{selectedDefinition.fields.filter((field) => field.advanced).map(renderField)}</div>
                  </details>
                )}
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

type CommandOptionConfig = {
  type?: string;
  name?: string;
  description?: string;
  required?: boolean;
  autocomplete?: boolean;
  choices?: { name: string; value: string | number }[];
  minLength?: number;
  maxLength?: number;
  minValue?: number;
  maxValue?: number;
  channelTypes?: (string | number)[];
  options?: CommandOptionConfig[];
  nameLocalizations?: Record<string, string> | null;
  descriptionLocalizations?: Record<string, string> | null;
};

function parseJsonValue(value: unknown) {
  const source = String(value ?? "").trim();
  if (!source) return undefined;
  try {
    return JSON.parse(source);
  } catch {
    return undefined;
  }
}

function parseJsonArray(value: unknown): CommandOptionConfig[] {
  const parsed = parseJsonValue(value);
  return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === "object" && !Array.isArray(item)) : [];
}

function jsonObjectCode(value: unknown) {
  if (value === null) return "null";
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.keys(value).length ? JSON.stringify(value) : "";
  }
  const parsed = parseJsonValue(value);
  if (parsed === null) return "null";
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !Object.keys(parsed).length) return "";
  return JSON.stringify(parsed);
}

function commaList(value: unknown) {
  return String(value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
}

function booleanMethod(lines: string[], method: string, value: unknown) {
  if (value === "true" || value === "false") lines.push(`    .${method}(${value})`);
}

function enumList(lines: string[], method: string, value: unknown, enumName: string, entries: Record<string, string>) {
  const items = commaList(value).map((item) => entries[item.toLowerCase()]).filter(Boolean);
  if (items.length) lines.push(`    .${method}([${items.map((item) => `${enumName}.${item}`).join(", ")}])`);
}

const commandOptionMethods: Record<string, string> = {
  string: "addStringOption",
  number: "addNumberOption",
  attachment: "addAttachmentOption",
  user: "addUserOption",
  role: "addRoleOption",
  mentionable: "addMentionableOption",
  channel: "addChannelOption",
  subcommand: "addSubcommand",
  subcommand_group: "addSubcommandGroup",
};

const channelTypes: Record<string, string> = {
  guildtext: "GuildText",
  text: "GuildText",
  dm: "DM",
  guildvoice: "GuildVoice",
  voice: "GuildVoice",
  groupdm: "GroupDM",
  guildcategory: "GuildCategory",
  category: "GuildCategory",
  guildannouncement: "GuildAnnouncement",
  announcement: "GuildAnnouncement",
  announcementthread: "AnnouncementThread",
  publicthread: "PublicThread",
  privatethread: "PrivateThread",
  guildstagevoice: "GuildStageVoice",
  stage: "GuildStageVoice",
  guilddirectory: "GuildDirectory",
  directory: "GuildDirectory",
  guildforum: "GuildForum",
  forum: "GuildForum",
  guildmedia: "GuildMedia",
  media: "GuildMedia",
};

function normalizedKey(value: unknown) {
  return String(value ?? "").replace(/[\s_-]+/g, "").toLowerCase();
}

function channelTypeCode(value: unknown) {
  const name = channelTypes[normalizedKey(value)];
  return name ? `ChannelType.${name}` : "";
}

function optionChainLines(option: CommandOptionConfig, parameter: string, pad: string, type: string) {
  const lines = [`${pad}${parameter}.setName(${JSON.stringify(option.name)})`];
  const chainPad = `${pad}  `;
  const nameLocalizations = jsonObjectCode(option.nameLocalizations);
  const descriptionLocalizations = jsonObjectCode(option.descriptionLocalizations);
  if (nameLocalizations) lines.push(`${chainPad}.setNameLocalizations(${nameLocalizations})`);
  lines.push(`${chainPad}.setDescription(${JSON.stringify(option.description)})`);
  if (descriptionLocalizations) lines.push(`${chainPad}.setDescriptionLocalizations(${descriptionLocalizations})`);
  if (type !== "subcommand" && type !== "subcommand_group" && option.required === true) lines.push(`${chainPad}.setRequired(true)`);
  if ((type === "string" || type === "number") && Array.isArray(option.choices) && option.choices.length) {
    lines.push(`${chainPad}.setChoices(`);
    for (const choice of option.choices.filter((item) => item && typeof item === "object").slice(0, 25)) {
      const rawValue = type === "number" && typeof choice.value === "string" ? Number(choice.value) : choice.value;
      lines.push(`${chainPad}  { name: ${JSON.stringify(choice.name)}, value: ${JSON.stringify(Number.isNaN(rawValue) ? 0 : rawValue)} },`);
    }
    lines.push(`${chainPad})`);
  }
  if ((type === "string" || type === "number") && option.autocomplete === true) lines.push(`${chainPad}.setAutocomplete(true)`);
  if (type === "string" && typeof option.minLength === "number") lines.push(`${chainPad}.setMinLength(${option.minLength})`);
  if (type === "string" && typeof option.maxLength === "number") lines.push(`${chainPad}.setMaxLength(${option.maxLength})`);
  if (type === "number" && typeof option.minValue === "number") lines.push(`${chainPad}.setMinValue(${option.minValue})`);
  if (type === "number" && typeof option.maxValue === "number") lines.push(`${chainPad}.setMaxValue(${option.maxValue})`);
  if (type === "channel" && Array.isArray(option.channelTypes)) {
    const types = option.channelTypes.map(channelTypeCode).filter(Boolean);
    if (types.length) lines.push(`${chainPad}.addChannelTypes(${types.join(", ")})`);
  }
  for (const child of Array.isArray(option.options) ? option.options.filter((item) => item && typeof item === "object").slice(0, 25) : []) {
    const childType = String(child.type ?? "string").toLowerCase().replace(/-/g, "_");
    if (type === "subcommand" && (childType === "subcommand" || childType === "subcommand_group")) continue;
    if (type === "subcommand_group" && childType !== "subcommand") continue;
    lines.push(...commandOptionLines(child, chainPad));
  }
  return lines;
}

function commandOptionLines(option: CommandOptionConfig, pad: string): string[] {
  const type = String(option.type ?? "string").toLowerCase().replace(/-/g, "_");
  const method = commandOptionMethods[type];
  if (!method || !option.name || !option.description) return [];
  const parameter = type === "subcommand" ? "subcommand" : type === "subcommand_group" ? "group" : "option";
  const body = optionChainLines(option, parameter, `${pad}  `, type);
  body[body.length - 1] += ",";
  return [`${pad}.${method}((${parameter}) =>`, ...body, `${pad})`];
}

function commandBuilderLines(trigger: Record<string, any>) {
  const lines = [
    "  new CommandBuilder()",
    `    .setName(${JSON.stringify(trigger.name || "generated")})`,
  ];
  const nameLocalizations = jsonObjectCode(trigger.nameLocalizations);
  const descriptionLocalizations = jsonObjectCode(trigger.descriptionLocalizations);
  if (nameLocalizations) lines.push(`    .setNameLocalizations(${nameLocalizations})`);
  lines.push(`    .setDescription(${JSON.stringify(trigger.description || "Generated command")})`);
  if (descriptionLocalizations) lines.push(`    .setDescriptionLocalizations(${descriptionLocalizations})`);
  const permissions = String(trigger.defaultMemberPermissions ?? "").trim();
  if (permissions) lines.push(`    .setDefaultMemberPermissions(${permissions === "null" ? "null" : JSON.stringify(permissions)})`);
  booleanMethod(lines, "setDMPermission", trigger.dmPermission);
  booleanMethod(lines, "setNSFW", trigger.nsfw);
  enumList(lines, "setContexts", trigger.contexts, "CommandContext", { guild: "Guild", bot: "Bot", dm: "DM" });
  enumList(lines, "setIntegrationTypes", trigger.integrationTypes, "IntegrationType", { guild: "GuildInstall", user: "UserInstall" });
  for (const option of parseJsonArray(trigger.options).slice(0, 25)) {
    lines.push(...commandOptionLines(option, "    "));
  }
  lines[lines.length - 1] += ",";
  return lines;
}

function generateTypeScript(nodes: Node[], edges: Edge[], preferredTriggerId?: string) {
  const triggers = nodes.filter((node) => triggerNodeTypes.has((node.data as any).nodeType));
  const startNode = triggers.find((node) => node.id === preferredTriggerId) ?? triggers.find((node) => edges.some((edge) => edge.source === node.id)) ?? triggers[0];
  if (!startNode) return "// Add a command, component, or modal trigger to generate TypeScript.";
  const startType = (startNode.data as any).nodeType;
  const trigger = (startNode.data as any).config ?? {};
  const edgeFrom = (nodeId: string, handles: string[]) => edges.find((edge) => edge.source === nodeId && handles.includes(edge.sourceHandle ?? "next"));
  const entryTarget = edgeFrom(startNode.id, ["next", ""])?.target;

  const reachable: Node[] = [];
  const seen = new Set<string>([startNode.id]);
  const visit = (nodeId: string | undefined) => {
    if (!nodeId || seen.has(nodeId)) return;
    const node = nodes.find((item) => item.id === nodeId);
    if (!node) return;
    seen.add(nodeId);
    reachable.push(node);
    if ((node.data as any).nodeType === "reply") return;
    for (const edge of edges.filter((item) => item.source === nodeId)) visit(edge.target);
  };
  visit(entryTarget);

  const flowNames = new Map(reachable.map((node, index) => [node.id, `flow${index}`]));
  const callFor = (nodeId: string | undefined) => nodeId && flowNames.has(nodeId) ? `${flowNames.get(nodeId)}()` : "undefined";
  const variableNames = Array.from(new Set(
    reachable
      .filter((node) => (node.data as any).nodeType === "set-variable")
      .map((node) => camel((node.data as any).config?.name || "value")),
  ));
  if (reachable.some((node) => (node.data as any).nodeType === "database-get")) variableNames.push("storedValue");
  if (reachable.some((node) => (node.data as any).nodeType === "http-request")) variableNames.push("response");

  const body: string[] = variableNames.map((name) => `    let ${name};`);
  for (const node of reachable) {
    const type = (node.data as any).nodeType;
    const config = (node.data as any).config ?? {};
    const name = flowNames.get(node.id)!;
    body.push(`    async function ${name}() {`);
    const pad = "      ";
    if (type === "reply") {
      body.push(`${pad}return interaction.reply({`, `${pad}  content: ${templateCode(config.content || "Hello!")},`);
      if (config.visibility === "ephemeral") body.push(`${pad}  flags: MessageFlags.Ephemeral,`);
      body.push(`${pad}});`);
    } else if (type === "update-message") {
      body.push(`${pad}return interaction.update({`, `${pad}  content: ${templateCode(config.content || "Updated!")},`, `${pad}});`);
    } else if (type === "show-modal") {
      body.push(
        `${pad}return interaction.showModal(`,
        `${pad}  new ModalBuilder()`,
        `${pad}    .setCustomId(${JSON.stringify(config.customId || "feedback_modal")})`,
        `${pad}    .setTitle(${JSON.stringify(config.title || "Send feedback")})`,
        `${pad}    .addComponents(`,
        `${pad}      new LabelBuilder()`,
        `${pad}        .setLabel(${JSON.stringify(config.inputLabel || "Feedback")})`,
        `${pad}        .setComponent(`,
        `${pad}          new TextInputBuilder()`,
        `${pad}            .setCustomId(${JSON.stringify(config.inputCustomId || "feedback_text")})`,
        `${pad}            .setStyle(TextInputStyle.Paragraph),`,
        `${pad}        ),`,
        `${pad}    ),`,
        `${pad});`,
      );
    } else if (type === "condition") {
      const trueTarget = edgeFrom(node.id, ["true"])?.target;
      const falseTarget = edgeFrom(node.id, ["false"])?.target;
      body.push(`${pad}if (${expressionCode(config.expression || "true")}) {`);
      body.push(`${pad}  return ${callFor(trueTarget)};`);
      body.push(`${pad}}`);
      body.push(`${pad}return ${callFor(falseTarget)};`);
    } else {
      if (type === "defer-reply") {
        const deferOptions = config.visibility === "ephemeral" ? "{ flags: MessageFlags.Ephemeral }" : "";
        body.push(`${pad}await interaction.deferReply(${deferOptions});`);
      }
      if (type === "set-variable") body.push(`${pad}${camel(config.name || "value")} = ${templateCode(config.value || "")};`);
      if (type === "database-get") body.push(`${pad}storedValue = await database.get(${templateCode(config.key || "key")});`);
      if (type === "http-request") body.push(`${pad}response = await fetch(${templateCode(config.url || "https://api.example.com")}, { method: ${JSON.stringify(config.method || "GET")} });`);
      body.push(`${pad}return ${callFor(edgeFrom(node.id, ["next", ""])?.target)};`);
    }
    body.push("    }");
  }

  const entryName = entryTarget ? flowNames.get(entryTarget) : undefined;
  if (entryName) {
    body.push(`    const result = await ${entryName}();`);
    body.push('    if (!result) return interaction.reply({ content: "Configure this generated flow before production use." });');
  } else {
    body.push('    return interaction.reply({ content: "Configure this generated flow before production use." });');
  }
  if (body.some((line) => line.includes("interactionUser"))) body.unshift("    const interactionUser = interaction.user ?? interaction.member?.user;");

  const commandLines = startType === "slash-command" ? commandBuilderLines(trigger) : [];
  const importNames = new Set<string>();
  const addImports = (...names: string[]) => names.forEach((name) => importNames.add(name));
  if (startType === "slash-command") addImports("command", "CommandBuilder");
  if (startType === "user-command") addImports("userCommand", "UserCommandBuilder");
  if (startType === "message-command") addImports("messageCommand", "MessageCommandBuilder");
  if (startType === "button" || startType === "select-menu") addImports("component");
  if (startType === "modal-submit") addImports("modal");
  if (body.some((line) => line.includes("MessageFlags."))) addImports("MessageFlags");
  if (commandLines.some((line) => line.includes("CommandContext."))) addImports("CommandContext");
  if (commandLines.some((line) => line.includes("IntegrationType."))) addImports("IntegrationType");
  if (commandLines.some((line) => line.includes("ChannelType."))) addImports("ChannelType");
  if (reachable.some((node) => (node.data as any).nodeType === "show-modal")) addImports("ModalBuilder", "LabelBuilder", "TextInputBuilder", "TextInputStyle");
  const importLine = `import { ${[...importNames].join(", ")} } from "mini-interactions";`;

  if (startType === "button" || startType === "select-menu") {
    const exportName = `${camel(trigger.customId || (startType === "button" ? "generatedButton" : "generatedSelect"))}Component`;
    return [
      importLine,
      "",
      `export const ${exportName} = component(`,
      `  ${JSON.stringify(trigger.customId || "generated_component")},`,
      "  async (interaction) => {",
      ...body,
      "  },",
      ");",
    ].join("\n");
  }

  if (startType === "modal-submit") {
    return [
      importLine,
      "",
      `export const ${camel(trigger.customId || "generatedModal")}Handler = modal(`,
      `  ${JSON.stringify(trigger.customId || "generated_modal")},`,
      "  async (interaction) => {",
      ...body,
      "  },",
      ");",
    ].join("\n");
  }

  if (startType === "user-command" || startType === "message-command") {
    const isUserCommand = startType === "user-command";
    return [
      importLine,
      "",
      `export const ${camel(trigger.name || "generated")}Command = ${isUserCommand ? "userCommand" : "messageCommand"}(`,
      `  new ${isUserCommand ? "UserCommandBuilder" : "MessageCommandBuilder"}()`,
      `    .setName(${JSON.stringify(trigger.name || "Generated Command")}),`,
      "  async (interaction) => {",
      ...body,
      "  },",
      ");",
    ].join("\n");
  }

  return [
    importLine,
    "",
    `export const ${camel(trigger.name || "generated")}Command = command(`,
    ...commandLines,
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
