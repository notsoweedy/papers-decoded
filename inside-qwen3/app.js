const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const SVGNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, text) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}
const COL = { q: '#0E7C66', k: '#6A45D9', v: '#D99A00', ink: '#1C2320', ink2: '#4B544F', line: '#BCC3BC', idle: '#D9DDD6', mlp: '#B9327E', norm: '#5F6B66' };
const num = x => Math.round(x).toLocaleString('en-US');
const pct = p => `${+(p * 100).toFixed(1)}%`;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const show = t => esc(t).replace(/ /g, '&nbsp;');
function setPressed(buttons, active) { buttons.forEach(b => b.setAttribute('aria-pressed', String(b === active))); }
function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function gauss(rng) { let u = 0; while (!u) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); }
// Green for positive, purple for negative, fading to white near zero.
function diverge(v) {
  const t = Math.min(1, Math.abs(v) / 2.2);
  const [r, g, b] = v >= 0 ? [14, 124, 102] : [106, 69, 217];
  const mix = c => Math.round(255 + (c - 255) * t);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

/* ---------- Real Qwen3-0.6B numbers ---------- */
const CFG = { layers: 28, hidden: 1024, heads: 16, kvHeads: 8, headDim: 128, inter: 3072, vocab: 151936, bytes: 2 };
const KV_PER_TOKEN = 2 * CFG.layers * CFG.kvHeads * CFG.headDim * CFG.bytes; // 114,688 bytes
const WEIGHT_BYTES = 1503300328;
const TOKS = [['The', 785], [' cat', 8251], [' sat', 7578], [' on', 389], [' the', 279]];
const NEXT = [' mat', 5517];
const tokChip = ([t, id], cls = '') => `<span class="tok ${cls}">${show(t)}<small>${id}</small></span>`;

/* ---------- Pipeline ---------- */
const miniVec = (seed, label) => {
  const rng = mulberry32(seed);
  const cells = Array.from({ length: 32 }, () => `<i style="background:${diverge(gauss(rng) * 1.3)}"></i>`).join('');
  return `<span class="vec-mini"><b>${show(label)}</b><span class="cells">${cells}</span><span>1,024 numbers</span></span>`;
};
const STAGES = [
  { name: 'Text',
    view: () => `<span style="font:800 2rem var(--display)">The cat sat on the …</span>`,
    text: 'We want the model to continue this sentence. A model can\'t read letters, so the first job is turning text into numbers.' },
  { name: 'Tokens',
    view: () => TOKS.map(t => tokChip(t)).join(''),
    text: 'The tokenizer chops the text into tokens and swaps each one for its number in the vocabulary. A space belongs to the word after it, so " cat" is one token. Rarer words split into pieces: "unbelievable" becomes "un" + "belie" + "vable".' },
  { name: 'Vectors',
    view: () => TOKS.map(([t, id]) => miniVec(id, t)).join(''),
    text: 'Each token number picks one row of the embedding table, which has 151,936 rows of 1,024 numbers. Now every token is a list of 1,024 numbers (only 32 are drawn here).' },
  { name: 'Layers',
    view: () => `<span class="vec-mini"><b>5 × 1,024</b><span>in</span></span><span class="layer-pile" aria-hidden="true">${Array.from({ length: 28 }, () => '<i class="lit"></i>').join('')}</span><span class="vec-mini"><b>5 × 1,024</b><span>out</span></span>`,
    text: 'The five lists go through 28 layers in order. In each one, attention lets every token gather information from earlier tokens, then the feed-forward network works on each token by itself. The shape stays 5 × 1,024 all the way through.' },
  { name: 'Scores',
    view: () => {
      const c = [[' mat', .31], [' floor', .18], [' couch', .12], [' bed', .08], [' table', .06]];
      return `<div class="cands">${c.map(([w, p], i) => `<div class="cand ${i === 0 ? 'win' : ''}"><code>${show(w)}</code><div class="track"><div class="fill" style="width:${p / .31 * 100}%"></div></div><span>${pct(p)}</span></div>`).join('')}<p class="note" style="margin:4px 0 0">Top 5 of 151,936. These probabilities are illustrative.</p></div>`;
    },
    text: 'Only the last token\'s list is used to predict what comes next. The output layer (lm_head) multiplies it by a 151,936 × 1,024 table to get one score per vocabulary token, and softmax turns the scores into probabilities.' },
  { name: 'Pick',
    view: () => TOKS.map(t => tokChip(t)).join('') + tokChip(NEXT, 'out'),
    text: 'One token is picked at random, weighted by the probabilities (temperature controls how adventurous this is). The model\'s whole output for this step is one integer: 5517, which is " mat".' },
  { name: 'Repeat',
    view: () => TOKS.map(t => tokChip(t)).join('') + tokChip(NEXT, 'out') + '<span class="tok next">?<small>next</small></span>',
    text: '" mat" joins the sentence and the loop runs again. Thanks to the KV-cache, only the new token goes through the 28 layers; the earlier tokens\' keys and values are reused. This repeats until the model writes its end token <|im_end|> (151645) or hits a length limit.' }
];
let stage = 0;
const stagesEl = $('#stages');
STAGES.forEach((s, i) => {
  const b = document.createElement('button');
  b.innerHTML = `<span>${i + 1}</span>${s.name}`;
  b.addEventListener('click', () => { stage = i; renderStage(); });
  stagesEl.append(b);
});
function renderStage() {
  $$('button', stagesEl).forEach((b, i) => {
    b.classList.toggle('done', i < stage);
    if (i === stage) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('#pipe-view').innerHTML = STAGES[stage].view();
  $('#pipe-text').textContent = STAGES[stage].text;
  $('#pipe-prev').disabled = stage === 0;
  $('#pipe-next').textContent = stage === STAGES.length - 1 ? 'Start again' : 'Next step';
}
$('#pipe-prev').addEventListener('click', () => { if (stage > 0) { stage--; renderStage(); } });
$('#pipe-next').addEventListener('click', () => { stage = (stage + 1) % STAGES.length; renderStage(); });
renderStage();

/* ---------- File sizes ---------- */
(function files() {
  const parts = [
    ['Weights (model.safetensors)', WEIGHT_BYTES, COL.v],
    ['Tokenizer files', 11422654 + 2776833 + 1671853 + 9732, COL.k],
    ['Everything else', 726 + 239 + 11343 + 13965 + 1570, COL.ink2]
  ];
  const total = parts.reduce((s, p) => s + p[1], 0);
  $('#share').innerHTML = parts.map(([, b, c]) => `<i style="width:${b / total * 100}%;background:${c}"></i>`).join('');
  $('#share-legend').innerHTML = parts.map(([n, b, c]) => {
    const p = b / total * 100;
    return `<span><i style="background:${c}"></i>${n}: ${p < 0.01 ? 'under 0.01' : p.toFixed(1)}%</span>`;
  }).join('');
})();

/* ---------- Tensor dimensions ---------- */
(function dims() {
  const cell = (x, y, s, fill, stroke = COL.ink) => svg('rect', { x, y, width: s, height: s, rx: 2, fill, stroke, 'stroke-width': 1.5 });
  const items = [
    ['0-D: one number', 'temperature = 0.6', g => { g.append(cell(65, 45, 40, '#D3EDE6')); g.append(svg('text', { x: 85, y: 71, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: COL.ink }, '0.6')); }],
    ['1-D: a vector', 'norm weight: [1024]', g => { for (let i = 0; i < 8; i++) g.append(cell(9 + i * 19, 56, 17, '#D3EDE6')); }],
    ['2-D: a matrix', 'q_proj: [2048, 1024]', g => { for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) g.append(cell(9 + c * 19, 22 + r * 19, 17, '#E6DFFA')); }],
    ['3-D and up: "tensor"', 'KV-cache: 6-D', g => { for (let d = 2; d >= 0; d--) for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) g.append(cell(14 + c * 19 + d * 14, 34 + r * 19 - d * 14, 17, d === 0 ? '#F7E9C4' : '#FBF3DE', d === 0 ? COL.ink : COL.line)); }]
  ];
  items.forEach(([t, ex, draw]) => {
    const d = document.createElement('div');
    d.className = 'dim';
    const s = svg('svg', { viewBox: '0 0 170 130', 'aria-hidden': 'true' });
    const g = svg('g');
    draw(g);
    s.append(g);
    d.append(s);
    d.insertAdjacentHTML('beforeend', `<b>${t}</b><span>${ex}</span>`);
    $('#dims').append(d);
  });
})();

const TENSORS = {
  w: [
    ['model.embed_tokens.weight', '[151936, 1024]', 2, 'The vocabulary table: one row of 1,024 numbers for every token.'],
    ['layers.0.self_attn.q_proj.weight', '[2048, 1024]', 2, 'Makes the queries: 16 heads × 128 numbers.'],
    ['layers.0.self_attn.k_proj.weight', '[1024, 1024]', 2, 'Makes the keys: 8 heads × 128 numbers.'],
    ['layers.0.mlp.down_proj.weight', '[1024, 3072]', 2, 'Feed-forward network: shrinks 3,072 numbers back to 1,024.'],
    ['layers.0.input_layernorm.weight', '[1024]', 1, 'One learned scale per slot, used by the norm.'],
    ['layers.0.self_attn.q_norm.weight', '[128]', 1, 'Scales the numbers inside each query head.'],
    ['lm_head.weight', '[151936, 1024]', 2, 'Turns a final card into a score for every vocabulary token.']
  ],
  r: [
    ['input_ids', '[6]', 1, 'The token numbers: 785, 8251, 7578, 389, 279, 5517.'],
    ['hidden states', '[6, 1024]', 2, 'Every token\'s card, flowing from layer to layer.'],
    ['queries (one layer)', '[6, 16, 128]', 3, '16 questions of 128 numbers for each token.'],
    ['keys (one layer)', '[6, 8, 128]', 3, '8 keys per token, because of grouped-query attention.'],
    ['KV-cache', '[2, 28, blocks, 256, 8, 128]', 6, 'Saved keys and values for all 28 layers, in blocks of 256 tokens (nano-vllm\'s layout).'],
    ['logits', '[151936]', 1, 'One score per vocabulary token, for the next token.'],
    ['temperature', '[ ] (no dimensions)', 0, 'A single number that sets how adventurous the sampling is.']
  ]
};
function renderTensors(kind) {
  $('#tensor-table').innerHTML = `<thead><tr><th scope="col">Name</th><th scope="col">Shape</th><th scope="col">Dims</th><th scope="col">What it is</th></tr></thead><tbody>${
    TENSORS[kind].map(([n, s, d, w]) => `<tr><td><code>${n}</code></td><td class="shape">${s}</td><td><span class="badge">${d}-D</span></td><td>${w}</td></tr>`).join('')}</tbody>`;
}
$$('[data-tk]').forEach(b => b.addEventListener('click', () => { setPressed($$('[data-tk]'), b); renderTensors(b.dataset.tk); }));
renderTensors('w');

/* ---------- Hidden size grid ---------- */
const DEPTHS = [
  ['Start (embedding)', 0],
  ['After layer 14', 0.55],
  ['After layer 28', 0.85]
];
const hs = { t: 1, d: 0 };
const hgrid = $('#hgrid');
for (let i = 0; i < 1024; i++) hgrid.append(document.createElement('i'));
TOKS.forEach(([t], i) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = t.trim();
  b.setAttribute('aria-pressed', String(i === hs.t));
  b.addEventListener('click', () => { hs.t = i; setPressed($$('.btn', $('#hs-tokens')), b); renderHS(); });
  $('#hs-tokens').append(b);
});
DEPTHS.forEach(([label], i) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = label;
  b.setAttribute('aria-pressed', String(i === hs.d));
  b.addEventListener('click', () => { hs.d = i; setPressed($$('.btn', $('#hs-depths')), b); renderHS(); });
  $('#hs-depths').append(b);
});
function renderHS() {
  const [word, id] = TOKS[hs.t];
  const mixAmt = DEPTHS[hs.d][1];
  const base = mulberry32(id), ctx = mulberry32(id * 31 + hs.t * 7 + 1);
  const cells = hgrid.children;
  for (let i = 0; i < 1024; i++) {
    const v = (1 - mixAmt) * gauss(base) + mixAmt * gauss(ctx) * 1.2;
    cells[i].style.background = diverge(v);
  }
  $('#hs-cap').textContent = `"${word.trim()}" (token ${id}): 1,024 numbers = 32 × 32 squares`;
  const w = esc(word.trim());
  const notes = [
    `<h4>Straight from the vocabulary table</h4><p>These are row ${num(id)} of <code>embed_tokens</code>. The card only knows <em>which token</em> this is. Every "${w}" in every sentence starts with exactly these numbers.</p><p>Switch tokens: each one has its own row, and they're all the same size.</p>`,
    `<h4>Halfway: context has soaked in</h4><p>After 14 layers, "${w}" has gathered information from the tokens before it: what the sentence is about and how the words relate. The same word in a different sentence would look different here.</p><p>Still exactly 1,024 numbers.</p>`,
    `<h4>The top: mostly about what comes next</h4><p>After all 28 layers, the card has turned toward predicting the next token. ${hs.t === TOKS.length - 1 ? 'This is the last token, so its card is the one sent to the output layer, which scores " mat", " floor", " couch" and the rest.' : 'Only the last token\'s final card is used to pick the next word, but every token gets one.'}</p><p>Still exactly 1,024 numbers.</p>`
  ];
  $('#hs-note').innerHTML = notes[hs.d];
}
renderHS();

