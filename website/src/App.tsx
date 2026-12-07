import { Suspense, lazy, useEffect, useState } from "react";
import DocsPage from "@/pages/DocsPage";
import HomePage from "@/pages/HomePage";
const BuilderPage = lazy(() => import("@/pages/BuilderPage"));

function currentRoute() {
  const hash = window.location.hash;
  if (hash.startsWith("#/builder")) return "builder";
  if (hash.startsWith("#/docs") || (hash.length > 1 && !hash.startsWith("#/"))) return "docs";
  return "home";
}

export default function App() {
  const [route, setRoute] = useState(currentRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(currentRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  if (route === "builder") return <Suspense fallback={<div className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">Loading builder…</div>}><BuilderPage /></Suspense>;
  return route === "docs" ? <DocsPage /> : <HomePage />;
}
