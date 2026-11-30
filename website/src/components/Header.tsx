import { useEffect, useState } from "react";
import { Icon } from "../icons";
import { sections } from "../sections";
type Props = {
  menu: boolean;
  setMenu: (value: boolean) => void;
  section: string;
  theme: "light" | "dark";
  setTheme: (value: "light" | "dark") => void;
  openSearch: () => void;
};
export function Header({
  menu,
  setMenu,
  section,
  theme,
  setTheme,
  openSearch,
}: Props) {
  const [scrolled, setScrolled] = useState(false);
  const [modifier, setModifier] = useState("⌘");
  useEffect(() => { setModifier(navigator.platform.includes("Mac") ? "⌘" : "Ctrl"); }, []);
  useEffect(() => {
    const update = () => setScrolled(scrollY > 0);
    update();
    addEventListener("scroll", update, { passive: true });
    return () => removeEventListener("scroll", update);
  }, []);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMenu(false); };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [setMenu]);
  return (
    <header data-scrolled={scrolled || menu || undefined}>
      <button
        className="mobile-icon"
        aria-label="メニュー"
        aria-expanded={menu}
        aria-controls="docs-navigation"
        onClick={() => setMenu(!menu)}
      >
        <Icon name={menu ? "close" : "menu"} size="1.33em" />
      </button>
      <div className="brand">
        <a href="/" aria-label="Koyuki ホーム">
          <span className="snow">
            <Icon name="snow" size={40} />
          </span>
          <strong>Koyuki</strong>
        </a>
        <a href="/reference" aria-label="Koyuki開発版のAPI">
          <small>開発版</small>
        </a>
      </div>
      <button className="search" aria-label="ドキュメントを検索" aria-keyshortcuts="Meta+K Control+K" onClick={() => openSearch()}>
        <span>
          <Icon name="search" size={15} /> ドキュメントを検索
        </span>
        <span className="search-shortcut" aria-hidden="true"><kbd data-wide={modifier === "Ctrl" || undefined}>{modifier}</kbd><kbd>K</kbd></span>
      </button>
      <div className="header-actions">
        <nav aria-label="メイン">
          {sections.map(({ name, href }) => (
            <a key={href} href={href} aria-current={section === name ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
        <div className="utilities">
          <button
            className="theme"
            aria-label={
              theme === "dark" ? "ライトテーマに切替" : "ダークテーマに切替"
            }
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <Icon name="moon" size={28} className="theme-to-dark" />
            <Icon name="sun" size={32} className="theme-to-light" />
          </button>
          <a
            className="github"
            href="https://github.com/yukiharada1228/koyuki"
            target="_blank"
            rel="noreferrer noopener"
            aria-label="GitHub"
          >
            <Icon name="github" size={20} />
          </a>
        </div>
      </div>
    </header>
  );
}
