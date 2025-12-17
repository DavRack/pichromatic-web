/* tslint:disable */
/* eslint-disable */

export class RGBImage {
  private constructor();
  free(): void;
  [Symbol.dispose](): void;
  data: Uint8Array;
  width: number;
  height: number;
}

export class WebRawImage {
  private constructor();
  free(): void;
  [Symbol.dispose](): void;
  data: Float32Array;
  metadata: string;
}

export function crop_bayer_center(image: WebRawImage, crop_factor: number): WebRawImage;

export function get_raw_img(file_bytes: Uint8Array): WebRawImage;

export function run_wasm_pixel_pipeline(web_raw_image: WebRawImage, pixel_pipeline: string): RGBImage;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly __wbg_get_rgbimage_data: (a: number) => [number, number];
  readonly __wbg_get_rgbimage_height: (a: number) => number;
  readonly __wbg_get_rgbimage_width: (a: number) => number;
  readonly __wbg_get_webrawimage_data: (a: number) => [number, number];
  readonly __wbg_get_webrawimage_metadata: (a: number) => [number, number];
  readonly __wbg_rgbimage_free: (a: number, b: number) => void;
  readonly __wbg_set_rgbimage_data: (a: number, b: number, c: number) => void;
  readonly __wbg_set_rgbimage_height: (a: number, b: number) => void;
  readonly __wbg_set_rgbimage_width: (a: number, b: number) => void;
  readonly __wbg_set_webrawimage_data: (a: number, b: number, c: number) => void;
  readonly __wbg_set_webrawimage_metadata: (a: number, b: number, c: number) => void;
  readonly __wbg_webrawimage_free: (a: number, b: number) => void;
  readonly crop_bayer_center: (a: number, b: number) => number;
  readonly get_raw_img: (a: number, b: number) => number;
  readonly run_wasm_pixel_pipeline: (a: number, b: number, c: number) => number;
  readonly __wbindgen_externrefs: WebAssembly.Table;
  readonly __wbindgen_malloc: (a: number, b: number) => number;
  readonly __wbindgen_free: (a: number, b: number, c: number) => void;
  readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
  readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
* Instantiates the given `module`, which can either be bytes or
* a precompiled `WebAssembly.Module`.
*
* @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
*
* @returns {InitOutput}
*/
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
* If `module_or_path` is {RequestInfo} or {URL}, makes a request and
* for everything else, calls `WebAssembly.instantiate` directly.
*
* @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
*
* @returns {Promise<InitOutput>}
*/
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
