// Minimal zero-dependency ambient type declarations for `tsconfig.check.json`.
// Covers Node.js >=22.13 built-in modules/globals used by `server/` and `scripts/`
// (avoiding a `@types/node` npm dependency) plus standard/vendor browser APIs
// absent from TypeScript's default `lib.dom.d.ts`.

interface SymbolConstructor {
  readonly dispose: unique symbol;
}

interface ImportMeta {
  readonly dirname: string;
  readonly filename: string;
}

interface RequestInit {
  duplex?: 'half';
}

interface ScreenOrientation {
  lock?(orientation: string): Promise<void>;
}

interface Navigator {
  readonly keyboard?: {
    lock?(keyCodes?: string[]): Promise<void>;
    unlock?(): void;
  };
}

interface Document {
  readonly webkitFullscreenElement?: Element | null;
  readonly webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?(): Promise<void> | void;
}

interface Element {
  webkitRequestFullscreen?(): Promise<void> | void;
}

interface Window {
  webkitAudioContext?: typeof AudioContext;
}

declare var webkitAudioContext: typeof AudioContext | undefined;

interface NodeTimeoutHandle {
  unref?(): this;
  ref?(): this;
}

declare function setTimeout(callback: (...args: any[]) => void, ms?: number, ...args: any[]): number & NodeTimeoutHandle;
declare function clearTimeout(id: number | NodeTimeoutHandle | null | undefined): void;

interface Buffer extends Uint8Array<ArrayBufferLike> {
  equals(otherBuffer: Uint8Array): boolean;
  toString(encoding?: string, start?: number, end?: number): string;
  subarray(start?: number, end?: number): Buffer;
  readUInt16LE(offset?: number): number;
  readUInt16BE(offset?: number): number;
  readUInt32LE(offset?: number): number;
  readUInt32BE(offset?: number): number;
}

interface BufferConstructor {
  alloc(size: number, fill?: string | Uint8Array | number, encoding?: string): Buffer;
  from(arrayBuffer: ArrayBufferLike, byteOffset?: number, length?: number): Buffer;
  from(data: Uint8Array | ReadonlyArray<number>): Buffer;
  from(str: string, encoding?: string): Buffer;
  byteLength(str: string | Uint8Array, encoding?: string): number;
  isBuffer(obj: unknown): obj is Buffer;
}

declare var Buffer: BufferConstructor;

interface NodeProcess {
  readonly argv: string[];
  readonly env: Record<string, string | undefined>;
  readonly execPath: string;
  readonly platform: string;
  readonly stdout: { write(chunk: string | Uint8Array): boolean };
  readonly stderr: { write(chunk: string | Uint8Array): boolean };
  exit(code?: number): never;
  kill(pid: number, signal?: string | number): true;
  on(event: string, listener: (...args: any[]) => void): this;
  once(event: string, listener: (...args: any[]) => void): this;
  off(event: string, listener: (...args: any[]) => void): this;
}

declare var process: NodeProcess;

declare module 'node:child_process' {
  export interface SpawnSyncOptions {
    cwd?: string;
    encoding?: string;
    env?: Record<string, string | undefined>;
    maxBuffer?: number;
    stdio?: string | string[];
    timeout?: number;
    windowsHide?: boolean;
  }
  export interface SpawnSyncReturns {
    pid: number;
    stdout: string;
    stderr: string;
    status: number | null;
    signal: string | null;
    error?: Error;
  }
  export function spawnSync(command: string, args?: readonly string[], options?: SpawnSyncOptions): SpawnSyncReturns;
}

declare module 'node:crypto' {
  export interface Hash {
    update(data: string | Uint8Array): this;
    digest(encoding: 'hex' | 'base64' | 'base64url'): string;
  }
  export function createHash(algorithm: string): Hash;
  export function randomBytes(size: number): Buffer;
}

declare module 'node:fs' {
  export interface Stats {
    readonly size: number;
    isFile(): boolean;
    isDirectory(): boolean;
  }
  export interface Dirent {
    readonly name: string;
    isFile(): boolean;
    isDirectory(): boolean;
    isSymbolicLink(): boolean;
  }
  export interface ReadStream {
    readonly destroyed: boolean;
    readonly fd?: number | null;
    readonly path?: string | Buffer;
    destroy(error?: Error): this;
    pipe<T>(destination: T): T;
    once(event: string, listener: (...args: any[]) => void): this;
    on(event: string, listener: (...args: any[]) => void): this;
    off(event: string, listener: (...args: any[]) => void): this;
  }
  export function closeSync(fd: number): void;
  export function cpSync(src: string, dest: string, opts?: { recursive?: boolean; force?: boolean }): void;
  export function createReadStream(path: string, opts?: { start?: number; end?: number }): ReadStream;
  export function existsSync(path: string): boolean;
  export function fstatSync(fd: number): Stats;
  export function mkdirSync(path: string, opts?: { recursive?: boolean }): string | undefined;
  export function mkdtempSync(prefix: string): string;
  export function openSync(path: string, flags: string | number): number;
  export function readdirSync(path: string, opts: { withFileTypes: true }): Dirent[];
  export function readdirSync(path: string): string[];
  export function readFileSync(path: string, encoding: string): string;
  export function readFileSync(path: string): Buffer;
  export function readSync(fd: number, buffer: Uint8Array, offset: number, length: number, position: number | null): number;
  export function realpathSync(path: string): string;
  export function rmSync(path: string, opts?: { recursive?: boolean; force?: boolean }): void;
  export function statSync(path: string): Stats;
  export function writeFileSync(path: string, data: string | Uint8Array, encoding?: string): void;
}

