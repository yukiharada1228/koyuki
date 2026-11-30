import type { CSSProperties } from "react";
export function Icon({
  name,
  size = 24,
  className,
}: {
  name:
    | "search"
    | "menu"
    | "close"
    | "sun"
    | "moon"
    | "github"
    | "copy"
    | "snow"
    | "breadcrumb"
    | "chevron"
    | "nav-arrow";
  size?: number | string;
  className?: string;
}) {
  const common = {
    className,
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    style: { flexShrink: 0 } satisfies CSSProperties,
  };
  if (name === "breadcrumb")
    return <svg {...common} viewBox="0 0 20 20" stroke="none"><path d="M6.86612 13.6161C6.37796 14.1043 6.37796 14.8957 6.86612 15.3839C7.35427 15.872 8.14572 15.872 8.63388 15.3839L13.1339 10.8839C13.622 10.3957 13.622 9.60428 13.1339 9.11612L8.63388 4.61612C8.14572 4.12797 7.35427 4.12797 6.86612 4.61612C6.37796 5.10428 6.37796 5.89573 6.86612 6.38388L10.4822 10L6.86612 13.6161Z" fill="currentColor" /></svg>;
  if (name === "nav-arrow")
    return <svg {...common} viewBox="0 0 20 20" stroke="none"><use href="/icons/utility.svg#nav-arrow" /></svg>;
  if (name !== "snow" && name !== "chevron")
    return <svg {...common}><use href={"/icons/utility.svg#" + name} width="24" height="24" /></svg>;
  const paths = {
    chevron: <path d="m9 5 7 7-7 7" strokeWidth={2} />,
    snow: (
      <>
        <path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m13 9-4 1 1 4M7 19l1-4-4-1m13-9-1 4 4 1" />
      </>
    ),
  };
  return <svg {...common}>{paths[name]}</svg>;
}
