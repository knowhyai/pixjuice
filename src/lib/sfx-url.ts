/** Old shared URLs can carry both the visual seed and its inherited sound seed. */
export function restoreSoundVariant(param: string | null, visualSeed: number | null): number | null {
  if (!param || !Number.isFinite(Number(param))) return null;
  const seed = Math.max(0, Math.round(Number(param)));
  return seed === visualSeed ? null : seed;
}