(function widths() {
  const rows = [
    ['Token number', 1, COL.ink2],
    ['Card entering the layer', 1024, COL.ink2],
    ['Queries: 16 heads × 128', 2048, COL.q],
    ['Keys: 8 heads × 128', 1024, COL.k],
    ['Values: 8 heads × 128', 1024, COL.v],
    ['After merging the heads (o_proj)', 1024, COL.ink2],
    ['Feed-forward expands (gate, up)', 3072, COL.mlp],
    ['Feed-forward shrinks (down)', 1024, COL.ink2],
    ['… same in all 28 layers …', 1024, COL.ink2],
    ['Scores from lm_head', 151936, COL.q]
  ];
  $('#widths').innerHTML = rows.map(([n, w, c], i) => {
    const last = i === rows.length - 1;
    const width = last ? 100 : Math.max(0.6, w / 3072 * 100);
    const style = last ? `background:linear-gradient(90deg, ${c} 82%, transparent 82%, transparent 86%, ${c} 86%)` : `background:${c}`;
    return `<div class="wrow"><span class="name">${n}</span><div class="track"><div class="fill" style="width:${width}%;${style}"></div></div><b>${num(w)}</b></div>`;
  }).join('');
})();

/* ---------- Layers ---------- */
const BANDS = [
  [1, 3, 'Early layers: who is next to me?', 'The card mostly says "the token sat, right after cat". Early layers sort out word pieces and gather the last few tokens.'],
  [4, 10, 'Lower-middle layers: grammar', 'Now it holds structure: "sat" is a past-tense verb, and its subject is "cat".'],
  [11, 20, 'Upper-middle layers: meaning', 'Now it holds meaning and facts: a cat is sitting, and cats tend to sit on mats, laps and sofas.'],
  [21, 28, 'Late layers: what comes next?', 'Now it leans toward the next token. After "sat", likely next tokens are " on" or " down".']
];
const lstack = $('#lstack');
for (let i = 1; i <= 28; i++) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', `Layer ${i}`);
  b.addEventListener('click', () => { $('#layer-slider').value = i; renderLayer(); });
  lstack.append(b);
}
function renderLayer() {
  const L = +$('#layer-slider').value;
  $('#layer-val').textContent = `Layer ${L} of 28`;
  $$('button', lstack).forEach((b, i) => { b.classList.toggle('on', i + 1 === L); b.classList.toggle('past', i + 1 < L); });
  const [, , title, text] = BANDS.find(([a, z]) => L >= a && L <= z);
  $('#layer-note').innerHTML = `<h4>${title}</h4><p>${text}</p><p class="note" style="margin:0">Layer ${L} reads the card, adds its own edit and passes it up. In the weight file it's <code>model.layers.${L - 1}</code>.</p>`;
}
$('#layer-slider').addEventListener('input', renderLayer);
renderLayer();

