/**
 * Shared strict TypeScript core type definitions for the Room of Prey platform.
 *
 * Zero-dependency, pure declaration module: no imports, no `declare global`
 * pollution. Covers the common host contracts (`RuntimePorts`,
 * `PatchPolicyPort`, `PackOverlayProvider`), the Classic engine family
 * (Packs 1-4), and the Myst engine family (Packs 5-6).
 */

/* ------------------------------------------------------------------ common */

export type PatchMode = 'strict-original' | 'patched';

export interface PatchEvent {
  readonly id: string;
  readonly site: string;
  readonly detail: unknown;
  readonly channels?: readonly string[];
  readonly paths?: readonly string[];
}

export interface PatchFiredInput {
  readonly id: string;
  readonly site?: string;
  readonly detail?: unknown;
  readonly channels?: readonly string[] | null;
  readonly paths?: readonly string[] | null;
}

export interface PatchPolicyPort {
  readonly pack?: string;
  readonly mode: PatchMode;
  readonly overrides: Readonly<Record<string, boolean>>;
  readonly isStrictOriginal: boolean;
  readonly hasTelemetry: boolean;
  isIdEnabled(id: string): boolean;
  isEnabled(approvedId: unknown): boolean;
  patchFired(event: PatchFiredInput): void;
}

export interface MediaPort {
  acquireChannel(domId: string, opts?: Readonly<Record<string, unknown>>): unknown;
  createElement(src: string): unknown;
  unlock(): void;
  suspend(): void;
  resume(): void;
  setMuted(nextMuted: boolean): void;
  isMuted(): boolean;
  vibrate(ms: number): void;
  snapshot(): Readonly<Record<string, unknown>>;
  dispose(): void;
  readonly hooks?: Readonly<Record<string, unknown>> | null;
}

export interface InputPort {
  projectClientPoint(
    event: unknown,
    logicalW?: number,
    logicalH?: number,
  ): { readonly x: number; readonly y: number } | null;
  bindGestureBoundary(options?: Readonly<Record<string, unknown>>): { flush(): void };
  subscribe(listener: (event: unknown) => void): () => void;
  isEditableTarget(target: unknown): boolean;
  isPlainEscape(event: unknown): boolean;
  isPrimaryButton(event: unknown): boolean;
  dispose(): void;
}

export interface SurfacePort {
  readonly canvas: unknown;
  getContext2d(): unknown;
  getLogicalSize(): Readonly<{ readonly width: number; readonly height: number }>;
  setLogicalSize(width: number, height: number): void;
  syncBackingSize(): Readonly<{ readonly width: number; readonly height: number }>;
  getBoundingRect(): unknown;
  createDrawable(spec?: { readonly w?: number; readonly h?: number; readonly rgba?: unknown }): unknown;
  createOffscreenSurface(width: number, height: number): unknown;
  observeLayout(onChange: () => void): unknown;
  lockOrientation(): Promise<boolean>;
  toggleFullscreen(opts?: Readonly<Record<string, unknown>>): unknown;
  installFirstGestureImmersive(opts?: Readonly<Record<string, unknown>>): boolean;
  setDataset(key: string, value: unknown): void;
  deleteDataset(key: string): void;
  getDataset(key: string): string | undefined;
  dispose(): void;
}

export interface StoragePort {
  readonly ready: PromiseLike<unknown>;
  readonly length: number;
  getItem(key: string, opts?: { readonly throwOnError?: boolean }): string | null;
  setItem(key: string, value: string): unknown;
  removeItem(key: string): unknown;
  keys(): string[];
  key(index: number): string | null;
  flush(): Promise<void>;
  close(): void;
  status(): Readonly<Record<string, unknown>>;
  isQuotaError(err: unknown): boolean;
}

export interface AssetNetPort {
  readonly dataBase: string;
  resolveUrl(relPath: string): string;
  fetchJson(relPath: string, opts?: Readonly<Record<string, unknown>>): Promise<unknown>;
  fetchBytes(relPath: string, opts?: Readonly<Record<string, unknown>>): Promise<Uint8Array>;
  loadFonts(
    fonts: readonly unknown[],
    probe?: ((ok: boolean) => void) | null,
  ): Promise<unknown[]>;
  openExternalUrl(url: string, kind?: string): unknown;
  navigateToSelector(): boolean;
}

export interface DiagnosticPort {
  readonly inspect: boolean;
  setStatus(text: string): void;
  setLiveDialogue(text: string): void;
  showFrameError(title: string, detail?: unknown): boolean;
  hideFrameError(): boolean;
  reportError(error: unknown, token?: number, options?: { readonly diagnosticOnly?: boolean }): void;
  mountStorageNotice(id: string, message: string): unknown;
  clearStorageNotice(id: string): boolean;
  mountInspectShell(id: string, attrName: string): unknown;
  publish(key: string, value: unknown): void;
  emitTrace(event: string, data?: unknown): void;
}

