import { useEffect, useLayoutEffect, useState } from "react";
type Theme = "light" | "dark";
const key = "koyuki-theme";
function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}
const systemTheme = (): Theme =>
  matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
export function useTheme() {
  const [theme, setTheme] = useState<Theme>('light');
  useLayoutEffect(() => setTheme(storedTheme() || systemTheme()), []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      if (!storedTheme()) setTheme(systemTheme());
    };
    const storage = (event: StorageEvent) => {
      if (event.key === key) setTheme(storedTheme() || systemTheme());
    };
    media.addEventListener("change", update);
    addEventListener("storage", storage);
    return () => {
      media.removeEventListener("change", update);
      removeEventListener("storage", storage);
    };
  }, []);
  const setPreferredTheme = (next: Theme) => {
    try {
      localStorage.setItem(key, next);
    } catch {}
    setTheme(next);
  };
  return { theme, setPreferredTheme };
}