const PARTS = [
  { grp: 'Attention half' },
  { cls: 'norm', name: 'input_layernorm', shape: '[1024]', n: 1024, title: 'Normalize before attention', text: 'Rescales the card so its numbers have a steady overall size (this kind is called RMSNorm), then multiplies each slot by a learned weight. It keeps 28 rounds of edits from blowing up or fading away.' },
  { cls: 'attn', name: 'q_proj', shape: '[2048, 1024]', n: 2097152, title: 'Make the queries', text: 'Turns the 1,024-number card into 16 questions of 128 numbers each, 2,048 numbers in all. Each head gets its own 128 rows of this matrix.' },
  { cls: 'attn', name: 'k_proj', shape: '[1024, 1024]', n: 1048576, title: 'Make the keys', text: '8 keys of 128 numbers: what this token offers to others. There are 8, not 16, because of grouped-query attention. Keys are saved in the KV-cache.' },
  { cls: 'attn', name: 'v_proj', shape: '[1024, 1024]', n: 1048576, title: 'Make the values', text: '8 values of 128 numbers: what this token passes on when another token pays attention to it. Also saved in the KV-cache.' },
  { cls: 'attn', name: 'q_norm, k_norm', shape: '[128] each', n: 256, title: 'Normalize queries and keys', text: 'A Qwen3 detail: each head\'s query and key get their own small norm. It stops attention scores from becoming extreme and helps training stay stable.' },
  { cls: 'math', name: 'rotary positions', shape: 'no weights', n: 0, title: 'Mark the positions (RoPE)', text: 'Rotates each query and key by an angle that depends on the token\'s position, so attention can tell word order. Pure math: no learned numbers.' },
  { cls: 'math', name: 'attention math', shape: 'no weights', n: 0, title: 'Compare, softmax, mix', text: 'Each query is compared with the keys of itself and every earlier token. Softmax turns the scores into percentages, and the values are mixed using them. FlashAttention computes this part. It\'s fixed arithmetic with no weights.' },
  { cls: 'attn', name: 'o_proj', shape: '[1024, 2048]', n: 2097152, title: 'Merge the 16 heads', text: 'Joins the 16 heads\' answers (16 × 128 = 2,048 numbers) and mixes them back into a 1,024-number edit.' },
  { cls: 'add', name: '+ add to the card', shape: 'no weights', n: 0, title: 'The residual connection', text: 'The edit is added to the card that came in. The layer adjusts the card rather than replacing it.' },
  { grp: 'Feed-forward half (MLP)' },
  { cls: 'norm', name: 'post_attention_layernorm', shape: '[1024]', n: 1024, title: 'Normalize before the MLP', text: 'The same idea as the first norm, with its own learned weights.' },
  { cls: 'mlp', name: 'gate_proj', shape: '[3072, 1024]', n: 3145728, title: 'Expand, part 1: the gate', text: 'Widens the card to 3,072 numbers and passes them through SiLU, a smooth on/off switch. It decides how much of each of the 3,072 channels gets through.' },
  { cls: 'mlp', name: 'up_proj', shape: '[3072, 1024]', n: 3145728, title: 'Expand, part 2: the content', text: 'A second widening to 3,072 numbers, multiplied slot by slot with the gate. This gated design is called SwiGLU. Each token is processed on its own here: no looking at other tokens.' },
  { cls: 'mlp', name: 'down_proj', shape: '[1024, 3072]', n: 3145728, title: 'Shrink back', text: 'Squeezes the 3,072 numbers back to 1,024, so the next layer gets a card of the usual size.' },
  { cls: 'add', name: '+ add to the card', shape: 'no weights', n: 0, title: 'The residual connection, again', text: 'The MLP\'s edit is added to the card, and the card moves up to the next layer.' }
];
const partBtns = [];
PARTS.forEach((p, i) => {
  if (p.grp) { $('#parts').insertAdjacentHTML('beforeend', `<p class="grp">${p.grp}</p>`); return; }
  const b = document.createElement('button');
  b.className = `part-btn ${p.cls}`;
  b.innerHTML = `<code>${p.name}</code><small>${p.shape}</small>`;
  b.addEventListener('click', () => { setPressed(partBtns, b); renderPart(p); });
  partBtns.push(b);
  $('#parts').append(b);
});
function renderPart(p) {
  const kind = { attn: 'Attention weights', mlp: 'Feed-forward weights', norm: 'Norm weights', math: 'No weights', add: 'No weights' }[p.cls];
  const stats = p.n ? `<div class="stats"><div class="stat"><b>${num(p.n)}</b><span>learned numbers in this part, per layer</span></div><div class="stat"><b>${num(p.n * 28)}</b><span>across all 28 layers</span></div></div>` : '';
  $('#part-info').innerHTML = `<h3>${p.title}</h3><p>${p.text}</p>${stats}<p class="note">${kind}. ${p.n ? `Shape ${p.shape}.` : 'Nothing here is learned.'}</p>`;
}
setPressed(partBtns, partBtns[1]);
renderPart(PARTS[2]);

