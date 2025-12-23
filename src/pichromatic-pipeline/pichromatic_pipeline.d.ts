/* tslint:disable */
/* eslint-disable */

export function crop_bayer_center(image: number, crop_factor: number): number;

export function get_image_metadata(image: number): string;

export function get_image_rgb_data(image: number): Uint8Array;

export function get_pixel_pipeline(pixel_pipeline_config: string): number;

export function get_raw_img_js(file_bytes: Uint8Array): number;

export function run_pixel_pipeline_js(image: number, pixel_pipeline: number): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly crop_bayer_center: (a: number, b: number) => number;
  readonly get_image_metadata: (a: number) => [number, number];
  readonly get_image_rgb_data: (a: number) => [number, number];
  readonly get_pixel_pipeline: (a: number, b: number) => number;
  readonly get_raw_img: (a: number, b: number) => number;
  readonly get_raw_img_js: (a: number, b: number) => number;
  readonly run_pixel_pipeline_js: (a: number, b: number) => number;
  readonly __wbindgen_externrefs: WebAssembly.Table;
  readonly __wbindgen_free: (a: number, b: number, c: number) => void;
  readonly __wbindgen_malloc: (a: number, b: number) => number;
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
