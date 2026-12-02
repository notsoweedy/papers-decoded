"use strict";

const lessons = [
  { id: "parallel", nav: "Model parallelism", title: "One model. Multiple GPUs.", intro: "Too big for one GPU? Share the work. How you divide the model changes how the entire computation runs.", tabs: ["Pipeline", "Tensor", "Sequence"] },
  { id: "heads", nav: "Attention heads", title: "Different questions. Shared notes.", intro: "Does every attention head need its own keys and values? Explore how sharing reduces the KV cache.", tabs: ["MHA", "GQA", "MQA"] },
  { id: "flash", nav: "FlashAttention", title: "Move less. Compute smarter.", intro: "GPUs compute quickly. Moving intermediate data back and forth can be expensive. Process attention in tiles to reduce those trips.", tabs: [] },
  { id: "paging", nav: "Paged KV cache", title: "Allocate pages, not empty promises.", intro: "Do not reserve the maximum space for every request. Allocate fixed-size blocks as the token sequence grows.", tabs: [] },
  { id: "compression", nav: "A lighter model", title: "Less space. Different trade-offs.", intro: "Use fewer bits, zero selected weights, or teach a smaller model. Three approaches with different benefits and costs.", tabs: ["Quantization", "Sparsity", "Distillation"] },
  { id: "batching", nav: "Continuous batching", title: "Empty seat? Next request.", intro: "Some answers are short. Others are long. When one request finishes, why wait for the rest of the batch?", tabs: ["Static", "Continuous"] },
  { id: "speculation", nav: "Speculative decoding", title: "Draft first. Verify together.", intro: "A small model proposes several tokens. A larger model checks them in one verification pass. Experiment with the accepted prefix.", tabs: [] }
];
const $ = (id) => document.getElementById(id);
let current = 0;
let variant = 0;
let step = 0;
let timer = null;
let microbatches = 4;
let tokenCount = 5;
let precision = 8;
let sparse = false;
let distilled = false;
let flash = false;
let verified = false;
let draftMatch = 3;
const gpuColors = ["#275fe8", "#087f75", "#7952bb", "#a75a0a"];
const gpuStyle = (i) => `style="--gpu:${gpuColors[i % 4]}"`;
const letters = ["A", "B", "C", "D", "E", "F"];
const captions = {
  pipeline: {
    explain: "Split the layers into groups: L1–L2 on GPU 1, L3–L4 on GPU 2, and so on. Each stage needs the previous stage's activations. Multiple independent microbatches keep this assembly line busy.",
    catch: "Each microbatch still passes through every stage. Memory is distributed; one request is not automatically 4× faster. Fill/drain bubbles and communication remain. Equal stage times here are a teaching assumption."
  },
  tensor: {
    explain: "Split one layer's weight matrix W into column shards W1 and W2. Both GPUs multiply the same input X simultaneously. This example concatenates the outputs: Y = [XW1 | XW2].",
    catch: "Not every partition uses concatenation: a row-wise partition can require reducing/adding partial results. GPU-to-GPU communication has a cost. A fast interconnect matters."
  },
  sequence: {
    explain: "Operations such as LayerNorm apply independently at each token position. GPU 1 holds the first four positions; GPU 2 holds the next four. This reduces redundant activation storage for those operations.",
    catch: "This does not split all attention into isolated halves. Cross-token dependencies still need to be handled. The article's sequence parallelism is used with tensor parallelism; it is not the same as context parallelism."
  }
};

function stop() {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

function explanation(explain, tradeoff) {
  $("explain").textContent = explain;
  $("catch").textContent = tradeoff;
}

function quiz(question, options, correct, reason) {
  $("question").textContent = question;
  $("answers").replaceChildren();
  $("feedback").textContent = "";
  options.forEach((text, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      for (const answer of $("answers").children) answer.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      $("feedback").textContent = `${index === correct ? "Exactly right!" : "Not quite."} ${reason}`;
    });
    $("answers").append(button);
  });
}

