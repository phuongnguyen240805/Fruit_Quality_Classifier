export const FRUITS = [
  'apple',
  'banana',
  'orange',
  'mango',
  'dragon_fruit',
] as const;
export const FRUIT_LABELS: Record<string, string> = {
  apple: 'Táo',
  banana: 'Chuối',
  orange: 'Cam',
  mango: 'Xoài',
  dragon_fruit: 'Thanh long',
};
export function positiveId(value: unknown): number {
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value))
    throw new Error('ID không hợp lệ');
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('ID không hợp lệ');
  return number;
}
export function isFruit(value: unknown): value is string {
  return (
    typeof value === 'string' && (FRUITS as readonly string[]).includes(value)
  );
}
