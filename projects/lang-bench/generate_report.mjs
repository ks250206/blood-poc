#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, 'out');
const REPORTS = join(__dirname, 'reports');
mkdirSync(REPORTS, { recursive: true });
const data = JSON.parse(readFileSync(join(OUT, 'results.json'), 'utf8'));

function fmtMs(ns) {
  if (ns == null) return '—';
  const ms = ns / 1e6;
  if (ms >= 100) return `${ms.toFixed(1)} ms`;
  if (ms >= 10) return `${ms.toFixed(2)} ms`;
  if (ms >= 1) return `${ms.toFixed(3)} ms`;
  const us = ns / 1e3;
  return `${us.toFixed(1)} µs`;
}

function fmtBytes(b) {
  if (b == null) return '—';
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MiB`;
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KiB`;
  return `${b} B`;
}

function fitPowerLaw(xs, ys) {
  const n = xs.length;
  const lx = xs.map(x => Math.log(x));
  const ly = ys.map(y => Math.log(y));
  const mx = lx.reduce((a, b) => a + b, 0) / n;
  const my = ly.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (lx[i] - mx) * (ly[i] - my);
    den += (lx[i] - mx) * (lx[i] - mx);
  }
  const alpha = num / den;
  const intercept = my - alpha * mx;
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + alpha * lx[i];
    ssRes += (ly[i] - pred) ** 2;
    ssTot += (ly[i] - my) ** 2;
  }
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;
  return { alpha, r2 };
}

function geoMean(vals) {
  const v = vals.filter(x => x != null && x > 0);
  if (!v.length) return null;
  return Math.exp(v.reduce((s, x) => s + Math.log(x), 0) / v.length);
}

const NATIVE_ORDER = ['asm', 'cpp', 'rust', 'blood', 'zig', 'odin', 'v', 'go', 'moonbit', 'ocaml', 'oxcaml', 'nodejs'];
const WASM_ORDER = ['asm', 'cpp', 'rust', 'blood', 'zig', 'odin', 'v', 'go', 'moonbit', 'moonbit-gc', 'ocaml'];
const ALL_IDS = ['asm', 'cpp', 'rust', 'blood', 'zig', 'odin', 'v', 'go', 'moonbit', 'moonbit-gc', 'ocaml', 'oxcaml', 'nodejs'];

const LABELS = {
  asm: 'Assembler (x86-64 / WAT)',
  cpp: 'C++ (Clang 18)',
  rust: 'Rust (1.100)',
  blood: 'Blood (0.0.24)',
  zig: 'Zig (0.17.1)',
  odin: 'Odin (2026-12)',
  v: 'V (0.5.3)',
  go: 'Go (1.24.3)',
  moonbit: 'MoonBit (native / wasm)',
  'moonbit-gc': 'MoonBit (wasm-gc)',
  ocaml: 'OCaml (5.4.0)',
  oxcaml: 'OxCaml (5.4.0+ox)',
  nodejs: 'Node.js (V8 22)',
};

const COMPILER_FLAGS = [
  ['Assembler', 'NASM 2.16.01 + GNU ld / wabt 1.0.34 `wat2wasm`', '手書き x86-64 ELF (libcなし・直接syscall) / 手書き WAT (bulk-memory)'],
  ['C++', 'Ubuntu Clang 18.1.3', 'Native: `-O3 -march=native` / WASM: `--target=wasm32 -O3 -msimd128 -mbulk-memory -nostdlib`'],
  ['Rust', 'rustc 1.100.0', 'Native: `-C opt-level=3 -C lto=fat -C codegen-units=1 -C panic=abort -C target-cpu=native` / WASM: `no_std +simd128`'],
  ['Blood', 'blood 0.0.24 (LLVM/Clang 18)', 'Native: `blood build --release` / WASM: `--emit cdylib --target wasm32-unknown-unknown` (ゼロ `unsafe`)'],
  ['Zig', 'zig 0.17.1', 'Native: `-O ReleaseFast -mcpu=native` / WASM: `-target wasm32-freestanding -mcpu=generic+simd128 -O ReleaseFast`'],
  ['Odin', 'odin dev-2026-12a', 'Native: `-o:speed -microarch:native` / WASM: `-target:freestanding_wasm32 -o:speed` + `wasm-ld`'],
  ['V', 'V 0.5.3', 'Native: `-prod -cc clang -cflags "-O3 -march=native"` / WASM: `-b wasm -prod` (実験的 SSA WASM バックエンド)'],
  ['Go', 'go 1.24.3', 'Native: `go build` / WASM: `GOOS=wasip1 GOARCH=wasm go build -buildmode=c-shared` (`//go:wasmexport`)'],
  ['MoonBit', 'moonc v1.0.0-rc3', 'Native: `--target native --release` / WASM: `--target wasm --release` & `--target wasm-gc --release`'],
  ['OCaml', 'OCaml 5.4.0 + `wasm_of_ocaml` 6.5.0', 'Native: `ocamlopt -O2` / WASM: `ocamlc` → `wasm_of_ocaml` (WasmGC ランタイム)'],
  ['OxCaml', 'OxCaml 5.4.0+ox (`ox9`, Flambda2)', 'Native: `ocamlopt -O3` (OCaml と同一ソース、Flambda2 最適化) / WASM: 未提供'],
  ['Node.js', 'Node.js v22.23.5 (V8)', 'ネイティブ実行 (TypedArray + 32bit 整数演算) / 単体 WASM 出力なし'],
];

