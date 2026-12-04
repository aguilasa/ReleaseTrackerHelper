import { useEffect, useRef } from "react";
import { href, useRoute, type Route } from "./router";
import SearchPage from "./pages/SearchPage";
import FeaturePage from "./pages/FeaturePage";
import ReleasesPage from "./pages/ReleasesPage";
import GapsPage from "./pages/GapsPage";
import NotFoundPage from "./pages/NotFoundPage";
import { featureByKey } from "./data";

const APP_NAME = "Release Tracker Helper";

const NAV = [
  { label: "Search", href: href.search(), section: "search" },
  { label: "Releases", href: href.releases(), section: "releases" },
  { label: "Gaps", href: href.gaps(), section: "gaps" },
] as const;

/** Which nav item a route belongs to: a feature page is reached from search. */
function sectionOf(route: Route): string | null {
  if (route.name === "search" || route.name === "feature") return "search";
  if (route.name === "releases" || route.name === "gaps") return route.name;
  return null;
}

function pageTitle(route: Route): string {
  switch (route.name) {
    case "search":
      return "Search";
    case "feature": {
      const f = featureByKey(route.key);
      return f ? `${f.key}: ${f.title}` : "Feature not found";
    }
    case "releases":
      return "Releases";
    case "gaps":
      return "Traceability gaps";
    case "notFound":
      return "Page not found";
  }
}

export default function App() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  const section = sectionOf(route);
  const pathKey = route.name === "feature" ? `feature:${route.key}` : route.name;

  useEffect(() => {
    document.title = `${pageTitle(route)} · ${APP_NAME}`;
  }, [route]);

  // On navigation (not on first load or while typing a query) move focus to the
  // main region so keyboard and screen-reader users start at the new content.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus();
    window.scrollTo(0, 0);
  }, [pathKey]);

  return (
    <>
      <a className="skip-link" href="#main" onClick={skipToMain(mainRef)}>
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <a className="app-name" href={href.search()}>
            {APP_NAME}
          </a>
          <nav aria-label="Main">
            <ul className="nav-list">
              {NAV.map((item) => (
                <li key={item.section}>
                  <a href={item.href} aria-current={section === item.section ? "page" : undefined}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="container">
        <Page route={route} />
      </main>
      <footer className="site-footer container">
        <p>Proof of concept on fictional data. All dates are shown in UTC.</p>
      </footer>
    </>
  );
}

/** The skip link targets #main, which is also a hash route, so handle it in place. */
function skipToMain(ref: React.RefObject<HTMLElement>) {
  return (e: React.MouseEvent) => {
    e.preventDefault();
    ref.current?.focus();
  };
}

function Page({ route }: { route: Route }) {
  switch (route.name) {
    case "search":
      return <SearchPage route={route} />;
    case "feature":
      return <FeaturePage featureKey={route.key} />;
    case "releases":
      return <ReleasesPage />;
    case "gaps":
      return <GapsPage />;
    case "notFound":
      return <NotFoundPage />;
  }
}
