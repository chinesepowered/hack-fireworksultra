// Generates fixtures/legacy-shop: a realistic 33-file, ~170-test legacy Jest repo
// used as Capy's "large migration" demo. Deterministic output; re-run with:
//   node scripts/gen-legacy-shop.mjs
import fs from "node:fs";
import path from "node:path";

const root = path.resolve("fixtures/legacy-shop");
fs.rmSync(root, { recursive: true, force: true });
fs.mkdirSync(path.join(root, "src", "shared"), { recursive: true });
fs.mkdirSync(path.join(root, "test"), { recursive: true });

const write = (rel, content) => {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, `${content.trimStart()}\n`, "utf8");
};

write(
  "package.json",
  JSON.stringify(
    {
      name: "legacy-shop",
      version: "2.3.0",
      private: true,
      description: "A small legacy commerce platform with a thoroughly 2019 test suite.",
      scripts: {
        test: "jest",
        "test:watch": "jest --watch",
        "test:coverage": "jest --coverage",
      },
      devDependencies: {
        "@jest/globals": "^29.7.0",
        "@types/jest": "^29.5.14",
        "@types/node": "^24.10.1",
        jest: "^29.7.0",
        "ts-jest": "^29.4.5",
        typescript: "^5.9.3",
      },
    },
    null,
    2,
  ),
);

write(
  "tsconfig.json",
  JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022",
        module: "CommonJS",
        moduleResolution: "Node",
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true,
        baseUrl: ".",
        paths: { "@/*": ["src/*"] },
        types: ["jest", "node"],
      },
      include: ["src/**/*.ts", "test/**/*.ts"],
    },
    null,
    2,
  ),
);

write(
  "jest.config.js",
  `/** @type {import('jest').Config} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  cacheDirectory: "<rootDir>/.jest-cache",
  roots: ["<rootDir>/src", "<rootDir>/test"],
  testMatch: ["**/?(*.)+(spec|test).[jt]s?(x)"],
  setupFilesAfterEnv: ["<rootDir>/test/setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  collectCoverageFrom: ["src/**/*.ts", "!src/**/*.d.ts"],
  clearMocks: true,
  testTimeout: 10000,
};`,
);

write(
  ".gitignore",
  `.jest-cache
node_modules
jest-results.json
coverage`,
);

// ---------- shared ----------

write(
  "src/shared/money.ts",
  `export type Currency = "USD" | "EUR";

const SYMBOLS: Record<Currency, string> = { USD: "$", EUR: "€" };

export function formatCents(cents: number, currency: Currency = "USD"): string {
  if (!Number.isFinite(cents)) throw new TypeError("cents must be a finite number");
  const rounded = Math.round(cents);
  const sign = rounded < 0 ? "-" : "";
  const abs = Math.abs(rounded);
  const dollars = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, "0");
  return \`\${sign}\${SYMBOLS[currency]}\${dollars}.\${remainder}\`;
}

export function parseMoney(input: string): number {
  const match = /^(-)?(?:\\$|€)?(\\d+)(?:\\.(\\d{1,2}))?$/.exec(input.trim());
  if (!match) throw new Error(\`Cannot parse money: \${JSON.stringify(input)}\`);
  const [, negative, whole, fraction = ""] = match;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return negative ? -cents : cents;
}

export function sumCents(values: number[]): number {
  return Math.round(values.reduce((total, value) => total + value, 0));
}`,
);

write(
  "src/shared/clock.ts",
  `export function now(): number {
  return Date.now();
}

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function formatDay(timestamp: number): string {
  return new Date(startOfDay(timestamp)).toISOString().slice(0, 10);
}`,
);

write(
  "src/shared/logger.ts",
  `export type LogLevel = "debug" | "info" | "warn" | "error";

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
let threshold: LogLevel = "info";

export function setLevel(level: LogLevel): void {
  threshold = level;
}

export function log(level: LogLevel, message: string, meta?: unknown): void {
  if (ORDER[level] < ORDER[threshold]) return;
  const line = \`[legacy-shop] \${level}: \${message}\`;
  if (level === "debug") console.log(line, meta ?? "");
  else if (level === "info") console.info(line, meta ?? "");
  else if (level === "warn") console.warn(line, meta ?? "");
  else console.error(line, meta ?? "");
}

export function warn(message: string, meta?: unknown): void {
  log("warn", message, meta);
}`,
);

