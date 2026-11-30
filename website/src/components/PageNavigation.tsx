import { Icon } from '../icons';

type Destination = { readonly path: string; readonly title: string };

/** Document traversal, separate from the site's global footer. */
export function PageNavigation({ previous, next }: {
  previous?: Destination;
  next?: Destination;
}) {
  if (!previous && !next) return null;
  return <nav className="page-navigation" aria-label="前後のページ">
    {previous ? <PageLink destination={previous} /> : <div />}
    {next ? <PageLink destination={next} next /> : <div />}
  </nav>;
}

function PageLink({ destination, next = false }: { destination: Destination; next?: boolean }) {
  return <a href={destination.path} className={next ? 'next' : undefined}>
    <Icon name="nav-arrow" size={20} />
    <span className="page-navigation-text">
      <small>{next ? '次へ' : '前へ'}</small>
      <span className="page-navigation-title">{destination.title}</span>
    </span>
  </a>;
}
