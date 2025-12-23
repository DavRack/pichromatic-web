<script lang="ts">
  import { onMount, tick } from "svelte";
  // Ensure subsample_bayer is exported in your Rust lib.rs
  import init, { get_raw_img_js, crop_bayer_center, get_image_metadata, run_pixel_pipeline_js, get_pixel_pipeline, get_image_rgb_data} from "../pichromatic-pipeline/pichromatic_pipeline.js";

  // --- App State ---
  let isReady = false;
  let isProcessing = false;
  let status = "Initializing...";
  let errorMessage = "";
    
  // Data State
  let decodedRawImage: number | null = null;    // Full Resolution
  let lowDecodedRawImage: number | null = null; // Subsampled (Fast)
  let processedResult: number | null = null;    
  let pixelPipeline = null;
    
  let canvasRef: HTMLCanvasElement | null = null;
  let processingTime: number = 0;
  let currentMode = "None"; // 'preview' or 'final'
   
  // --- Concurrency State ---
  let rafId: number;

  // --- Pipeline Configuration ---
  let pipeline = {
    pipeline_modules: [
      { name: "Demosaic", algorithm: "Markesteijn" }, 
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

  async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file || !isReady) return;

    try {
      status = "Reading file...";
      isProcessing = true;
      
      const buffer = await file.arrayBuffer();
      const fileBytes = new Uint8Array(buffer);
      
      status = "Decoding RAW data...";
      
      // 1. Decode Full Res
      decodedRawImage = get_raw_img_js(fileBytes);
      let metadata_string = get_image_metadata(decodedRawImage)
      let metadata = JSON.parse(metadata_string)
      let factor = (Math.min(metadata.width, metadata.height)/512);
      
      // 2. Create Low Res (Factor 4 = 1/16th pixels)
      lowDecodedRawImage = crop_bayer_center(decodedRawImage, Math.round(factor));
      
      // 3. Initial Run (High Res)
      await runPipeline("final");
      //await tick();
      //isProcessing = true;
      //await runPipeline("final");
      
    } catch (err) {
      console.error(err);
      status = "Error reading file";
      errorMessage = err.message;
    } finally {
      isProcessing = false;
    }
  }

  // --- CORE PIPELINE LOGIC ---
  async function runPipeline(mode = "preview") {
    if (!decodedRawImage || !lowDecodedRawImage) return;

    // Guard: If we are Previewing, but the system is busy, skip this frame.
    // However, if we are requesting "final", we generally want to force it or wait.
    if (isProcessing && mode === "preview") return;

    isProcessing = true;
    currentMode = mode;
    const start = performance.now();
    
    // Select Data Source
    const sourceImage = mode === "preview" ? lowDecodedRawImage : decodedRawImage;
    
    status = mode === "preview" ? "Previewing..." : "Rendering High Res...";
     
    // Yield to UI to let slider move visually
    await new Promise(r => setTimeout(r, 0)); 

    try {
      const jsonConfig = JSON.stringify(pipeline);

      pixelPipeline = get_pixel_pipeline(jsonConfig);
      let image_metadata = get_image_metadata(sourceImage);
      const result = run_pixel_pipeline_js(sourceImage, pixelPipeline);

      processedResult = result;
      await tick();
      drawToCanvas(processedResult);

      const end = performance.now();
      processingTime = end - start;
      status = mode === "preview" ? "Preview Active" : "Final Render Done";

    } catch (e) {
      console.error("Pipeline Error:", e);
      status = "Error";
      errorMessage = typeof e === 'string' ? e : "Check console";
    } finally {
      isProcessing = false;
    }
  }

  function drawToCanvas(imageData: number) {
    if (!canvasRef || !imageData) return;

    let metadata = JSON.parse(get_image_metadata(imageData));

    canvasRef.width = metadata.width;
    canvasRef.height = metadata.height;
    const ctx = canvasRef.getContext('2d');
    if(!ctx) {
      throw "cant fin canvas ref"
    }
    ctx.filter = "blur(100px)";

    const src = get_image_rgb_data(imageData);
    const totalPixels = metadata.width * metadata.height;
    const dst = new Uint8ClampedArray(totalPixels * 4);

    for (let i = 0; i < totalPixels; i++) {
      const srcIdx = i * 3;
      const dstIdx = i * 4;
      dst[dstIdx]     = src[srcIdx];    
      dst[dstIdx + 1] = src[srcIdx + 1]; 
      dst[dstIdx + 2] = src[srcIdx + 2]; 
      dst[dstIdx + 3] = 255;             
    }
    ctx.putImageData(new ImageData(dst, metadata.width, metadata.height), 0, 0);
  }

  // --- UPDATED: Split Event Handlers ---

  // 1. FAST: Called continuously while dragging (on:input)
  function handleInput(moduleIndex, key, value) {
    // Update Model
    pipeline.pipeline_modules[moduleIndex][key] = value;
    
    // Cancel any pending frame
    if (rafId) cancelAnimationFrame(rafId);
    
    // Schedule Fast Preview
    rafId = requestAnimationFrame(() => {
        runPipeline("preview");
    });
  }

  // 2. SLOW: Called when user releases the slider (on:change)
  function handleChange(moduleIndex, key, value) {
    // Update Model (Safety)
    pipeline.pipeline_modules[moduleIndex][key] = value;
    
    // Kill any pending preview frames so they don't overwrite our final result
    if (rafId) cancelAnimationFrame(rafId);
    
    // Run Final Immediately (Async)
    runPipeline("final");
  }
