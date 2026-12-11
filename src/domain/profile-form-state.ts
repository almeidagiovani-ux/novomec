export function updateFunctionSelection(current: ReadonlySet<string>, slug: string, selected: boolean): Set<string> {
  const next = new Set(current);
  if (selected) next.add(slug);
  else next.delete(slug);
  return next;
}

export function updateFunctionLevel(
  current: Readonly<Record<string, string>>,
  slug: string,
  level: string,
): Record<string, string> {
  return { ...current, [slug]: level };
}
