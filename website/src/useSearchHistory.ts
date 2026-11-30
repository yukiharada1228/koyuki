import { useEffect, useState } from 'react';

const recentKey = 'koyuki-recent-searches';
const favoriteKey = 'koyuki-favorite-searches';
function readPaths(key: string, allowed: ReadonlySet<string>) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value)
      ? [...new Set(value.filter((path): path is string => typeof path === 'string' && allowed.has(path)))]
      : [];
  } catch { return []; }
}
/** Only paths in the current local index are restored; arbitrary stored URLs are ignored. */
export function useSearchHistory(allowed: ReadonlySet<string>) {
  const [history, setHistory] = useState<{ favorites: string[]; recent: string[] }>({ favorites: [], recent: [] });
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const favorites = readPaths(favoriteKey, allowed);
    setHistory({ favorites, recent: readPaths(recentKey, allowed).filter(path => !favorites.includes(path)).slice(0, 5) });
    setRestored(true);
  }, [allowed]);
  useEffect(() => {
    if (!restored) return;
    const stores: readonly (readonly [string, readonly string[]])[] = [[recentKey, history.recent], [favoriteKey, history.favorites]];
    for (const [key, paths] of stores) {
      try { localStorage.setItem(key, JSON.stringify(paths)); } catch { /* Search also works without storage. */ }
    }
  }, [history, restored]);
  function remember(path: string) {
    if (!allowed.has(path)) return;
    setHistory(previous => previous.favorites.includes(path) ? previous : {
      ...previous, recent: [path, ...previous.recent.filter(value => value !== path)].slice(0, 5),
    });
  }
  function toggleFavorite(path: string) {
    if (!allowed.has(path)) return;
    setHistory(previous => ({
      recent: previous.recent.filter(value => value !== path),
      favorites: previous.favorites.includes(path)
        ? previous.favorites.filter(value => value !== path) : [path, ...previous.favorites],
    }));
  }
  function removeRecent(path: string) {
    setHistory(previous => ({ ...previous, recent: previous.recent.filter(value => value !== path) }));
  }
  return { recentPaths: history.recent, favoritePaths: history.favorites, remember, toggleFavorite, removeRecent };
}