function resetExperiment() {
  stop();
  step = 0;
  verified = false;
}

function navigate() {
  const found = lessons.findIndex((lesson) => `#${lesson.id}` === location.hash);
  current = found < 0 ? 0 : found;
  variant = 0;
  resetExperiment();
  renderLesson();
}

function renderLesson() {
  const lesson = lessons[current];
  $("chapters").innerHTML = lessons.map((item, index) => `<a class="nav-link" href="#${item.id}" ${index === current ? 'aria-current="page"' : ""}><span class="number">${String(index + 1).padStart(2, "0")}</span>${item.nav}</a>`).join("");
  $("chapter-count").textContent = `${current + 1} / ${lessons.length} chapters`;
  $("chapter-label").textContent = `Chapter ${current + 1} / ${lesson.nav}`;
  $("title").textContent = lesson.title;
  $("intro").textContent = lesson.intro;
  $("tabs").innerHTML = lesson.tabs.map((name, index) => `<button type="button" aria-pressed="${index === variant}" data-variant="${index}">${name}</button>`).join("");
  $("tabs").hidden = lesson.tabs.length === 0;
  for (const button of $("tabs").children) button.addEventListener("click", () => {
    variant = Number(button.dataset.variant);
    resetExperiment();
    renderLesson();
  });
  $("next").textContent = current === lessons.length - 1 ? "Back to model parallelism" : `Next: ${lessons[current + 1].nav}`;
  renderExperiment();
  setQuiz();
}

function playback(max) {
  $("controls").insertAdjacentHTML("beforeend", `<button type="button" id="play">${timer === null ? "Play" : "Pause"}</button><button type="button" id="step" ${step === max ? "disabled" : ""}>Step forward</button><button type="button" id="reset">Reset</button><span class="control-note">Step ${step} / ${max}</span>`);
  $("play").addEventListener("click", () => {
    if (timer !== null) {
      stop();
      renderExperiment();
      return;
    }
    if (step === max) step = 0;
    timer = setInterval(() => {
      step++;
      if (step >= max) stop();
      renderExperiment();
    }, 850);
    renderExperiment();
  });
  $("step").addEventListener("click", () => { stop(); step = Math.min(step + 1, max); renderExperiment(); });
  $("reset").addEventListener("click", () => { resetExperiment(); renderExperiment(); });
}

function pipeline() {
  $("experiment-title").textContent = "The GPU assembly line";
  $("controls").innerHTML = `<label>Microbatches <select id="microbatches"><option value="1" ${microbatches === 1 ? "selected" : ""}>1 — see the bubbles</option><option value="4" ${microbatches === 4 ? "selected" : ""}>4 — fill the pipeline</option></select></label>`;
  const max = microbatches + 3;
  playback(max);
  $("microbatches").addEventListener("change", (event) => {
    microbatches = Number(event.target.value);
    resetExperiment();
    renderExperiment();
  });
  const stages = [0, 1, 2, 3].map((gpu) => `<div class="gpu" ${gpuStyle(gpu)}><strong>GPU ${gpu + 1}</strong><div class="layers"><span class="layer">L${gpu * 2 + 1}</span><span class="layer">L${gpu * 2 + 2}</span></div><small>${step > gpu && step <= gpu + microbatches ? `Working on ${letters[step - gpu - 1]}` : "Idle / waiting"}</small></div>`).join('<span class="arrow" aria-hidden="true">→</span>');
  let timeline = `<div class="timeline-row timeline-head"><span>Time slot</span>${Array.from({ length: 7 }, (_, i) => `<span>${i + 1}</span>`).join("")}</div>`;
  for (let gpu = 0; gpu < 4; gpu++) {
    timeline += `<div class="timeline-row" ${gpuStyle(gpu)}><span>GPU ${gpu + 1}</span>`;
    for (let time = 1; time <= 7; time++) {
      const batch = time - gpu - 1;
      const occupied = batch >= 0 && batch < microbatches;
      timeline += `<span class="tick ${time === step ? "now" : ""} ${occupied && time <= step ? (time === step ? "active" : "past") : ""}">${occupied && time <= step ? letters[batch] : "·"}</span>`;
    }
    timeline += "</div>";
  }
  $("diagram").innerHTML = `<div class="gpu-row">${stages}</div><div class="timeline" role="img" aria-label="GPU timeline; letters are microbatches, dots are idle or future slots">${timeline}</div><p class="caption">One letter = one independent microbatch. Dark cells = current work; outlined column = current time.</p>`;
  const busy = [0, 1, 2, 3].filter((gpu) => step > gpu && step <= gpu + microbatches).length;
  $("readout").textContent = step === 0 ? "Start with Step forward. Watch A move through the GPUs, then try four microbatches." : `Time slot ${step}: ${busy}/4 GPUs busy. ${microbatches === 1 ? "With only one microbatch, the other GPUs wait." : step === 4 ? "Pipeline full! Four different microbatches, four busy GPUs." : "Bubbles remain while filling and draining the pipeline."}`;
  explanation(captions.pipeline.explain, captions.pipeline.catch);
}

