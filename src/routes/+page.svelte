<script>
  import { onMount, tick } from "svelte";
  import init, { run_wasm_pixel_pipeline } from "../pichromatic-pipeline/pichromatic_pipeline.js";

  let raw_image = null;
  let isReady = false;
  let isProcessing = false;
  let status = "Initializing LibRaw...";
  
  // Timer variables
  let processingTime = 0;
  let startTime = 0;

  let canvasRef;

  let pipeline = `
[[pipeline_modules]]
name = "Demosaic"
algorithm = "fast"

[[pipeline_modules]]
name = "CFACoeffs"

[[pipeline_modules]]
name = "HighlightReconstruction"

[[pipeline_modules]]
name = "Exp"
ev = 3.5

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

  onMount(async () => {
    try {
      await init();
      isReady = true;
      status = "Ready to process";
    } catch (e) {
      console.error(e);
      status = "Failed to load WASM";
    }
  });

  async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file || !isReady) return;

    // --- START TIMER ---
    startTime = performance.now();
    processingTime = 0; // Reset previous time
    
    isProcessing = true;
    status = "Reading file...";
    raw_image = null;

    try {
      const buffer = await file.arrayBuffer();
      const fileBytes = new Uint8Array(buffer);
      
      status = "Running Pixel Pipeline...";
      
      const result = run_wasm_pixel_pipeline(fileBytes, pipeline);
      console.log("Rust Result:", result);

      raw_image = {
        meta: {
            width: result.width,
            height: result.height,
            camera_make: "Processed", 
            camera_model: "Raw Image" 
        }
      };

      await tick();
      drawToCanvas(result);
      
      // --- STOP TIMER ---
      const endTime = performance.now();
      processingTime = (endTime - startTime).toFixed(2); // Calculate diff in ms

      status = "Done";

    } catch (err) {
      console.error("pichromatic processing error:", err);
      status = "Error processing RAW file";
    } finally {
      isProcessing = false;
    }
  }

  function drawToCanvas(image) {
    if (!canvasRef) return;

    canvasRef.width = image.width;
    canvasRef.height = image.height;

    const ctx = canvasRef.getContext('2d');
    
    const src = image.data; 
    const totalPixels = image.width * image.height;
    const dst = new Uint8ClampedArray(totalPixels * 4);

    for (let i = 0; i < totalPixels; i++) {
        const srcIdx = i * 3;
        const dstIdx = i * 4;
        
        dst[dstIdx]     = src[srcIdx];     // R
        dst[dstIdx + 1] = src[srcIdx + 1]; // G
        dst[dstIdx + 2] = src[srcIdx + 2]; // B
        dst[dstIdx + 3] = 255;             // Alpha
    }

    const imgData = new ImageData(dst, image.width, image.height);
    ctx.putImageData(imgData, 0, 0);
  }
</script>

<div class="min-h-screen bg-neutral-950 text-neutral-200 flex flex-col items-center justify-start p-6 font-sans">
  
  <div class="w-full max-w-6xl bg-neutral-900 rounded-xl border border-neutral-800 shadow-2xl overflow-hidden">
    
    <div class="p-8 border-b border-neutral-800 bg-neutral-900/50 flex justify-between items-center">
      <h1 class="text-2xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
        Pichromatic <span class="text-neutral-600 font-light">| Native</span>
      </h1>
      
      {#if processingTime > 0}
        <div class="bg-neutral-800 px-4 py-2 rounded-full border border-neutral-700 flex items-center space-x-2">
            <svg class="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            <span class="font-mono text-orange-400 font-bold">{processingTime} ms</span>
        </div>
      {/if}
    </div>

    <div class="p-8 space-y-6">
      
      <div class="relative">
        <label class="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-200 {isReady ? 'border-neutral-700 hover:border-orange-500 hover:bg-neutral-800' : 'border-neutral-800 opacity-50 cursor-not-allowed'}">
          <div class="flex flex-col items-center justify-center pt-5 pb-6">
            {#if isProcessing}
              <svg class="w-8 h-8 text-orange-500 animate-spin mb-2" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <p class="text-sm text-neutral-400">{status}</p>
            {:else}
              <svg class="w-8 h-8 text-neutral-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>
              <p class="text-sm text-neutral-400"><span class="font-bold text-neutral-300">Upload RAW</span></p>
            {/if}
          </div>
          <input type="file" accept=".dng,.cr2,.nef,.arw,.orf,.rw2,.RAF" class="hidden" on:change={handleFileUpload} disabled={!isReady || isProcessing} />
        </label>
      </div>

      {#if raw_image}
        <div class="space-y-4 animate-in fade-in duration-500">
            <div class="flex justify-between items-end pb-2 border-b border-neutral-800">
                <div class="text-sm text-neutral-500">
                    {raw_image.meta.camera_make} {raw_image.meta.camera_model}
                </div>
                <div class="text-sm font-mono text-blue-400">
                    {raw_image.meta.width} × {raw_image.meta.height} px
                </div>
            </div>

            <div class="w-full bg-black rounded shadow-2xl border border-neutral-800 overflow-hidden relative min-h-[400px]">
                <canvas 
                    bind:this={canvasRef}
                    class="w-full h-auto block object-contain"
                ></canvas>
            </div>
        </div>
      {/if}

    </div>
  </div>
</div>
