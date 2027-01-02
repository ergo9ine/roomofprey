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

/* ------------------------------------------- Classic draw-list / renderer */

export interface ClassicDrawOp {
  readonly op: string;
  readonly word?: number;
  readonly x?: number;
  readonly y?: number;
  readonly w?: number;
  readonly h?: number;
  readonly x0?: number;
  readonly y0?: number;
  readonly x1?: number;
  readonly y1?: number;
  readonly cx?: number;
  readonly cy?: number;
  readonly radius?: number;
  readonly clip?: Readonly<{ readonly x: number; readonly y: number; readonly w: number; readonly h: number }> | null;
  readonly closedDisc?: boolean;
  readonly image?: unknown;
  readonly color?: unknown;
  readonly alpha?: number;
  readonly nativeAlpha?: boolean;
  readonly flipH?: boolean;
  readonly flipV?: boolean;
  readonly sx?: number;
  readonly sy?: number;
  readonly sw?: number | null;
  readonly sh?: number | null;
  readonly dw?: number | null;
  readonly dh?: number | null;
  readonly crop?: Readonly<{ readonly x: number; readonly y: number; readonly w: number; readonly h: number }>;
  readonly text?: string;
  readonly align?: string;
  readonly boxWidth?: number | null;
  readonly page?: unknown;
  readonly [key: string]: any;
}

export interface ClassicDrawList {
  readonly schema: 'rop1-draw-list/1';
  readonly owner: string;
  readonly tag: string;
  readonly ops: readonly ClassicDrawOp[];
}

export interface ClassicRenderState {
  readonly screen?: string;
  readonly background?: any;
  readonly sprites?: any;
  readonly markers?: any;
  readonly cursor?: any;
  readonly hud?: any;
  readonly title?: any;
  readonly map?: any;
  readonly patchPolicy?: PatchPolicyPort | null;
  readonly [key: string]: any;
}

export interface ClassicRendererLike {
  canvas: any;
  fb: any;
  ctx: any;
  font: any;
  host: any;
  paintPolicy: any;
  lastDrawList: ClassicDrawList | null;
  setFont(font: any): void;
  setEffectsHost(host: any): void;
  loadImage(url: string, format?: string, opts?: any): Promise<any>;
  render(state: ClassicRenderState): Promise<any>;
  renderTitle(state: ClassicRenderState, generation?: number): Promise<any>;
  renderMap(state: ClassicRenderState, generation?: number): Promise<any>;
  renderScene(state: ClassicRenderState, generation?: number): Promise<any>;
  renderStatus(state: ClassicRenderState): any;
  renderMinimap(plan: any, options?: any): Promise<any>;
  renderMinimapOverlay?(plan: any, options?: any): Promise<any>;
  paintPopup(popup: any): void;
  drawAnchored(source: any, x: number, y: number, anchor: number, alpha?: number, nativeAlpha?: boolean): void;
  drawSpriteParts(images: any, parts: any, originX: number, originY: number, alpha?: number, ...flags: any[]): void;
  drawRunText(text: string, x: number, y: number, color: any, align?: string): void;
  executeDrawListOn(fb: any, drawList: any, opts?: any): any;
  dispose(): void;
  [key: string]: any;
}

/* ---------------------------------------------------------- Pack 1 patches */

export interface Rop1PatchDomain {
  readonly id: string;
  readonly channels?: readonly string[];
  readonly paths?: readonly string[];
  readonly [key: string]: any;
}

export interface Rop1PatchCatalogEntry {
  readonly id?: string;
  readonly approvedId?: string;
  readonly site?: string;
  readonly detail?: unknown;
  readonly channels?: readonly string[];
  readonly paths?: readonly string[];
  readonly [key: string]: any;
}

export interface Rop1PatchAdapter {
  readonly id?: string;
  readonly domain?: Rop1PatchDomain | string;
  readonly catalog?: Readonly<Record<string, Rop1PatchCatalogEntry>>;
  readonly policy?: PatchPolicyPort | null;
  isEnabled?(id: string): boolean;
  patchFired?(event: PatchFiredInput): void;
  lookup?(...args: any[]): any;
  apply?(context: any): unknown;
  [key: string]: any;
}

