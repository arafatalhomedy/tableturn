const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;

type Record = { count: number; firstFailAt: number };
const failures = new Map<string, Record>();

function keyFor(email: string) {
  return email.trim().toLowerCase();
}

export function isLocked(email: string): boolean {
  const record = failures.get(keyFor(email));
  if (!record) return false;
  if (Date.now() - record.firstFailAt > WINDOW_MS) {
    failures.delete(keyFor(email));
    return false;
  }
  return record.count >= MAX_FAILURES;
}

export function recordFailure(email: string): void {
  const key = keyFor(email);
  const record = failures.get(key);
  if (!record || Date.now() - record.firstFailAt > WINDOW_MS) {
    failures.set(key, { count: 1, firstFailAt: Date.now() });
  } else {
    record.count += 1;
  }
}

export function clearFailures(email: string): void {
  failures.delete(keyFor(email));
}
