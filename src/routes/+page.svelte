<script lang="ts">
  import { onMount, tick } from "svelte";
  import init, { get_raw_img, run_wasm_pixel_pipeline, crop_bayer_center } from "../pichromatic-pipeline/pichromatic_pipeline.js";

  // --- App State ---
  let isReady = false;
  let isProcessing = false;
  let status = "Initializing...";
  let errorMessage = "";
    
  // Data State
  let decodedRawImage = null; // STAGE 1: The decoded Bayer data
  let lowdecodedRawImage = null; // STAGE 1: The decoded Bayer data
  let processedResult = null; // STAGE 2: The final RGB image
    
  let canvasRef;
  let processingTime: Number = 0;
   
  // --- Animation Frame State (Debouncing) ---
  let rafId;

  // --- Pipeline Configuration ---
  let pipeline = {
    pipeline_modules: [
      { name: "Demosaic", algorithm: "markesteijn" },
      { name: "CFACoeffs" },
      { name: "HighlightReconstruction" },
      { name: "Exp", ev: 3.0 },
      { name: "Contrast", c: 1.7 },
      { name: "CST", target_color_space: "XyzD65" },
      { name: "LCH", lc: 1.0, cc: 1.2, hc: 1.0 },
      { name: "ToneMap" },
      { name: "CST", target_color_space: "Srgb" }
    ]
  };

  onMount(async () => {
    try {
      await init();
      isReady = true;
      status = "System Ready";
    } catch (e) {
      console.error(e);
      status = "Failed to load WASM";
    }
  });

  // --- STAGE 1: Upload & Decode ---
  async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file || !isReady) return;

    try {
      status = "Reading file...";
      isProcessing = true;
        
      const buffer = await file.arrayBuffer();
      const fileBytes = new Uint8Array(buffer);
        
      status = "Decoding RAW data...";
      // 1. Decode ONLY ONCE
      decodedRawImage = get_raw_img(fileBytes);
      lowdecodedRawImage = crop_bayer_center(decodedRawImage, 4);
        
      console.log("Decoded RAW:", decodedRawImage);
        
      // 2. Run the visual pipeline immediately
      await runPipeline();
        
    } catch (err) {
      console.error(err);
      status = "Error reading file";
      errorMessage = err.message;
    } finally {
      isProcessing = false;
    }
  }

  // --- STAGE 2: Process Image ---
  async function runPipeline() {
    if (!decodedRawImage) return;

    isProcessing = true;
    const start = performance.now();
    status = "Processing...";
     
    // UI thread yield to allow slider movement to render
    await new Promise(r => setTimeout(r, 0)); 

    try {
      const jsonConfig = JSON.stringify(pipeline);
        
      // 3. Pass the DECODED object + JSON to Rust
      const result_low = run_wasm_pixel_pipeline(decodedRawImage, jsonConfig);

      processedResult = result_low;

      await tick();
      drawToCanvas(processedResult);

      const end = performance.now();
      processingTime = (end - start).toFixed(2);

      status = "Done";
    } catch (e) {
      console.error("Pipeline Error:", e);
      status = "Processing Error";
      errorMessage = typeof e === 'string' ? e : "Check console for details";
    } finally {
      isProcessing = false;
    }
  }

  function drawToCanvas(imageData) {
    if (!canvasRef || !imageData) return;
     
    canvasRef.width = imageData.width;
    canvasRef.height = imageData.height;
    const ctx = canvasRef.getContext('2d');
     
    const src = imageData.data;
    const totalPixels = imageData.width * imageData.height;
    const dst = new Uint8ClampedArray(totalPixels * 4);
     
    for (let i = 0; i < totalPixels; i++) {
        const srcIdx = i * 3;
        const dstIdx = i * 4;
        dst[dstIdx]      = src[srcIdx];      // R
        dst[dstIdx + 1] = src[srcIdx + 1]; // G
        dst[dstIdx + 2] = src[srcIdx + 2]; // B
        dst[dstIdx + 3] = 255;             // A
    }
     
    ctx.putImageData(new ImageData(dst, imageData.width, imageData.height), 0, 0);
  }

  // --- UPDATED: Debounced Update Function ---
  function updateParam(moduleIndex, key, value) {
    // 1. Update state immediately so UI slider moves visually
    pipeline.pipeline_modules[moduleIndex][key] = value;
     
    // 2. Cancel pending frame if new input comes in fast
    if (rafId) cancelAnimationFrame(rafId);

    // 3. Schedule processing on next animation frame
    rafId = requestAnimationFrame(() => {
        // Simple concurrency guard: if WASM is still churning, skip this frame
        // to prevent stacking up massive lag.
        if (isProcessing) return;
        runPipeline();
    });
  }
</script>

