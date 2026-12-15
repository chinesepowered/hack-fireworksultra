export function now(): number {
  return Date.now();
}

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function formatDay(timestamp: number): string {
  return new Date(startOfDay(timestamp)).toISOString().slice(0, 10);
}
