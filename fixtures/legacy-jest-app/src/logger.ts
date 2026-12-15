export type LogLevel = "debug" | "info" | "warn" | "error";

const ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

let threshold: LogLevel = "info";

export function setLevel(level: LogLevel): void {
  threshold = level;
}

export function getLevel(): LogLevel {
  return threshold;
}

export function log(level: LogLevel, message: string, meta?: unknown): void {
  if (ORDER[level] < ORDER[threshold]) return;
  const line = `[legacy-checkout] ${level}: ${message}`;
  if (level === "debug") {
    console.log(line, meta ?? "");
  } else if (level === "info") {
    console.info(line, meta ?? "");
  } else if (level === "warn") {
    console.warn(line, meta ?? "");
  } else {
    console.error(line, meta ?? "");
  }
}

export function warn(message: string, meta?: unknown): void {
  log("warn", message, meta);
}