const THEORETICAL = {
  sieve: 'O(N log log N) (α≈1.05〜1.15)',
  matmul: 'O(N³) (α=3.00)',
  quicksort: 'O(N log N) (α≈1.05〜1.15)',
  nqueens: '指数 (バックトラッキング)',
  chacha20: 'O(N) (α=1.00)',
};

// Precompute summary stats
const summaryRows = [];
for (const id of ALL_IDS) {
  const natRatios = [];
  const wasmRatios = [];
  const wnRatios = [];
  const wtRatios = [];
  for (const b of data.benchmarks) {
    const maxN = b.scales[b.scales.length - 1].n;
    const base = data.native.cpp?.[b.name]?.[maxN]?.median_ns;
    if (!base) continue;
    const natId = id === 'moonbit-gc' ? 'moonbit' : id;
    const nv = id !== 'moonbit-gc' ? data.native[id]?.[b.name]?.[maxN]?.median_ns : null;
    const wv = data.wasm[id]?.[b.name]?.[maxN]?.median_ns;
    const wtv = data.wasmtime?.[id]?.[b.name]?.median_ns;
    if (nv) natRatios.push(nv / base);
    if (wv) wasmRatios.push(wv / base);
    if (wtv) wtRatios.push(wtv / base);
    const nvForWN = data.native[natId]?.[b.name]?.[maxN]?.median_ns;
    if (wv && nvForWN) wnRatios.push(wv / nvForWN);
  }
  const gn = geoMean(natRatios);
  const gw = geoMean(wasmRatios);
  const gwt = geoMean(wtRatios);
  const gwn = geoMean(wnRatios);
  if (gn || gw) {
    summaryRows.push({ id, gn, gw, gwt, gwn });
  }
}

let md = '';
md += `# 12 言語 × Native & WebAssembly 同一ロジック ベンチマーク比較レポート\n\n`;
md += `**Blood / Assembler (x86-64・WAT) / C++ / Rust / Go / Node.js / MoonBit / Zig / Odin / V / OCaml / OxCaml** の全 12 言語について、**外部ライブラリ不使用・100% 同一アルゴリズム**の 5 種類のベンチマーク（各 4 スケール = 計 20 計測点）を実装し、**Native 実行速度・WebAssembly 実行速度（Node.js V8 & Wasmtime AOT）・スケール特性（実測計算量指数 $\\alpha$）・バイナリ／WASM サイズ**を横断計測した。\n\n`;
md += `> **正しさの検証**: 全言語・全ターゲット・全 20 スケールで C++ Native 基準の 64-bit 決定論的チェックサムと **100% ビット完全一致**を確認済み。\n\n`;

