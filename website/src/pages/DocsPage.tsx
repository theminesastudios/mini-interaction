import { useEffect, useMemo, useRef, useState } from "react";
import {
  Blocks,
  BookOpen,
  Braces,
  Cloud,
  Code2,
  Component,
  Database,
  ExternalLink,
  FileCode2,
  Home,
  KeyRound,
  LayoutDashboard,
  Link2,
  Menu,
  Rocket,
  Search,
  ShieldCheck,
  SquareTerminal,
  Webhook,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { docsSections } from "@/data/docsSections";
import { cn } from "@/lib/utils";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import ini from "highlight.js/lib/languages/ini";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import shell from "highlight.js/lib/languages/shell";
import typescript from "highlight.js/lib/languages/typescript";
import { toast } from "sonner";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("ini", ini);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("shell", shell);
hljs.registerLanguage("typescript", typescript);

const groups = [
  { label: "Start", icon: Rocket, ids: ["overview", "discord-setup", "quickstart", "mini-app", "deployment"] },
  { label: "Core", icon: ShieldCheck, ids: ["verification", "router", "context", "miniinteraction", "interaction-objects"] },
  { label: "Build", icon: Component, ids: ["commands", "components", "embeds", "modals"] },
  { label: "Platform", icon: Cloud, ids: ["rest", "oauth", "database", "links", "webhooks"] },
  { label: "Reference", icon: BookOpen, ids: ["utilities", "recipes", "errors", "api-index"] },
];

const iconById: Record<string, typeof Rocket> = {
  overview: Home,
  "discord-setup": Rocket,
  quickstart: LayoutDashboard,
  deployment: Cloud,
  verification: ShieldCheck,
  router: SquareTerminal,
  context: Braces,
  "mini-app": Rocket,
  miniinteraction: Blocks,
  "interaction-objects": FileCode2,
  commands: SquareTerminal,
  components: Component,
  embeds: Code2,
  modals: LayoutDashboard,
  rest: Cloud,
  oauth: KeyRound,
  database: Database,
  links: Link2,
  webhooks: Webhook,
  utilities: Wrench,
  recipes: BookOpen,
  errors: ShieldCheck,
  "api-index": Braces,
};

function textOf(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").toLowerCase();
}

function Brand() {
  return (
    <a href="#/" className="flex items-center gap-2.5 text-foreground no-underline">
      <img src="/assets/mini-interactions.svg" alt="" className="h-5 w-auto shrink-0" />
      <span className="grid gap-0.5">
        <strong className="text-[13px] leading-none tracking-tight">mini-interactions</strong>
        <span className="text-[11px] leading-none text-muted-foreground">Docs & builder</span>
      </span>
    </a>
  );
}

export default function DocsPage() {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("overview");
  const activeRef = useRef("overview");
  const [open, setOpen] = useState(false);

  const visibleIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return new Set(docsSections.map((section) => section.id));
    return new Set(docsSections.filter((section) => `${section.title} ${textOf(section.html)}`.includes(q)).map((section) => section.id));
  }, [query]);

  useEffect(() => {
    document.querySelectorAll<HTMLElement>(".docs-content pre code").forEach((code) => {
      if (code.dataset.highlighted) return;
      const result = hljs.highlightAuto(code.textContent ?? "");
      code.innerHTML = result.value;
      code.classList.add("hljs");
      code.dataset.highlighted = "true";
    });
  });

  useEffect(() => {
    const hashSectionId = () => {
      const match = window.location.hash.match(/^#\/docs\/?([^/]+)?/);
      return match?.[1] || "overview";
    };
    const scrollToHashSection = () => {
      const id = hashSectionId();
      window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 30);
    };
    let resizeTimer = 0;
    const scrollAfterResize = () => {
      const shouldReanchor = activeRef.current === hashSectionId();
      window.clearTimeout(resizeTimer);
      if (!shouldReanchor) return;
      resizeTimer = window.setTimeout(scrollToHashSection, 120);
    };
    scrollToHashSection();
    window.addEventListener("hashchange", scrollToHashSection);
    window.addEventListener("resize", scrollAfterResize);
    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener("hashchange", scrollToHashSection);
      window.removeEventListener("resize", scrollAfterResize);
    };
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          activeRef.current = visible.target.id;
          setActive(visible.target.id);
        }
      },
      { rootMargin: "-12% 0px -72% 0px", threshold: [0.02, 0.15, 0.4] },
    );
    docsSections.forEach((section) => {
      const element = document.getElementById(section.id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onClick = async (event: MouseEvent) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>("[data-copy]");
      if (!button) return;
      try {
        await navigator.clipboard.writeText(button.dataset.copy ?? "");
        button.textContent = "Copied";
        toast.success("Copied to clipboard");
        window.setTimeout(() => { button.textContent = "Copy"; }, 1400);
      } catch {
        toast.error("Copy failed; select the text manually");
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (event.key === "/" && tag !== "input" && tag !== "textarea") {
        event.preventDefault();
        if (window.innerWidth < 1024) setOpen(true);
        window.setTimeout(() => Array.from(document.querySelectorAll<HTMLElement>("[data-docs-search]")).find((input) => input.offsetParent)?.focus(), 50);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const nav = (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input data-docs-search name="docs-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search docs" autoCorrect="off" autoCapitalize="none" spellCheck={false} className="h-9 rounded-md border-input bg-background pl-9 pr-10 shadow-none placeholder:text-muted-foreground/80" />
        <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 text-[10px] text-muted-foreground">/</kbd>
      </div>
      <ScrollArea className="min-h-0 flex-1 pr-3">
        <nav className="space-y-6 pb-6">
          {groups.map((group) => {
            const sections = docsSections.filter((section) => group.ids.includes(section.id));
            const visible = sections.filter((section) => visibleIds.has(section.id));
            if (!visible.length) return null;
            return (
              <div key={group.label}>
                <div className="mb-2 flex items-center gap-2 px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  {group.label}
                </div>
                <div className="space-y-1">
                  {visible.map((section) => {
                    const Icon = iconById[section.id] ?? BookOpen;
                    return (
                      <Button key={section.id} asChild variant="ghost" className={cn("h-8 w-full justify-start gap-2.5 rounded-md px-2 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground", active === section.id && "bg-accent text-foreground hover:bg-accent hover:text-foreground")}>
                        <a href={`#/docs/${section.id}`} onClick={(event) => {
                          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                          setOpen(false);
                          window.setTimeout(() => document.getElementById(section.id)?.scrollIntoView(), 30);
                        }}>
                          <Icon className="size-4" />
                          <span className="truncate">{section.title}</span>
                        </a>
                      </Button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {!visibleIds.size && <p className="px-2 text-sm text-muted-foreground">No matching documentation sections.</p>}
        </nav>
      </ScrollArea>
      <Separator />
      <div className="grid gap-1 pb-2">
        <Button asChild variant="ghost" size="sm" className="justify-start rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
          <a href="#/builder"><Component className="size-4" /> Visual builder</a>
        </Button>
        <Button asChild variant="ghost" size="sm" className="justify-start rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
          <a href="https://github.com/theminesastudios/mini-interactions" target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> Library</a>
        </Button>
        <Button asChild variant="ghost" size="sm" className="justify-start rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
          <a href="https://github.com/theminesastudios/mini-app" target="_blank" rel="noreferrer"><ExternalLink className="size-4" /> mini-app template</a>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-transparent lg:grid lg:grid-cols-[272px_minmax(0,1fr)_216px]">
      <aside className="sticky top-0 hidden h-screen border-r border-sidebar-border bg-sidebar px-4 py-4 lg:block">
        <div className="flex h-full flex-col gap-5">
          <Brand />
          {nav}
        </div>
      </aside>

      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur lg:hidden">
        <Brand />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Open navigation"><Menu className="size-5" /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[320px] border-sidebar-border bg-sidebar p-5">
            <SheetHeader className="mb-5 flex-row items-center justify-between space-y-0 pr-8 text-left">
              <SheetTitle><Brand /></SheetTitle>
            </SheetHeader>
            {nav}
          </SheetContent>
        </Sheet>
      </div>

      <main className="min-w-0 px-4 py-5 sm:px-7 lg:px-9 lg:py-6">
        <div className="mx-auto max-w-[940px] pb-24">
          <div className="space-y-4">
            {docsSections.map((section) => (
              <Card key={section.id} id={section.id} className={cn("docs-card docs-content overflow-hidden border-border bg-card py-0 ring-foreground/5 shadow-none", section.id === "overview" && "docs-hero")}>
                <div className="p-5 sm:p-8" dangerouslySetInnerHTML={{ __html: section.html }} />
              </Card>
            ))}
          </div>
        </div>
      </main>

      <aside className="sticky top-0 hidden h-screen overflow-y-auto px-4 py-7 xl:block">
        <div className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">On this page</div>
        <nav className="grid gap-0.5 border-l border-border pl-3">
          {docsSections.map((section) => (
            <a key={section.id} href={`#/docs/${section.id}`} className={cn("rounded-md px-2 py-1.5 text-xs leading-snug text-muted-foreground transition hover:bg-accent hover:text-foreground", active === section.id && "bg-accent text-foreground")}>{section.title}</a>
          ))}
        </nav>
        <Badge variant="outline" className="mt-6 border-border bg-card text-muted-foreground">mini-app centered</Badge>
      </aside>
    </div>
  );
}
