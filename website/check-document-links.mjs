/** Check document navigation separately from static SVG symbol references. */
export function checkDocumentLinks(pages, sourceAssets, svgAssets) {
  const byPath = new Map(pages.map(page => [page.path, page]));
  const idsByPath = new Map();
  for (const page of pages) {
    const ids = new Set();
    for (const match of page.html.matchAll(/<[a-z][^>]*?\sid=(["'])(.*?)\1/gi)) {
      if (ids.has(match[2])) throw Error(`Duplicate document ID ${page.path}: ${match[2]}`);
      ids.add(match[2]);
    }
    idsByPath.set(page.path, ids);
  }
  for (const page of pages) {
    for (const match of page.html.matchAll(/<use\b[^>]*\shref="(\/[^\"]*)"/g)) {
      const [path, fragment] = match[1].split('#');
      const svg = Object.hasOwn(svgAssets, path) ? svgAssets[path] : null;
      const ids = svg ? [...svg.matchAll(/\sid=(["'])(.*?)\1/g)].map(id => id[2]) : [];
      if (!fragment || !ids.includes(decodeURIComponent(fragment)))
        throw Error(`Broken SVG reference ${page.path}: ${match[1]}`);
    }
    for (const match of page.html.matchAll(/<a\b[^>]*\shref="((?:\/|#)[^\"]*)"/g)) {
      const [path, fragment] = match[1].split('#');
      if (path && !byPath.has(path) && !Object.hasOwn(sourceAssets, path))
        throw Error(`Broken site link ${page.path}: ${match[1]}`);
      if (fragment) {
        if (!idsByPath.get(path || page.path)?.has(decodeURIComponent(fragment)))
          throw Error(`Broken heading link ${page.path}: ${match[1]}`);
      }
    }
  }
}