function matrix() {
  return `<div class="matrix" aria-hidden="true">${Array.from({ length: 32 }, (_, i) => `<i style="--gpu:${gpuColors[i % 8 < 4 ? 0 : 1]}"></i>`).join("")}</div>`;
}

function tensor() {
  $("experiment-title").textContent = "Split one matrix, not the layer stack";
  $("controls").innerHTML = `<button type="button" id="compute" class="primary">${step ? "Reset multiplication" : "Compute on both GPUs"}</button>`;
  $("compute").addEventListener("click", () => { step = step ? 0 : 1; renderExperiment(); });
  $("diagram").innerHTML = `<div class="matrix-layout"><div><div class="token">Same input X</div></div><span class="arrow">×</span><div>${matrix()}<p class="matrix-label">W = [ W1 | W2 ]</p></div></div><div class="tensor-chunks">${[0, 1].map((gpu) => `<div class="gpu" ${gpuStyle(gpu)}><strong>GPU ${gpu + 1}</strong><div class="token">${step ? `Y${gpu + 1} = X × W${gpu + 1}` : `Ready: X and W${gpu + 1}`}</div></div>`).join("")}</div><p class="caption">${step ? "Place Y1 and Y2 side by side → concatenate → Y = [Y1 | Y2]" : "Both weight shards operate on the same input."}</p>`;
  $("readout").textContent = step ? "Both GPUs computed a different output slice of the same layer. This column split combines by concatenation, not addition." : "Pipeline: different layers. Tensor: different pieces of the same layer.";
  explanation(captions.tensor.explain, captions.tensor.catch);
}

function sequence() {
  $("experiment-title").textContent = "Shard token-wise activations";
  $("controls").innerHTML = `<button type="button" id="partition" class="primary">${step ? "Show replicated activations" : "Partition the sequence"}</button>`;
  $("partition").addEventListener("click", () => { step = step ? 0 : 1; renderExperiment(); });
  $("diagram").innerHTML = `<p class="flow-label">An operation independent across tokens, such as LayerNorm</p><div class="gpu-row">${[0, 1].map((gpu) => `<div class="gpu" ${gpuStyle(gpu)}><strong>GPU ${gpu + 1}</strong><div class="token-row">${Array.from({ length: step ? 4 : 8 }, (_, i) => `<span class="layer">t${i + 1 + (step ? gpu * 4 : 0)}</span>`).join("")}</div><p class="memory-label">${step ? "Own token slice" : "Full replicated sequence"}</p></div>`).join("")}</div>`;
  $("readout").textContent = step ? "8 token-position activation slices stored across the two GPUs instead of 16 duplicated slices. Not a claim that total model memory halves." : "Both GPUs store the same token-wise activations. Partition the sequence to remove duplication.";
  explanation(captions.sequence.explain, captions.sequence.catch);
}

