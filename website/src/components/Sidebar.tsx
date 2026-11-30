import pages from "../../.pages.json";
import groups from "../../navigation.json";
import { useEffect, useId, useRef } from 'react';
import { sections } from "../sections";
import { Icon } from "../icons";

type NavigationEntry = { path: string; title: string; parentPath?: string; ancestorPaths: readonly string[] };
function NavigationItems({ entries, path, ancestors, parentPath }: {
  entries: readonly NavigationEntry[]; path: string; ancestors: ReadonlySet<string>;
  parentPath?: string;
}) {
  return entries.filter(entry => entry.parentPath === parentPath).map(entry => {
    const hasChildren = entries.some(child => child.parentPath === entry.path);
    const expanded = path === entry.path || ancestors.has(entry.path);
    return <li key={entry.path}>
      <a href={entry.path} aria-current={path === entry.path ? 'page' : undefined}
        className={hasChildren ? 'navigation-parent' : undefined}
        data-expanded={hasChildren ? expanded : undefined}>
        {entry.title}{hasChildren && <Icon name="chevron" size={16} className="navigation-arrow" />}
      </a>
      {hasChildren && <ul className="navigation-children" hidden={!expanded}>
        <NavigationItems entries={entries} path={path} ancestors={ancestors} parentPath={entry.path} />
      </ul>}
    </li>;
  });
}
function NavigationGroup({ title, entries, path }: {
  title: string; entries: readonly NavigationEntry[]; path: string;
}) {
  const contentId = useId(), details = useRef<HTMLDetailsElement>(null);
  const active = entries.some(entry => entry.path === path);
  const ancestors = new Set(entries.find(entry => entry.path === path)?.ancestorPaths);
  useEffect(() => {
    if (active && details.current) details.current.open = true;
  }, [active, path]);
  return <details ref={details} className="navigation-group" open={active}
    data-current-branch={active || undefined}>
    <summary aria-controls={contentId}>{title}<Icon name="chevron" size={16} className="navigation-arrow" /></summary>
    <ul id={contentId}><NavigationItems entries={entries} path={path} ancestors={ancestors} /></ul>
  </details>;
}
export function Sidebar({
  menu,
  section,
  path,
}: {
  menu: boolean;
  section: string;
  path: string;
}) {
  const navigationSection = section === "Home" ? "Learn" : section;
  const container = useRef<HTMLElement>(null);
  useEffect(() => {
    const sidebar = container.current;
    const selected = sidebar?.querySelector<HTMLAnchorElement>('a[aria-current="page"]');
    if (!sidebar?.clientHeight || !selected?.getClientRects().length) return;
    const bounds = sidebar.getBoundingClientRect(), link = selected.getBoundingClientRect();
    // Adjust only this scroll container; keep the article and keyboard focus intact.
    if (link.top < bounds.top || link.bottom > bounds.bottom)
      sidebar.scrollTop += (link.top + link.bottom - bounds.top - bounds.bottom) / 2;
  }, [path, menu]);
  return (
    <aside
      ref={container}
      id="docs-navigation"
      className={menu ? "sidebar open" : "sidebar"}
      aria-label="ドキュメントのナビゲーション"
    >
      <nav className="mobile-sections" aria-label="セクション">
        {sections.map(({ name, href }) => (
          <a key={href} href={href} aria-current={section === name ? 'true' : undefined}>{name}</a>
        ))}
      </nav>
      <p className="section-label">
        {navigationSection === "Learn" ? "GET STARTED" : navigationSection.toUpperCase()}
      </p>
      {navigationSection === "Learn" ? (
        <>
          <a
            href="/learn"
            aria-current={path === "/learn" ? "page" : undefined}
          >
            Quick Start
          </a>
          <a href="/learn#インストール">Installation</a>
          <a href="/learn#jsxの設定">Setup</a>
          <hr />
          <p className="section-label">LEARN KOYUKI</p>
          {pages.filter(page => page.section === "Learn" && page.path !== "/learn").map(page => (
            <a key={page.path} href={page.path} aria-current={path === page.path ? "page" : undefined}>
              {page.title}
            </a>
          ))}
        </>
      ) : (
        <>
          {pages
            .filter((p) => p.section === section && p.path !== "/" && !p.navigationGroup)
            .map((p) => (
              <a key={p.path} href={p.path} aria-current={path === p.path ? "page" : undefined}>
                {p.title}
              </a>
            ))}
          {groups.filter(group => group.section === section).map(group => <NavigationGroup
            key={group.section + ':' + group.id} title={group.title} path={path}
            entries={pages.filter(page => page.section === group.section && page.navigationGroup === group.id)} />)}
        </>
      )}
      <hr />
      <p className="section-label">EXPLORE</p>
      <a href="/learn">Learn Koyuki</a>
      <a href="/reference">API Reference</a>
      <a href="/examples">業務の実例</a>
      <a href="/reference/contracts">保存と実行の契約</a>
    </aside>
  );
}