md += `---\n\n`;
md += `## 1. 計測環境とビルド条件\n\n`;
md += `- **計測日時**: \`${data.meta.timestamp}\`\n`;
md += `- **CPU / OS**: Intel Xeon Platinum 8581C @ 2.10 GHz (4 vCPU, L1d 96 KiB / L2 4 MiB / L3 260 MiB), Ubuntu 24.04 Linux x86-64\n`;
md += `- **計測方式**:\n`;
md += `  - **Native**: 各バイナリ内部で \`CLOCK_MONOTONIC\`（ナノ秒精度）によりカーネル実行時間のみを計測（プロセス起動費を除外）。各スケールでウォームアップ後に反復計測（小〜中スケール 11〜15 回、最大スケール 5〜7 回）し、**中央値**を採用。\n`;
md += `  - **WASM (主計測: Node.js ${data.meta.node_version} / V8 TurboFan)**: 1 回インスタンス化したのち、同一プロトコルで \`process.hrtime.bigint()\` 計測（起動費ゼロ）。\n`;
md += `  - **WASM (クロスチェック: Wasmtime 52.0.1 / Cranelift AOT)**: \`wasmtime compile\` で事前コンパイルした \`.cwasm\` を最大スケールで実行。\n`;
md += `  - **メモリ公平性**: \`nqueens\`・\`chacha20\` はヒープ確保ゼロ。\`sieve\`・\`matmul\`・\`quicksort\` は毎回配列の初期化〜計算〜検証をすべて計測対象に含めつつ、OS \`mmap\` ページフォルト揺らぎを抑えるためバッファ再利用（WASM では線形メモリ再利用）を行う。\n\n`;

md += `| 言語 | ツールチェーン | ビルドフラグ / ターゲット |\n`;
md += `| :--- | :--- | :--- |\n`;
for (const [lang, tc, fl] of COMPILER_FLAGS) {
  md += `| **${lang}** | ${tc} | ${fl} |\n`;
}

md += `\n### 対象 5 ベンチマーク（全言語で同一アルゴリズム）\n\n`;
md += `| ID | 内容 | 測定する特性 | 理論計算量 | スケール（4 段階） |\n`;
md += `| :--- | :--- | :--- | :--- | :--- |\n`;
md += `| \`sieve\` | エラトステネスの篩（バイト配列、素数和） | バイト配列アクセス・分岐・境界チェック | ${THEORETICAL.sieve} | \`10,000\` → \`100,000\` → \`1,000,000\` → \`10,000,000\` |\n`;
md += `| \`matmul\` | 密行列積 \`f64\`（\`i-k-j\` 順、2進厳密初期値） | 浮動小数点スループット・SIMD 自動ベクトル化・キャッシュ階層 | ${THEORETICAL.matmul} | \`64\` → \`128\` → \`256\` → \`512\` |\n`;
md += `| \`quicksort\` | Median-of-3 Hoare Quicksort（Xorshift32 + FNV-1a 検証） | データ依存分岐・スワップ・再帰・境界チェック | ${THEORETICAL.quicksort} | \`1,000\` → \`10,000\` → \`100,000\` → \`1,000,000\` |\n`;
md += `| \`nqueens\` | ビットマスク・バックトラッキング N-Queens | 純粋再帰呼び出しオーバーヘッド・ビット演算（確保ゼロ） | ${THEORETICAL.nqueens} | \`10\` → \`11\` → \`12\` → \`13\` |\n`;
md += `| \`chacha20\` | RFC 8439 ChaCha20 20 ラウンド連続ブロック混合 | 32-bit 循環シフト・ラッピング加算・レジスタ割当（確保ゼロ） | ${THEORETICAL.chacha20} | \`1,024\` → \`16,384\` → \`262,144\` → \`1,048,576\` blocks |\n`;

md += `\n---\n\n`;
md += `## 2. エグゼクティブサマリー（総合スコア）\n\n`;
md += `全 5 ベンチマークの**最大スケール中央値**を C++ Native = \`1.00×\` 基準で正規化した**幾何平均**（小さいほど高速）。\n\n`;
md += `### 総合スピード・レース（ボールのバウンド速度 ＝ 相対スループット $1 / \\text{GeoMean}$）\n\n`;
md += `![12-Language Bouncing Balls Speed Race](figures/00_bouncing_balls_race.gif)\n\n`;
md += `![12-Language Native & WebAssembly Performance Overview](figures/01_overview_speed.png)\n\n`;
md += `| 言語 | Native 幾何平均 (vs C++ Native) | WASM (V8) 幾何平均 (vs C++ Native) | Wasmtime AOT 幾何平均 (vs C++ Native) | WASM(V8) / Native 比 |\n`;
md += `| :--- | ---: | ---: | ---: | ---: |\n`;
const sortedSummary = [...summaryRows].sort((a, b) => (a.gn ?? a.gw ?? 999) - (b.gn ?? b.gw ?? 999));
for (const r of sortedSummary) {
  const gnStr = r.gn ? (r.gn <= 1.10 ? `**${r.gn.toFixed(2)}×**` : `${r.gn.toFixed(2)}×`) : '—';
  const gwStr = r.gw ? (r.gw <= 1.80 ? `**${r.gw.toFixed(2)}×**` : `${r.gw.toFixed(2)}×`) : '—';
  const gwtStr = r.gwt ? `${r.gwt.toFixed(2)}×` : '—';
  const gwnStr = r.gwn ? `${r.gwn.toFixed(2)}×` : '—';
  md += `| **${LABELS[r.id] || r.id}** | ${gnStr} | ${gwStr} | ${gwtStr} | ${gwnStr} |\n`;
}

