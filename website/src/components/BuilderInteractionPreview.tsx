import {
  ChevronDown,
  Clock,
  FileText,
  Hash,
  List,
  MessageSquare,
  MousePointerClick,
  PanelTop,
  Pencil,
  Slash,
  User,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PreviewProps = {
  nodeType: string;
  title: string;
  config?: Record<string, unknown>;
};

function text(value: unknown, fallback: string) {
  const result = String(value ?? "").trim();
  return result || fallback;
}

function commandOptions(value: unknown) {
  try {
    const parsed = JSON.parse(String(value ?? ""));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function Shell({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#303542] bg-[#0e1118] shadow-[0_16px_50px_rgba(0,0,0,0.24)]">
      <div className="flex items-center justify-between border-b border-white/8 bg-white/[0.035] px-3 py-2">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-white/72"><Hash className="size-3.5 text-[#96a0ff]" /> discord-preview</div>
        <span className="rounded-full border border-white/8 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-white/38">{label}</span>
      </div>
      <div className="bg-[radial-gradient(circle_at_20%_0%,rgba(88,101,242,0.16),transparent_42%)] p-3">{children}</div>
    </div>
  );
}

function AppBadge() {
  return <span className="rounded bg-[#5865f2] px-1 py-px text-[8px] font-bold uppercase text-white">App</span>;
}

function MessageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#171a23] ring-1 ring-white/10">
        <img src="/assets/mini-interactions.svg" alt="" className="h-4 w-auto" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5"><span className="text-xs font-semibold text-white">mini-interactions</span><AppBadge /></div>
        <div className="mt-1.5">{children}</div>
      </div>
    </div>
  );
}

function ModalMock({ title, label, customId }: { title: string; label: string; customId: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#24262d] p-3 shadow-2xl">
      <div className="text-xs font-semibold text-white">{title}</div>
      <div className="mt-3 text-[9px] font-bold uppercase tracking-[0.09em] text-white/42">{label}</div>
      <div className="mt-1 rounded-md border border-white/10 bg-[#17191f] px-2 py-1.5 text-[10px] text-white/35">Type here…</div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <code className="truncate text-[9px] text-white/30">{customId}</code>
        <span className="rounded bg-[#5865f2] px-2 py-1 text-[9px] font-semibold text-white">Submit</span>
      </div>
    </div>
  );
}

export default function BuilderInteractionPreview({ nodeType, title, config = {} }: PreviewProps) {
  if (nodeType === "slash-command") {
    const name = text(config.name, "hello");
    const options = commandOptions(config.options);
    const optionNames = options.map((option) => option?.name).filter(Boolean).slice(0, 4).join(" ");
    return (
      <Shell label="slash command">
        <div className="flex gap-2.5">
          <img src="/assets/team/avatar-neo.svg" alt="" className="size-8 shrink-0 rounded-full object-cover ring-1 ring-white/12" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white">neo</div>
            <div className="mt-1 flex max-w-full items-center gap-1.5 rounded-lg border border-[#5865f2]/30 bg-[#5865f2]/12 px-2 py-1.5 font-mono text-[10px] text-[#c7cdff]">
              <Slash className="size-3 shrink-0" /><span className="min-w-0 truncate">/{name}{optionNames ? ` ${optionNames}` : ""}</span>
            </div>
            <div className="mt-1 flex items-center gap-1 overflow-hidden">
              <p className="min-w-0 truncate text-[10px] text-white/38">{text(config.description, "Say hello")}</p>
              {options.length > 0 && <span className="shrink-0 rounded-full bg-white/7 px-1.5 py-px text-[8px] font-semibold text-white/34">{options.length} option{options.length === 1 ? "" : "s"}</span>}
            </div>
          </div>
        </div>
      </Shell>
    );
  }

  if (nodeType === "user-command" || nodeType === "message-command") {
    const isUser = nodeType === "user-command";
    return (
      <Shell label="context menu">
        <div className="relative rounded-xl border border-white/8 bg-black/18 p-3">
          <div className="flex items-center gap-2 text-xs text-white/62">
            <span className="grid size-7 place-items-center rounded-full bg-white/8 text-[#a7b0ff]">{isUser ? <User className="size-3.5" /> : <MessageSquare className="size-3.5" />}</span>
            {isUser ? "Neo" : "Release notes are ready"}
          </div>
          <div className="absolute right-2 top-2 w-32 rounded-lg border border-white/10 bg-[#24262d] p-1 shadow-2xl">
            <div className="rounded-md bg-[#5865f2] px-2 py-1.5 text-[10px] font-medium text-white">{text(config.name, title)}</div>
          </div>
        </div>
      </Shell>
    );
  }

  if (nodeType === "button" || nodeType === "select-menu") {
    const isButton = nodeType === "button";
    return (
      <Shell label={isButton ? "button" : "select menu"}>
        <MessageFrame>
          <div className="rounded-lg border border-white/8 bg-white/[0.025] p-2.5">
            <div className="text-[11px] text-white/58">{isButton ? "Choose an action" : "Choose one option"}</div>
            {isButton ? (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-[#5865f2] px-2.5 py-1.5 text-[10px] font-semibold text-white"><MousePointerClick className="size-3" /> Continue</div>
            ) : (
              <div className="mt-2 flex items-center justify-between rounded-md border border-white/10 bg-[#1e2128] px-2 py-1.5 text-[10px] text-white/42"><span>Select an automation</span><ChevronDown className="size-3" /></div>
            )}
            <code className="mt-2 block truncate text-[9px] text-white/30">custom_id: {text(config.customId, isButton ? "confirm" : "choose_action")}</code>
          </div>
        </MessageFrame>
      </Shell>
    );
  }

  if (nodeType === "modal-submit") {
    return (
      <Shell label="modal submit">
        <ModalMock title="Submitted modal" label="Callback custom ID" customId={text(config.customId, "feedback_modal")} />
      </Shell>
    );
  }

  if (nodeType === "show-modal") {
    return (
      <Shell label="show modal">
        <ModalMock title={text(config.title, "Send feedback")} label={text(config.inputLabel, "Feedback")} customId={text(config.customId, "feedback_modal")} />
      </Shell>
    );
  }

  if (nodeType === "reply" || nodeType === "update-message" || nodeType === "defer-reply") {
    const isReply = nodeType === "reply";
    const isDefer = nodeType === "defer-reply";
    return (
      <Shell label={isReply ? "reply" : isDefer ? "defer" : "update"}>
        <MessageFrame>
          <div className="rounded-lg border border-white/8 bg-white/[0.025] p-2.5">
            <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.11em] text-[#9aa4ff]">
              {isReply ? <MessageSquare className="size-3" /> : isDefer ? <Clock className="size-3" /> : <Pencil className="size-3" />}
              {isReply ? "Reply" : isDefer ? "Deferred response" : "Message update"}
            </div>
            <p className="mt-2 break-words text-[11px] leading-5 text-white/64">{isDefer ? "mini-interactions is thinking…" : text(config.content, isReply ? "Hello from Mini Interactions!" : "Updated!")}</p>
            {config.visibility === "ephemeral" && <p className="mt-1 text-[9px] italic text-white/30">Only visible to you</p>}
          </div>
        </MessageFrame>
      </Shell>
    );
  }

  const iconMap: Record<string, ReactNode> = {
    condition: <List className="size-3.5" />,
    "http-request": <PanelTop className="size-3.5" />,
    "set-variable": <FileText className="size-3.5" />,
  };

  return (
    <Shell label="payload">
      <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
        <div className={cn("flex items-center gap-2 text-xs font-semibold text-white/72")}>{iconMap[nodeType] ?? <FileText className="size-3.5" />}{title}</div>
        <p className="mt-2 break-words font-mono text-[10px] leading-5 text-white/36">{text(config.content ?? config.url ?? config.key ?? config.name ?? config.expression, "Configure this node in the inspector")}</p>
      </div>
    </Shell>
  );
}
