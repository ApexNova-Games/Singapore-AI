import DOMPurify from 'dompurify';
import { escapeHtml } from '../../lib/coreUtils';
import { exportTextFile, exportToPDF } from '../../lib/exportDoc';
import {
  drawMotionFrame,
  resolveMotionTheme,
  type MotionSceneSpec,
  type MotionThemeId,
} from '../../lib/motionEngine';
import {
  inferSongSpecFromPrompt,
  renderProceduralSongWav,
  type SynthGenre,
} from '../../lib/synthEngine';
import { renderMarkdownSafe, type ViewContext } from './coreViews';

function downloadSvgAsPng(svgEl: SVGSVGElement, filename: string, targetWidth: number) {
  const vb = svgEl.viewBox.baseVal;
  const aspect = vb && vb.width > 0 && vb.height > 0 ? vb.height / vb.width : 9 / 16;
  const width = targetWidth;
  const height = Math.round(targetWidth * aspect);

  const cloned = svgEl.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const xml = new XMLSerializer().serializeToString(cloned);
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx2d = canvas.getContext('2d');
    if (ctx2d) {
      ctx2d.fillStyle = '#040814';
      ctx2d.fillRect(0, 0, width, height);
      ctx2d.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const a = document.createElement('a');
        const pngUrl = URL.createObjectURL(pngBlob);
        a.href = pngUrl;
        a.download = `${filename}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

function downloadCanvasAsPng(canvas: HTMLCanvasElement, filename: string, targetWidth: number, scene: MotionSceneSpec) {
  const ratio = canvas.height / canvas.width;
  const w = targetWidth;
  const h = Math.round(targetWidth * ratio);
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const c2d = off.getContext('2d');
  if (!c2d) return;
  drawMotionFrame(c2d, w, h, scene, 0.52, 2.4);
  off.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, 'image/png');
}

function getRatioDimensions(ratio: '16:9' | '9:16' | '1:1' | '4:3' | '3:2'): { width: number; height: number } {
  switch (ratio) {
    case '9:16': return { width: 540, height: 960 };
    case '1:1': return { width: 768, height: 768 };
    case '4:3': return { width: 960, height: 720 };
    case '3:2': return { width: 960, height: 640 };
    default: return { width: 960, height: 540 };
  }
}

export function renderResearchView(container: HTMLElement, ctx: ViewContext) {
  container.innerHTML = `
    <div class="max-w-5xl mx-auto space-y-6 sg-fade-up pb-10">
      <div>
        <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Research &amp; Calibration</div>
        <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Deep Research &amp; Decisions Engine</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Grounded Singapore &amp; web research with citations, plus fast calibrated classification and rubric scoring via <code>gemini-decision-2</code>.
        </p>
      </div>

      <section class="sg-surface rounded-2xl p-5 space-y-4">
        <h2 class="font-display font-bold text-lg">1. Grounded Research Synthesis</h2>
        <form id="res-form" class="space-y-3">
          <div class="flex flex-wrap gap-2">
            <select id="res-mode" class="px-3 py-2 rounded-lg sg-subtle text-sm font-medium">
              <option value="singapore">Singapore Official Sources</option>
              <option value="quick">Quick Web Brief</option>
              <option value="academic">Academic Synthesis</option>
              <option value="business">Business &amp; Market Research</option>
              <option value="news">Recent News Briefing</option>
              <option value="deep">Deep Research Agent (Paid Key Required)</option>
            </select>
          </div>
          <textarea id="res-query" rows="3" placeholder="e.g., Compare Singapore’s AI research clusters, startup grants via EnterpriseSG, and green building policies under Green Plan 2030..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm resize-y"></textarea>
          <div class="flex flex-wrap gap-2">
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-sm font-semibold cursor-pointer">Run Research</button>
            <button type="button" id="res-export-pdf" class="hidden px-4 py-2.5 rounded-xl sg-subtle text-sm font-medium cursor-pointer">Export PDF</button>
          </div>
        </form>
        <div id="res-output" class="hidden sg-subtle rounded-xl p-4 sg-prose text-sm overflow-x-auto sg-scrollbar-x"></div>
      </section>

      <section class="sg-surface rounded-2xl p-5 space-y-4">
        <div>
          <h2 class="font-display font-bold text-lg">2. Sort, Score &amp; Decide (Gemini Decision 2)</h2>
          <p class="text-xs text-slate-500 mt-0.5">Calibrated yes/no probability, category routing, and rubric scoring with zero generated output tokens.</p>
        </div>
        <form id="dec-form" class="space-y-3">
          <select id="dec-mode" class="px-3 py-2 rounded-lg sg-subtle text-sm font-medium">
            <option value="classify-sg">Classify Singapore Domain + Verification Need</option>
            <option value="rubric">Executive Quality Rubric Score (0–4)</option>
            <option value="custom">Custom Yes/No Check</option>
          </select>
          <input id="dec-custom-q" type="text" placeholder="Optional custom yes/no question..." class="hidden w-full px-3.5 py-2 rounded-lg sg-subtle text-sm" />
          <textarea id="dec-input" rows="3" placeholder="Paste any text, policy snippet, or user inquiry to classify and score..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm resize-y"></textarea>
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer">Evaluate</button>
        </form>
        <pre id="dec-output" class="hidden bg-slate-950 text-slate-200 border border-slate-700 rounded-xl p-4 text-xs overflow-x-auto font-mono-code sg-scrollbar-x"></pre>
      </section>
    </div>
  `;

  let lastReport = '';
  let lastTitle = 'Singapore AI Research';

  container.querySelector('#dec-mode')?.addEventListener('change', (e) => {
    const custom = container.querySelector('#dec-custom-q') as HTMLInputElement;
    custom.classList.toggle('hidden', (e.target as HTMLSelectElement).value !== 'custom');
  });

  container.querySelector('#res-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = (container.querySelector('#res-query') as HTMLTextAreaElement).value.trim();
    const mode = (container.querySelector('#res-mode') as HTMLSelectElement).value;
    const out = container.querySelector('#res-output') as HTMLElement;
    const expBtn = container.querySelector('#res-export-pdf') as HTMLButtonElement;
    if (!query) return;
    out.classList.remove('hidden');
    out.innerHTML = 'Running grounded research...';
    lastTitle = query.slice(0, 50);

    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, mode }),
      });
      const data = (await res.json()) as {
        report?: string;
        sources?: Array<{ title?: string; url: string }>;
        error?: string;
        interactionId?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.interactionId) {
        out.innerHTML = `<strong>Deep Research started.</strong> Interaction ID: <code>${escapeHtml(data.interactionId)}</code>. Polling will update when complete.`;
        return;
      }
      lastReport = data.report || '';
      const srcHtml =
        data.sources && data.sources.length > 0
          ? `<div class="mt-4 pt-3 border-t border-slate-500/30"><strong>Sources:</strong><ul class="mt-1">${data.sources
              .map((s) => `<li><a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title || s.url)}</a></li>`)
              .join('')}</ul></div>`
          : '';
      out.innerHTML = renderMarkdownSafe(lastReport) + srcHtml;
      expBtn.classList.remove('hidden');
    } catch (err) {
      out.textContent = err instanceof Error ? err.message : 'Research request failed.';
      ctx.toast('Research unavailable', 'err');
    }
  });

  container.querySelector('#res-export-pdf')?.addEventListener('click', () => {
    if (lastReport) exportToPDF(lastTitle, lastReport);
  });

  container.querySelector('#dec-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = (container.querySelector('#dec-input') as HTMLTextAreaElement).value.trim();
    const mode = (container.querySelector('#dec-mode') as HTMLSelectElement).value;
    const customQuestion = (container.querySelector('#dec-custom-q') as HTMLInputElement).value.trim();
    const out = container.querySelector('#dec-output') as HTMLElement;
    if (!input) return;
    out.classList.remove('hidden');
    out.textContent = 'Running calibrated decision model...';
    try {
      const res = await fetch('/api/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, mode, customQuestion }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      out.textContent = JSON.stringify(data.answers, null, 2);
    } catch (err) {
      out.textContent = err instanceof Error ? err.message : 'Decisions API error.';
    }
  });
}

export function renderImageView(container: HTMLElement, ctx: ViewContext) {
  let artMode: 'canvas' | 'svg' = 'canvas';
  let activeScene: MotionSceneSpec = {
    title: 'Futuristic Singapore',
    subtitle: 'Marina Bay Skyline · 2188',
    prompt: 'Futuristic Singapore Marina Bay night skyline with neon blue and crimson reflections',
    palette: ['#030612', '#0a1f45', '#173873', '#38bdf8', '#f43f5e'],
    theme: 'futuristic-city',
    particleCount: 85,
    speed: 1,
    captions: [],
    cameraZoom: false,
    durationSec: 10,
    aspectRatio: '16:9',
    showText: false,
  };

  let activeSvg = `<svg viewBox="0 0 1280 720" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#030612"/><stop offset="55%" stop-color="#0c2454"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="48%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/><stop offset="100%" stop-color="#2e7bff" stop-opacity="0"/></radialGradient>
    <linearGradient id="deck" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#f43f5e"/><stop offset="50%" stop-color="#ffffff"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>
  </defs>
  <g id="background"><rect width="1280" height="720" fill="url(#sky)"/><rect width="1280" height="720" fill="url(#glow)"/><circle cx="1010" cy="145" r="56" fill="#e0f2fe" opacity="0.22"/><circle cx="1010" cy="145" r="32" fill="#e0f2fe" opacity="0.82"/></g>
  <g id="midground"><rect x="110" y="290" width="66" height="220" fill="#0b1a36"/><rect x="190" y="230" width="76" height="280" fill="#10254a"/><rect x="980" y="260" width="72" height="250" fill="#10254a"/><rect x="1068" y="310" width="84" height="200" fill="#0b1a36"/><circle cx="910" cy="390" r="88" fill="none" stroke="#38bdf8" stroke-width="5" opacity="0.8"/><circle cx="910" cy="390" r="74" fill="none" stroke="#f43f5e" stroke-width="2" opacity="0.6"/></g>
  <g id="hero-subject"><polygon points="480,510 510,270 555,270 538,510" fill="#0f2347" stroke="#38bdf8" stroke-width="1.5"/><polygon points="605,510 622,270 668,270 662,510" fill="#0f2347" stroke="#38bdf8" stroke-width="1.5"/><polygon points="730,510 735,270 782,270 792,510" fill="#0f2347" stroke="#38bdf8" stroke-width="1.5"/><path d="M435,270 Q640,225 855,258 L830,282 L455,282 Z" fill="#0a1936" stroke="url(#deck)" stroke-width="4"/><rect x="0" y="510" width="1280" height="210" fill="#041026" opacity="0.95"/><rect x="0" y="510" width="1280" height="3" fill="#38bdf8" opacity="0.8"/></g>
  <g id="headline"><text x="640" y="135" text-anchor="middle" fill="#f8fafc" font-size="60" font-family="system-ui, sans-serif" font-weight="800">SINGAPORE AI</text><text x="640" y="176" text-anchor="middle" fill="#7dd3fc" font-size="22" font-family="system-ui, sans-serif" font-weight="600">Marina Bay Cyber Horizon · ApexNova Games</text></g>
</svg>`;

  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-5 sg-fade-up pb-10">
      <div class="space-y-1.5">
        <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Creative Image Studio</div>
        <h1 class="font-display text-2xl sm:text-3xl font-bold">Image, Scene Art &amp; Layered SVG Studio</h1>
        <p class="text-sm text-[var(--text-secondary)]">
          <strong>High-Detail Scene Art</strong> &amp; <strong>AI Layered SVG Poster</strong> work right now with crisp 1K / 2K / 4K PNG downloads.
          Photorealistic camera images (<code>gemini-nano-banana-3</code> / <code>gemini-3.1-flash-lite-image</code>) require a billing-enabled Gemini API key in Settings &gt; Secrets.
        </p>
      </div>

      <div class="grid lg:grid-cols-12 gap-5 items-start">
        <section class="lg:col-span-5 sg-surface rounded-2xl p-4 sm:p-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-display font-bold text-lg">Create Artwork</h2>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Ready Now</span>
          </div>
          <form id="img-gen-form" class="space-y-3">
            <textarea id="img-prompt" rows="3" placeholder="e.g., Futuristic Singapore City skyline at night with Marina Bay Sands, glowing neon flying cars, and mirror harbor reflections..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm resize-y">Futuristic Singapore City night skyline with Marina Bay Sands, neon blue and crimson reflections</textarea>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select id="img-mode" class="px-3 py-2 rounded-lg sg-subtle text-xs font-semibold">
                <option value="canvas-art" selected>Scene Art (Instant)</option>
                <option value="instant-vector">Layered SVG (Instant)</option>
                <option value="image">Cloud Photo (Billing Key)</option>
              </select>
              <select id="img-ratio" class="px-3 py-2 rounded-lg sg-subtle text-xs font-medium">
                ${['16:9', '1:1', '9:16', '4:3', '3:2'].map((r) => `<option value="${r}" ${r === '16:9' ? 'selected' : ''}>Ratio ${r}</option>`).join('')}
              </select>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select id="img-scene-preset" class="px-3 py-2 rounded-lg sg-subtle text-xs">
                <option value="auto" selected>Scene: Auto-Match Prompt</option>
                <option value="futuristic-city">Futuristic Singapore Skyline</option>
                <option value="cosmos">Cosmos &amp; Ringed Planet</option>
                <option value="aurora">Aurora Mountains</option>
                <option value="sunrise">Golden Sunset Skyline</option>
                <option value="ocean">Twilight Ocean Waves</option>
              </select>
              <select id="img-size" class="px-3 py-2 rounded-lg sg-subtle text-xs font-medium">
                <option value="1K">Export: 1K (1280px)</option>
                <option value="2K" selected>Export: 2K (2048px)</option>
                <option value="4K">Export: 4K (3840px)</option>
              </select>
            </div>
            <label class="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input id="img-show-title" type="checkbox" class="accent-[#2e7bff]" /> Overlay title text on scene art
            </label>
            <input id="img-style" type="text" placeholder="Style note (Neon Cyberpunk, Clean Brand Poster, Luxury Architectural...)" class="w-full px-3 py-2 rounded-lg sg-subtle text-xs" />
            <button type="submit" id="img-submit-btn" class="an-btn-primary w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer">Generate Artwork Now</button>
          </form>
          <div id="img-result" class="sg-subtle rounded-xl p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <strong>Tip:</strong> For real photorealistic AI photos (not vector/canvas scenes), attach a billing-enabled Gemini API key in <strong>Settings &gt; Secrets</strong>. Free Tier keys have <code>limit: 0</code> for image models.
          </div>
        </section>

        <section class="lg:col-span-7 sg-surface rounded-2xl p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h2 class="font-display font-bold text-lg">Live Studio Canvas</h2>
              <span id="art-badge" class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-semibold">Scene Art</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button id="art-png-1k" type="button" class="px-2.5 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">PNG 1K</button>
              <button id="art-png-2k" type="button" class="px-2.5 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">PNG 2K</button>
              <button id="art-png-4k" type="button" class="px-2.5 py-1.5 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">PNG 4K</button>
              <button id="svg-download-btn" type="button" class="hidden px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">.SVG</button>
            </div>
          </div>

          <div id="canvas-stage-wrap" class="rounded-xl overflow-hidden border border-slate-700/60 bg-[#030612] flex items-center justify-center">
            <canvas id="art-canvas" width="960" height="540" class="w-full max-h-[420px] object-contain block"></canvas>
          </div>

          <div id="svg-panel" class="hidden space-y-3">
            <div id="svg-stage" class="rounded-xl overflow-hidden border border-slate-700/60 bg-[#030612] p-2 flex items-center justify-center min-h-[240px]"></div>
            <div id="svg-layers-list" class="space-y-2 text-xs max-h-44 overflow-y-auto sg-scrollbar"></div>
            <details class="text-xs">
              <summary class="cursor-pointer text-[var(--text-secondary)] font-medium py-1">Edit raw SVG source</summary>
              <textarea id="svg-source" rows="5" class="w-full mt-2 px-3 py-2 rounded-lg bg-slate-950 text-slate-200 border border-slate-700 font-mono-code text-[11px] sg-scrollbar"></textarea>
              <button id="svg-apply-btn" type="button" class="mt-2 px-4 py-1.5 rounded-lg sg-subtle text-xs font-medium cursor-pointer">Apply Sanitized SVG Source</button>
            </details>
          </div>
        </section>
      </div>
    </div>
  `;

  const artCanvas = container.querySelector('#art-canvas') as HTMLCanvasElement;
  const artCtx = artCanvas.getContext('2d');
  const canvasWrap = container.querySelector('#canvas-stage-wrap') as HTMLElement;
  const svgPanel = container.querySelector('#svg-panel') as HTMLElement;
  const svgBtn = container.querySelector('#svg-download-btn') as HTMLButtonElement;
  const artBadge = container.querySelector('#art-badge') as HTMLElement;
  const stage = container.querySelector('#svg-stage') as HTMLElement;
  const layerList = container.querySelector('#svg-layers-list') as HTMLElement;
  const srcBox = container.querySelector('#svg-source') as HTMLTextAreaElement;

  const paintCanvasArt = () => {
    const dims = getRatioDimensions(activeScene.aspectRatio);
    artCanvas.width = dims.width;
    artCanvas.height = dims.height;
    if (artCtx) {
      drawMotionFrame(artCtx, artCanvas.width, artCanvas.height, activeScene, 0.52, 2.4);
    }
  };

  const switchModeUI = (mode: 'canvas' | 'svg') => {
    artMode = mode;
    canvasWrap.classList.toggle('hidden', mode !== 'canvas');
    svgPanel.classList.toggle('hidden', mode !== 'svg');
    svgBtn.classList.toggle('hidden', mode !== 'svg');
    artBadge.textContent = mode === 'canvas' ? 'Scene Art' : 'Layered SVG';
  };

  const renderSvgInspector = () => {
    const clean = DOMPurify.sanitize(activeSvg, {
      USE_PROFILES: { svg: true },
      FORBID_TAGS: ['script', 'foreignObject'],
    });
    stage.innerHTML = clean;
    srcBox.value = clean;
    const svgEl = stage.querySelector('svg');
    if (!svgEl) return;
    svgEl.style.width = '100%';
    svgEl.style.height = 'auto';
    svgEl.style.maxHeight = '320px';

    const groups = Array.from(svgEl.querySelectorAll(':scope > g'));
    layerList.innerHTML =
      groups.length === 0
        ? `<div class="text-slate-400">No top-level &lt;g&gt; layers detected.</div>`
        : groups
            .map((g, i) => {
              const id = g.getAttribute('id') || `layer-${i + 1}`;
              const textEl = g.querySelector('text');
              return `<div class="sg-subtle rounded-lg p-2 flex flex-wrap items-center gap-2">
                <label class="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                  <input type="checkbox" checked data-toggle-layer="${i}" class="accent-[#2e7bff]" />
                  <span>${escapeHtml(id)}</span>
                </label>
                <input type="range" min="0" max="100" value="100" data-opacity-layer="${i}" class="w-16 accent-[#2e7bff]" title="Opacity" />
                ${
                  textEl
                    ? `<input type="text" value="${escapeHtml(textEl.textContent || '')}" data-edit-text="${i}" class="flex-1 min-w-[110px] px-2 py-1 rounded bg-slate-900/50 border border-slate-600/50 text-xs" />`
                    : ''
                }
                <button type="button" data-del-layer="${i}" class="px-1.5 py-0.5 rounded text-rose-300 hover:bg-rose-500/20 text-[10px] cursor-pointer">Remove</button>
              </div>`;
            })
            .join('');

    layerList.querySelectorAll('[data-toggle-layer]').forEach((chk) => {
      chk.addEventListener('change', (e) => {
        const el = groups[Number(chk.getAttribute('data-toggle-layer'))] as SVGGElement | undefined;
        if (el) el.style.display = (e.target as HTMLInputElement).checked ? '' : 'none';
      });
    });
    layerList.querySelectorAll('[data-opacity-layer]').forEach((rng) => {
      rng.addEventListener('input', (e) => {
        const el = groups[Number(rng.getAttribute('data-opacity-layer'))] as SVGGElement | undefined;
        if (el) el.style.opacity = String(Number((e.target as HTMLInputElement).value) / 100);
      });
    });
    layerList.querySelectorAll('[data-edit-text]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const t = groups[Number(inp.getAttribute('data-edit-text'))]?.querySelector('text');
        if (t) t.textContent = (e.target as HTMLInputElement).value;
      });
    });
    layerList.querySelectorAll('[data-del-layer]').forEach((del) => {
      del.addEventListener('click', () => {
        const el = groups[Number(del.getAttribute('data-del-layer'))];
        if (el) {
          el.remove();
          activeSvg = svgEl.outerHTML;
          renderSvgInspector();
        }
      });
    });
  };

  paintCanvasArt();
  renderSvgInspector();

  const doExportPng = (targetW: number, label: string) => {
    if (artMode === 'svg') {
      const svgEl = stage.querySelector('svg');
      if (svgEl) downloadSvgAsPng(svgEl, `singapore-ai-svg-${label}`, targetW);
    } else {
      downloadCanvasAsPng(artCanvas, `singapore-ai-scene-${label}`, targetW, activeScene);
    }
    ctx.toast(`Exported ${label.toUpperCase()} PNG`, 'ok');
  };

  container.querySelector('#art-png-1k')?.addEventListener('click', () => doExportPng(1280, '1k'));
  container.querySelector('#art-png-2k')?.addEventListener('click', () => doExportPng(2048, '2k'));
  container.querySelector('#art-png-4k')?.addEventListener('click', () => doExportPng(3840, '4k'));
  container.querySelector('#svg-download-btn')?.addEventListener('click', () => {
    const svgEl = stage.querySelector('svg');
    if (svgEl) exportTextFile(svgEl.outerHTML, 'singapore-ai-visual', 'svg');
  });
  container.querySelector('#svg-apply-btn')?.addEventListener('click', () => {
    activeSvg = srcBox.value;
    renderSvgInspector();
    ctx.toast('SVG sanitized and updated', 'ok');
  });

  container.querySelector('#img-gen-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = (container.querySelector('#img-prompt') as HTMLTextAreaElement).value.trim();
    const mode = (container.querySelector('#img-mode') as HTMLSelectElement).value;
    const aspectRatio = (container.querySelector('#img-ratio') as HTMLSelectElement).value as '16:9' | '1:1' | '9:16' | '4:3' | '3:2';
    const preset = (container.querySelector('#img-scene-preset') as HTMLSelectElement).value;
    const imageSize = (container.querySelector('#img-size') as HTMLSelectElement).value;
    const showText = (container.querySelector('#img-show-title') as HTMLInputElement).checked;
    const style = (container.querySelector('#img-style') as HTMLInputElement).value.trim();
    const box = container.querySelector('#img-result') as HTMLElement;
    const btn = container.querySelector('#img-submit-btn') as HTMLButtonElement;
    if (!prompt) {
      ctx.toast('Please enter a visual prompt first.', 'err');
      return;
    }

    btn.disabled = true;
    try {
      if (mode === 'canvas-art') {
        const chosenTheme: MotionThemeId =
          preset === 'auto' ? resolveMotionTheme(`${prompt} ${style}`) : (preset as MotionThemeId);
        activeScene = {
          ...activeScene,
          title: prompt.slice(0, 32),
          subtitle: style || 'Singapore AI · ApexNova Games',
          prompt: `${prompt} ${style}`,
          theme: chosenTheme,
          aspectRatio: aspectRatio === '4:3' || aspectRatio === '3:2' ? '16:9' : aspectRatio,
          showText,
        };
        // Ask backend AI for custom harmonious palette & crisp title quickly (fallback instantly if offline)
        box.textContent = 'Directing color palette & scene lighting...';
        try {
          const r = await fetch('/api/generate-motion-clip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: `${prompt} ${style}`.trim(), aspectRatio: activeScene.aspectRatio, duration: '10s' }),
          });
          if (r.ok) {
            const d = (await r.json()) as { scene?: MotionSceneSpec };
            if (d.scene) {
              activeScene = {
                ...d.scene,
                prompt: `${prompt} ${style}`,
                theme: preset === 'auto' ? resolveMotionTheme(`${prompt} ${style}`, d.scene.theme) : (preset as MotionThemeId),
                aspectRatio: activeScene.aspectRatio,
                showText,
              };
            }
          }
        } catch {
          // Keep instant local render
        }
        switchModeUI('canvas');
        paintCanvasArt();
        box.innerHTML = `<div class="text-emerald-300 font-semibold">✓ Rendered "${escapeHtml(activeScene.title)}" (${escapeHtml(activeScene.theme)}). Download in 1K, 2K, or 4K PNG above!</div>`;
        ctx.toast('Scene art rendered!', 'ok');
        return;
      }

      if (mode === 'instant-vector') {
        box.textContent = 'Generating detailed layered SVG artwork...';
        const res = await fetch('/api/generate-svg-visual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, aspectRatio, style }),
        });
        const data = (await res.json()) as { svgCode?: string; latencyMs?: number; model?: string; error?: string };
        if (!res.ok || !data.svgCode) throw new Error(data.error || `HTTP ${res.status}`);
        activeSvg = data.svgCode;
        switchModeUI('svg');
        renderSvgInspector();
        box.innerHTML = `<div class="text-emerald-300 font-semibold">✓ Generated layered SVG in ${((data.latencyMs || 0) / 1000).toFixed(1)}s. Edit layers, adjust opacity, or export PNG 4K / .SVG!</div>`;
        ctx.toast('Layered SVG ready!', 'ok');
        return;
      }

      box.textContent = 'Contacting cloud photorealistic image model (gemini-3.1-flash-lite-image / nano-banana-3)...';
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mode: 'image', imageSize, aspectRatio, style }),
      });
      const data = (await res.json()) as { imageUrl?: string; model?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.imageUrl) {
        box.innerHTML = `<div class="space-y-2 w-full"><img src="${escapeHtml(data.imageUrl)}" alt="Generated visual" class="rounded-lg w-full max-h-[380px] object-contain" /><a href="${escapeHtml(data.imageUrl)}" download="singapore-ai-image.png" class="inline-block px-3 py-1.5 rounded-lg bg-[#2e7bff] text-white text-xs font-semibold">Download Cloud Image (${escapeHtml(data.model || '')})</a></div>`;
        ctx.toast('Cloud photorealistic image ready!', 'ok');
      }
    } catch (err) {
      box.innerHTML = `<div class="text-amber-300 space-y-1"><div><strong>Cloud Unavailable:</strong> ${escapeHtml(err instanceof Error ? err.message : 'Generation failed')}</div><div class="text-[11px] text-[var(--text-secondary)]">Switch to <strong>Cinematic Scene Art</strong> or <strong>AI Layered SVG</strong> for instant working artwork.</div></div>`;
    } finally {
      btn.disabled = false;
    }
  });
}