write(
  "src/shared/http.ts",
  `export async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(\`GET \${url} failed with \${response.status}\`);
  return (await response.json()) as T;
}`,
);

write(
  "test/setup.ts",
  `expect.extend({
  toBeWithinRange(received: number, min: number, max: number) {
    const pass = received >= min && received <= max;
    return { pass, message: () => \`expected \${received} to be within \${min}..\${max}\` };
  },
});`,
);

write(
  "test/matchers.d.ts",
  `declare global {
  namespace jest {
    interface Matchers<R> {
      toBeWithinRange(min: number, max: number): R;
    }
  }
}

export {};`,
);

// ---------- domains ----------

const domains = [
  { id: "catalog", cap: "Catalog", hard: "requireActual" },
  { id: "cart", cap: "Cart", hard: null },
  { id: "orders", cap: "Orders", hard: "isolate" },
  { id: "shipping", cap: "Shipping", hard: null },
  { id: "billing", cap: "Billing", hard: "requireActual" },
];

for (const { id, cap, hard } of domains) {
  const upper = id.toUpperCase();

  write(
    `src/${id}/${id}.ts`,
    `import { now } from "../shared/clock";
import { formatCents } from "../shared/money";

export type ${cap}Item = {
  sku: string;
  name: string;
  cents: number;
  stock: number;
};

export type ${cap}Entry = { label: string; cents: number; at: number };

export function normalizeLabel(name: string): string {
  return name.trim().toLowerCase().replace(/\\s+/g, " ");
}

export function computeValue(cents: number, quantity: number): number {
  if (!Number.isFinite(cents)) throw new TypeError("cents must be finite");
  if (quantity <= 0) throw new RangeError("quantity must be positive");
  return Math.round(cents * quantity);
}

export function isAvailable(item: ${cap}Item): boolean {
  return item.stock > 0;
}

export class ${cap}Ledger {
  private readonly entries: ${cap}Entry[] = [];

  constructor(private readonly onChange?: (entry: ${cap}Entry) => void) {}

  record(label: string, cents: number): void {
    const entry = { label: normalizeLabel(label), cents: Math.round(cents), at: now() };
    this.entries.push(entry);
    this.onChange?.(entry);
  }

  count(): number {
    return this.entries.length;
  }

  total(): number {
    return this.entries.reduce((sum, entry) => sum + entry.cents, 0);
  }

  describe(): string {
    return \`\${this.entries.length} entries totaling \${formatCents(this.total())}\`;
  }
}`,
  );

  write(
    `src/${id}/${id}-config.ts`,
    `export type ${cap}Settings = {
  currency: "USD" | "EUR";
  feeRate: number;
  enabled: boolean;
};

export function load${cap}Settings(env: NodeJS.ProcessEnv = process.env): ${cap}Settings {
  const currency = (env.CAPY_${upper}_CURRENCY ?? "USD").toUpperCase();
  if (currency !== "USD" && currency !== "EUR") {
    throw new Error(\`Unsupported currency: \${currency}\`);
  }
  const rawFee = env.CAPY_${upper}_FEE;
  const feeRate = rawFee === undefined ? 0.1 : Number(rawFee);
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 1) {
    throw new Error(\`Invalid fee: \${rawFee}\`);
  }
  return { currency, feeRate, enabled: env.CAPY_${upper}_DISABLED !== "1" };
}`,
  );

  write(
    `src/${id}/${id}-api.ts`,
    `import { getJson } from "../shared/http";

export type ${cap}Record = { id: string; value: number };

type ${cap}Payload = { id: string; value: number };

export async function fetch${cap}(id: string): Promise<${cap}Record> {
  const payload = await getJson<${cap}Payload>(
    \`https://api.example.test/${id}/\${encodeURIComponent(id)}\`,
  );
  return { id: payload.id, value: payload.value };
}

export async function fetch${cap}s(ids: string[]): Promise<${cap}Record[]> {
  return Promise.all(ids.map((id) => fetch${cap}(id)));
}`,
  );

  write(
    `test/${id}.test.ts`,
    `import { ${cap}Ledger, computeValue, isAvailable, normalizeLabel } from "../src/${id}/${id}";

describe("${id}", () => {
  test.each([
    [100, 2, 200],
    [250, 3, 750],
    [0, 5, 0],
    [199, 7, 1393],
  ])("computeValue(%i, %i) = %i", (cents, quantity, expected) => {
    expect(computeValue(cents, quantity)).toBe(expected);
  });

  it("rejects non-positive quantities", () => {
    expect(() => computeValue(100, 0)).toThrow(RangeError);
  });

  it("normalizes labels", () => {
    expect(normalizeLabel("  Yuzu   Club ")).toBe("yuzu club");
  });

  it("checks availability", () => {
    expect(isAvailable({ sku: "a", name: "A", cents: 1, stock: 1 })).toBe(true);
    expect(isAvailable({ sku: "a", name: "A", cents: 1, stock: 0 })).toBe(false);
  });

  it("records ledger entries and stays in range", () => {
    const ledger = new ${cap}Ledger();
    ledger.record("One", 120);
    ledger.record("Two", 80);
    expect(ledger.count()).toBe(2);
    expect(ledger.total()).toBeWithinRange(180, 220);
    expect(ledger.describe()).toBe("2 entries totaling $2.00");
  });
});`,
  );

  write(
    `test/${id}-timers.test.ts`,
    `import { ${cap}Ledger } from "../src/${id}/${id}";

describe("${id} ledger timing", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("stamps entries with the fake clock", () => {
    const listener = jest.fn();
    const ledger = new ${cap}Ledger(listener);
    ledger.record("first", 100);
    jest.advanceTimersByTime(2500);
    ledger.record("second", 200);

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(1, {
      label: "first",
      cents: 100,
      at: Date.parse("2026-12-15T10:00:00.000Z"),
    });
    expect(listener).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ at: Date.parse("2026-12-15T10:00:02.500Z") }),
    );
  });

  it("keeps totals stable when the clock moves", () => {
    const ledger = new ${cap}Ledger();
    ledger.record("a", 10);
    jest.setSystemTime(new Date("2026-12-15T11:00:00.000Z"));
    ledger.record("b", 20);
    expect(ledger.total()).toBe(30);
  });
});`,
  );

  write(
    `test/${id}-spies.test.ts`,
    `import { log, setLevel, warn } from "../src/shared/logger";

describe("${id} logging", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    setLevel("info");
  });

  it("warns with metadata", () => {
    const spy = jest.spyOn(console, "warn").mockImplementation(() => {});
    warn("${id} low stock", { area: "${id}" });
    expect(spy).toHaveBeenCalledWith("[legacy-shop] warn: ${id} low stock", {
      area: "${id}",
    });
  });

  it("filters debug messages below the threshold", () => {
    const spy = jest.spyOn(console, "log").mockImplementation(() => {});
    setLevel("warn");
    log("debug", "${id} hidden");
    expect(spy).not.toHaveBeenCalled();
  });
});`,
  );

  write(
    `test/${id}-mocks.test.ts`,
    `jest.mock("../src/shared/http", () => ({
  getJson: jest.fn(),
}));

import { getJson } from "../src/shared/http";
import { fetch${cap}, fetch${cap}s } from "../src/${id}/${id}-api";

const mockedGetJson = getJson as jest.MockedFunction<typeof getJson>;

describe("${id} api", () => {
  beforeEach(() => {
    mockedGetJson.mockReset();
  });

  it("maps the wire payload", async () => {
    mockedGetJson.mockResolvedValue({ id: "x1", value: 42 });
    await expect(fetch${cap}("x1")).resolves.toEqual({ id: "x1", value: 42 });
    expect(mockedGetJson).toHaveBeenCalledWith("https://api.example.test/${id}/x1");
  });

  it("encodes ids", async () => {
    mockedGetJson.mockResolvedValue({ id: "a/b", value: 1 });
    await fetch${cap}("a/b");
    expect(mockedGetJson).toHaveBeenCalledWith("https://api.example.test/${id}/a%2Fb");
  });

  it("fetches many records", async () => {
    mockedGetJson
      .mockResolvedValueOnce({ id: "a", value: 1 })
      .mockResolvedValueOnce({ id: "b", value: 2 });
    await expect(fetch${cap}s(["a", "b"])).resolves.toEqual([
      { id: "a", value: 1 },
      { id: "b", value: 2 },
    ]);
  });
});`,
  );

  write(
    `test/${id}-snapshot.test.ts`,
    `import { ${cap}Ledger } from "../src/${id}/${id}";
import { formatCents } from "@/shared/money";

describe("${id} snapshot", () => {
  it("renders a stable summary", () => {
    const ledger = new ${cap}Ledger();
    ledger.record("Alpha", 1250);
    ledger.record("Beta", 375);
    expect({
      area: "${id}",
      total: formatCents(ledger.total()),
      summary: ledger.describe(),
    }).toMatchSnapshot();
  });
});`,
  );

  write(
    `test/${id}-globals.test.ts`,
    `import { beforeEach, describe, expect, it, jest } from "@jest/globals";

describe("${id} explicit globals", () => {
  const handler = jest.fn<(value: number) => number>();

  beforeEach(() => {
    handler.mockReset();
    handler.mockImplementation((value: number) => value * 2);
  });

  it("doubles values", () => {
    expect(handler(21)).toBe(42);
    expect(handler).toHaveBeenCalledWith(21);
  });

  it("forwards negative values", () => {
    expect(handler(-3)).toBe(-6);
  });
});`,
  );

  if (hard === "requireActual") {
    write(
      `test/${id}-partial-mock.test.ts`,
      `jest.mock("../src/shared/http", () => {
  const actual = jest.requireActual("../src/shared/http");
  return {
    ...actual,
    getJson: jest.fn(),
  };
});

import { getJson } from "../src/shared/http";
import { fetch${cap} } from "../src/${id}/${id}-api";

const mockedGetJson = getJson as jest.MockedFunction<typeof getJson>;

describe("${id} partial mock", () => {
  beforeEach(() => {
    mockedGetJson.mockReset();
  });

  it("uses the mocked getJson through the real module shape", async () => {
    mockedGetJson.mockResolvedValue({ id: "z", value: 7 });
    await expect(fetch${cap}("z")).resolves.toEqual({ id: "z", value: 7 });
  });

  it("can still load the real module on demand", () => {
    const actual = jest.requireActual("../src/shared/http") as typeof import("../src/shared/http");
    expect(typeof actual.getJson).toBe("function");
  });
});`,
    );
  }

  if (hard === "isolate") {
    write(
      `test/${id}-isolate.test.ts`,
      `import { load${cap}Settings } from "../src/${id}/${id}-config";

describe("${id} config", () => {
  const original = process.env.CAPY_${upper}_CURRENCY;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.CAPY_${upper}_CURRENCY;
    } else {
      process.env.CAPY_${upper}_CURRENCY = original;
    }
    jest.resetModules();
  });

  it("loads the defaults", () => {
    const settings = load${cap}Settings({});
    expect(settings.currency).toBe("USD");
    expect(settings.enabled).toBe(true);
  });

  it("reloads the module after an env change", () => {
    process.env.CAPY_${upper}_CURRENCY = "EUR";
    jest.isolateModules(() => {
      const fresh = require("../src/${id}/${id}-config") as typeof import("../src/${id}/${id}-config");
      expect(fresh.load${cap}Settings().currency).toBe("EUR");
    });
  });

  it("rejects an unknown currency", () => {
    expect(() => load${cap}Settings({ CAPY_${upper}_CURRENCY: "MARS" })).toThrow(
      /Unsupported currency/,
    );
  });
});`,
    );
  }
}

console.log(`generated legacy-shop at ${root}`);
