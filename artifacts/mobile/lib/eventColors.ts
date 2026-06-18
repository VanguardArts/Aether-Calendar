export interface EventColor {
  name: string;
  value: string;
}

export const EVENT_COLORS: EventColor[] = [
  { name: "Aether", value: "#8B7CF6" },
  { name: "Aurora", value: "#5EEAD4" },
  { name: "Sky", value: "#5BA8F5" },
  { name: "Mint", value: "#5BD68A" },
  { name: "Amber", value: "#F5A65B" },
  { name: "Coral", value: "#F47B5B" },
  { name: "Rose", value: "#F4628A" },
  { name: "Lilac", value: "#C77DFF" },
];

export function withAlpha(hex: string, alpha: string): string {
  // hex is a 6-digit hex string; alpha is a 2-char hex value
  if (hex.length === 7) return `${hex}${alpha}`;
  return hex;
}
