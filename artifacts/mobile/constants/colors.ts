/**
 * Aether Calendar design tokens.
 *
 * Dark-first, crystalline aesthetic: a deep indigo night sky with luminous
 * violet and aurora-teal accents. The useColors() hook switches palettes based
 * on the device appearance setting.
 */

const colors = {
  dark: {
    text: "#ECEEF8",
    tint: "#8B7CF6",

    background: "#0A0C16",
    foreground: "#ECEEF8",

    card: "#141826",
    cardForeground: "#ECEEF8",

    primary: "#8B7CF6",
    primaryForeground: "#FFFFFF",

    secondary: "#1C2236",
    secondaryForeground: "#C5CBE0",

    muted: "#1C2236",
    mutedForeground: "#8B91AD",

    accent: "#5EEAD4",
    accentForeground: "#06231F",

    destructive: "#F4628A",
    destructiveForeground: "#FFFFFF",

    border: "#232A40",
    input: "#232A40",

    gradientStart: "#1B1740",
    gradientEnd: "#0A0C16",
    overlay: "rgba(5,7,15,0.7)",
  },

  light: {
    text: "#14182A",
    tint: "#6D5CE0",

    background: "#F5F6FB",
    foreground: "#14182A",

    card: "#FFFFFF",
    cardForeground: "#14182A",

    primary: "#6D5CE0",
    primaryForeground: "#FFFFFF",

    secondary: "#ECEEF6",
    secondaryForeground: "#2A3050",

    muted: "#EEF0F7",
    mutedForeground: "#6B7090",

    accent: "#13A99A",
    accentForeground: "#FFFFFF",

    destructive: "#E0496F",
    destructiveForeground: "#FFFFFF",

    border: "#E2E5F0",
    input: "#E2E5F0",

    gradientStart: "#E9E6FB",
    gradientEnd: "#F5F6FB",
    overlay: "rgba(20,24,42,0.45)",
  },

  radius: 16,
};

export default colors;
