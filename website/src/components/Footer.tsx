import { Icon } from "../icons";
import pages from '../../.pages.json';
type FooterGroup = { title: string; href?: string; links: readonly { title: string; href: string }[] };
const pageLink = (page: { path: string; title: string }) => ({ title: page.title, href: page.path });
function namedPage(path: string) {
  const page = pages.find(page => page.path === path);
  if (!page) throw Error('Unknown footer page: ' + path);
  return pageLink(page);
}
const groups: readonly FooterGroup[] = [
  { title: 'Learn Koyuki', href: '/learn', links: pages.filter(page => page.section === 'Learn').map(pageLink) },
  { title: 'API Reference', href: '/reference', links: ['/reference/react-server','/reference/pipelines','/reference/catalog'].map(namedPage) },
  { title: 'Examples', href: '/examples', links: pages.filter(page => page.section === 'Examples').map(pageLink) },
  { title: 'More', links: [
    { title: '開発に貢献する', href: '/sources/CONTRIBUTING.md' },
    { title: 'GitHub', href: 'https://github.com/yukiharada1228/koyuki' },
    { title: 'MIT License', href: 'https://github.com/yukiharada1228/koyuki/blob/main/LICENSE' },
    { title: '表示の参照・帰属', href: '/licenses/README.md' },
  ] },
];
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div className="footer-brand">
          <strong>
            <Icon name="snow" size={32} /> Koyuki
          </strong>
          <p>Declarative business logic for TypeScript.</p>
          <p>Reactの公式サイトではありません。</p>
        </div>
        {groups.map((group) => (
          <div key={group.title}>
            {group.href ? <a className="footer-title" href={group.href}>{group.title}</a>
              : <span className="footer-title">{group.title}</span>}
            {group.links.map(({title, href}) => (
              <a key={href} href={href}
                target={href.startsWith('https://') ? '_blank' : undefined}
                rel={href.startsWith('https://') ? 'noopener' : undefined}>
                {title}
              </a>
            ))}
          </div>
        ))}
      </div>
    </footer>
  );
}
