export const INGREDIENT_UNITS = [
  'g',
  'ml',
  'szt.',
  'łyżka',
  'łyżeczka',
  'szklanka',
  'miarka',
] as const;

export function translateUnit(u: string, isEn: boolean): string {
  if (!isEn) return u;
  if (u === 'szt.') return 'pcs';
  if (u === 'łyżka') return 'tbsp';
  if (u === 'łyżeczka') return 'tsp';
  if (u === 'szklanka') return 'cup';
  if (u === 'miarka') return 'scoop';
  return u;
}