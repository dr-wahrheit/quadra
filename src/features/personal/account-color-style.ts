import type { CSSProperties } from "react";

export function accountColorStyle(color?: string): CSSProperties {
  const value = color?.startsWith("#")
    ? color
    : `var(--${color === "remunerato" ? "satispay-reserve" : (color ?? "mps")})`;
  return { "--account-color": value } as CSSProperties;
}
