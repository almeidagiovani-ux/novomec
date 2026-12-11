export function selectActiveSection(
  targets: readonly { id: string; top: number }[],
  activationLine: number,
  atPageEnd: boolean,
): string | null {
  if (!targets.length) return null;
  if (atPageEnd) return targets.at(-1)?.id ?? null;
  return targets.filter((target) => target.top <= activationLine).at(-1)?.id ?? targets[0]?.id ?? null;
}