function heads() {
  const count = [4, 2, 1][variant];
  $("experiment-title").textContent = `${["Multi-head", "Grouped-query", "Multi-query"][variant]} attention`;
  $("controls").innerHTML = '<span class="control-note">Four query heads stay fixed. Change the tabs to share their K/V heads.</span>';
  $("diagram").innerHTML = `<div class="heads">${Array.from({ length: count }, (_, group) => `<div class="head-group"><div class="queries">${Array.from({ length: 4 / count }, (_, q) => `<span class="query">Q${group * (4 / count) + q + 1}</span>`).join("")}</div><div class="connector"></div><div class="kv">K${group + 1} + V${group + 1}</div></div>`).join("")}</div><p class="caption">Queries remain separate; keys and values are shared within each group.</p>`;
  $("readout").textContent = `${count} KV head pair${count > 1 ? "s" : ""} instead of 4 → ${count / 4 * 100}% of this MHA example's KV cache. Same layers, tokens, head size and cache precision assumed.`;
  explanation("MHA gives each query head its own K/V pair. GQA shares pairs within groups. MQA shares one pair across all query heads. Fewer KV heads mean less cache storage and less KV data movement.", "This is an architecture choice. You cannot simply switch an MHA model at inference and expect the same quality; suitable training/uptraining is needed. Total model memory does not shrink by the same ratio as the KV cache.");
}

function flashAttention() {
  $("experiment-title").textContent = "Follow the intermediate data";
  $("controls").innerHTML = `<button type="button" id="flash-toggle" class="primary">${flash ? "Show standard attention" : "Use tiled attention"}</button>`;
  $("flash-toggle").addEventListener("click", () => { flash = !flash; renderExperiment(); });
  $("diagram").innerHTML = `<div class="compare"><div class="diagram-panel"><h3>GPU high-bandwidth memory</h3><div class="memory-box">Q, K, V inputs</div><div class="transfer">${flash ? "↓ Load input tiles as needed" : "↕ Write / read intermediate scores and probabilities"}</div><div class="memory-box">${flash ? "Final output stored here" : "Large N × N attention intermediates"}</div></div><div class="diagram-panel"><h3>Fast on-chip memory</h3><div class="memory-box fast">${flash ? "Small Q / K / V tiles" : "Individual operations"}</div><div class="transfer">${flash ? "↓ Fused computation + running softmax statistics" : "↓ Intermediate results go back to memory"}</div><div class="memory-box fast">${flash ? "Accumulate output tile" : "Next operation reads data again"}</div></div></div>`;
  $("readout").textContent = flash ? "No full N × N attention matrix materialized in GPU memory. Tiling and online softmax avoid unnecessary intermediate traffic." : "Standard unfused attention may materialize large intermediate matrices. N = number of tokens.";
  explanation("FlashAttention fuses and tiles attention operations. Small chunks are processed in fast on-chip storage with online softmax, rather than storing the full attention matrix between operations.", "This is not approximate attention: it computes the same mathematical attention, apart from floating-point rounding differences. Inputs still load and tiles may reload; this does not mean all data is read only once. Benefits depend on shape, hardware and kernel.");
}

function paging() {
  $("experiment-title").textContent = "Reserve 16 tokens, or grow in pages?";
  $("controls").innerHTML = `<label>Cached tokens <input id="tokens" type="range" min="1" max="16" value="${tokenCount}"><output for="tokens">${tokenCount}</output></label><span class="control-note">One page holds 4 tokens.</span>`;
  $("tokens").addEventListener("input", (event) => {
    tokenCount = Number(event.target.value);
    $("controls").querySelector("output").textContent = tokenCount;
    renderPages();
  });
  renderPages();
  explanation("Give each request fixed-size pages rather than one huge contiguous allocation. Allocate new pages as the token count grows. A block table maps logical token blocks to physical memory.", "Paging does not compress real token data. The last page can still have unused space; block tables and kernel support are required. The diagram shows one logical request, not physical contiguity.");
}