/* ---------- Attention heads ---------- */
const HEADS = {
  prev: { label: 'Previous-token head', q: 'What came right before me?',
    w: [[1], [.88, .12], [.04, .86, .10], [.03, .05, .84, .08], [.02, .03, .04, .85, .06]],
    say: 'This head copies a little of the previous token into each card. Simple, but other heads build on it.' },
  subj: { label: 'Who-is-doing-it head', q: 'Which noun is this about?',
    w: [[1], [.35, .65], [.06, .88, .06], [.05, .62, .28, .05], [.04, .55, .22, .12, .07]],
    say: 'Later tokens keep looking back at " cat", the subject, so every card learns what the sentence is about.' },
  sink: { label: 'Resting head', q: 'Anything relevant? If not, rest on the first token.',
    w: [[1], [.9, .1], [.82, .08, .10], [.78, .07, .08, .07], [.74, .07, .07, .06, .06]],
    say: 'Softmax must hand out 100% somewhere. When a head has nothing to look for, real models often park it on the first token, called an attention sink.' }
};
const att = { h: 'prev', t: 2 };
const headBtns = Object.entries(HEADS).map(([k, h]) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = h.label;
  b.setAttribute('aria-pressed', String(k === att.h));
  b.addEventListener('click', () => { att.h = k; setPressed(headBtns, b); renderAtt(); });
  $('#att-heads').append(b);
  return b;
});
$('#askers').insertAdjacentHTML('beforeend', '<span class="label" style="color:var(--ink-2);margin-right:4px">Asking token:</span>');
const askBtns = TOKS.map(([t], i) => {
  const b = document.createElement('button');
  b.className = 'tok';
  b.innerHTML = show(t);
  b.setAttribute('aria-pressed', String(i === att.t));
  b.addEventListener('click', () => { att.t = i; setPressed(askBtns, b); renderAtt(); });
  $('#askers').append(b);
  return b;
});
function renderAtt() {
  const h = HEADS[att.h], w = h.w[att.t];
  $('#att-rows').innerHTML = TOKS.map(([t], j) => {
    const future = j > att.t;
    const p = future ? 0 : w[j];
    return `<div class="att-row ${future ? 'future' : ''}"><code>${show(t)}</code><div class="track"><div class="fill" style="width:${p * 100}%"></div></div><b>${future ? 'hidden' : pct(p)}</b></div>`;
  }).join('');
  const top = w.indexOf(Math.max(...w));
  const asker = TOKS[att.t][0].trim(), target = TOKS[top][0].trim();
  const self = top === att.t;
  $('#att-say').innerHTML = `"${esc(asker)}" asks <b>"${esc(h.q)}"</b> Most of its attention goes to ${self ? 'itself' : `"${esc(target)}"`} (${pct(w[top])}). ${att.t === 0 ? 'The first token has nobody earlier to look at, so it can only look at itself.' : h.say}`;
}
renderAtt();