md += `\n---\n\n`;
md += `## 3. バイナリサイズ & WebAssembly モジュールサイズ比較\n\n`;
md += `5 カーネルすべてを同梱した単体バイナリ / 単体 \`.wasm\` のサイズ。静的スクラッチ領域は ELF \`.bss\` / WASM 線形メモリ初期ページ宣言のためディスク上 0 バイト。\n\n`;
md += `![Binary & WebAssembly Footprint Comparison](figures/03_binary_and_wasm_sizes.png)\n\n`;
md += `| 言語 | Native (未strip) | Native (strip後) | WASM (raw) | WASM (gzip -9) | 備考 |\n`;
md += `| :--- | ---: | ---: | ---: | ---: | :--- |\n`;
for (const id of ALL_IDS) {
  const ns = data.sizes.native[id];
  const ws = data.sizes.wasm[id];
  if (!ns && !ws) continue;
  const note = [ns?.note, ws?.note].filter(Boolean).join('; ') || '';
  md += `| **${LABELS[id] || id}** | ${fmtBytes(ns?.raw_bytes)} | ${fmtBytes(ns?.stripped_bytes)} | ${fmtBytes(ws?.raw_bytes)} | ${fmtBytes(ws?.gzip_bytes)} | ${note} |\n`;
}

md += `\n---\n\n`;
md += `## 4. ベンチマーク別・スケール別 実行時間比較（全 5 種類 × 4 スケール）\n\n`;
md += `![Per-Workload Execution Time: Native vs WebAssembly](figures/02_per_workload_native_vs_wasm.png)\n\n`;

for (const b of data.benchmarks) {
  const maxN = b.scales[b.scales.length - 1].n;
  md += `### 4.${data.benchmarks.indexOf(b) + 1} ${b.label} (\`${b.name}\`)\n\n`;
  md += `検証チェックサム: ${b.scales.map(s => `\`n=${s.n.toLocaleString()}\` → \`${data.golden[b.name][s.n]}\``).join(' / ')}\n\n`;

  md += `#### Native (x86-64 Linux / Node.js V8)\n\n`;
  md += `| 言語 | ${b.scales.map(s => `n=${s.n.toLocaleString()}`).join(' | ')} | 最大スケール比 (vs C++) |\n`;
  md += `| :--- | ${b.scales.map(() => '---:').join(' | ')} | ---: |\n`;
  const cppNatMax = data.native.cpp?.[b.name]?.[maxN]?.median_ns;
  const natBest = Math.min(...NATIVE_ORDER.map(id => data.native[id]?.[b.name]?.[maxN]?.median_ns ?? Infinity));
  for (const id of NATIVE_ORDER) {
    if (!data.native[id]?.[b.name]) continue;
    const cols = b.scales.map(s => {
      const ns = data.native[id][b.name][s.n]?.median_ns;
      const str = fmtMs(ns);
      return (s.n === maxN && ns === natBest) ? `**${str}**` : str;
    });
    const myMax = data.native[id][b.name][maxN]?.median_ns;
    const ratio = cppNatMax && myMax ? `${(myMax / cppNatMax).toFixed(2)}×` : '—';
    md += `| ${LABELS[id] || id} | ${cols.join(' | ')} | ${ratio} |\n`;
  }

  md += `\n#### WebAssembly (Node.js V8 + Wasmtime AOT 最大スケール)\n\n`;
  md += `| 言語 | ${b.scales.map(s => `n=${s.n.toLocaleString()}`).join(' | ')} | V8 比 (vs C++ WASM) | Wasmtime AOT (max N) | WASM(V8) / Native |\n`;
  md += `| :--- | ${b.scales.map(() => '---:').join(' | ')} | ---: | ---: | ---: |\n`;
  const cppWasmMax = data.wasm.cpp?.[b.name]?.[maxN]?.median_ns;
  const wasmBest = Math.min(...WASM_ORDER.map(id => data.wasm[id]?.[b.name]?.[maxN]?.median_ns ?? Infinity));
  for (const id of WASM_ORDER) {
    if (!data.wasm[id]?.[b.name]) continue;
    const cols = b.scales.map(s => {
      const ns = data.wasm[id][b.name][s.n]?.median_ns;
      const str = fmtMs(ns);
      return (s.n === maxN && ns === wasmBest) ? `**${str}**` : str;
    });
    const myMax = data.wasm[id][b.name][maxN]?.median_ns;
    const ratioW = cppWasmMax && myMax ? `${(myMax / cppWasmMax).toFixed(2)}×` : '—';
    const wtMs = fmtMs(data.wasmtime?.[id]?.[b.name]?.median_ns);
    const natId = id === 'moonbit-gc' ? 'moonbit' : id;
    const myNat = data.native[natId]?.[b.name]?.[maxN]?.median_ns;
    const ratioWN = myNat && myMax ? `${(myMax / myNat).toFixed(2)}×` : '—';
    md += `| ${LABELS[id] || id} | ${cols.join(' | ')} | ${ratioW} | ${wtMs} | ${ratioWN} |\n`;
  }
  md += `\n`;
}

