// This module is authored in the CommonJS-flavoured TypeScript style that many
// 2019-era libraries still use. It only works when the consumer loads it as CJS.
interface LegacyModule {
  hello(): string;
  VERSION: string;
}

export = {
  VERSION: "0.9.0",
  hello: () => "hi from legacy cjs",
} satisfies LegacyModule;
