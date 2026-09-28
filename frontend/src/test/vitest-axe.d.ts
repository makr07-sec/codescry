// setup.ts registers jest-axe's matcher with expect.extend; this tells vitest's
// types about it. jest-axe 11 no longer pulls in the jest typings that used to
// make `toHaveNoViolations` visible by accident.
import "vitest";

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- must match vitest's own declaration
  interface Assertion<T = any> {
    toHaveNoViolations(): T;
  }
}