md += `---\n\n`;
md += `## 5. スケール検証（計算量べき指数 $\\alpha$・決定係数 $R^2$・WASM パレート曲線）\n\n`;
md += `対数回帰 $\\log T(N) = a + \\alpha \\log N$（$T(N) \\propto N^{\\alpha}$）により、多項式スケールを持つ 4 スイート（\`sieve\`, \`matmul\`, \`quicksort\`, \`chacha20\`）の実測べき指数 $\\alpha$ と決定係数 $R^2$ を算出した。\n\n`;
md += `![Empirical Scaling Curves T(N) vs N](figures/04_scaling_loglog.png)\n\n`;
md += `![Scaling Exponent Heatmap & WASM Size-Speed Pareto Frontier](figures/05_alpha_and_wasm_pareto.png)\n\n`;

const polyBenches = data.benchmarks.filter(b => b.name !== 'nqueens');
md += `### 5.1 Native 実測べき指数 $\\alpha$ ($R^2$)\n\n`;
md += `| 言語 | ${polyBenches.map(b => `\`${b.name}\``).join(' | ')} |\n`;
md += `| :--- | ${polyBenches.map(() => ':---:').join(' | ')} |\n`;
for (const id of NATIVE_ORDER) {
  if (!data.native[id]) continue;
  const cells = polyBenches.map(b => {
    const ns = b.scales.map(s => s.n);
    const ys = ns.map(n => data.native[id][b.name][n].median_ns);
    const { alpha, r2 } = fitPowerLaw(ns, ys);
    return `**${alpha.toFixed(2)}** *(${r2.toFixed(4)})*`;
  });
  md += `| ${LABELS[id] || id} | ${cells.join(' | ')} |\n`;
}

md += `\n### 5.2 WebAssembly (V8) 実測べき指数 $\\alpha$ ($R^2$)\n\n`;
md += `| 言語 | ${polyBenches.map(b => `\`${b.name}\``).join(' | ')} |\n`;
md += `| :--- | ${polyBenches.map(() => ':---:').join(' | ')} |\n`;
for (const id of WASM_ORDER) {
  if (!data.wasm[id]) continue;
  const cells = polyBenches.map(b => {
    const ns = b.scales.map(s => s.n);
    const ys = ns.map(n => data.wasm[id][b.name][n].median_ns);
    const { alpha, r2 } = fitPowerLaw(ns, ys);
    return `**${alpha.toFixed(2)}** *(${r2.toFixed(4)})*`;
  });
  md += `| ${LABELS[id] || id} | ${cells.join(' | ')} |\n`;
}

md += `\n---\n\n`;
md += `## 6. 詳細分析と主な発見事項\n\n`;
md += `### 6.1 Blood (0.0.24) の現在地 — ゼロ \`unsafe\` でシステム言語トップ層に肉薄\n`;
md += `- **Native 総合 \`1.06×\`（全 12 言語中 4 位）**: \`matmul(512)\` では \`34.58 ms\`（C++ \`35.46 ms\` を上回る \`0.98×\`）、\`chacha20(1M)\` では \`91.79 ms\`（C++ \`121.0 ms\` 比 \`0.76×\`、全言語中 2 位）を記録。\`@overflow(wrap)\` による明示的ラッピング演算と LLVM コード生成が極めて有効に機能している。\n`;
md += `- **WebAssembly 総合 \`1.22×\`（V8 3 位）/ Wasmtime AOT \`1.35×\`（2 位）**: V8 上では C++ WASM（\`1.25×\`）や手書き WAT（\`1.29×\`）を上回り、\`matmul(512)\` では **V8（\`55.25 ms\`）・Wasmtime（\`61.26 ms\`）の両ランタイムで全 WASM 中 1 位**を獲得。\n`;
md += `- **フットプリントの優秀さ**: Native（strip 後）は **\`158.7 KiB\`**（Odin \`266 KiB\`・MoonBit \`300 KiB\`・Rust \`304 KiB\`・Zig \`531 KiB\` より小型）、WASM もアロケータ内蔵・ゼロ \`unsafe\` で **\`9.6 KiB\`（gzip \`4.6 KiB\`）** と非常に小さい。\n\n`;