export function renderVideoView(container: HTMLElement, ctx: ViewContext) {
  let activeScene: MotionSceneSpec = {
    title: 'Futuristic Singapore',
    subtitle: 'Marina Bay Skyline · 2188',
    prompt: 'Futuristic Singapore City night skyline with Marina Bay Sands, flying cars and mirror reflections',
    palette: ['#030612', '#0a1f45', '#173873', '#38bdf8', '#f43f5e'],
    theme: 'futuristic-city',
    particleCount: 85,
    speed: 1.15,
    captions: [
      { at: 0.0, text: 'Marina Bay Skyline Reimagined' },
      { at: 0.38, text: 'Aerial Spinners & Light-Rail Transit' },
      { at: 0.72, text: 'Singapore AI · ApexNova Games' },
    ],
    cameraZoom: true,
    durationSec: 10,
    aspectRatio: '16:9',
    showText: true,
  };

  let animFrameId: number | null = null;
  let playing = true;
  let elapsed = 0;
  let lastTs = performance.now();
  let lastAudioBlobUrl: string | null = null;

  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-5 sg-fade-up pb-10">
      <div class="space-y-1.5">
        <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Video, Music &amp; Live Voice</div>
        <h1 class="font-display text-2xl sm:text-3xl font-bold">Cinematic Video, Song &amp; Live Studio</h1>
        <p class="text-sm text-[var(--text-secondary)]">
          <strong>Instant Scene Video</strong> renders a full animated Marina Bay skyline, flying vehicles, reflections &amp; real soundtrack — downloads as <code>.webm</code>.
          <strong>Instant AI Song Synth</strong> generates real playable <code>.wav</code> music offline.
          Cloud photorealistic Omni Flash &amp; Lyria require a billing-enabled Gemini API key in Settings &gt; Secrets.
        </p>
      </div>

      <!-- Cinematic Video Builder -->
      <section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-4 border-[#2e7bff]/40">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-display font-bold text-lg">Instant Cinematic Scene Video</h2>
            <p class="text-xs text-[var(--text-secondary)]">Multi-layer parallax landmarks, moving light trails, mirror water reflections &amp; optional stereo soundtrack bundled in <code>.webm</code>.</p>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Live .webm + Audio</span>
        </div>

        <div class="grid lg:grid-cols-12 gap-4 items-start">
          <form id="motion-form" class="lg:col-span-4 space-y-3">
            <textarea id="motion-prompt" rows="2" placeholder="e.g., Futuristic Singapore City at night with flying cars..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm resize-none overflow-y-auto">Futuristic Singapore City</textarea>
            <div class="grid grid-cols-2 gap-2">
              <select id="motion-ratio" class="px-2.5 py-2 rounded-lg sg-subtle text-xs">
                <option value="16:9" selected>16:9 Landscape</option>
                <option value="9:16">9:16 Vertical</option>
                <option value="1:1">1:1 Square</option>
              </select>
              <select id="motion-dur" class="px-2.5 py-2 rounded-lg sg-subtle text-xs">
                <option value="5s">5 seconds</option>
                <option value="10s" selected>10 seconds</option>
                <option value="15s">15 seconds</option>
              </select>
            </div>
            <select id="motion-theme-override" class="w-full px-2.5 py-2 rounded-lg sg-subtle text-xs">
              <option value="auto" selected>Scene: Auto-Match Prompt</option>
              <option value="futuristic-city">Futuristic Singapore Skyline</option>
              <option value="cosmos">Cosmos &amp; Ringed Planet</option>
              <option value="aurora">Aurora Mountains</option>
              <option value="sunrise">Golden Sunset Skyline</option>
              <option value="ocean">Twilight Ocean Waves</option>
            </select>
            <div class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="motion-show-text" type="checkbox" checked class="accent-[#2e7bff]" /> Titles &amp; captions</label>
              <label class="inline-flex items-center gap-1.5 cursor-pointer"><input id="motion-with-audio" type="checkbox" checked class="accent-[#2e7bff]" /> Include music in .webm</label>
            </div>
            <button type="submit" id="motion-gen-btn" class="an-btn-primary w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer">Direct &amp; Play Scene</button>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" id="motion-play-toggle" class="py-2 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Pause</button>
              <button type="button" id="motion-restart" class="py-2 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Replay</button>
            </div>
            <button type="button" id="motion-record-btn" class="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">Record &amp; Download .webm Video</button>
            <div id="motion-status" class="text-xs text-[var(--text-secondary)] leading-relaxed">Playing live Futuristic Singapore skyline preview.</div>
          </form>

          <div class="lg:col-span-8 space-y-2">
            <div class="rounded-xl overflow-hidden border border-slate-700/70 bg-[#030612] flex items-center justify-center">
              <canvas id="motion-canvas" width="960" height="540" class="w-full max-h-[420px] object-contain block"></canvas>
            </div>
            <div class="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div id="motion-progress" class="h-full bg-gradient-to-r from-[#2e7bff] via-sky-400 to-rose-500" style="width: 0%"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- Instant AI Song & Soundtrack Generator (Works Now Offline!) -->
      <section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-display font-bold text-lg">Instant Song &amp; Soundtrack Composer (.WAV)</h2>
            <p class="text-xs text-[var(--text-secondary)]">Renders real multi-track stereo music (drums, bass, chord pads, arpeggio) directly in your browser. Zero paid API needed. (Instrumental synth — for AI vocals, connect a billing key for Lyria below.)</p>
          </div>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Live .WAV Export</span>
        </div>
        <form id="synth-form" class="grid sm:grid-cols-12 gap-2.5 items-center">
          <input id="synth-prompt" type="text" value="Futuristic Singapore night drive synthwave" placeholder="Describe mood or style (e.g., Chill lo-fi rain, Epic cinematic trailer, EDM drop)..." class="sm:col-span-6 px-3.5 py-2.5 rounded-xl sg-subtle text-sm" />
          <select id="synth-genre" class="sm:col-span-2 px-2.5 py-2.5 rounded-xl sg-subtle text-xs font-medium">
            <option value="synthwave" selected>Synthwave</option>
            <option value="cinematic">Cinematic</option>
            <option value="lofi">Lo-Fi Chill</option>
            <option value="edm">EDM Pulse</option>
            <option value="ambient">Ambient</option>
          </select>
          <select id="synth-dur" class="sm:col-span-2 px-2.5 py-2.5 rounded-xl sg-subtle text-xs font-medium">
            <option value="12">12 sec</option>
            <option value="20" selected>20 sec</option>
            <option value="32">32 sec</option>
          </select>
          <button type="submit" id="synth-btn" class="sm:col-span-2 py-2.5 rounded-xl bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">Compose .WAV</button>
        </form>
        <div id="synth-out" class="hidden sg-subtle rounded-xl p-4 space-y-3">
          <div id="synth-meta" class="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold"></div>
          <div id="synth-wave" class="flex items-end gap-[2px] h-14 w-full"></div>
          <div class="flex flex-wrap items-center gap-3">
            <audio id="synth-audio" controls class="flex-1 min-w-[220px] h-9"></audio>
            <a id="synth-dl" download="singapore-ai-track.wav" class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">Download .WAV</a>
          </div>
        </div>
      </section>

      <div class="grid lg:grid-cols-2 gap-5">
        <!-- Cloud Photorealistic Video -->
        <section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 class="font-display font-bold text-lg">Cloud Photorealistic Video (Omni Flash)</h2>
          <form id="vid-form" class="space-y-3">
            <textarea id="vid-prompt" rows="2" placeholder="e.g., Aerial twilight glide over Singapore Marina Bay reflecting city lights..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm resize-none"></textarea>
            <div class="grid grid-cols-2 gap-2">
              <select id="vid-ratio" class="px-3 py-2 rounded-lg sg-subtle text-xs"><option value="16:9">16:9 Landscape</option><option value="9:16">9:16 Portrait</option></select>
              <select id="vid-dur" class="px-3 py-2 rounded-lg sg-subtle text-xs"><option value="5s">5 seconds</option><option value="10s" selected>10 seconds</option><option value="15s">15 seconds</option></select>
            </div>
            <button type="submit" class="w-full py-2.5 rounded-xl sg-subtle border border-[#2e7bff]/40 text-sm font-semibold cursor-pointer">Generate Cloud Video (Billing Key Req.)</button>
          </form>
          <div id="vid-out" class="sg-subtle rounded-xl p-3.5 text-xs text-[var(--text-secondary)]">
            Requires a billing-enabled <code>GEMINI_API_KEY</code> in Settings &gt; Secrets. Free Tier quota is <code>0</code> for Omni Flash.
          </div>
        </section>

        <!-- Cloud Music Generation -->
        <section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 class="font-display font-bold text-lg">Cloud AI Vocal Song (Lyria)</h2>
          <form id="mus-form" class="space-y-3">
            <textarea id="mus-prompt" rows="2" placeholder="e.g., Full-length upbeat cinematic pop song inspired by Marina Bay at dusk..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm resize-none"></textarea>
            <select id="mus-model" class="w-full px-3 py-2 rounded-lg sg-subtle text-xs">
              <option value="lyria-3-clip-preview">lyria-3-clip-preview (30s clip)</option>
              <option value="lyria-4">lyria-4 (Full-length song)</option>
            </select>
            <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer">Compose Cloud Song (Billing Key Req.)</button>
          </form>
          <div id="mus-out" class="sg-subtle rounded-xl p-3.5 text-xs text-[var(--text-secondary)]">
            Requires a billing-enabled <code>GEMINI_API_KEY</code> in Settings &gt; Secrets. Free Tier quota is <code>0</code> for Lyria.
          </div>
        </section>

        <!-- Live Audio / Translation -->
        <section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-3 lg:col-span-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="font-display font-bold text-lg">Live Voice, Speech Translation &amp; Transcription</h2>
              <p class="text-xs text-[var(--text-secondary)]">WebSocket bridge at <code>/ws/live</code> (16kHz PCM mic → 24kHz audio playback). Hindi, English, Mandarin, Malay, Tamil &amp; 70+ languages.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <select id="live-mode" class="px-2.5 py-1.5 rounded-lg sg-subtle text-xs">
                <option value="translate">Live Speech-to-Speech Translation</option>
                <option value="voice">Live Voice Conversation (gemini-4-live)</option>
                <option value="transcribe">Live Transcription</option>
              </select>
              <select id="live-lang" class="px-2.5 py-1.5 rounded-lg sg-subtle text-xs">
                <option value="hi">Target: Hindi (hi)</option>
                <option value="en">Target: English (en)</option>
                <option value="zh">Target: Mandarin (zh)</option>
                <option value="ms">Target: Malay (ms)</option>
                <option value="ta">Target: Tamil (ta)</option>
              </select>
              <button id="live-toggle" class="px-4 py-1.5 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">Start Live Session</button>
            </div>
          </div>
          <div id="live-log" class="sg-subtle rounded-xl p-4 text-xs font-mono-code min-h-[82px] whitespace-pre-wrap text-[var(--text-secondary)]">Ready. Click Start Live Session to request microphone permission and open /ws/live.</div>
        </section>
      </div>
    </div>
  `;

  const canvas = container.querySelector('#motion-canvas') as HTMLCanvasElement;
  const ctx2d = canvas.getContext('2d');
  const progressBar = container.querySelector('#motion-progress') as HTMLElement;
  const motionStatus = container.querySelector('#motion-status') as HTMLElement;
  const playToggle = container.querySelector('#motion-play-toggle') as HTMLButtonElement;

  const applyCanvasSize = (ratio: '16:9' | '9:16' | '1:1') => {
    const dims = getRatioDimensions(ratio);
    canvas.width = dims.width;
    canvas.height = dims.height;
  };

  const renderOnce = (timeSec: number) => {
    const prog = Math.min(1, elapsed / activeScene.durationSec);
    if (ctx2d) {
      drawMotionFrame(ctx2d, canvas.width, canvas.height, activeScene, prog, timeSec);
    }
    progressBar.style.width = `${(prog * 100).toFixed(1)}%`;
  };

  const loop = (now: number) => {
    if (!playing || !document.body.contains(canvas)) {
      if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
      return;
    }
    const deltaMs = now - lastTs;
    if (deltaMs >= 30) {
      const dt = Math.min(0.08, deltaMs / 1000);
      lastTs = now;
      elapsed = (elapsed + dt) % activeScene.durationSec;
      renderOnce(now / 1000);
    }
    animFrameId = requestAnimationFrame(loop);
  };

  const startLoop = () => {
    if (animFrameId !== null) return;
    lastTs = performance.now();
    animFrameId = requestAnimationFrame(loop);
  };

  startLoop();

  playToggle.addEventListener('click', () => {
    playing = !playing;
    playToggle.textContent = playing ? 'Pause' : 'Play';
    if (playing) startLoop();
    else if (animFrameId !== null) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
      renderOnce(elapsed);
    }
  });

  container.querySelector('#motion-restart')?.addEventListener('click', () => {
    elapsed = 0;
    playing = true;
    playToggle.textContent = 'Pause';
    renderOnce(0);
    startLoop();
  });

  container.querySelector('#motion-show-text')?.addEventListener('change', (e) => {
    activeScene.showText = (e.target as HTMLInputElement).checked;
    if (!playing) renderOnce(elapsed);
  });

  container.querySelector('#motion-theme-override')?.addEventListener('change', (e) => {
    const val = (e.target as HTMLSelectElement).value;
    if (val === 'auto') {
      activeScene.theme = resolveMotionTheme(activeScene.prompt || activeScene.title);
    } else {
      activeScene.theme = val as MotionThemeId;
    }
    if (!playing) renderOnce(elapsed);
  });

  container.querySelector('#motion-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = (container.querySelector('#motion-prompt') as HTMLTextAreaElement).value.trim();
    const aspectRatio = (container.querySelector('#motion-ratio') as HTMLSelectElement).value as '16:9' | '9:16' | '1:1';
    const duration = (container.querySelector('#motion-dur') as HTMLSelectElement).value as '5s' | '10s' | '15s';
    const override = (container.querySelector('#motion-theme-override') as HTMLSelectElement).value;
    const showText = (container.querySelector('#motion-show-text') as HTMLInputElement).checked;
    const btn = container.querySelector('#motion-gen-btn') as HTMLButtonElement;
    if (!prompt) {
      ctx.toast('Enter a scene prompt first.', 'err');
      return;
    }
    btn.disabled = true;
    motionStatus.textContent = 'Directing cinematic scene via Singapore AI...';
    try {
      const res = await fetch('/api/generate-motion-clip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspectRatio, duration }),
      });
      const data = (await res.json()) as { scene?: MotionSceneSpec; latencyMs?: number; error?: string };
      if (!res.ok || !data.scene) throw new Error(data.error || `HTTP ${res.status}`);
      const theme = override === 'auto' ? resolveMotionTheme(prompt, data.scene.theme) : (override as MotionThemeId);
      activeScene = { ...data.scene, prompt, theme, aspectRatio, showText };
      applyCanvasSize(activeScene.aspectRatio);
      elapsed = 0;
      playing = true;
      playToggle.textContent = 'Pause';
      startLoop();
      motionStatus.textContent = `✓ Playing "${activeScene.title}" (${activeScene.theme}, ${activeScene.durationSec}s) in ${((data.latencyMs || 0) / 1000).toFixed(1)}s.`;
      ctx.toast('Cinematic scene ready!', 'ok');
    } catch (err) {
      // Instant local director fallback so user never gets blocked
      activeScene = {
        ...activeScene,
        title: prompt.slice(0, 32),
        subtitle: 'Singapore AI · ApexNova Games',
        prompt,
        theme: override === 'auto' ? resolveMotionTheme(prompt) : (override as MotionThemeId),
        aspectRatio,
        durationSec: duration === '5s' ? 5 : duration === '15s' ? 15 : 10,
        showText,
      };
      applyCanvasSize(activeScene.aspectRatio);
      elapsed = 0;
      playing = true;
      startLoop();
      motionStatus.textContent = `Rendered locally (${activeScene.theme}) — AI caption note: ${err instanceof Error ? err.message : 'offline'}`;
    } finally {
      btn.disabled = false;
    }
  });

  // Record .webm WITH optional live procedural synth audio!
  container.querySelector('#motion-record-btn')?.addEventListener('click', async () => {
    const recBtn = container.querySelector('#motion-record-btn') as HTMLButtonElement;
    const withAudio = (container.querySelector('#motion-with-audio') as HTMLInputElement).checked;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      ctx.toast('Your browser does not support MediaRecorder .webm export.', 'err');
      return;
    }
    recBtn.disabled = true;
    try {
      const videoStream = canvas.captureStream(30);
      let combinedStream = videoStream;
      let audioCtx: AudioContext | null = null;
      let srcNode: AudioBufferSourceNode | null = null;

      if (withAudio) {
        motionStatus.textContent = 'Composing soundtrack for .webm video...';
        const spec = inferSongSpecFromPrompt(activeScene.prompt || activeScene.title, undefined, activeScene.durationSec);
        const { blob } = await renderProceduralSongWav(spec);
        const buf = await blob.arrayBuffer();
        audioCtx = new AudioContext();
        const decoded = await audioCtx.decodeAudioData(buf);
        const dest = audioCtx.createMediaStreamDestination();
        srcNode = audioCtx.createBufferSource();
        srcNode.buffer = decoded;
        srcNode.connect(dest);
        combinedStream = new MediaStream([
          ...videoStream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);
      }

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
      const recorder = new MediaRecorder(combinedStream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        try { srcNode?.stop(); } catch { /* ignore */ }
        audioCtx?.close().catch(() => {});
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `singapore-ai-cinema-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        recBtn.disabled = false;
        recBtn.textContent = 'Record & Download .webm Video';
        motionStatus.textContent = withAudio
          ? '✓ Video + stereo soundtrack downloaded as .webm!'
          : '✓ Video downloaded as .webm!';
        ctx.toast('.webm video saved!', 'ok');
      };

      elapsed = 0;
      playing = true;
      startLoop();
      recBtn.textContent = `Recording ${activeScene.durationSec}s...`;
      motionStatus.textContent = `Recording ${activeScene.durationSec}s HD scene${withAudio ? ' + stereo soundtrack' : ''}...`;
      recorder.start();
      srcNode?.start(0);
      setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, activeScene.durationSec * 1000);
    } catch (err) {
      recBtn.disabled = false;
      recBtn.textContent = 'Record & Download .webm Video';
      ctx.toast(err instanceof Error ? err.message : 'Recording failed', 'err');
    }
  });

  // Instant Song & Soundtrack Composer (.wav)
  container.querySelector('#synth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = (container.querySelector('#synth-prompt') as HTMLInputElement).value.trim() || 'Futuristic Singapore night';
    const genre = (container.querySelector('#synth-genre') as HTMLSelectElement).value as SynthGenre;
    const duration = Number((container.querySelector('#synth-dur') as HTMLSelectElement).value) || 20;
    const btn = container.querySelector('#synth-btn') as HTMLButtonElement;
    const out = container.querySelector('#synth-out') as HTMLElement;
    const meta = container.querySelector('#synth-meta') as HTMLElement;
    const wave = container.querySelector('#synth-wave') as HTMLElement;
    const audio = container.querySelector('#synth-audio') as HTMLAudioElement;
    const dl = container.querySelector('#synth-dl') as HTMLAnchorElement;

    btn.disabled = true;
    btn.textContent = 'Rendering...';
    try {
      const spec = inferSongSpecFromPrompt(prompt, genre, duration);
      const { url, peaks } = await renderProceduralSongWav(spec);
      if (lastAudioBlobUrl) URL.revokeObjectURL(lastAudioBlobUrl);
      lastAudioBlobUrl = url;
      out.classList.remove('hidden');
      meta.innerHTML = `<span>${escapeHtml(spec.title)}</span><span class="text-sky-400">${escapeHtml(spec.mood)} · ${spec.bpm} BPM · ${spec.durationSec}s Stereo WAV</span>`;
      wave.innerHTML = peaks
        .map((p, idx) => `<div class="flex-1 rounded-t bg-gradient-to-t from-[#2e7bff] to-sky-300" style="height:${Math.max(12, Math.round(p * 100))}%;opacity:${0.55 + (idx % 2) * 0.4}"></div>`)
        .join('');
      audio.src = url;
      dl.href = url;
      dl.download = `singapore-ai-${spec.genre}-${spec.bpm}bpm.wav`;
      ctx.toast('Stereo .WAV track composed!', 'ok');
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : 'Audio render failed', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Compose .WAV';
    }
  });

  // Cloud Paid Video
  container.querySelector('#vid-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = (container.querySelector('#vid-prompt') as HTMLTextAreaElement).value.trim();
    const aspectRatio = (container.querySelector('#vid-ratio') as HTMLSelectElement).value;
    const duration = (container.querySelector('#vid-dur') as HTMLSelectElement).value;
    const out = container.querySelector('#vid-out') as HTMLElement;
    if (!prompt) return;
    out.textContent = 'Checking cloud gemini-omni-1.2-flash...';
    try {
      const res = await fetch('/api/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspectRatio, duration }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || `HTTP ${res.status}`);
      }
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('video/')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        out.innerHTML = `<video src="${url}" controls class="w-full rounded-lg"></video>`;
      } else {
        const d = (await res.json()) as { videoUrl?: string };
        out.innerHTML = d.videoUrl ? `<video src="${escapeHtml(d.videoUrl)}" controls class="w-full rounded-lg"></video>` : 'No video returned.';
      }
    } catch (err) {
      out.innerHTML = `<span class="text-amber-300">${escapeHtml(err instanceof Error ? err.message : 'Video failed')}</span>`;
    }
  });

  // Cloud Paid Music
  container.querySelector('#mus-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const prompt = (container.querySelector('#mus-prompt') as HTMLTextAreaElement).value.trim();
    const model = (container.querySelector('#mus-model') as HTMLSelectElement).value;
    const out = container.querySelector('#mus-out') as HTMLElement;
    if (!prompt) return;
    out.textContent = `Requesting song from ${model}...`;
    try {
      const res = await fetch('/api/generate-music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, model }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      out.innerHTML = `<audio src="${url}" controls class="w-full"></audio>`;
    } catch (err) {
      out.innerHTML = `<span class="text-amber-300">${escapeHtml(err instanceof Error ? err.message : 'Music generation failed')}</span>`;
    }
  });

  // Live Voice / Translation WS
  let activeWs: WebSocket | null = null;
  let activeStream: MediaStream | null = null;
  const toggleBtn = container.querySelector('#live-toggle') as HTMLButtonElement;
  const logBox = container.querySelector('#live-log') as HTMLElement;

  const stopLive = () => {
    activeWs?.close();
    activeWs = null;
    activeStream?.getTracks().forEach((t) => t.stop());
    activeStream = null;
    toggleBtn.textContent = 'Start Live Session';
  };

  toggleBtn.addEventListener('click', async () => {
    if (activeWs) {
      stopLive();
      logBox.textContent += '\n[Session closed]';
      return;
    }
    const mode = (container.querySelector('#live-mode') as HTMLSelectElement).value;
    const targetLang = (container.querySelector('#live-lang') as HTMLSelectElement).value;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    logBox.textContent = `Connecting to /ws/live?mode=${mode}&targetLang=${targetLang}...`;

    try {
      const ws = new WebSocket(`${proto}//${location.host}/ws/live?mode=${encodeURIComponent(mode)}&targetLang=${encodeURIComponent(targetLang)}`);
      activeWs = ws;
      toggleBtn.textContent = 'Stop Live Session';

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            ready?: boolean;
            error?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            transcript?: string;
          };
          if (msg.error) {
            logBox.textContent += `\n[Error] ${msg.error}`;
            stopLive();
          } else if (msg.ready) {
            logBox.textContent += `\n[Connected] Live ${mode} session ready. Speak into your microphone.`;
          } else if (msg.inputTranscript) {
            logBox.textContent += `\nYou: ${msg.inputTranscript}`;
          } else if (msg.outputTranscript) {
            logBox.textContent += `\nAI: ${msg.outputTranscript}`;
          } else if (msg.transcript) {
            logBox.textContent += `\n${msg.transcript}`;
          }
        } catch {
          // ignore
        }
      };
      ws.onerror = () => {
        logBox.textContent += '\n[WebSocket error]';
        stopLive();
      };
      ws.onclose = () => {
        toggleBtn.textContent = 'Start Live Session';
      };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStream = stream;
      const inCtx = new AudioContext({ sampleRate: 16000 });
      const src = inCtx.createMediaStreamSource(stream);
      const proc = inCtx.createScriptProcessor(4096, 1, 1);
      src.connect(proc);
      proc.connect(inCtx.destination);
      proc.onaudioprocess = (ev) => {
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
        const float = ev.inputBuffer.getChannelData(0);
        const int16 = new Int16Array(float.length);
        for (let i = 0; i < float.length; i++) {
          int16[i] = Math.max(-1, Math.min(1, float[i])) * 32767;
        }
        const bytes = new Uint8Array(int16.buffer);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        activeWs.send(JSON.stringify({ audio: btoa(bin) }));
      };
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : 'Microphone or Live API unavailable', 'err');
      stopLive();
    }
  });
}