<div class="min-h-screen bg-neutral-950 text-neutral-200 font-sans flex overflow-hidden">
    
  <div class="flex-1 h-screen flex flex-col bg-neutral-950 overflow-hidden relative">
      <div class="h-14 border-b border-neutral-800 bg-neutral-900/50 flex items-center justify-between px-6 z-10 backdrop-blur-md">
          <div class="flex items-center space-x-4">
              <span class="text-xs font-mono text-neutral-500">STATUS</span>
              <span class="text-xs font-bold {isProcessing ? 'text-orange-400 animate-pulse' : 'text-green-500'}">
                {status}
              </span>
              {#if errorMessage}
                 <span class="text-xs text-red-400 ml-4 max-w-md truncate">{errorMessage}</span>
              {/if}
          </div>
            
          {#if processedResult}
            <div class="flex items-center space-x-6">
                 {#if processingTime > 0}
                    <div class="bg-neutral-800 px-3 py-1.5 rounded border border-neutral-700 flex items-center space-x-2">
                        <svg class="w-3.5 h-3.5 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        <span class="font-mono text-orange-400 font-bold text-xs">{processingTime} ms / {(1000/processingTime).toFixed(2)} fps</span>
                    </div>
                 {/if}
            </div>
          {/if}
      </div>

      <div class="flex-1 overflow-hidden flex items-center justify-center p-8 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTEwIDBoMTB2MTBIMTBWMHpNMCAxMGgxMHYxMEgwVjEweiIgZmlsbD0iIzIzMjMyMyIgZmlsbC1vcGFjaXR5PSIwLjQiLz48L3N2Zz4=')]">
          {#if processedResult}
            <canvas 
                bind:this={canvasRef}
                class="shadow-2xl border border-neutral-800"
                style="width: 100%; height: 100%; object-fit: contain; image-rendering: high-quality; image-rendering: -webkit-optimize-contrast;"
            ></canvas>
          {:else}
             <div class="flex flex-col items-center justify-center text-neutral-600 space-y-4">
                <div class="w-16 h-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center">
                    <svg class="w-8 h-8 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                </div>
                <div class="text-center">
                    <p class="text-sm font-medium">No Image Loaded</p>
                    <p class="text-xs opacity-50 mt-1">Upload a RAW file to start the pipeline</p>
                </div>
             </div>
          {/if}
      </div>
  </div>
  <div class="w-80 flex-shrink-0 border-r border-neutral-800 bg-neutral-900 overflow-y-auto h-screen p-4 custom-scrollbar z-20">
    <div class="mb-6 sticky top-0 bg-neutral-900 pb-4 z-10 border-b border-neutral-800">
       <h1 class="text-xl font-bold bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
        Pichromatic
       </h1>
       <p class="text-xs text-neutral-500 mt-1">FOSS raw editor</p>
    </div>

    <div class="mb-8">
        <label class="block w-full py-3 px-4 rounded border border-dashed border-neutral-700 hover:border-orange-500 hover:bg-neutral-800 cursor-pointer text-center transition-colors">
            <span class="text-sm font-semibold text-neutral-400">
                {decodedRawImage ? "Change RAW File" : "Upload RAW File"}
            </span>
            <input type="file" accept=".dng,.cr2,.nef,.arw,.orf,.rw2,.RAF" class="hidden" on:change={handleFileUpload} disabled={!isReady || isProcessing} />
        </label>
    </div>

    <div class="space-y-4 pb-10">
      {#each pipeline.pipeline_modules.toReversed() as module, index}
        <div class="bg-neutral-950 border border-neutral-800 rounded-lg p-3 hover:border-neutral-700 transition-colors group">
            <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-bold text-neutral-300 group-hover:text-orange-400 transition-colors">{module.name}</span>
                <span class="text-[10px] text-neutral-600 font-mono bg-neutral-900 px-1.5 py-0.5 rounded">MOD {(pipeline.pipeline_modules.length)-index}</span>
            </div>

            <div class="space-y-3 pl-1 border-l border-neutral-800 ml-1">
                {#each Object.entries(module) as [key, val]}
                    {#if key !== 'name'}
                        <div class="flex flex-col space-y-1">
                            <label class="text-[10px] uppercase tracking-wider text-neutral-500">{key}</label>
                            {#if typeof val === 'number'}
                                <div class="flex items-center space-x-2">
                                    <input 
                                        type="range" 
                                        min={val < 1 ? 0 : 0} 
                                        max={val > 10 ? val * 2 : 10} 
                                        step="0.1"
                                        value={val} 
                                        on:input={(e) => updateParam(index, key, parseFloat(e.target.value))}
                                        class="flex-1 h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer"
                                    />
                                    <input 
                                        type="number" 
                                        step="0.1"
                                        value={val} 
                                        on:input={(e) => updateParam(index, key, parseFloat(e.target.value))}
                                        class="w-12 bg-neutral-900 border border-neutral-800 rounded px-1 py-0.5 text-xs text-right text-orange-400 focus:border-orange-500 focus:outline-none"
                                    />
                                </div>
                            {:else}
                                <input 
                                    type="text" 
                                    value={val} 
                                    on:input={(e) => updateParam(index, key, e.target.value)}
                                    class="bg-neutral-900 border border-neutral-800 rounded px-2 py-1 text-xs text-blue-400 focus:border-blue-500 focus:outline-none w-full"
                                />
                            {/if}
                        </div>
                    {/if}
                {/each}
            </div>
        </div>
      {/each}
    </div>
  </div>
</div>

<style>
  .custom-scrollbar::-webkit-scrollbar { width: 6px; }
  .custom-scrollbar::-webkit-scrollbar-track { background: #171717; }
  .custom-scrollbar::-webkit-scrollbar-thumb { background: #333; border-radius: 3px; }
  .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #444; }
</style>