</script>

<div class="min-h-screen bg-neutral-950 text-neutral-200 font-sans flex overflow-hidden">
    
  <div class="flex-1 h-screen flex flex-col bg-neutral-950 overflow-hidden relative">
      <div class="h-14 border-b border-neutral-800 bg-neutral-900/50 flex items-center justify-between px-6 z-10 backdrop-blur-md">
          <div class="flex items-center space-x-4">
              <span class="text-xs font-mono text-neutral-500">STATUS</span>
              <span class="text-xs font-bold {currentMode === 'preview' ? 'text-blue-400' : (isProcessing ? 'text-orange-400 animate-pulse' : 'text-green-500')}">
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
                        <svg class="w-3.5 h-3.5 {currentMode === 'preview' ? 'text-blue-400' : 'text-orange-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        <span class="font-mono {currentMode === 'preview' ? 'text-blue-400' : 'text-orange-400'} font-bold text-xs">
                            {processingTime} ms / {(1000/processingTime).toFixed(2)} fps ({currentMode === 'preview' ? 'Low Res' : 'Full Res'})
                        </span>
                    </div>
                 {/if}
            </div>
          {/if}
      </div>

      <div class="flex-1 overflow-hidden flex items-center justify-center p-8 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAiIGhlaWdodD0iMjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTEwIDBoMTB2MTBIMTBWMHpNMCAxMGgxMHYxMEgwVjEweiIgZmlsbD0iIzIzMjMyMyIgZmlsbC1vcGFjaXR5PSIwLjQiLz48L3N2Zz4=')]">
          {#if processedResult}
            <canvas 
                bind:this={canvasRef}
                class="shadow-2xl border border-neutral-800 transition-opacity duration-300"
                style="width: 100%; height: 100%; object-fit: contain; filter: blur({(isProcessing || currentMode === "preview")? '0.1em' : '0em'})"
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
        {@const realIndex = pipeline.pipeline_modules.length - 1 - index} 

        <div class="bg-neutral-950 border border-neutral-800 rounded-lg p-3 hover:border-neutral-700 transition-colors group">
          <div class="flex items-center justify-between mb-2">
            <span class="text-sm font-bold text-neutral-300 group-hover:text-orange-400 transition-colors">{module.name}</span>
            <span class="text-[10px] text-neutral-600 font-mono bg-neutral-900 px-1.5 py-0.5 rounded">MOD {realIndex}</span>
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
                        on:input={(e) => handleInput(realIndex, key, parseFloat(e.target.value))}
                        on:change={(e) => handleChange(realIndex, key, parseFloat(e.target.value))}
                        class="flex-1 h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer"
                      />
                      <input 
                        type="number" 
                        step="0.1"
                        value={val} 
                        on:input={(e) => handleInput(realIndex, key, parseFloat(e.target.value))}
                        on:change={(e) => handleChange(realIndex, key, parseFloat(e.target.value))}
                        class="w-12 bg-neutral-900 border border-neutral-800 rounded px-1 py-0.5 text-xs text-right text-orange-400 focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  {:else}
                    <input 
                      type="text" 
                      value={val} 
                      on:input={(e) => handleInput(realIndex, key, e.target.value)}
                      on:change={(e) => handleChange(realIndex, key, e.target.value)}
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
