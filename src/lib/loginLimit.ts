// Bound repeated login work in this single-process demo deployment.
const attempts = new Map<string, { count: number; expires: number }>();
export function allowLogin(address: string, now = Date.now()) {
  Array.from(attempts.entries()).forEach(([key, value]) => {
    if (value.expires <= now) attempts.delete(key);
  });
  let value = attempts.get(address);
  if (!value) {
    if (attempts.size >= 1000) return false;
    value = { count: 0, expires: now + 15 * 60_000 };
    attempts.set(address, value);
  }
  value.count += 1;
  return value.count <= 10;
}
