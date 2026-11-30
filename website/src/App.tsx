import { useTheme } from "./useTheme";
import { CopyPageButton } from "./components/CopyPageButton";
import { CodeCopyControls } from "./components/CodeCopyControls";
import { DetailsControls } from "./components/DetailsControls";
import { Footer } from "./components/Footer";
import { PageNavigation } from "./components/PageNavigation";
import { useActiveHeading } from "./useActiveHeading";
import { useSearchHistory } from "./useSearchHistory";
import { Header } from "./components/Header";
import { Sidebar } from "./components/Sidebar";
import { Breadcrumbs } from "./components/Breadcrumbs";
import { SearchDialog } from "./components/SearchDialog";
import { useEffect, useLayoutEffect, useRef, useState, lazy, Suspense } from "react";
import pages from "../.pages.json";
const Challenges = lazy(() => import("./components/Challenges"));
const HomeDemos = lazy(() => import("./components/HomeDemos"));
const searchEntries = pages.flatMap(page => page.search);
const searchPaths = new Set(searchEntries.map(entry => entry.path));
function focusFragment(hash: string) {
  try {
    const target = hash
      ? document.getElementById(decodeURIComponent(hash.slice(1)))
      : null;
    for (let parent = target?.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    target?.dispatchEvent(new Event('koyuki:reveal-passage', { bubbles: true }));
    target?.focus({ preventScroll: true });
    target?.scrollIntoView();
  } catch {
    /* A malformed fragment must not break navigation. */
  }
}
function focusDestination(hash: string) {
  if (hash) focusFragment(hash);
  else {
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}
export function App({ initialPath }: { initialPath: string }) {
  const [path, setPath] = useState(initialPath);
  const [enhanced, setEnhanced] = useState(false);
  useEffect(() => setEnhanced(true), []);
  const [menu, setMenu] = useState(false),
    [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { theme, setPreferredTheme } = useTheme();
  const { recentPaths, favoritePaths, remember, toggleFavorite, removeRecent } = useSearchHistory(searchPaths);
  const dialog = useRef<HTMLDialogElement>(null);
  const focusNext = useRef<string | null>(null);
  const page = pages.find((p) => p.path === path),
    section = page?.section || "Learn";
  const hasToc = path !== "/" && Boolean(page?.toc.length);
  const activeHeading = useActiveHeading(path, hasToc);
  const siblings = pages.filter((p) => p.section === section),
    index = siblings.findIndex((p) => p.path === path);
  function navigate(href: string) {
    if (dialog.current?.open) {
      remember(href);
    }
    const destination = new URL(href, location.href);
    const nextPath = destination.pathname.replace(/\/$/, '') || '/';
    const samePage = nextPath === (location.pathname.replace(/\/$/, '') || '/');
    focusNext.current = destination.hash;
    history.pushState(null, "", destination.pathname + destination.hash);
    setPath(nextPath);
    setMenu(false);
    dialog.current?.close();
    if (samePage) {
      focusNext.current = null;
      focusDestination(destination.hash);
    }
  }
  useLayoutEffect(() => {
    const requested = focusNext.current;
    focusNext.current = null;
    if (requested !== null) focusDestination(requested);
    else if (location.hash) focusFragment(location.hash);
  }, [path]);
  useEffect(() => {
    const pop = () => {
      focusNext.current = null;
      setPath(location.pathname.replace(/\/$/, "") || "/");
      setMenu(false);
      requestAnimationFrame(() => focusDestination(location.hash));
    };
    const hash = () => focusFragment(location.hash);
    addEventListener("popstate", pop);
    addEventListener("hashchange", hash);
    return () => {
      removeEventListener("popstate", pop);
      removeEventListener("hashchange", hash);
    };
  }, []);
  useEffect(() => {
    document.title = page
      ? `${page.title} – Koyuki`
      : "ページが見つかりません – Koyuki";
  }, [page]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === "Escape") {
        if (dialog.current?.open) {
          setMenu(false);
          event.preventDefault();
          dialog.current.close();
          document.querySelector<HTMLButtonElement>(".search")?.focus();
          return;
        }
        const menuButton = document.querySelector<HTMLButtonElement>(".mobile-icon");
        if (menuButton?.getAttribute("aria-expanded") === "true") {
          setMenu(false);
          menuButton.focus();
        }
        return;
      }
      const editing = event.target instanceof HTMLElement &&
        (event.target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName));
      const shortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const slash = event.key === "/" && !editing && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (shortcut || slash) {
        event.preventDefault();
        if (dialog.current?.open) {
          dialog.current.close();
          document.querySelector<HTMLButtonElement>(".search")?.focus();
        } else dialog.current?.showModal();
      }
    };
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      const destination = anchor ? new URL(anchor.href, location.href) : null;
      if (
        anchor &&
        destination?.origin === location.origin &&
        !anchor.hasAttribute("download") &&
        !anchor.target &&
        pages.some((p) => p.path === destination.pathname) &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        event.button === 0
      ) {
        event.preventDefault();
        navigate(anchor.getAttribute("href") || "/");
      }
    };
    document.addEventListener("keydown", key);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("click", click);
    };
  }, []);
  const searchTerm = query.trim().toLowerCase();
  const score = (title: string) => {
    const normalized = title.toLowerCase();
    return normalized === searchTerm ? 2 : normalized.includes(searchTerm) ? 1 : 0;
  };
  const found = searchTerm
    ? searchEntries
        .filter((p) =>
          (p.title + " " + p.text)
            .toLowerCase()
            .includes(searchTerm),
        )
        .sort((a, b) => score(b.title) - score(a.title))
    : [...recentPaths, ...favoritePaths].flatMap((path) => searchEntries.filter((p) => p.path === path));
  return (
    <>
      <a className="skip" href="#content">
        本文へ移動
      </a>
      <Header
        menu={menu}
        setMenu={setMenu}
        section={section}
        theme={theme}
        setTheme={setPreferredTheme}
        openSearch={() => dialog.current?.showModal()}
      />
      <div className={path === "/" ? "layout home" : "layout"}>
        <Sidebar menu={menu} section={section} path={path} />
        <main id="content" tabIndex={-1}>
          {path !== "/" && <div className="page-top">
            <Breadcrumbs path={path} />
            {page && <CopyPageButton key={page.path} path={page.path} />}
          </div>}
          {page ? (
            <>
              <article dangerouslySetInnerHTML={{ __html: page.html }} />
              <CodeCopyControls key={page.path} />
              <DetailsControls key={page.path} />
              {enhanced && path === "/" && <Suspense fallback={null}><HomeDemos /></Suspense>}
              {enhanced && path === "/learn" && (
                <Suspense
                  fallback={<p role="status">実行例を読み込んでいます…</p>}
                >
                  <Challenges />
                </Suspense>
              )}
              <PageNavigation previous={siblings[index - 1]} next={siblings[index + 1]} />
            </>
          ) : (
            <article>
              <h1 tabIndex={-1}>ページが見つかりません</h1>
              <p>URLを確認するか、検索から目的のページを探してください。</p>
              <a href="/learn">Quick Startへ戻る</a>
            </article>
          )}
          <Footer />
        </main>
        {hasToc && page && (
          <nav className="toc" aria-label="このページの内容">
            <h2>このページの内容</h2>
            <ul className="toc-links" role="list">
            <li><a
              href="#content"
              aria-current={activeHeading === "" ? "location" : undefined}
            >
              Overview
            </a></li>
            {page.toc.map((item) => (
              <li key={item.id}><a
                data-depth={item.depth}
                href={"#" + item.id}
                aria-current={
                  activeHeading === item.id ? "location" : undefined
                }
              >
                {item.text}
              </a></li>
            ))}
            </ul>
          </nav>
        )}
      </div>
      <SearchDialog
        dialog={dialog}
        query={query}
        setQuery={setQuery}
        found={found}
        selectedIndex={selectedIndex}
        setSelectedIndex={setSelectedIndex}
        navigate={navigate}
        favoritePaths={favoritePaths}
        toggleFavorite={toggleFavorite}
        removeRecent={removeRecent}
      />
    </>
  );
}
