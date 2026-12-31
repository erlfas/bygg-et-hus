// Minimal ambient declarations for Node built-in modules used in tests/ so `tsc -p tsconfig.test.json`
// works out-of-the-box without requiring extra external @types/node downloads.
declare module 'node:test' {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function test(name: string, fn: () => void | Promise<void>): void;
}

declare module 'node:assert/strict' {
  function assert(value: unknown, message?: string): asserts value;
  namespace assert {
    function ok(value: unknown, message?: string): asserts value;
    function equal<T>(actual: T, expected: T, message?: string): void;
    function notEqual<T>(actual: T, expected: T, message?: string): void;
    function deepEqual<T>(actual: T, expected: T, message?: string): void;
    function match(string: string, regexp: RegExp, message?: string): void;
  }
  export default assert;
}

declare module 'node:fs' {
  export interface Dirent {
    name: string;
    isFile(): boolean;
    isDirectory(): boolean;
  }
  export function existsSync(p: string): boolean;
  export function statSync(p: string): { size: number; isFile(): boolean };
  export function readFileSync(p: string): Uint8Array;
  export function readFileSync(p: string, encoding: 'utf8' | 'utf-8'): string;
  export function readdirSync(p: string, options: { withFileTypes: true }): Dirent[];
}

declare module 'node:path' {
  export function join(...paths: string[]): string;
  export function resolve(...paths: string[]): string;
}

declare const process: {
  cwd(): string;
  env: Record<string, string | undefined>;
};