function renderPages() {
  const allocated = Math.ceil(tokenCount / 4) * 4;
  function blocks(paged) {
    return Array.from({ length: 16 }, (_, i) => `<span class="block ${i < tokenCount ? "used" : !paged || i < allocated ? "reserved" : ""}">${i < tokenCount ? `t${i + 1}` : !paged || i < allocated ? "held" : "free"}</span>`).join("");
  }
  $("diagram").innerHTML = `<div class="compare"><div class="diagram-panel"><h3>Maximum-size reservation</h3><div class="block-grid">${blocks(false)}</div><p class="memory-label">${16 - tokenCount} unused token slots reserved</p></div><div class="diagram-panel"><h3>Paged allocation</h3><div class="block-grid">${blocks(true)}</div><p class="memory-label">${allocated / 4} pages allocated · ${allocated - tokenCount} unused slots in last page</p></div></div><div class="legend"><span style="--swatch:#dfe9ff">Used tokens</span><span style="--swatch:#e8d1a9">Reserved but unused</span><span style="--swatch:#e5e9ef">Available to other requests</span></div><p class="caption">Logical view. Physical pages can live anywhere; a block table maps their locations.</p>`;
  $("readout").textContent = `${16 - allocated} of 16 token slots remain available to other requests with paging. ${allocated - tokenCount} slots are still unused inside the last allocated page.`;
}

function compression() {
  if (variant === 0) {
    $("experiment-title").textContent = "Weight storage: a 7B parameter model";
    $("controls").innerHTML = `<label>Weight precision <select id="precision">${[16, 8, 4].map((bits) => `<option value="${bits}" ${precision === bits ? "selected" : ""}>${bits} bits</option>`).join("")}</select></label>`;
    $("precision").addEventListener("change", (event) => { precision = Number(event.target.value); renderExperiment(); });
    const gb = 7 * precision / 8;
    $("diagram").innerHTML = `<div class="weight-bars"><div class="weight-line"><span>16 bits</span><div class="bar-track"><div class="bar-fill reference" style="width:100%"></div></div><strong>14 GB</strong></div><div class="weight-line"><span>${precision} bits</span><div class="bar-track"><div class="bar-fill" style="width:${precision / 16 * 100}%"></div></div><strong>${gb} GB</strong></div></div><p class="caption">7 billion × bits per weight ÷ 8. Decimal GB; ideal raw weight storage only.</p>`;
    $("readout").textContent = `${precision}-bit raw weights: ${gb} GB, ${16 / precision}× smaller than 16-bit. Scales, metadata, KV cache, activations and runtime buffers excluded.`;
    explanation("Quantization represents weights, activations, or both with fewer bits. Fewer bytes mean less storage and potentially less memory-bandwidth demand. This example compares weight storage only.", "Rounding and clipping can affect quality. Actual speedups depend on kernel and hardware support. Weight quantization does not automatically quantize the KV cache.");
  } else if (variant === 1) {
    $("experiment-title").textContent = "Structured sparsity: two of every four";
    $("controls").innerHTML = `<button type="button" id="prune" class="primary">${sparse ? "Show dense weights" : "Prune to 2:4 pattern"}</button>`;
    $("prune").addEventListener("click", () => { sparse = !sparse; renderExperiment(); });
    $("diagram").innerHTML = `<div class="sparse">${Array.from({ length: 32 }, (_, i) => `<span class="${sparse && i % 4 > 1 ? "zero" : ""}">${sparse && i % 4 > 1 ? "0" : ["0.8", "−0.5", "0.02", "−0.01"][i % 4]}</span>`).join("")}</div><p class="caption">${sparse ? "16 nonzeros + 16 zeros. A supported compressed format also stores position metadata." : "A toy dense weight matrix before pruning."}</p>`;
    $("readout").textContent = sparse ? "50% of values are zero. That does NOT guarantee 50% total memory use or 2× end-to-end speed." : "Try pruning. Notice that useful sparsity is a pattern supported by the execution hardware.";
    explanation("Zeroing selected weights can enable a sparse representation. In supported 2:4 structured sparsity, two values in each group of four are zero; suitable hardware can exploit that pattern.", "Zeroing arbitrary weights can hurt quality, so training/recovery may be needed. Dense kernels still multiply zeros. Compression metadata and non-sparse operations limit speedups.");
  } else {
    $("experiment-title").textContent = "Transfer behavior, not the full model";
    $("controls").innerHTML = `<button type="button" id="teach" class="primary">${distilled ? "Reset teaching example" : "Reveal teacher supervision"}</button>`;
    $("teach").addEventListener("click", () => { distilled = !distilled; renderExperiment(); });
    $("diagram").innerHTML = `<div class="teacher"><div class="model-box">Large teacher<small>More parameters</small></div><div class="arrow">${distilled ? "→" : "···"}</div><div class="model-box student">Small student<small>Fewer parameters</small></div></div><p class="caption">${distilled ? "Teacher targets / outputs → training loss → update student weights" : "Click to see how knowledge is transferred."}</p>`;
    $("readout").textContent = distilled ? "Student training learns from teacher behavior. This button reveals the process; it does not train a model in your browser." : "Distillation produces a separately trained smaller model, not just fewer bits in the original model.";
    explanation("Train a student using the teacher's output probabilities, intermediate representations, or generated examples. A distillation loss encourages matching the teacher's behavior; ground-truth training loss can be included too.", "The student is not guaranteed to retain every teacher capability. Training and task-specific evaluation are needed. Check the teacher model's license and output-use terms.");
  }
}