/* 448 heads */
(function grid448() {
  const g = $('#g448');
  g.insertAdjacentHTML('beforeend', '<span></span>' + Array.from({ length: 16 }, (_, h) => `<span class="cl">${h + 1}</span>`).join(''));
  const btns = [];
  for (let L = 28; L >= 1; L--) {
    g.insertAdjacentHTML('beforeend', `<span class="rl">L${L}</span>`);
    for (let H = 1; H <= 16; H++) {
      const b = document.createElement('button');
      b.dataset.l = L; b.dataset.h = H;
      b.setAttribute('aria-label', `Layer ${L}, head ${H}`);
      b.tabIndex = -1;
      g.append(b);
      btns.push(b);
    }
  }
  let cur = btns.find(b => b.dataset.l === '1' && b.dataset.h === '1');
  function pick(b, focus = false) {
    cur = b;
    btns.forEach(x => { x.classList.remove('on', 'row'); x.tabIndex = -1; x.setAttribute('aria-pressed', 'false'); });
    btns.filter(x => x.dataset.l === b.dataset.l).forEach(x => x.classList.add('row'));
    b.classList.add('on'); b.tabIndex = 0; b.setAttribute('aria-pressed', 'true');
    if (focus) b.focus();
    const L = +b.dataset.l, H = +b.dataset.h;
    const kv = Math.ceil(H / 2), mate = H % 2 ? H + 1 : H - 1;
    $('#g448-info').innerHTML = `<h4>Layer ${L}, head ${H}</h4><p>Its question comes from rows ${num((H - 1) * 128)} to ${num(H * 128 - 1)} of <code>model.layers.${L - 1}.self_attn.q_proj</code>: its own 128 × 1,024 slice of weights.</p><p>It shares key/value head ${kv} with head ${mate} in the same layer.</p><p>The other 15 squares in this row run at the same moment. The rows above can only start once this layer is done.</p>`;
  }
  btns.forEach(b => {
    b.addEventListener('click', () => pick(b));
    b.addEventListener('keydown', e => {
      const L = +b.dataset.l, H = +b.dataset.h;
      const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key];
      if (!move) return;
      e.preventDefault();
      const nL = Math.min(28, Math.max(1, L + move[0])), nH = Math.min(16, Math.max(1, H + move[1]));
      pick(btns.find(x => +x.dataset.l === nL && +x.dataset.h === nH), true);
    });
  });
  pick(cur);
})();