/* ------------------------------------------------------------ Pack 1 hosts */

export interface Rop1HostContext {
  state: Record<string, any>;
  runtime: Record<string, any>;
  api: Record<string, any>;
  ports?: RuntimePorts | Record<string, any>;
  dom?: Record<string, any>;
  renderer?: any;
  gate?: any;
  storage?: any;
  cleanups?: Array<() => void>;
  addCleanup?: (fn: () => void) => (() => void) | null;
  disposed?: boolean;
  booted?: boolean;
  [key: string]: any;
}

export interface Rop1LaneHelper {
  (c: Rop1HostContext, ...args: any[]): any;
  install?: (c: Rop1HostContext) => unknown;
  register?: (c: Rop1HostContext, methods: Record<string, any>) => Record<string, any> | null;
  [key: string]: any;
}

/* ------------------------------------------- Classic surface renderer */

export interface ClassicFb565Options {
  readonly kind?: string;
  readonly workingExpansion?: string;
  readonly onMutate?: (() => void) | null;
}

export interface ClassicSurfaceRendererOptions {
  readonly width?: number;
  readonly height?: number;
  readonly useAssetStore?: boolean;
  readonly coalescePresents?: boolean;
  readonly useNamedSnapshots?: boolean;
  readonly createFb?: any;
  readonly createContextShim?: any;
  readonly createPresenter?: any;
  readonly decodePng?: any;
  readonly registry?: any;
  readonly assetLoadTimeoutMs?: number;
  readonly maxCacheBytes?: number;
  readonly fetchBytes?: any;
  readonly policy?: any;
  readonly doc?: any;
}

export interface ClassicLatchedFbPresenterOptions {
  readonly layout?: any;
  readonly createNearest?: any;
  readonly policy?: any;
  readonly doc?: any;
  readonly attachDisplay?: any;
  readonly ownsNearest?: boolean;
  readonly useWorkingRgba?: boolean;
}

export type ClassicPresentHookedNearest = (
  layout: any,
) => {
  present(src: any): void;
  dispose(): void;
} | null;

export function createClassicPresentHookedNearest(hookProp: string): ClassicPresentHookedNearest;

export function createClassicLatchedFbPresenter(
  canvas: any,
  options?: ClassicLatchedFbPresenterOptions,
): any;

export interface ClassicSurfaceRendererLike {
  canvas: any;
  fb: any;
  ctx: any;
  paintPolicy: any;
  assetStore: any;
  cache: any;
  presentation: any;
  host: any;
  doc: any;
  font: any;
  lastDrawList: any;
  readonly useNamedSnapshots?: boolean;
  setEffectsHost(host: any): void;
  clearImageCache(): void;
  clearCache(): void;
  loadImage(url: string, format?: string, opts?: any): Promise<any>;
  createContextShim(fb?: any): any;
  installPresentation(layoutOrPresenter: any): boolean;
  beginPresentBatch(): void;
  endPresentBatch(): void;
  schedulePresent(): void;
  present(): any;
  dispose(): void;
  captureSnapshot(key: any): any;
  restoreSnapshot(key: any): boolean;
  hasSnapshot(key: any): boolean;
  clearSnapshot(key: any): boolean;
  clearAllSnapshots(): void;
  setFont(font: any): void;
  executeDrawList(drawList: any, opts?: any): any;
  renderDrawList(drawList: any, opts?: any): any;
  clear(): void;
  drawSpriteParts(images: any, parts: any, originX: number, originY: number, alpha?: number): void;
  snapshotFb(): any;
  restoreFb(snap: any): void;
  toRgb565Bytes(out?: any): any;
  [key: string]: any;
}

