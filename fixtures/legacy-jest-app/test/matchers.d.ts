export type CustomMatcherLike = (
  received: number,
  min: number,
  max: number,
) => { pass: boolean; message: () => string };

declare global {
  namespace jest {
    interface Matchers<R> {
      toBeWithinRange(min: number, max: number): R;
    }
  }
}

export {};
