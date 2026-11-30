import pages from '../../.pages.json';
import { sections } from '../sections';
import { Icon } from '../icons';

export function Breadcrumbs({ path }: { path: string }) {
  const page = pages.find(page => page.path === path);
  const section = sections.find(section => section.name === (page?.section ?? 'Learn'));
  if (!section) throw Error('Unknown breadcrumb section: ' + page?.section);
  const crumbs = [{ path: section.href, title: section.name === 'Learn' ? 'Learn Koyuki' : section.name },
    ...(page?.ancestorPaths ?? []).filter(path => path !== section.href).map(path => {
      const ancestor = pages.find(page => page.path === path);
      if (!ancestor) throw Error('Unknown breadcrumb parent: ' + path);
      return { path: ancestor.path, title: ancestor.title };
    })];
  return <nav className="breadcrumb" aria-label="パンくず">
    <ol>{crumbs.map(crumb => <li key={crumb.path}>
      <a href={crumb.path} aria-current={path === crumb.path ? 'page' : undefined}>{crumb.title}</a>
      <Icon name="breadcrumb" size={20} />
    </li>)}</ol>
  </nav>;
}