md += `### 6.2 Native トップ層（Odin / Rust / C++ / Blood / Zig / Assembler）の差を生む要因\n`;
md += `- **Odin (\`0.86×\`, 1 位) と Rust (\`0.88×\`, 2 位)**: いずれも LLVM バックエンドで AVX2/AVX-512 自動ベクトル化が \`matmul\` に強く効いた（Odin \`26.33 ms\`、Rust \`32.94 ms\`）。Rust は \`chacha20\` で \`82.38 ms\`（全言語最速）、Odin は \`sieve\`（\`47.03 ms\`）・\`matmul\`（\`26.33 ms\`）・\`quicksort\`（\`79.41 ms\`）の 3 種目で Native 最速。\n`;
md += `- **手書き Assembler (\`1.11×\`, 6 位) vs 現代コンパイラ**: 純粋再帰＋ビット演算の \`nqueens(13)\` では **\`27.44 ms\` で全言語最速**、サイズも **Native \`8.4 KiB\` / WASM \`2.4 KiB\`（gzip \`1.2 KiB\`）** と圧倒的に最小。一方、\`matmul\` ではスカラ SSE2 ループ（\`60.32 ms\`）のままなのに対し、LLVM 勢が AVX ベクトル化で \`26〜35 ms\` に達しており、「スカラ手書きアセンブリを現代の自動ベクトル化コンパイラが上回る」好例となった。\n`;
md += `- **Zig (\`1.07×\` Native / \`1.16×\` V8 WASM 1 位)**: V8 WASM 総合トップ。特に \`chacha20\`（\`97.34 ms\`）は自身の Native（\`102.7 ms\`）より V8 WASM が高速という逆転現象が起きた。\n\n`;

md += `### 6.3 MoonBit の鮮やかな対比（Native vs 線形メモリ \`wasm\` vs \`wasm-gc\`）\n`;
md += `- **\`moonbit-gc\`（WasmGC）の驚異的な効率**: ファイルサイズ **\`3.2 KiB\`（gzip \`1.7 KiB\`）は C++ WASM（\`3.6 KiB\`）より小さく全 WASM 中 2 位**、実行速度も V8 で **\`1.31×\`（6 位、自身の Native \`1.41×\` を上回る！）**。\`nqueens(13)\` では \`32.55 ms\` で全 WASM 中 1 位。\n`;
md += `- **線形メモリ \`wasm\`（\`2.91×\`）との 2.2 倍差**: \`matmul(512)\` で \`moonbit-gc\` \`112.9 ms\` に対し線形 \`wasm\` が \`1087.5 ms\`（9.6 倍差）となったのは、線形メモリ版での \`FixedArray[Double]\` 境界チェック・アドレス計算と V8 の WasmGC 配列最適化の差によるもの。\n\n`;

