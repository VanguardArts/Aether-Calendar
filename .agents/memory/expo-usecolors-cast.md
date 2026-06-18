---
name: Expo useColors scaffold cast
description: Why the default hooks/useColors.ts fails typecheck after you add a dark palette.
---

The Expo scaffold ships `hooks/useColors.ts` with a defensive cast:
`(colors as Record<string, typeof colors.light>).dark`. The `constants/colors`
default export also contains a non-palette `radius: number` field.

**Why:** Once you add a real `dark` palette, that `Record<string, palette>`
cast includes `radius` under the index signature, and `number` is not
assignable to the palette shape — `tsc` errors with TS2352.

**How to apply:** When you populate both `dark` and `light` palettes, simplify
the hook to `const palette = scheme === "dark" ? colors.dark : colors.light;`
instead of casting. Keep `radius` returned separately.