function batching() {
  $("experiment-title").textContent = `${variant ? "Continuous" : "Static"} scheduling over six time slots`;
  $("controls").innerHTML = "";
  playback(6);
  const rows = variant ? [["A", "A", "D", "D", "D", "F"], ["B", "B", "B", "B", "B", "B"], ["C", "C", "C", "E", "E", "E"]] : [["A", "A", "", "", "", ""], ["B", "B", "B", "B", "B", "B"], ["C", "C", "C", "", "", ""]];
  $("diagram").innerHTML = `<div class="timeline"><div class="slot-row">${["Slot / time", "1", "2", "3", "4", "5", "6"].map((text) => `<span>${text}</span>`).join("")}</div>${rows.map((row, i) => `<div class="slot-row" ${gpuStyle(i)}><span>Seat ${i + 1}</span>${row.map((request, time) => `<span class="${time < step && request ? "request" : ""} ${time + 1 === step ? "current" : ""}">${time < step ? request || "idle" : "·"}</span>`).join("")}</div>`).join("")}</div><p class="caption">Letters are requests. Three execution slots on the same model, not three separate GPUs.</p>`;
  const occupied = rows.reduce((sum, row) => sum + row.slice(0, step).filter(Boolean).length, 0);
  $("readout").textContent = step ? `${occupied}/${step * 3} elapsed slot-steps occupied. ${variant ? "The next request replaces a finished request at the next step." : "Short requests finish, but slots stay unused until the fixed batch ends."}` : "Step forward to see short requests finish. Compare both scheduling modes.";
  explanation("In the static batch, B runs longer while A's and C's slots become unused. Continuous batching can remove finished sequences and admit new requests at each scheduling iteration.", "This toy schedule assumes equal-cost decode steps; it omits prefill cost and admission/memory constraints. Higher throughput does not automatically mean lower latency for every user.");
}

