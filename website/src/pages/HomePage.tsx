import { ArrowRight, BookOpen, Component, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import DiscordInteractionShowcase from "@/components/DiscordInteractionShowcase";

const people = [
  { name: "Mica", src: "/assets/team/avatar-mica.svg" },
  { name: "Neo", src: "/assets/team/avatar-neo.svg" },
  { name: "Telahair", src: "/assets/team/avatar-telahair.svg" },
];

const features = [
  ["Verification", "Signed interaction requests are checked before your handlers run."],
  ["Registration", "Commands stay synchronized without repetitive deployment scripts."],
  ["Linked Roles", "First-class role connection metadata and OAuth flows."],
];

async function copyInstallCommand() {
  try {
    await navigator.clipboard.writeText("npm install mini-interactions");
    toast.success("Install command copied");
  } catch {
    toast.error("Copy failed; select the command manually");
  }
}

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto grid h-14 w-full max-w-6xl grid-cols-[1fr_auto] items-center gap-3 px-4 sm:px-6">
          <a href="#/" className="flex min-w-0 items-center gap-2.5 text-foreground no-underline">
            <img src="/assets/mini-interaction.svg" alt="" className="h-5 w-auto shrink-0" />
            <span className="truncate text-[13px] font-semibold tracking-tight">mini-interaction</span>
          </a>
          <nav className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm" className="hidden rounded-md text-muted-foreground hover:bg-accent hover:text-foreground sm:inline-flex">
              <a href="#/docs/overview"><BookOpen className="size-4" /> Docs</a>
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden rounded-md text-muted-foreground hover:bg-accent hover:text-foreground sm:inline-flex">
              <a href="#/builder"><Component className="size-4" /> Builder</a>
            </Button>
            <Button asChild size="sm" className="rounded-md">
              <a href="https://github.com/theminesastudios/mini-interactions" target="_blank" rel="noreferrer">GitHub</a>
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6 lg:py-8">
        <section className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
          <Card className="min-w-0 rounded-xl border-border bg-card p-5 shadow-none sm:p-7 lg:col-span-7 lg:min-h-[430px] lg:p-8">
            <div className="flex h-full min-w-0 flex-col justify-center">
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Discord interactions without boilerplate</p>
              <h1 className="max-w-3xl text-balance text-[2.15rem] font-semibold leading-[0.98] tracking-[-0.04em] sm:text-5xl lg:text-6xl">
                Build your Discord app within mini-interaction.
              </h1>
              <p className="mt-5 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
                mini-interaction reduces Discord app development to the only part that should matter: defining your commands. It automatically handles request verification, command loading, and registration — no gateway, no manual syncing, no boilerplate.
              </p>
              <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <Button asChild size="lg" className="w-full rounded-md sm:w-auto">
                  <a href="#/docs/overview">Read the docs <ArrowRight className="size-4" /></a>
                </Button>
                <Button asChild size="lg" variant="outline" className="w-full rounded-md border-input bg-background hover:bg-accent sm:w-auto">
                  <a href="#/builder">Open visual builder</a>
                </Button>
              </div>
            </div>
          </Card>

          <Card className="min-w-0 overflow-hidden rounded-xl border-border bg-card py-0 shadow-none lg:col-span-5">
            <img src="/assets/cards.webp" alt="Linked Roles and Vercel support" className="aspect-[1.7] w-full object-cover" />
            <div className="grid gap-4 border-t border-border p-5">
              {features.map(([title, body]) => (
                <div key={title} className="grid gap-1">
                  <h2 className="text-sm font-medium">{title}</h2>
                  <p className="text-xs leading-5 text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="min-w-0 rounded-xl border-border bg-card p-5 shadow-none lg:col-span-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Install</p>
            <div className="mt-4 flex min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-background px-3 py-2 font-mono text-[12px] text-muted-foreground">
              <span className="min-w-0 truncate"><span className="mr-2 text-foreground">$</span>npm install mini-interactions</span>
              <Button variant="ghost" size="icon" className="size-8 shrink-0 rounded-md hover:bg-accent" onClick={copyInstallCommand} aria-label="Copy install command"><Copy className="size-4" /></Button>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">Available on npm and GitHub Packages.</p>
          </Card>

          {[
            { href: "#/docs/overview", icon: BookOpen, title: "Docs", body: "Guides, API reference, deployment, OAuth, database, webhooks, and recipes." },
            { href: "#/builder", icon: Component, title: "Builder", body: "Compose commands, components, and interaction flows in the visual canvas." },
          ].map((item) => (
            <a key={item.title} href={item.href} className="group min-w-0 rounded-xl outline-none transition focus-visible:ring-2 focus-visible:ring-ring lg:col-span-4">
              <Card className="h-full rounded-xl border-border bg-card p-5 shadow-none transition group-hover:border-input group-hover:bg-accent/40">
                <item.icon className="size-5 text-muted-foreground" />
                <div className="mt-5 flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold tracking-tight">{item.title}</h2>
                  <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.body}</p>
              </Card>
            </a>
          ))}

          <Card className="flex h-full min-w-0 flex-col rounded-xl border-border bg-card p-5 shadow-none sm:p-6 lg:col-span-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Template</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Start from mini-app.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">The mini-app template is the reference implementation: clone it, configure Discord, deploy it, then add commands, components, modals, database access, and REST utilities.</p>
            <div className="mt-auto pt-5">
              <Button asChild variant="outline" className="w-full rounded-md border-input hover:bg-accent sm:w-auto">
                <a href="https://github.com/theminesastudios/mini-app" target="_blank" rel="noreferrer">Open template <ExternalLink className="size-4" /></a>
              </Button>
            </div>
          </Card>

          <Card className="min-w-0 rounded-xl border-border bg-card p-5 shadow-none sm:p-6 lg:col-span-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Squad</p>
            <div className="mt-4 flex -space-x-2">
              {people.map((person) => <img key={person.name} src={person.src} alt={person.name} title={person.name} className="size-10 shrink-0 rounded-full border border-border object-cover" />)}
            </div>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">Meet the maintainers and follow development on Discord.</p>
            <Button asChild variant="outline" className="mt-5 w-full rounded-md border-input hover:bg-accent sm:w-auto">
              <a href="https://discord.gg/NdKBg9gFee" target="_blank" rel="noreferrer">Join Discord <ArrowRight className="size-4" /></a>
            </Button>
          </Card>
        </section>

        <DiscordInteractionShowcase />
      </main>
    </div>
  );
}