/* GQA */
const KV_OPTS = [[16, 'Every head has its own (classic)'], [8, 'Pairs share (Qwen3)'], [4, 'Groups of 4'], [1, 'All share one (MQA)']];
let kvSel = 8;
const kvBtns = KV_OPTS.map(([n, label]) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = `${n}: ${label}`;
  b.setAttribute('aria-pressed', String(n === kvSel));
  b.addEventListener('click', () => { kvSel = n; setPressed(kvBtns, b); renderGQA(); });
  $('#gqa-btns').append(b);
  return b;
});
function renderGQA() {
  const s = $('#gqa');
  s.replaceChildren();
  const qx = i => 30 + i * 44;
  const group = 16 / kvSel;
  for (let i = 0; i < 16; i++) {
    const j = Math.floor(i / group);
    const kxPos = kvSel === 16 ? qx(i) : 30 + (j + 0.5) * (660 / kvSel);
    s.append(svg('line', { x1: qx(i), y1: 48, x2: kxPos, y2: 142, stroke: COL.line, 'stroke-width': 2 }));
  }
  for (let i = 0; i < 16; i++) {
    s.append(svg('circle', { cx: qx(i), cy: 40, r: 13, fill: COL.q }));
    s.append(svg('text', { x: qx(i), y: 45, 'text-anchor': 'middle', class: 'in', 'font-size': 12, 'font-weight': 700 }, i + 1));
  }
  for (let j = 0; j < kvSel; j++) {
    const x = kvSel === 16 ? qx(j) : 30 + (j + 0.5) * (660 / kvSel);
    s.append(svg('rect', { x: x - 15, y: 138, width: 30, height: 24, rx: 4, fill: COL.k }));
    s.append(svg('text', { x, y: 155, 'text-anchor': 'middle', class: 'in', 'font-size': 12, 'font-weight': 700 }, j + 1));
  }
  s.append(svg('text', { x: 4, y: 14 }, '16 query heads (questions)'));
  s.append(svg('text', { x: 4, y: 184 }, `${kvSel} key/value head${kvSel > 1 ? 's' : ''} (saved in the KV-cache)`));
  const per = 2 * CFG.layers * kvSel * CFG.headDim * CFG.bytes;
  $('#gqa-stats').innerHTML = `<div class="stat"><b>${num(per / 1024)} KB</b><span>KV-cache per token</span></div><div class="stat"><b>${num(1e9 / per)}</b><span>tokens that fit in 1 GB of cache</span></div><div class="stat"><b>${kvSel === 8 ? 'Qwen3' : kvSel === 16 ? '2× Qwen3' : `${8 / kvSel}× less`}</b><span>${kvSel === 8 ? 'what this model uses' : 'memory compared with Qwen3'}</span></div>`;
}
renderGQA();

/* Head-count trade-off */
const SPLITS = [
  [4, 'Few, very rich questions. Each head sees a lot, but the model can only look for 4 kinds of thing at once.'],
  [8, 'Fewer, richer questions.'],
  [16, 'Qwen3-0.6B\'s choice. 128 numbers per head is the most common size in today\'s models.'],
  [32, 'More kinds of questions, each a bit simpler.'],
  [64, 'Many tiny questions. 32 numbers per head can only capture simple patterns.']
];
let split = 16;
const splitBtns = SPLITS.map(([n]) => {
  const b = document.createElement('button');
  b.className = 'btn';
  b.textContent = `${n} heads`;
  b.setAttribute('aria-pressed', String(n === split));
  b.addEventListener('click', () => { split = n; setPressed(splitBtns, b); renderSplit(); });
  $('#split-btns').append(b);
  return b;
});
function renderSplit() {
  $('#hsplit').innerHTML = '<i></i>'.repeat(split);
  const [, text] = SPLITS.find(([n]) => n === split);
  $('#split-say').innerHTML = `<b>${split} heads × ${2048 / split} numbers = 2,048.</b> ${text} The total amount of work is the same either way.`;
}
renderSplit();

/* ---------- Causal mask ---------- */
const MASK_TOKS = ['The', 'cat', 'sat', 'on', 'the', 'mat'];
let maskMode = 'dec';
(function buildMask() {
  const m = $('#mask');
  m.insertAdjacentHTML('beforeend', '<span></span>' + MASK_TOKS.map(t => `<span class="h">${t}</span>`).join(''));
  MASK_TOKS.forEach((t, i) => {
    m.insertAdjacentHTML('beforeend', `<span class="r">${t}</span>`);
    MASK_TOKS.forEach((_, j) => { const c = document.createElement('i'); c.dataset.i = i; c.dataset.j = j; m.append(c); });
  });
})();
function renderMask() {
  $$('#mask i').forEach(c => c.classList.toggle('off', maskMode === 'dec' && +c.dataset.j > +c.dataset.i));
  $('#mask-say').innerHTML = maskMode === 'dec'
    ? '<h4>Decoder: only backwards</h4><p>"sat" can see "The", "cat" and itself, but not "on", "the" or "mat". That matches how text is written: when you\'re choosing the next word, the later words don\'t exist yet.</p><p>Because nobody looks forward, adding "mat" changes nothing for earlier tokens, so their keys and values can be cached.</p>'
    : '<h4>Encoder: everything, both ways</h4><p>Every token sees every other token. Great for understanding a finished sentence (BERT uses this to classify or search text), but useless for writing one word at a time.</p><p>Adding a new token would change every other token\'s numbers, so nothing could be cached.</p>';
}
$$('#mask-btns .btn').forEach(b => b.addEventListener('click', () => { maskMode = b.dataset.m; setPressed($$('#mask-btns .btn'), b); renderMask(); }));
renderMask();

/* ---------- Weights breakdown ---------- */
function renderWeights() {
  const tied = $('#tie').checked;
  const rows = [
    ['Feed-forward (MLP), 28 layers', 28 * 3 * CFG.inter * CFG.hidden, 'mlp'],
    ['Attention projections, 28 layers', 28 * (2048 * 1024 * 2 + 1024 * 1024 * 2), 'attn'],
    ['Input vocabulary table', CFG.vocab * CFG.hidden, 'emb'],
    [tied ? 'Output table (same numbers as input)' : 'Output vocabulary table (lm_head)', tied ? 0 : CFG.vocab * CFG.hidden, 'emb'],
    ['Norms (113 small vectors)', 28 * (1024 * 2 + 128 * 2) + 1024, 'norm']
  ];
  const max = Math.max(...rows.map(r => r[1]));
  $('#w-bars').innerHTML = rows.map(([n, v, c]) => `<div class="hbar"><span class="name">${n}</span><div class="track"><div class="fill ${c}" style="width:${v / max * 100}%"></div></div><span class="val">${v >= 1e6 ? `${(v / 1e6).toFixed(1)} M` : num(v)}</span></div>`).join('');
  const total = rows.reduce((s, r) => s + r[1], 0);
  $('#w-total').textContent = num(total);
  $('#w-total-l').textContent = tied ? 'numbers the model really has: the "0.6B" in its name' : 'numbers stored in model.safetensors (× 2 bytes = 1.5 GB)';
  $('#w-say').innerHTML = tied
    ? 'Qwen3-0.6B uses the same table to read tokens in and to score tokens out (<code>tie_word_embeddings: true</code>). Counted once, that\'s 596 million, which is where the name 0.6B comes from.'
    : 'The file stores the vocabulary table twice, and the two copies are 41% of everything. Small models are vocabulary-heavy; in a 70-billion-number model the same tables are only about 3%.';
}
$('#tie').addEventListener('change', renderWeights);
renderWeights();