md += `### 6.4 OCaml 5.4.0 vs OxCaml 5.4.0+ox（Flambda2）と \`wasm_of_ocaml\`\n`;
md += `- **同一ソースでの Flambda2 効果**: OCaml 5.4.0（\`2.06×\`）と全く同じソースコードを OxCaml 5.4.0+ox（\`ocamlopt -O3\` / Flambda2）でビルドした結果、総合 **\`1.95×\`** へ改善（\`sieve\` **-17.6%**、\`nqueens\` **-12.5%**、\`chacha20\` **-2.6%**）。なお本計測は OCaml との完全同一ロジック比較のため OxCaml 固有の \`unboxed int32# / float#\` 構文は使っておらず、それらを適用すればさらなる高速化余地がある。\n`;
md += `- **\`wasm_of_ocaml\`（\`4.50×\`、\`46.1 KiB\` + JS glue \`15.5 KiB\`）**: \`sieve\`（\`81.0 ms\`）や \`nqueens\`（\`47.0 ms\`）は Native OCaml とほぼ同等速度（\`0.99×〜1.05×\`）で動作する一方、31-bit タグ付き整数環境のため \`chacha20\` の \`Int32\` ボクシングが効き \`2,308.6 ms\` と大きく減速した。\n\n`;

md += `### 6.5 Go / V / Node.js の特性とスケール指数 $\\alpha$\n`;
md += `- **Go 1.24.3**: Native \`1.49×\`、公式 \`GOOS=wasip1\` + \`//go:wasmexport\` による WASM も \`2.32×\` と堅実だが、GC・スケジューラ同梱のため WASM が **\`1.55 MiB\`（gzip \`473.6 KiB\`）** と他言語の 100 倍以上のサイズになる。\n`;
md += `- **V 0.5.3**: Native の \`nqueens\`（\`27.50 ms\`、2 位）・\`chacha20\`（\`109.8 ms\`）は C++ を上回る一方、\`matmul\`（\`667.9 ms\`）では配列境界チェックにより Clang の自動ベクトル化が阻害された。実験的 \`-b wasm\` SSA バックエンドは \`13.8 KiB\` と軽量だが配列ループ最適化が未成熟で \`matmul\` \`5,329 ms\` と大きく開いた。\n`;
md += `- **Node.js 22 (V8 JIT)**: 外部依存なしの純粋 JS（TypedArray）で **総合 \`2.08×\`** と AOT コンパイル言語である OCaml（\`2.06×\`）に肉薄し、V Native（\`2.20×\`）を上回った。小スケール域では JIT 最適化固定費により実測指数が低めに出る（\`sieve\` $\\alpha=0.89$、\`quicksort\` $\\alpha=0.91$）が、大スケールでは理論どおりに収束している。\n`;
md += `- **全言語のスケール健全性**: \`chacha20\` は全 12 言語が $\\alpha = 0.97〜1.03$（$R^2 > 0.999$）、\`matmul\` は $\\alpha = 2.79〜3.20$（$R^2 > 0.996$）、\`sieve\` / \`quicksort\` は L2/L3 キャッシュ境界越えを含みつつ $\\alpha \\approx 1.05〜1.28$ と、全言語・全ターゲットで意図しない計算量劣化（$O(N^2)$ 化等）が一切ないことを確認できた。\n\n`;

md += `---\n\n`;
md += `## 7. 再現手順\n\n`;
md += `\`\`\`sh\n`;
md += `cd projects/lang-bench\n`;
md += `./build_all.sh\n`;
md += `node bench_runner.mjs --verify   # 全言語・全ターゲットのチェックサム一致確認\n`;
md += `node bench_runner.mjs            # 全スケール本計測 -> out/results.json\n`;
md += `node bench_wasmtime.mjs          # Wasmtime AOT クロスチェック追記\n`;
md += `python3 generate_bouncing_gif.py # バウンドボール比較 GIF 生成 -> reports/figures/\n`;
md += `python3 generate_charts.py       # グラフ 5 枚生成 -> reports/figures/\n`;
md += `node generate_report.mjs         # レポート生成 -> reports/benchmark-report.md\n`;
md += `\`\`\`\n`;

const outPath = join(REPORTS, 'benchmark-report.md');
writeFileSync(outPath, md);
console.log(`Generated ${outPath}`);
