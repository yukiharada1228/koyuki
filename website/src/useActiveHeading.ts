/**
 * TOC behavior adapted from react.dev's useTocHighlight.
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 * MIT notice retained in website/licenses/react-MIT.txt.
 * Adaptation: return heading IDs and scope to the current page.
 */
import { useEffect, useState } from "react";
export function useActiveHeading(path: string, enabled: boolean) {
  const [active, setActive] = useState("");
  useEffect(() => {
    if (!enabled) { setActive(""); return; }
    let timer: number | undefined;
    const update = () => {
      const headings = [
        ...document.querySelectorAll<HTMLElement>("article h2[id], article h3[id]"),
      ];
      const atEnd =
        scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
      const current = atEnd
        ? headings.at(-1)
        : headings
            .filter((heading) => heading.getBoundingClientRect().top < 85)
            .at(-1);
      setActive(current?.id || "");
    };
    const schedule = () => {
      if (timer !== undefined) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        update();
      }, 100);
    };
    update();
    document.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [path, enabled]);
  return active;
}
