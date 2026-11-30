import { renderToString, renderToStaticMarkup } from 'react-dom/server';
import { App } from './src/App';
import { Icon } from './src/icons';

/** Build-only entry; business previews stay deferred until browser hydration. */
export function renderPage(path: string) {
  return renderToString(<App initialPath={path} />);
}

/** Reuse Koyuki's own artwork; favicon output has no document CSS to supply currentColor. */
export function renderFavicon() {
  return renderToStaticMarkup(<Icon name="snow" size={32} />)
    .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replaceAll('currentColor', '#087ea4');
}
