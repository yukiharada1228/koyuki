/** Allocate unique fragment targets within one generated document. */
export function createHeadingIds() {
  const used = new Set();
  return base => {
    let id = base, suffix = 0;
    while (used.has(id)) id = `${base}-${++suffix}`;
    used.add(id);
    return id;
  };
}