export class ClassicSurfaceRenderer implements ClassicSurfaceRendererLike {
  canvas: any;
  fb: any;
  ctx: any;
  paintPolicy: any;
  assetStore: any;
  cache: any;
  presentation: any;
  host: any;
  doc: any;
  font: any;
  lastDrawList: any;
  readonly useNamedSnapshots: boolean;
  constructor(canvas?: any, options?: ClassicSurfaceRendererOptions);
  setEffectsHost(host: any): void;
  clearImageCache(): void;
  clearCache(): void;
  loadImage(url: string, format?: string, opts?: any): Promise<any>;
  createContextShim(fb?: any): any;
  installPresentation(layoutOrPresenter: any): boolean;
  beginPresentBatch(): void;
  endPresentBatch(): void;
  schedulePresent(): void;
  present(): any;
  dispose(): void;
  captureSnapshot(key: any): any;
  restoreSnapshot(key: any): boolean;
  hasSnapshot(key: any): boolean;
  clearSnapshot(key: any): boolean;
  clearAllSnapshots(): void;
  setFont(font: any): void;
  executeDrawList(drawList: any, opts?: any): any;
  renderDrawList(drawList: any, opts?: any): any;
  clear(): void;
  drawSpriteParts(images: any, parts: any, originX: number, originY: number, alpha?: number): void;
  snapshotFb(): any;
  restoreFb(snap: any): void;
  toRgb565Bytes(out?: any): any;
  [key: string]: any;
}

export class ClassicFb565 {
  constructor(width?: number, height?: number, options?: ClassicFb565Options);
  width: number;
  height: number;
  kind: string;
  workingExpansion: string;
  words: Uint16Array;
  onMutate: (() => void) | null;
  clone(): any;
  maskShape(cx: number, cy: number, radius: number, clip?: any, opts?: any): void;
  [key: string]: any;
}

/* --------------------------------------------- Classic host kernel */

export interface LatestGateLike {
  next(): any;
  isCurrent(token: any): boolean;
  invalidate(): void;
  readonly current: any;
}

export type LatestGate = LatestGateLike;

export interface SerialQueueLike {
  enqueue(fn: () => any): any;
  readonly size: number;
}

export type SerialQueue = SerialQueueLike;

export interface ClassicHostBindEventOptions {
  readonly capture?: boolean;
  readonly once?: boolean;
  readonly passive?: boolean;
  readonly signal?: AbortSignal | null;
  readonly [key: string]: any;
}

export class ClassicHostKernel {
  readonly signal: AbortSignal;
  readonly disposed: boolean;
  readonly latestGate: LatestGateLike;
  readonly serialQueue: SerialQueueLike;
  bindEvent(
    target: any,
    type: string,
    listener: (event: any) => void,
    opts?: ClassicHostBindEventOptions,
  ): () => void;
  dispose(): void;
}

export type ClassicHostKernelLike = ClassicHostKernel;

/* ------------------------------------------------------------ Pack 2 patches */

export interface Rop2PatchDomain {
  readonly id: string;
  readonly channels?: readonly string[];
  readonly paths?: readonly string[];
  readonly candidates?: readonly string[];
  readonly title?: string;
  readonly category?: string;
  readonly [key: string]: any;
}

export interface Rop2PatchCatalogEntry {
  readonly id?: string;
  readonly approvedId?: string;
  readonly candidates?: readonly string[];
  readonly title?: string;
  readonly category?: string;
  readonly site?: string;
  readonly detail?: unknown;
  readonly channels?: readonly string[];
  readonly paths?: readonly string[];
  readonly [key: string]: any;
}

export interface Rop2PatchAdapter {
  readonly id?: string;
  readonly domain?: Rop2PatchDomain | string;
  readonly catalog?: Readonly<Record<string, Rop2PatchCatalogEntry>>;
  readonly policy?: PatchPolicyPort | null;
  isEnabled?(id: string): boolean;
  patchFired?(event: PatchFiredInput): void;
  lookup?(...args: any[]): any;
  apply?(context: any): unknown;
  [key: string]: any;
}

/* -------------------------------------------------------------- Pack 2 hosts */

export interface Rop2HostContext {
  state: Record<string, any>;
  runtime: Record<string, any>;
  api: Record<string, any>;
  ports?: RuntimePorts | Record<string, any>;
  dom?: Record<string, any>;
  renderer?: ClassicSurfaceRendererLike | any;
  gate?: any;
  storage?: any;
  canvas?: any;
  ctx?: any;
  patchPolicy?: PatchPolicyPort | null;
  policy?: PatchPolicyPort | null;
  session?: any;
  cleanups?: Array<() => void>;
  addCleanup?: (fn: () => void) => (() => void) | null;
  disposed?: boolean;
  booted?: boolean;
  [key: string]: any;
}