declare module 'node:fs/promises' {
  import type { Dirent, Stats } from 'node:fs';
  export function readdir(path: string, opts: { withFileTypes: true }): Promise<Dirent[]>;
  export function readdir(path: string): Promise<string[]>;
  export function readFile(path: string, encoding: string): Promise<string>;
  export function readFile(path: string): Promise<Buffer>;
  export function stat(path: string): Promise<Stats>;
}

declare module 'node:http' {
  export type IncomingHttpHeaders = Record<string, string | string[] | undefined>;
  export type OutgoingHttpHeaders = Record<string, string | number | readonly string[] | undefined>;
  export interface NetSocket {
    readonly remoteAddress?: string;
    destroy(error?: Error): this;
    on(event: string, listener: (...args: any[]) => void): this;
  }
  export interface IncomingMessage {
    readonly method?: string;
    readonly url?: string;
    readonly headers: IncomingHttpHeaders;
    readonly complete?: boolean;
    readonly socket: NetSocket;
    resume(): this;
    [Symbol.asyncIterator](): AsyncIterableIterator<Buffer | Uint8Array | string>;
  }
  export interface ServerResponse {
    readonly destroyed: boolean;
    readonly headersSent: boolean;
    readonly writableEnded: boolean;
    writeHead(statusCode: number, headers?: OutgoingHttpHeaders): this;
    end(chunk?: string | Uint8Array): this;
    destroy(error?: Error): this;
    once(event: string, listener: (...args: any[]) => void): this;
    on(event: string, listener: (...args: any[]) => void): this;
    off(event: string, listener: (...args: any[]) => void): this;
  }
  export interface Server {
    close(cb?: (err?: Error) => void): this;
    closeAllConnections?(): void;
    closeIdleConnections?(): void;
    on(event: string, listener: (...args: any[]) => void): this;
    off(event: string, listener: (...args: any[]) => void): this;
  }
  export type RequestListener = (req: IncomingMessage, res: ServerResponse) => void;
  export function createServer(requestListener?: RequestListener): Server;
}

declare module 'node:os' {
  export function tmpdir(): string;
}

declare module 'node:path' {
  export const sep: string;
  export function basename(p: string, suffix?: string): string;
  export function dirname(p: string): string;
  export function extname(p: string): string;
  export function join(...paths: string[]): string;
  export function relative(from: string, to: string): string;
  export function resolve(...paths: string[]): string;
  const pathApi: {
    readonly sep: string;
    basename: typeof basename;
    dirname: typeof dirname;
    extname: typeof extname;
    join: typeof join;
    relative: typeof relative;
    resolve: typeof resolve;
  };
  export default pathApi;
}

declare module 'node:sqlite' {
  export interface StatementResultingChanges {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  }
  export interface StatementSync {
    get(...params: any[]): Record<string, any> | undefined;
    all(...params: any[]): Array<Record<string, any>>;
    run(...params: any[]): StatementResultingChanges;
  }
  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}

declare module 'node:worker_threads' {
  export interface MessagePort {
    postMessage(value: unknown): void;
    close(): void;
    on(event: string, listener: (...args: any[]) => void): this;
    once(event: string, listener: (...args: any[]) => void): this;
    off(event: string, listener: (...args: any[]) => void): this;
  }
  export class Worker {
    constructor(filename: string | URL, options?: { workerData?: unknown });
    postMessage(value: unknown): void;
    terminate(): Promise<number>;
    on(event: string, listener: (...args: any[]) => void): this;
    once(event: string, listener: (...args: any[]) => void): this;
    off(event: string, listener: (...args: any[]) => void): this;
  }
  export const parentPort: MessagePort | null;
  export const workerData: any;
}

declare module 'node:zlib' {
  export function crc32(data: Uint8Array | string, value?: number): number;
  export function inflateRawSync(buf: Uint8Array): Buffer;
}
