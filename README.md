# Papers, decoded

Papers and essays I'm learning from, rebuilt as interactive guides that anyone can follow.

**Live site:** https://notsoweedy.github.io/papers-decoded/

| Guide | Original | What you'll learn |
|---|---|---|
| [Inference, illustrated](https://notsoweedy.github.io/papers-decoded/inference-lab/) | [Mastering LLM Techniques: Inference Optimization](https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/), NVIDIA | Pipeline, tensor and sequence parallelism; MHA/GQA/MQA; FlashAttention; paged KV caching; quantization, sparsity and distillation; continuous batching and speculative decoding, with step-through simulations and quizzes |
| [Inside a real language model](https://notsoweedy.github.io/papers-decoded/inside-qwen3/) | [Qwen3-0.6B](https://huggingface.co/Qwen/Qwen3-0.6B), Qwen team, 2025 ([technical report](https://arxiv.org/abs/2505.09388)), with code references to [nano-vllm](https://github.com/GeeeekExplorer/nano-vllm) | What a model download contains, tensors vs weights, hidden size, layers, attention heads and grouped-query attention, decoder-only attention and the KV-cache, all with Qwen3's real numbers |
| [The math inside attention](https://notsoweedy.github.io/papers-decoded/transformer-math/) | [Attention Is All You Need](https://arxiv.org/abs/1706.03762), Vaswani et al., 2017 | How Q, K and V are computed and why: dot products, matrix multiplication, softmax and √dₖ, positional encoding, layer norm, gradient descent |
| [How a Transformer reads a sentence](https://notsoweedy.github.io/papers-decoded/transformer/) | [The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/), Jay Alammar, 2018 (CC BY-NC-SA 4.0) | Self-attention, queries, keys and values, multi-head attention, positional encoding, masking, greedy decoding and beam search |
| [Where does your GPU's time go?](https://notsoweedy.github.io/papers-decoded/brrr/) | [Making Deep Learning Go Brrrr From First Principles](https://horace.io/brrr_intro.html), Horace He, 2022 | Compute-bound vs memory-bound vs overhead-bound, operator fusion, compute intensity, CUDA Graphs |

## How it's built

Plain HTML, CSS and JavaScript. There's no build step and nothing to install. Each guide lives in its own folder and runs on its own:

```
index.html        the list of guides
inference-lab/    Inference, illustrated (index.html, lab.css and lab.js)
brrr/             Making Deep Learning Go Brrrr
  index.html
  styles.css
  app.js
transformer/      The Illustrated Transformer (same three files)
transformer-math/ The math inside attention (reuses transformer/styles.css, plus math.css)
inside-qwen3/     Inside a real language model, Qwen3-0.6B (reuses transformer/styles.css, plus qwen.css)
analogies/        Seen in real life: everyday scenes paired with ideas from the guides
.nojekyll         tells GitHub Pages to serve files as they are
```

## Preview locally

```powershell
cd C:\Users\vidhibansal\papers-decoded
python -m http.server 8765
```

Then open http://localhost:8765/. Opening `index.html` directly also works.

## Add a new paper

1. Create a folder with a short name, for example `flash-attention/`, with its own `index.html`.
2. In the guide's header, link back to the list with `<a href="../">Papers, decoded</a>`.
3. Add an entry at the top of the list in the root `index.html` and a row to the table above.
4. Commit and push. GitHub Pages republishes in about a minute.

## Publish

GitHub Pages serves the `main` branch from the repository root. The first time, run `.\publish.ps1`. It signs you in to GitHub, creates the repo, pushes, and turns on Pages. After that, `git push` is enough.

## Credits

Each guide links to the work it explains. The ideas, figures and numbers belong to the original authors; the guides only re-explain them.