/* ---------- KV-cache calculator ---------- */
const LENS = [512, 1024, 2048, 4096, 8192, 16384, 40960];
const REQS = [1, 4, 16, 64, 128, 256, 512];
const GPUS = [['Laptop GPU, 8 GB', 8e9], ['RTX 4090, 24 GB', 24e9], ['H100, 80 GB', 80e9]];
const gb = b => b >= 1e9 ? `${b >= 1e10 ? num(b / 1e9) : (b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;
function renderKV() {
  const len = LENS[+$('#kv-len').value], req = REQS[+$('#kv-req').value];
  $('#kv-len-v').textContent = num(len);
  $('#kv-req-v').textContent = num(req);
  const kv = len * req * KV_PER_TOKEN;
  $('#kv-total').textContent = gb(kv);
  $('#kv-blocks').textContent = num(req * Math.ceil(len / 256));
  $('#kv-gpus').innerHTML = GPUS.map(([name, cap]) => {
    const need = WEIGHT_BYTES + kv;
    const over = need > cap;
    const wPct = Math.min(100, WEIGHT_BYTES / cap * 100), kPct = Math.min(100 - wPct, kv / cap * 100);
    return `<div class="gpu-row ${over ? 'over' : ''}"><span class="name">${name}</span><div class="track"><i style="width:${wPct}%;background:var(--v)"></i><i style="width:${kPct}%;background:var(--k)"></i></div><b>${over ? `needs ${gb(need)}` : `${Math.round(need / cap * 100)}% full`}</b></div>`;
  }).join('');
}
$('#kv-len').addEventListener('input', renderKV);
$('#kv-req').addEventListener('input', renderKV);
renderKV();

/* ---------- Quiz ---------- */
const QUIZ = [
  { q: 'What makes up almost all of a model download?', o: ['The program that runs the model', 'The learned weights', 'Training data'], a: 1,
    why: 'model.safetensors holds the weights and is 99% of the download. The code to run them comes from an engine like vLLM or nano-vllm.' },
  { q: 'How are tensors and vectors related?', o: ['They are the same thing', 'A vector is the 1-D kind of tensor', 'A tensor is a kind of vector'], a: 1,
    why: 'Tensors can have any number of dimensions. 0-D is one number, 1-D is a vector, 2-D is a matrix.' },
  { q: 'Qwen3-0.6B\'s hidden size is 1,024. What does that mean?', o: ['It knows 1,024 words', 'Each token is described by 1,024 numbers between layers', 'It can read 1,024 tokens'], a: 1,
    why: 'Each token\'s card has 1,024 slots. The vocabulary is 151,936 tokens, and it can read up to 40,960 tokens.' },
  { q: 'Is a newly generated token\'s vector bigger or smaller than a prompt token\'s?', o: ['Bigger', 'Smaller', 'Exactly the same: 1,024 numbers'], a: 2,
    why: 'Every token is 1,024 numbers between layers. That fixed size is what lets the KV-cache be cut into equal blocks.' },
  { q: '16 attention heads means each token…', o: ['looks at only 16 other tokens', 'asks 16 different questions of earlier tokens, at the same time, in each layer', 'goes through 16 layers'], a: 1,
    why: 'Each head is one kind of question. All 16 run side by side, and every one of the 28 layers has its own 16.' },
  { q: 'Why does an induction head ("Harry … Harry → Potter") need two layers?', o: ['Heads in one layer can\'t use each other\'s answers', 'One layer only has 16 heads', 'The second Harry is too far away'], a: 0,
    why: 'Step 2 reads a note that step 1 wrote into a card. Heads in the same layer all read the same notes at once, so the second step needs a later layer.' },
  { q: 'Why does Qwen3 have 8 key/value heads but 16 query heads?', o: ['To ask fewer questions', 'To halve the KV-cache with little loss in quality', 'Because 8 is the maximum'], a: 1,
    why: 'Pairs of query heads share one set of keys and values. That halves memory per token, to 112 KB.' },
  { q: 'Why can earlier tokens\' keys and values be cached?', o: ['GPUs have a special cache for them', 'In a decoder, earlier tokens never look at later ones, so their keys and values never change', 'They are copied from the weight file'], a: 1,
    why: 'Causal attention means a new token can\'t change any earlier token\'s numbers, so they\'re computed once and reused.' },
  { q: 'Inside each layer, which half has more weights?', o: ['Attention', 'The feed-forward network (MLP)', 'The norms'], a: 1,
    why: '9.4 million numbers in the MLP versus 6.3 million in attention, per layer.' }
];
const answers = new Array(QUIZ.length).fill(null);
QUIZ.forEach((item, i) => {
  const box = document.createElement('div');
  box.className = 'qz';
  box.innerHTML = `<p class="ask" id="q${i}">${esc(item.q)}</p><div class="opts" role="group" aria-labelledby="q${i}"></div><p class="why" hidden></p>`;
  const opts = box.querySelector('.opts');
  item.o.forEach((label, k) => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = label;
    b.addEventListener('click', () => {
      answers[i] = k;
      $$('.btn', opts).forEach(x => x.classList.remove('right', 'wrong'));
      const ok = k === item.a;
      b.classList.add(ok ? 'right' : 'wrong');
      const why = box.querySelector('.why');
      why.hidden = false;
      why.innerHTML = ok ? `<b>Right.</b> ${esc(item.why)}` : '<b>Not quite.</b> Try another answer; the chapters above have the clue.';
      $('#score').textContent = `${answers.filter((x, n) => x === QUIZ[n].a).length} of ${QUIZ.length} right`;
    });
    opts.append(b);
  });
  $('#quiz').append(box);
});
$('#score').textContent = `0 of ${QUIZ.length} right`;

/* ---------- Glossary ---------- */
const GLOSSARY = [
  ['Model weights', 'The numbers a model learned in training. Qwen3-0.6B has 751,632,384 of them in its file.'],
  ['Parameter', 'Another word for one learned number. "0.6B" means about 0.6 billion parameters.'],
  ['safetensors', 'The file format the weights are stored in: a list of named tensors with their shapes, then the raw numbers.'],
  ['config.json', 'The model\'s shape: number of layers, hidden size, heads and so on.'],
  ['Tokenizer', 'Chops text into tokens and turns each one into its number in the vocabulary, and back again.'],
  ['Token', 'A piece of text the model works with: a word, part of a word or a symbol. " cat" is token 8251.'],
  ['Vocabulary', 'Every token the model knows. Qwen3\'s tables have 151,936 rows.'],
  ['Chat template', 'Special markers like <|im_start|>user that wrap a message in the format the model was trained on.'],
  ['Tensor', 'A grid of numbers with any number of dimensions. The container for weights and everything else.'],
  ['Scalar, vector, matrix', 'Tensors with 0, 1 and 2 dimensions.'],
  ['Shape', 'The size along each dimension, like [2048, 1024].'],
  ['bfloat16', 'A way to store each number in 2 bytes. Qwen3\'s weights use it.'],
  ['Embedding', 'The 1,024-number row looked up for a token at the start. The table of them is embed_tokens.'],
  ['Hidden size', 'How many numbers describe each token between layers: 1,024 in Qwen3-0.6B.'],
  ['Hidden state', 'A token\'s current 1,024 numbers as it moves through the layers. Also called an activation.'],
  ['Superposition', 'Packing more ideas than there are slots by using combinations of slots.'],
  ['Layer (decoder block)', 'One round of attention plus feed-forward. Qwen3-0.6B has 28, each with its own weights.'],
  ['Residual connection', 'Adding a part\'s output to its input, so each layer edits the card rather than replacing it.'],
  ['RMSNorm', 'Rescales a vector to a steady size, then applies a learned scale per slot.'],
  ['Attention', 'The step where each token gathers information from earlier tokens.'],
  ['Attention head', 'One question-asker inside attention, with its own slice of weights. 16 per layer in Qwen3-0.6B.'],
  ['Query, key, value', 'What a token is looking for, what it offers, and what it passes on. 128 numbers each per head.'],
  ['Head dimension', 'How many numbers are in each query, key and value: 128 here.'],
  ['Grouped-query attention (GQA)', 'Several query heads share one key/value head. Qwen3 pairs them, halving the KV-cache.'],
  ['MQA', 'Multi-query attention: all query heads share a single key/value head.'],
  ['Attention sink', 'A token, usually the first, where heads park attention when nothing else is relevant.'],
  ['Induction head', 'A pair of heads in different layers that completes repeated patterns: "Harry … Harry" → " Potter".'],
  ['RoPE', 'Rotary position embedding: rotating queries and keys by position so attention knows word order.'],
  ['Feed-forward network (MLP)', 'The per-token half of each layer: widen to 3,072 numbers, gate, then shrink to 1,024.'],
  ['SwiGLU', 'The gated feed-forward design Qwen3 uses: gate_proj with SiLU, times up_proj, then down_proj.'],
  ['Encoder', 'A Transformer stack where each token sees all others. Used by BERT.'],
  ['Decoder', 'A stack where each token sees only itself and earlier tokens. GPT, Llama and Qwen are decoder-only.'],
  ['Causal attention', 'The "only look backwards" rule that makes a decoder.'],
  ['KV-cache', 'Saved keys and values of past tokens, so they aren\'t recomputed. 112 KB per token for Qwen3-0.6B.'],
  ['lm_head', 'The final table that turns the last card into one score per vocabulary token.'],
  ['Logits', 'Those raw scores, before softmax turns them into probabilities.'],
  ['Tied embeddings', 'Using the same table for reading tokens in and scoring them out.'],
  ['Kernel', 'One small program launched on the GPU, like a matrix multiplication or a norm.'],
  ['CUDA Graph', 'A recording of many kernel launches that can be replayed with one launch, cutting overhead.']
];
const glossEl = $('#gloss');
GLOSSARY.forEach(([t, d]) => {
  const div = document.createElement('div');
  div.className = 'term';
  div.innerHTML = `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`;
  div.dataset.search = `${t} ${d}`.toLowerCase();
  glossEl.append(div);
});
$('#gfilter').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  let shown = 0;
  $$('.term', glossEl).forEach(el => { const hit = !q || el.dataset.search.includes(q); el.hidden = !hit; if (hit) shown++; });
  $('#gempty').hidden = shown > 0;
});