export type RuntimePortName = 'media' | 'input' | 'surface' | 'storage' | 'net' | 'diag';

export interface RuntimePorts {
  readonly media: MediaPort;
  readonly input: InputPort;
  readonly surface: SurfacePort;
  readonly storage: StoragePort;
  readonly net: AssetNetPort;
  readonly diag: DiagnosticPort;
}

export interface PackOverlayEntry {
  readonly id: string;
  readonly site?: string;
  readonly detail?: unknown;
  apply(context: unknown): unknown;
}

export interface PackOverlayProvider {
  readonly packId: number;
  readonly packSlug?: string;
  has(id: string): boolean;
  get(id: string): PackOverlayEntry | null;
  list(): readonly PackOverlayEntry[];
}

/* ------------------------------------------------- Classic (Packs 1-4) */

export type ClassicPackId = 1 | 2 | 3 | 4;
export type ClassicPackSlug = `rop${ClassicPackId}`;

export interface ClassicOpcodeGeometry {
  readonly maxOp: number;
  readonly caseCount: number;
  readonly opcodeBytes: 1 | 2 | 4;
  readonly hasDefaultArm: boolean;
}

export interface ClassicHudZone {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ClassicHudDescriptor {
  readonly width: number;
  readonly height: number;
  readonly zones: readonly ClassicHudZone[];
}

export interface ClassicRender565Contract {
  readonly width: number;
  readonly height: number;
  readonly bytesPerPixel: 2;
  readonly pixelFormat: 'rgb565';
  present(target: unknown): void;
}

export interface ClassicPackSpec {
  readonly id: ClassicPackId;
  readonly slug: ClassicPackSlug;
  readonly title: string;
  readonly subtitle: string;
  readonly playable: boolean;
  readonly logical: Readonly<{ readonly width: number; readonly height: number }>;
  readonly orientation: 'portrait' | 'landscape';
  readonly dataBase: string;
  readonly audioBuses: readonly string[];
  readonly storageNamespace: string;
  readonly opcodes: ClassicOpcodeGeometry;
  readonly hud: ClassicHudDescriptor;
  readonly render: ClassicRender565Contract;
  readonly capabilities?: Readonly<Record<string, unknown>>;
}

/* --------------------------------------------------- Myst (Packs 5-6) */

export type MystPackId = 5 | 6;
export type MystPackSlug = `rop${MystPackId}`;

export interface MystOpcodeSpec {
  readonly op: number;
  readonly name: string;
  readonly argc: number;
  readonly fwdBytes?: number;
}

export interface MystFormTreeContract {
  readonly id?: string;
  readonly key?: string;
  readonly x?: number;
  readonly y?: number;
  readonly width?: number;
  readonly height?: number;
  readonly anchor?: number;
  readonly children?: readonly MystFormTreeContract[];
}

export interface MystParentSize {
  readonly width?: number;
  readonly height?: number;
  readonly w?: number;
  readonly h?: number;
}

export type MystRectSize = MystParentSize;

export interface MystAnchoredRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly anchor: number;
}

export interface MystFormContract {
  readonly version: 'myst-form-contract/1';
  readonly stack: unknown;
  validateTree(tree: unknown): MystFormTreeContract;
  resolveAnchoredRect(
    parent: MystParentSize,
    rect: MystRectSize,
    anchor: number,
    m1: number,
    m2: number,
  ): MystAnchoredRect;
}

export interface MystSwitchBank {
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly length: number;
  getSwitch(index: number): number;
  setSwitch(index: number, value: number): boolean;
  getSwitchSelect(index: number): number;
  setSwitchSelect(index: number, value: number): boolean;
}

export interface MystScriptSessionContract {
  readonly version: 'myst-script-contract/1';
  readonly switchBank: MystSwitchBank;
  validateOpcode(spec: unknown): MystOpcodeSpec;
}

export interface MystFttLoaderPort {
  loadImage(setIndex: number, img: number): Promise<unknown>;
  ensureContainer(name: string): Promise<unknown>;
  decodeChild(name: string, path: string): Promise<unknown>;
  indexOf(): Promise<unknown>;
  clearCache(): void;
}

export interface MystFttAssetContract {
  readonly version: 'myst-asset-contract/1';
  readonly loader: MystFttLoaderPort | null;
  isFttHeader(bytes: unknown): boolean;
}

export interface MystPackSpec {
  readonly id: MystPackId;
  readonly slug: MystPackSlug;
  readonly engineFamily: 'myst';
  readonly title: string;
  readonly subtitle: string;
  readonly playable: boolean;
  readonly logical: Readonly<{ readonly width: number; readonly height: number }>;
  readonly orientation: 'portrait' | 'landscape';
  readonly dataBase: string;
  readonly audioBuses: readonly string[];
  readonly storageNamespace: string;
  readonly form: MystFormTreeContract;
  readonly script: MystScriptSessionContract;
  readonly assets: MystFttAssetContract;
  readonly capabilities?: Readonly<Record<string, unknown>>;
}
