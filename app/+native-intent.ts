/**
 * Android passes files and days from other apps as addresses. Those are not
 * screens: components/Incoming.tsx deals with them.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  if (/^(content|file):/i.test(path)) return initial ? "/" : "";
  return path;
}
