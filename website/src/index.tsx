import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import pages from "../.pages.json";
import "./style.css";
function App() {
  const [path, setPath] = useState(location.pathname.replace(/\/$/, "") || "/");
  const [menu, setMenu] = useState(false),
    [query, setQuery] = useState("");
  const [theme, setTheme] = useState(() => {
    try {
      return (
        localStorage.getItem("koyuki-theme") ||
        (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      );
    } catch {
      return "light";
    }
  });
  const dialog = useRef<HTMLDialogElement>(null);
  const focusNext = useRef(false);
  const page = pages.find((p) => p.path === path),
    section = page?.section || "Learn";
  const siblings = pages.filter((p) => p.section === section),
    index = siblings.findIndex((p) => p.path === path);
  function navigate(href: string) {
    focusNext.current = true;
    history.pushState(null, "", href);
    setPath(href);
    setMenu(false);
    dialog.current?.close();
    requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus());
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const pop = () => {
      setPath(location.pathname.replace(/\/$/, "") || "/");
      setMenu(false);
    };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("koyuki-theme", theme);
    } catch {}
  }, [theme]);
  useEffect(() => {
    if (focusNext.current) {
      document.querySelector<HTMLElement>("main h1")?.focus();
      focusNext.current = false;
    }
  }, [path]);
  useEffect(() => {
    document.title = page
      ? `${page.title} – Koyuki`
      : "ページが見つかりません – Koyuki";
  }, [page]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenu(false);
        if (!dialog.current?.open) document.querySelector<HTMLButtonElement>(".mobile-icon")?.focus();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        dialog.current?.showModal();
      }
    };
    const click = async (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button =
        event.target.closest<HTMLButtonElement>("button[data-copy]");
      if (button) {
        const code = document.getElementById(button.dataset.copy || "");
        try {
          await navigator.clipboard.writeText(code?.textContent || "");
          button.textContent = "コピー済み";
        } catch {
          button.textContent = "コピーできませんでした";
        }
        return;
      }
      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      if (
        anchor && !anchor.hasAttribute("download") &&
        pages.some(p => p.path === anchor?.getAttribute("href")) &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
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
  const found = query.trim()
    ? pages.filter((p) =>
        (p.title + " " + p.text)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
        .sort((a, b) => {
          const score = (title: string) => title.toLowerCase() === query.trim().toLowerCase() ? 2 : title.toLowerCase().includes(query.trim().toLowerCase()) ? 1 : 0;
          return score(b.title) - score(a.title);
        })
    : pages.filter((p) => p.section === "Learn");
  return (
    <>
      <a className="skip" href="#content">
        本文へ移動
      </a>
      <header>
        <button
          className="mobile-icon"
          aria-label="メニュー"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          ☰
        </button>
        <a className="brand" href="/" aria-label="Koyuki ホーム">
          <span className="snow">❄</span>
          <strong>Koyuki</strong>
          <small>alpha.8</small>
        </a>
        <button className="search" onClick={() => dialog.current?.showModal()}>
          <span>ドキュメントを検索</span>
          <kbd>⌘ K</kbd>
        </button>
        <nav aria-label="メイン">
          <a
            aria-current={section === "Learn" ? "page" : undefined}
            href="/learn"
          >
            Learn
          </a>
          <a
            aria-current={section === "Reference" ? "page" : undefined}
            href="/reference"
          >
            Reference
          </a>
          <a
            aria-current={section === "Examples" ? "page" : undefined}
            href="/examples"
          >
            Examples
          </a>
        </nav>
        <button
          className="theme"
          aria-label={
            theme === "dark" ? "ライトテーマに切替" : "ダークテーマに切替"
          }
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
        <a
          className="github"
          href="https://github.com/yukiharada1228/koyuki"
          aria-label="GitHub"
        >
          GitHub ↗
        </a>
      </header>
      <div className={path === "/" ? "layout home" : "layout"}>
        {path !== "/" && (
          <aside
            className={menu ? "sidebar open" : "sidebar"}
            aria-label="ドキュメントのナビゲーション"
          >
            <p className="section-label">
              {section === "Learn" ? "GET STARTED" : section.toUpperCase()}
            </p>
            {pages
              .filter((p) => p.section === section && p.path !== "/")
              .map((p) => (
                <a
                  key={p.path}
                  href={p.path}
                  aria-current={p.path === path ? "page" : undefined}
                >
                  {p.title}
                </a>
              ))}
            <hr />
            <p className="section-label">EXPLORE</p>
            <a href="/learn">Learn Koyuki</a>
            <a href="/reference">API Reference</a>
            <a href="/examples">業務の実例</a>
            <a href="/migration">移行と制約</a>
          </aside>
        )}
        <main id="content" tabIndex={-1}>
          {page && path !== "/" && (
            <details className="mobile-toc">
              <summary>このページの内容</summary>
              {page.toc.map((item) => (
                <a key={item.id} href={"#" + item.id}>
                  {item.text}
                </a>
              ))}
            </details>
          )}
          {page ? (
            <>
              <div className="breadcrumb">
                {page.section === "Home"
                  ? "COMPOSE YOUR BUSINESS"
                  : `${section} › ${page.title}`}
              </div>
              <article dangerouslySetInnerHTML={{ __html: page.html }} />
              <div className="page-navigation">
                {index > 0 && (
                  <a href={siblings[index - 1].path}>
                    <small>前へ</small>← {siblings[index - 1].title}
                  </a>
                )}
                {index < siblings.length - 1 && (
                  <a className="next" href={siblings[index + 1].path}>
                    <small>次へ</small>
                    {siblings[index + 1].title} →
                  </a>
                )}
              </div>
            </>
          ) : (
            <article>
              <h1 tabIndex={-1}>ページが見つかりません</h1>
              <p>URLを確認するか、検索から目的のページを探してください。</p>
              <a href="/learn">Quick Startへ戻る</a>
            </article>
          )}
          <footer>
            <strong>Koyuki</strong>
            <p>Declarative business logic for TypeScript.</p>
            <p>
              Reactの公式サイトではありません。React /
              react.devの情報設計を参考にした独自のドキュメントです。
            </p>
            <a href="https://github.com/yukiharada1228/koyuki/blob/main/LICENSE">
              MIT License
            </a>
          </footer>
        </main>
        {path !== "/" && (
          <aside className="toc" aria-label="このページの内容">
            <p>このページの内容</p>
            {page?.toc.map((item) => (
              <a key={item.id} href={"#" + item.id}>
                {item.text}
              </a>
            ))}
          </aside>
        )}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="search-title"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="search-box">
          <div>
            <h2 id="search-title">ドキュメントを検索</h2>
            <button
              aria-label="検索を閉じる"
              onClick={() => dialog.current?.close()}
            >
              Esc
            </button>
          </div>
          <input
            autoFocus
            aria-label="検索語"
            placeholder="Context、再送、取り下げ…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="search-results">
            {found.length ? (
              found.map((p) => (
                <a key={p.path} href={p.path}>
                  <small>{p.section}</small>
                  <strong>{p.title}</strong>
                  <span>{p.text.slice(0, 100)}</span>
                </a>
              ))
            ) : (
              <p role="status">一致するページがありません</p>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
