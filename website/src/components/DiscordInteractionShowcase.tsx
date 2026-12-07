import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  ChevronDown,
  GitBranch,
  Hash,
  Loader2,
  MessageSquareReply,
  MousePointerClick,
  Plus,
  Send,
  Slash,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground";

const componentButtons = [
  ["deploy", "Deploy", "bg-[#5865f2] hover:bg-[#4752c4]"],
  ["approve", "Approve", "bg-[#248046] hover:bg-[#1a6334]"],
  ["reject", "Reject", "bg-[#da373c] hover:bg-[#a12828]"],
  ["details", "Details", "bg-[#2b2d31] hover:bg-[#35373c] ring-1 ring-white/10"],
] as const;

const automationOptions = {
  "create-issue": "Create GitHub issue",
  "sync-project": "Sync project board",
  "dispatch-ci": "Dispatch CI workflow",
  "assign-milestone": "Assign milestone",
} as const;

const automationSteps = [
  [GitBranch, "GitHub push", "webhook verified"],
  [Zap, "mini-interactions", "event routed"],
  [Bell, "Discord channel", "release posted"],
] as const;

function CommandDemo() {
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const [action, setAction] = useState("Ready for a component interaction");
  const timeoutRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timeoutRef.current), []);

  const runCommand = () => {
    if (state === "running") return;
    setState("running");
    setAction("Running /release-notes…");
    window.clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(() => {
      setState("done");
      setAction("Choose what happens next");
    }, 650);
  };

  return (
    <Card className="relative min-h-[430px] rounded-[1.6rem] border-white/10 bg-[#0c0e13] p-0 shadow-[0_24px_80px_rgba(0,0,0,0.28)] ring-white/10 lg:col-span-7 lg:row-span-2">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(88,101,242,0.22),transparent_34%),radial-gradient(circle_at_85%_20%,rgba(87,242,180,0.1),transparent_28%)]" />
      <div className="relative flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/8 text-[#9aa4ff]"><Hash className="size-4" /></span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">release-control</p>
            <p className="text-[11px] text-white/45">Discord interaction preview</p>
          </div>
        </div>
        <span className="rounded-full border border-white/10 bg-white/6 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/55">Live mock</span>
      </div>

      <div className="relative grid flex-1 content-start gap-1 px-3 py-4 sm:px-5">
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 rounded-2xl px-2 py-3 hover:bg-white/[0.025]">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#737dff] to-[#3038a8] text-sm font-bold text-white">N</div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-semibold text-white">neo</span>
              <span className="text-[10px] text-white/35">Today at 12:47</span>
            </div>
            <button
              type="button"
              onClick={runCommand}
              className="mt-1.5 inline-flex w-full min-w-0 items-center gap-2 rounded-lg border border-[#5865f2]/30 bg-[#5865f2]/12 px-2.5 py-1.5 text-left font-mono text-[12px] text-[#c7cdff] transition hover:border-[#5865f2]/60 hover:bg-[#5865f2]/20 sm:w-auto sm:max-w-full"
            >
              <Slash className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate">/release-notes version:1.4.0 channel:#updates</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 rounded-2xl px-2 py-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#151822] ring-1 ring-white/10">
            <img src="/assets/mini-interaction.svg" alt="" className="h-5 w-auto" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="text-sm font-semibold text-white">mini-interaction</span>
              <span className="rounded bg-[#5865f2] px-1 py-px text-[9px] font-bold uppercase text-white">App</span>
              <span className="text-[10px] text-white/35">Just now</span>
            </div>

            {state === "idle" && (
              <div className="mt-2 w-full max-w-md rounded-2xl border border-dashed border-white/12 bg-white/[0.025] p-4 text-sm leading-6 text-white/48">
                Click the slash command above to simulate Discord sending a verified interaction to your edge handler.
              </div>
            )}

            {state === "running" && (
              <div className="mt-2 flex w-full max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 text-sm text-white/62">
                <Loader2 className="size-4 animate-spin text-[#9aa4ff]" /> Verifying signature and loading command…
              </div>
            )}

            {state === "done" && (
              <div className="mt-2 w-full max-w-md overflow-hidden rounded-xl border border-white/10 bg-[#171922]">
                <div className="border-l-4 border-[#5865f2] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white"><Sparkles className="size-4 text-[#9aa4ff]" /> Release notes generated</div>
                  <p className="mt-2 text-sm leading-6 text-white/62">12 pull requests, 4 issues, and 2 milestones were assembled into a Discord-ready update.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {[
                      ["ship", "Ship it", "bg-[#5865f2] hover:bg-[#4752c4]"],
                      ["issue", "Open issue", "bg-[#2b2d31] hover:bg-[#35373c] ring-1 ring-white/10"],
                      ["ci", "Run CI", "bg-[#248046] hover:bg-[#1a6334]"],
                    ].map(([id, label, classes]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAction(`${label} interaction received`)}
                        className={cn("rounded-md px-3 py-1.5 text-xs font-semibold text-white transition", classes)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center gap-2 text-xs text-white/42">
              <MessageSquareReply className="size-3.5 text-[#9aa4ff]" />
              <span>{action}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10 p-4 sm:px-5">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.045] px-3 py-2.5 text-sm text-white/35 ring-1 ring-white/8">
          <Plus className="size-4" />
          <span className="min-w-0 flex-1 truncate">Message #release-control</span>
          <Send className="size-4 text-white/25" />
        </div>
      </div>
    </Card>
  );
}

function ButtonsDemo() {
  const [pressed, setPressed] = useState("deploy");

  return (
    <Card className="rounded-[1.4rem] border-white/10 bg-[#111318] p-5 shadow-none ring-white/10 lg:col-span-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={eyebrow}>Buttons</p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight text-white">Component callbacks</h3>
        </div>
        <span className="grid size-9 place-items-center rounded-xl bg-[#5865f2]/14 text-[#9aa4ff]"><MousePointerClick className="size-4" /></span>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {componentButtons.map(([id, label, classes]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPressed(id)}
            className={cn("rounded-lg px-3 py-2 text-xs font-semibold text-white transition active:scale-[0.98]", classes)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-white/8 bg-black/22 p-3 font-mono text-[11px] leading-5 text-white/48">
        custom_id: <span className="text-[#a7b0ff]">"{pressed}"</span><br />
        type: <span className="text-[#8ee6b0]">MESSAGE_COMPONENT</span>
      </div>
    </Card>
  );
}

function SelectDemo() {
  const [value, setValue] = useState("create-issue");

  return (
    <Card className="rounded-[1.4rem] border-white/10 bg-[#111318] p-5 shadow-none ring-white/10 lg:col-span-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={eyebrow}>Select menus</p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight text-white">Structured choices</h3>
        </div>
        <span className="grid size-9 place-items-center rounded-xl bg-[#57f2b4]/10 text-[#7deec2]"><ChevronDown className="size-4" /></span>
      </div>
      <div className="relative mt-5">
        <select
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="w-full appearance-none rounded-xl border border-white/10 bg-[#1e2128] px-3 py-2.5 text-sm font-medium text-white outline-none transition focus:border-[#5865f2]"
          aria-label="Choose an automation"
        >
          {Object.entries(automationOptions).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/38" />
      </div>
      <p className="mt-3 text-xs leading-5 text-white/45">Selected values arrive as typed interaction data, ready to route into Discord or GitHub automation.</p>
      <div className="mt-4 rounded-xl border border-white/8 bg-black/22 p-3 font-mono text-[11px] leading-5 text-white/48">
        values: [<span className="text-[#a7b0ff]">"{value}"</span>]
      </div>
    </Card>
  );
}

function ModalDemo() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("Ship mini-interactions 1.4");
  const [submitted, setSubmitted] = useState(false);

  return (
    <Card className="relative min-h-[250px] rounded-[1.4rem] border-white/10 bg-[#111318] p-5 shadow-none ring-white/10 lg:col-span-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={eyebrow}>Modals</p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight text-white">Collect input in place</h3>
        </div>
        <span className="grid size-9 place-items-center rounded-xl bg-white/8 text-white/68"><Plus className="size-4" /></span>
      </div>
      <p className="mt-3 text-sm leading-6 text-white/48">Open a Discord-style modal, submit text, and keep the interaction inside the same flow.</p>
      <Button type="button" onClick={() => { setOpen(true); setSubmitted(false); }} className="mt-5 rounded-lg bg-white text-black hover:bg-white/85">Open milestone modal</Button>
      {submitted && <p className="mt-3 flex items-center gap-2 text-xs text-[#8ee6b0]"><Check className="size-3.5" /> Modal submitted: {title}</p>}

      {open && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/58 p-4 backdrop-blur-sm">
          <form
            className="w-full max-w-[290px] rounded-2xl border border-white/10 bg-[#24262d] p-4 shadow-2xl"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              setOpen(false);
            }}
          >
            <h4 className="text-sm font-semibold text-white">Create milestone</h4>
            <label className="mt-4 block text-[11px] font-semibold uppercase tracking-wide text-white/45" htmlFor="milestone-title">Title</label>
            <input
              id="milestone-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="mt-2 w-full rounded-lg border border-white/10 bg-[#17191f] px-3 py-2 text-sm text-white outline-none focus:border-[#5865f2]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} className="text-white/62 hover:bg-white/8 hover:text-white">Cancel</Button>
              <Button type="submit" size="sm" className="bg-[#5865f2] text-white hover:bg-[#4752c4]">Submit</Button>
            </div>
          </form>
        </div>
      )}
    </Card>
  );
}

function AutomationDemo() {
  return (
    <Card className="rounded-[1.4rem] border-white/10 bg-[#111318] p-5 shadow-none ring-white/10 lg:col-span-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className={eyebrow}>Automation loop</p>
          <h3 className="mt-2 text-lg font-semibold tracking-tight text-white">GitHub events become Discord actions</h3>
        </div>
        <span className="rounded-full border border-[#57f2b4]/18 bg-[#57f2b4]/8 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8ee6b0]">Signed end-to-end</span>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {automationSteps.map(([Icon, title, caption], index) => (
          <div key={title} className="relative rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            {index < automationSteps.length - 1 && <div className="absolute -right-3 top-1/2 hidden h-px w-3 bg-gradient-to-r from-white/24 to-transparent sm:block" />}
            <span className="grid size-9 place-items-center rounded-xl bg-[#5865f2]/13 text-[#a7b0ff]"><Icon className="size-4" /></span>
            <h4 className="mt-4 text-sm font-semibold text-white">{title}</h4>
            <p className="mt-1 text-xs text-white/43">{caption}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function DiscordInteractionShowcase() {
  return (
    <section className="mt-8 sm:mt-10 lg:mt-12">
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className={eyebrow}>Interactive Discord primitives</p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-[-0.04em] text-foreground sm:text-4xl">Design the interaction before you wire the bot.</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
            Slash commands, buttons, select menus, modals, and GitHub automations presented as product UI—not invisible plumbing.
          </p>
        </div>
        <Button asChild variant="outline" className="w-fit rounded-md border-input hover:bg-accent">
          <a href="#/builder">Compose your flow <Sparkles className="size-4" /></a>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
        <CommandDemo />
        <ButtonsDemo />
        <SelectDemo />
        <ModalDemo />
        <AutomationDemo />
      </div>
    </section>
  );
}
