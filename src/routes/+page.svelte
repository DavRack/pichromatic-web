<script>
  import { onMount } from "svelte";
  // import LibRaw from "libraw-wasm";
  import init, { run_wasm_pixel_pipeline } from "../pichromatic-pipeline/pichromatic_pipeline.js";

  let raw_image = null;
  let libraw_module = null;
  let isReady = false;
  let isProcessing = false;
  let status = "Initializing LibRaw...";

  let pipeline = `
[[pipeline_modules]]
name = "Demosaic"
algorithm = "superfast"

[[pipeline_modules]]
name = "CFACoeffs"

[[pipeline_modules]]
name = "HighlightReconstruction"


[[pipeline_modules]]
name = "Exp"
ev = 3

[[pipeline_modules]]
name = "Contrast"
c = 1.7

[[pipeline_modules]]
name = "CST"
target_color_space = "XyzD65"

[[pipeline_modules]]
name = "LCH"
lc = 1
cc = 1.2
hc = 1

[[pipeline_modules]]
name = "ToneMap"

[[pipeline_modules]]
name = "CST"
target_color_space = "Srgb"
`;

  // Initialize the WASM module when the component loads
  onMount(async () => {
    try {
      // LibRaw() returns a Promise that resolves when the WASM is compiled and ready
      await init();
      isReady = true;
      status = "Ready to process";
    } catch (e) {
      console.error(e);
      status = "Failed to load LibRaw WASM";
    }
  });

  async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file || !isReady) return;

    isProcessing = true;
    status = "Reading file...";
    raw_image = null;

    try {
      const buffer = await file.arrayBuffer();
      const fileBytes = new Uint8Array(buffer);
      let r = run_wasm_pixel_pipeline(fileBytes, pipeline)
      console.log(r)
    } catch (err) {
      console.error("pichromatic processing error:", err);
      status = "Error processing RAW file";
      isProcessing = false;
    } finally {
      // isProcessing = false; // Keep it 'processing' visually if you move to next step immediately
      isProcessing = false;
    }
  }
</script>

<div class="min-h-screen bg-neutral-950 text-neutral-200 flex flex-col items-center justify-center p-6 font-sans">
  
  <div class="w-full max-w-2xl bg-neutral-900 rounded-xl border border-neutral-800 shadow-2xl overflow-hidden">
    
    <div class="p-8 border-b border-neutral-800 bg-neutral-900/50">
      <h1 class="text-2xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
        Pichromatic <span class="text-neutral-600 font-light">| LibRaw</span>
      </h1>
    </div>

    <div class="p-8 space-y-6">
      
      <div class="relative">
        <label 
          class="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed 
                 rounded-xl cursor-pointer transition-all duration-200
                 {isReady ? 'border-neutral-700 hover:border-orange-500 hover:bg-neutral-800' : 'border-neutral-800 opacity-50 cursor-not-allowed'}">
          
          <div class="flex flex-col items-center justify-center pt-5 pb-6">
            {#if isProcessing}
              <svg class="w-8 h-8 text-orange-500 animate-spin mb-2" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <p class="text-sm text-neutral-400">{status}</p>
            {:else}
              <svg class="w-10 h-10 text-neutral-500 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
              <p class="text-sm text-neutral-400"><span class="font-bold text-neutral-300">Upload RAW</span></p>
              <p class="text-xs text-neutral-600 mt-1 uppercase tracking-wide">{isReady ? 'System Ready' : 'Initializing...'}</p>
            {/if}
          </div>

          <input 
            type="file" 
            accept=".dng,.cr2,.nef,.arw,.orf,.rw2,.RAF"
            class="hidden" 
            on:change={handleFileUpload}
            disabled={!isReady || isProcessing}
          />
        </label>
      </div>

      {#if raw_image}
        <div class="grid grid-cols-2 gap-4 mt-6">
          <div class="bg-neutral-950 p-4 rounded border border-neutral-800">
            <div class="text-xs text-neutral-500 uppercase">Camera Model</div>
            <div class="text-lg font-mono text-orange-400">{raw_image.meta.camera_make} - {raw_image.meta.camera_model}</div>
          </div>
          <div class="bg-neutral-950 p-4 rounded border border-neutral-800">
            <div class="text-xs text-neutral-500 uppercase">Dimensions</div>
            <div class="text-lg font-mono text-blue-400">{raw_image.meta.width} x {raw_image.meta.height}</div>
          </div>
          <div class="col-span-2 bg-neutral-950 p-4 rounded border border-neutral-800">
             <div class="text-xs text-neutral-500 uppercase mb-2">Internal Object</div>
             <code class="text-xs text-green-600 break-all font-mono">
               {JSON.stringify({ ...raw_image.meta }, null, 2)}
             </code>
          </div>
        </div>
      {/if}

    </div>
  </div>
</div>