function speculation() {
  $("experiment-title").textContent = "Draft → target verification → accepted prefix";
  $("controls").innerHTML = `<label>First rejected draft position <select id="match"><option value="1" ${draftMatch === 1 ? "selected" : ""}>2 — weak draft</option><option value="3" ${draftMatch === 3 ? "selected" : ""}>4 — better draft</option><option value="4" ${draftMatch === 4 ? "selected" : ""}>None — all accepted</option></select></label><button type="button" class="primary" id="verify">${verified ? "Reset draft" : "Verify draft"}</button>`;
  $("match").addEventListener("change", (event) => { draftMatch = Number(event.target.value); verified = false; renderExperiment(); });
  $("verify").addEventListener("click", () => { verified = !verified; renderExperiment(); });
  const tokens = ["The", "cat", "is", "blue"];
  $("diagram").innerHTML = `<p class="flow-label">Small model proposes four tokens</p><div class="draft-tokens">${tokens.map((token, i) => {
    const state = !verified ? "" : i < draftMatch ? "accepted" : i === draftMatch ? "rejected" : "discarded";
    return `<div class="draft-token ${state}">${token}<small>${!verified ? "draft" : i < draftMatch ? "accepted" : i === draftMatch ? "rejected" : "discarded"}</small></div>`;
  }).join("")}</div><p class="flow-label">${verified ? "Target validates the draft positions together using causal attention" : "The target model has not verified these candidates yet"}</p>`;
  $("readout").textContent = verified ? `${draftMatch}/4 draft tokens accepted. ${draftMatch < 4 ? "At rejection, sample a corrected token and discard later draft tokens." : "All accepted; standard speculative sampling can also sample a bonus target token."}` : "The controls pick an illustrative acceptance outcome, not a measured model accuracy.";
  explanation("A cheap draft model generates candidates sequentially. The target evaluates those known candidate positions in one parallel verification pass. Keep the accepted prefix, then repeat after a corrected or bonus token.", "Exact speculative sampling uses probability-based acceptance and correction to preserve the target distribution, not just word equality. This diagram hides the probabilities. Drafting overhead, cache handling and acceptance rate determine the actual speedup.");
}

function renderExperiment() {
  const id = lessons[current].id;
  if (id === "parallel") [pipeline, tensor, sequence][variant]();
  if (id === "heads") heads();
  if (id === "flash") flashAttention();
  if (id === "paging") paging();
  if (id === "compression") compression();
  if (id === "batching") batching();
  if (id === "speculation") speculation();
}

function setQuiz() {
  const id = lessons[current].id;
  const questions = {
    parallel: ["How does pipeline parallelism split the model?", ["Different layer groups on GPUs", "Full model copied on each GPU"], 0, "Pipeline parallelism splits layers. Full copies are data-parallel replicas."],
    heads: ["What is shared in multi-query attention?", ["All query heads become one", "Keys and values across query heads"], 1, "Queries stay separate; the K/V head pair is shared."],
    flash: ["What does FlashAttention mainly avoid?", ["Storing the full attention intermediates", "All attention calculations"], 0, "It reorganizes exact attention using tiling and online softmax."],
    paging: ["Does paging compress the token data?", ["Yes, every token uses fewer bytes", "No, it reduces allocation waste"], 1, "Pages reduce over-reservation/fragmentation, not the bytes of real token data."],
    compression: ["Do 4-bit weights automatically mean a 4-bit KV cache?", ["Automatically, yes", "No, cache precision is separate"], 1, "Weight precision and KV-cache precision are independent choices."],
    batching: ["A is finished; B is still running. With continuous batching…", ["Next request can take A's slot", "Must wait until B finishes"], 0, "Finished requests' capacity can be reused at scheduling boundaries."],
    speculation: ["Is speculative decoding always faster?", ["Yes, any draft works", "No, acceptance and overhead matter"], 1, "Poor draft acceptance or high overhead can eliminate the speedup."]
  };
  quiz(...questions[id]);
}

$("next").addEventListener("click", () => {
  location.hash = lessons[(current + 1) % lessons.length].id;
  $("lesson").scrollIntoView({ behavior: "instant" });
});
window.addEventListener("hashchange", navigate);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && timer !== null) { stop(); renderExperiment(); }
});
navigate();
