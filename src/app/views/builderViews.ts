import { escapeHtml, uid } from '../../lib/coreUtils';
import {
  exportChatArchiveZip,
  exportChatToPDF,
  exportProjectZip,
  exportTextFile,
  exportToCSV,
  exportToDOCX,
  exportToPDF,
  exportToXLSX,
} from '../../lib/exportDoc';
import { BUILT_IN_GAMES } from '../../lib/sampleGames';
import { getActiveConversation, savePersisted } from '../state';
import { renderMarkdownSafe, type ViewContext } from './coreViews';

let currentAppProject: { name: string; description: string; files: Record<string, string> } = {
  name: 'Singapore MRT Explorer Pro',
  description: 'Interactive transit explorer with search, color-coded line tabs, interchanges, and live trip estimates.',
  files: {
    'index.html': `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Inter,system-ui,sans-serif;background:radial-gradient(circle at 20% 0%,#0f295c,#040814);color:#f8fafc;min-height:100vh;padding:20px}
  .wrap{max-width:680px;margin:0 auto;display:grid;gap:14px}
  .hero{background:linear-gradient(135deg,#0c234d,#1e3a8a);border:1px solid rgba(56,189,248,.35);border-radius:18px;padding:20px}
  .badge{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#7dd3fc;font-weight:700}
  h1{font-size:24px;margin:4px 0 6px}
  .sub{color:#cbd5e1;font-size:13px}
  .tabs{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
  .tab{border:none;border-radius:999px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;color:#fff;opacity:.75;transition:.15s}
  .tab.active,.tab:hover{opacity:1;transform:translateY(-1px);box-shadow:0 4px 16px rgba(0,0,0,.35)}
  .search{width:100%;padding:11px 14px;border-radius:12px;border:1px solid rgba(148,163,184,.25);background:rgba(15,23,42,.85);color:#fff;font-size:14px;outline:none}
  .card{background:rgba(15,23,42,.72);backdrop-filter:blur(8px);border:1px solid rgba(148,163,184,.2);border-radius:16px;padding:16px;display:grid;gap:10px}
  .stations{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
  .stn{background:#0b1326;border:1px solid rgba(148,163,184,.18);border-radius:10px;padding:9px 11px;font-size:12px;font-weight:600;display:flex;justify-content:space-between;align-items:center}
  .ic{font-size:9px;background:#f43f5e;color:#fff;padding:2px 6px;border-radius:999px}
  .est{font-size:12px;color:#7dd3fc;background:rgba(46,123,255,.12);border:1px solid rgba(56,189,248,.28);padding:10px 12px;border-radius:10px}
</style></head>
<body>
  <div class="wrap">
    <div class="hero">
      <div class="badge">Singapore AI · Live App Preview</div>
      <h1>Singapore MRT Explorer</h1>
      <p class="sub">Pick a rail line or filter hubs to inspect interchanges and approximate cross-city ride times.</p>
      <div class="tabs" id="tabs"></div>
    </div>
    <input class="search" id="q" placeholder="Filter stations (e.g., Marina Bay, Orchard, Bugis, Bayfront)..." />
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <strong id="lineTitle" style="font-size:16px"></strong>
        <span id="lineMeta" style="font-size:12px;color:#94a3b8"></span>
      </div>
      <div class="stations" id="list"></div>
      <div class="est" id="est"></div>
    </div>
  </div>
<script>
const lines={
  NSL:{name:'North-South Line',color:'#d42e12',span:'Jurong East ↔ Marina South Pier · ~52 min end-to-end',stops:[['Jurong East',1],['Bishan',1],['Orchard',1],['Dhoby Ghaut',1],['City Hall',1],['Raffles Place',1],['Marina Bay',1],['Marina South Pier',0]]},
  EWL:{name:'East-West Line',color:'#009645',span:'Tuas Link ↔ Pasir Ris / Changi · ~60 min core',stops:[['Jurong East',1],['Buona Vista',1],['Outram Park',1],['Raffles Place',1],['Bugis',1],['Paya Lebar',1],['Tanah Merah',1],['Changi Airport',0]]},
  CCL:{name:'Circle Line',color:'#d97706',span:'Orbital Ring · Connects 5 radial lines',stops:[['HarbourFront',1],['Buona Vista',1],['Botanic Gardens',1],['Bishan',1],['Serangoon',1],['Paya Lebar',1],['Promenade',1],['Marina Bay',1]]},
  DTL:{name:'Downtown Line',color:'#005ec4',span:'Bukit Panjang ↔ Expo · Bayfront core',stops:[['Botanic Gardens',1],['Newton',1],['Little India',1],['Bugis',1],['Chinatown',1],['Bayfront',1],['Promenade',1],['Expo',1]]},
  TEL:{name:'Thomson-East Coast',color:'#9d5b25',span:'Woodlands North ↔ Bayshore · Direct Gardens access',stops:[['Woodlands',1],['Caldecott',1],['Orchard',1],['Outram Park',1],['Maxwell',0],['Marina Bay',1],['Gardens by the Bay',0],['Bayshore',0]]}
};
let cur='NSL';
const tabs=document.getElementById('tabs');
Object.entries(lines).forEach(([k,v])=>{
  const b=document.createElement('button');b.className='tab'+(k===cur?' active':'');b.style.background=v.color;b.textContent=k;
  b.onclick=()=>{cur=k;document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));b.classList.add('active');render()};
  tabs.appendChild(b);
});
function render(){
  const q=document.getElementById('q').value.trim().toLowerCase();
  const l=lines[cur];
  document.getElementById('lineTitle').textContent=l.name+' ('+cur+')';
  document.getElementById('lineMeta').textContent=l.span;
  const shown=l.stops.filter(s=>!q||s[0].toLowerCase().includes(q));
  document.getElementById('list').innerHTML=shown.length?shown.map(([n,ic])=>'<div class="stn"><span>'+n+'</span>'+(ic?'<span class="ic">IC</span>':'')+'</div>').join(''):'<div style="color:#94a3b8;font-size:13px">No matching stops on '+cur+'.</div>';
  document.getElementById('est').textContent='Tip: Tap SimplyGo contactless card/phone at fare gates. Verify live service updates on lta.gov.sg.';
}
document.getElementById('q').addEventListener('input',render);
render();
</script>
</body></html>`,
    'README.md': '# Singapore MRT Explorer Pro\n\nGenerated inside Singapore AI App Builder by ApexNova Games.\nOpen `index.html` in any browser to run locally.',
  },
};

export function renderAppsView(container: HTMLElement, ctx: ViewContext) {
  const fileNames = Object.keys(currentAppProject.files);
  let activeFile = fileNames[0] || 'index.html';

  const draw = () => {
    const names = Object.keys(currentAppProject.files);
    if (!currentAppProject.files[activeFile]) activeFile = names[0];

    container.innerHTML = `
      <div class="max-w-7xl mx-auto space-y-5 sg-fade-up pb-10">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">AI Development Studio</div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Application &amp; Website Builder</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400">Generates real multi-file web projects, isolated sandbox preview, live code editor, and ZIP export.</p>
          </div>
          <div class="flex gap-2">
            <button id="app-save-btn" class="px-3.5 py-2 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Save Project</button>
            <button id="app-zip-btn" class="px-4 py-2 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">Download ZIP</button>
          </div>
        </div>

        <form id="app-gen-form" class="sg-surface rounded-xl p-4 flex flex-col sm:flex-row gap-2.5">
          <input id="app-prompt" type="text" placeholder="Describe the app/website to build (e.g. 'Singapore hawker food budget tracker with tabs and dark mode')..." class="flex-1 px-3.5 py-2.5 rounded-lg sg-subtle text-sm" />
          <select id="app-type" class="px-3 py-2.5 rounded-lg sg-subtle text-xs font-medium">
            <option>Business Website</option>
            <option>Dashboard</option>
            <option>Tourism App</option>
            <option>Online Store</option>
            <option>Productivity Tool</option>
            <option>Educational App</option>
          </select>
          <button type="submit" id="app-gen-btn" class="px-5 py-2.5 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-sm font-semibold cursor-pointer shrink-0">Generate App</button>
        </form>

        <div id="app-status" class="text-xs text-slate-500 px-1">Project: <strong>${escapeHtml(currentAppProject.name)}</strong> — ${escapeHtml(currentAppProject.description)}</div>

        <div class="grid lg:grid-cols-12 gap-4 min-h-[500px]">
          <!-- File Explorer -->
          <aside class="lg:col-span-2 sg-surface rounded-xl p-3 space-y-1">
            <div class="text-[11px] uppercase tracking-wider text-slate-500 mb-2">Files</div>
            ${names
              .map(
                (f) => `<button data-file="${escapeHtml(f)}" class="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-mono-code truncate cursor-pointer ${f === activeFile ? 'bg-[#2e7bff]/20 text-sky-400 border border-[#2e7bff]/40' : 'hover:bg-slate-800/40'}">${escapeHtml(f)}</button>`,
              )
              .join('')}
          </aside>

          <!-- Editor -->
          <section class="lg:col-span-5 sg-surface rounded-xl p-3 flex flex-col gap-2">
            <div class="flex justify-between items-center text-xs">
              <span class="font-mono-code font-semibold">${escapeHtml(activeFile)}</span>
              <button id="app-apply-preview" class="px-2.5 py-1 rounded bg-slate-800 text-white text-[11px] cursor-pointer">Update Preview</button>
            </div>
            <textarea id="app-editor" class="flex-1 min-h-[380px] w-full rounded-lg bg-slate-950 text-slate-100 border border-slate-700 p-3 font-mono-code text-xs leading-relaxed resize-none">${escapeHtml(currentAppProject.files[activeFile] || '')}</textarea>
          </section>

          <!-- Sandboxed Preview -->
          <section class="lg:col-span-5 sg-surface rounded-xl p-3 flex flex-col gap-2">
            <div class="text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
              <span>Live Preview</span>
              <div class="flex items-center gap-1">
                <button type="button" id="app-vp-desk" class="px-2 py-0.5 rounded sg-subtle text-[10px] font-semibold cursor-pointer">Desktop</button>
                <button type="button" id="app-vp-mob" class="px-2 py-0.5 rounded sg-subtle text-[10px] font-semibold cursor-pointer">Mobile</button>
              </div>
            </div>
            <div class="flex-1 flex justify-center bg-slate-950/60 rounded-lg p-1 overflow-auto">
              <iframe id="app-iframe" sandbox="allow-scripts" title="App Preview" class="min-h-[420px] w-full rounded-lg bg-[#040814] border border-slate-700/50 transition-all"></iframe>
            </div>
          </section>
        </div>
      </div>
    `;

    const iframe = container.querySelector('#app-iframe') as HTMLIFrameElement;
    iframe.srcdoc = currentAppProject.files['index.html'] || '<html><body>No index.html found.</body></html>';

    container.querySelector('#app-vp-desk')?.addEventListener('click', () => {
      iframe.style.width = '100%';
    });
    container.querySelector('#app-vp-mob')?.addEventListener('click', () => {
      iframe.style.width = '375px';
    });

    const editor = container.querySelector('#app-editor') as HTMLTextAreaElement;
    editor.addEventListener('input', () => {
      currentAppProject.files[activeFile] = editor.value;
    });

    container.querySelector('#app-apply-preview')?.addEventListener('click', () => {
      iframe.srcdoc = currentAppProject.files['index.html'] || '';
      ctx.toast('Preview updated', 'ok');
    });

    container.querySelectorAll('[data-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFile = btn.getAttribute('data-file') || 'index.html';
        draw();
      });
    });

    container.querySelector('#app-zip-btn')?.addEventListener('click', () => {
      exportProjectZip(currentAppProject.name, currentAppProject.files);
      ctx.toast('Downloaded ZIP bundle', 'ok');
    });

    container.querySelector('#app-save-btn')?.addEventListener('click', () => {
      ctx.state.projects.unshift({
        id: uid('proj'),
        kind: 'app',
        title: currentAppProject.name,
        summary: currentAppProject.description,
        payload: JSON.stringify(currentAppProject),
        createdAt: new Date().toISOString(),
      });
      savePersisted(ctx.state);
      ctx.toast('Project saved to workspace history', 'ok');
    });

    container.querySelector('#app-gen-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prompt = (container.querySelector('#app-prompt') as HTMLInputElement).value.trim();
      const appType = (container.querySelector('#app-type') as HTMLSelectElement).value;
      const status = container.querySelector('#app-status') as HTMLElement;
      const btn = container.querySelector('#app-gen-btn') as HTMLButtonElement;
      if (!prompt) return;
      btn.disabled = true;
      btn.textContent = 'Building...';
      status.textContent = 'Generating multi-file application via Model Router...';
      try {
        const res = await fetch('/api/build-app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, appType }),
        });
        const data = (await res.json()) as {
          project?: { name: string; description: string; files: Record<string, string> };
          error?: string;
        };
        if (!res.ok || !data.project) throw new Error(data.error || 'Build failed');
        currentAppProject = data.project;
        activeFile = 'index.html';
        ctx.toast(`Built "${currentAppProject.name}"`, 'ok');
        draw();
      } catch (err) {
        status.innerHTML = `<span class="text-rose-400">${escapeHtml(err instanceof Error ? err.message : 'App build error')}</span>`;
        btn.disabled = false;
        btn.textContent = 'Generate App';
      }
    });
  };

  draw();
}

let activeGame = { ...BUILT_IN_GAMES[0] };

export function renderGamesView(container: HTMLElement, ctx: ViewContext) {
  const draw = () => {
    container.innerHTML = `
      <div class="max-w-6xl mx-auto space-y-5 sg-fade-up pb-10">
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">ApexNova Game Engine</div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">AI Game Development Studio</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400">Play 3 signature Singapore browser games immediately or describe a new HTML5 game to generate &amp; export.</p>
          </div>
          <button id="game-export-btn" class="px-4 py-2 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">Export .HTML Game</button>
        </div>

        <!-- Preset Playable Games -->
        <div class="grid sm:grid-cols-3 gap-3">
          ${BUILT_IN_GAMES.map(
            (g) => `<button data-pick-game="${g.id}" class="sg-surface rounded-xl p-4 text-left cursor-pointer transition ${activeGame.id === g.id ? 'border-[#2e7bff] bg-[#2e7bff]/10' : 'hover:border-[#2e7bff]/50'}">
              <div class="text-[11px] uppercase tracking-wider text-sky-400 font-semibold">${escapeHtml(g.genre)}</div>
              <div class="font-display font-bold mt-0.5">${escapeHtml(g.title)}</div>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${escapeHtml(g.description)}</p>
            </button>`,
          ).join('')}
        </div>

        <!-- AI Game Generator -->
        <form id="game-gen-form" class="sg-surface rounded-xl p-4 flex flex-col sm:flex-row gap-2.5">
          <input id="game-prompt" type="text" placeholder="Generate a new playable game (e.g. 'Neon Singapore River boat dodger with power-ups')..." class="flex-1 px-3.5 py-2.5 rounded-lg sg-subtle text-sm" />
          <select id="game-genre" class="px-3 py-2.5 rounded-lg sg-subtle text-xs">
            <option>Arcade</option><option>Puzzle</option><option>Racing</option><option>Strategy</option><option>Educational</option><option>Survival</option>
          </select>
          <button type="submit" id="game-gen-btn" class="px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer shrink-0">Generate Playable Game</button>
        </form>

        <!-- Playable Sandboxed Stage -->
        <section class="sg-surface rounded-xl overflow-hidden">
          <div class="px-4 py-2.5 border-b border-slate-200/60 dark:border-slate-700/60 flex flex-wrap justify-between items-center gap-2 text-xs">
            <span><strong>Now Playing:</strong> ${escapeHtml(activeGame.title)} — <span class="text-slate-400">${escapeHtml(activeGame.controls)}</span></span>
            <button id="game-reload-btn" class="px-2.5 py-1 rounded sg-subtle cursor-pointer">Restart Frame</button>
          </div>
          <iframe id="game-frame" sandbox="allow-scripts" title="Playable Game" class="w-full h-[460px] bg-[#070d18] border-0"></iframe>
        </section>
      </div>
    `;

    const frame = container.querySelector('#game-frame') as HTMLIFrameElement;
    frame.srcdoc = activeGame.html;

    container.querySelectorAll('[data-pick-game]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = BUILT_IN_GAMES.find((g) => g.id === btn.getAttribute('data-pick-game'));
        if (picked) {
          activeGame = { ...picked };
          draw();
        }
      });
    });

    container.querySelector('#game-reload-btn')?.addEventListener('click', () => {
      frame.srcdoc = activeGame.html;
    });

    container.querySelector('#game-export-btn')?.addEventListener('click', () => {
      exportTextFile(activeGame.html, activeGame.title, 'html');
      ctx.toast('Exported playable HTML5 game', 'ok');
    });

    container.querySelector('#game-gen-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prompt = (container.querySelector('#game-prompt') as HTMLInputElement).value.trim();
      const genre = (container.querySelector('#game-genre') as HTMLSelectElement).value;
      const btn = container.querySelector('#game-gen-btn') as HTMLButtonElement;
      if (!prompt) return;
      btn.disabled = true;
      btn.textContent = 'Generating...';
      try {
        const res = await fetch('/api/build-game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, genre }),
        });
        const data = (await res.json()) as { game?: { title: string; controls: string; html: string }; error?: string };
        if (!res.ok || !data.game) throw new Error(data.error || 'Generation failed');
        activeGame = {
          id: uid('game'),
          title: data.game.title || 'Generated Game',
          genre,
          controls: data.game.controls || 'Keyboard / Pointer',
          description: prompt,
          html: data.game.html,
        };
        ctx.toast(`Game "${activeGame.title}" ready!`, 'ok');
        draw();
      } catch (err) {
        ctx.toast(err instanceof Error ? err.message : 'Game generator failed', 'err');
        btn.disabled = false;
        btn.textContent = 'Generate Playable Game';
      }
    });
  };

  draw();
}

export function renderDocumentsView(container: HTMLElement, ctx: ViewContext) {
  let docTitle = 'Singapore Smart Nation Executive Brief';
  let docMarkdown = `# Singapore Smart Nation Executive Brief\n\n*Prepared by Singapore AI (Developed by ApexNova Games)*\n\n## Table of Contents\n1. Executive Summary\n2. Key Pillars\n3. Comparative Overview\n4. Verification Notes\n\n## 1. Executive Summary\nGenerate any custom report above, or upload an existing PDF, DOCX, XLSX, PPTX, TXT, or CSV file below to summarize and extract structured findings.\n\n## 3. Comparative Overview\n| Cluster | Primary Focus | Reference |\n| --- | --- | --- |\n| one-north | AI, Biotech & Media R&D | gov.sg |\n| Marina Bay | FinTech & Financial Services | mti.gov.sg |\n| Jurong Lake District | Sustainability & Regional Hub | ura.gov.sg |\n`;

  const renderPreview = () => {
    const prev = container.querySelector('#doc-preview') as HTMLElement;
    if (prev) prev.innerHTML = renderMarkdownSafe(docMarkdown);
  };

  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-6 sg-fade-up pb-10">
      <div>
        <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Productivity &amp; Exports</div>
        <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Document Generator &amp; File Analyzer</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">Create professional reports and export directly to real <strong>PDF, DOCX, XLSX, CSV, Markdown, and TXT</strong> files.</p>
      </div>

      <div class="grid lg:grid-cols-2 gap-5">
        <!-- Generator -->
        <section class="sg-surface rounded-xl p-5 space-y-3">
          <h2 class="font-display font-bold text-lg">Generate Report or Document</h2>
          <form id="doc-gen-form" class="space-y-3">
            <input id="doc-title" type="text" value="${escapeHtml(docTitle)}" class="w-full px-3.5 py-2 rounded-lg sg-subtle text-sm" />
            <select id="doc-type" class="w-full px-3 py-2 rounded-lg sg-subtle text-xs">
              <option>Research Report</option><option>Business Plan</option><option>Executive Proposal</option>
              <option>Market Research</option><option>Academic Essay</option><option>Meeting Summary</option><option>Technical Documentation</option>
            </select>
            <textarea id="doc-inst" rows="3" placeholder="Outline the scope, audience, Singapore sources to prioritize, and sections required..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm"></textarea>
            <label class="inline-flex items-center gap-2 text-xs cursor-pointer"><input id="doc-tables" type="checkbox" checked class="accent-[#2e7bff]" /> Include structured data tables</label>
            <button type="submit" id="doc-gen-btn" class="w-full py-2.5 rounded-xl bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-sm font-semibold cursor-pointer">Generate Document</button>
          </form>
        </section>

        <!-- File Upload Analyzer -->
        <section class="sg-surface rounded-xl p-5 space-y-3">
          <h2 class="font-display font-bold text-lg">Upload &amp; Analyze Docs (PDF, DOCX, XLSX, PPTX)</h2>
          <form id="file-an-form" class="space-y-3">
            <input id="file-an-input" type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.md,image/*" class="w-full text-xs sg-subtle rounded-lg p-2.5" />
            <textarea id="file-an-prompt" rows="3" placeholder="e.g., Summarize key findings, extract all dates and numeric tables, and highlight open risks..." class="w-full px-3.5 py-2.5 rounded-xl sg-subtle text-sm"></textarea>
            <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer">Analyze Uploaded File</button>
          </form>
          <div id="file-an-out" class="hidden sg-subtle rounded-lg p-3 text-xs sg-prose max-h-44 overflow-y-auto sg-scrollbar"></div>
        </section>
      </div>

      <!-- Export Toolbar + Preview -->
      <section class="sg-surface rounded-xl p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-display font-bold text-lg">Document Workspace &amp; Export</h2>
          <div class="flex flex-wrap gap-2">
            <button data-exp="pdf" class="px-3 py-1.5 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">Export PDF</button>
            <button data-exp="docx" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Export DOCX</button>
            <button data-exp="xlsx" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Export XLSX</button>
            <button data-exp="csv" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Export CSV</button>
            <button data-exp="md" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Export MD</button>
            <button data-exp="txt" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Export TXT</button>
            <button data-exp="zip" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">Export ZIP</button>
          </div>
        </div>
        <div class="sg-subtle rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="text-[var(--text-secondary)]"><strong>Active Chat Export:</strong> Export your current conversation &amp; extracted code blocks.</span>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="doc-chat-md" class="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer hover:border-[#2e7bff]">Chat .MD</button>
            <button type="button" id="doc-chat-pdf" class="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] cursor-pointer hover:border-[#2e7bff]">Chat .PDF</button>
            <button type="button" id="doc-chat-zip" class="px-2.5 py-1 rounded-lg bg-[#2e7bff] text-white cursor-pointer font-semibold">Chat + Code .ZIP</button>
          </div>
        </div>
        <div id="doc-preview" class="sg-subtle rounded-xl p-5 sg-prose text-sm max-h-[460px] overflow-y-auto sg-scrollbar"></div>
      </section>
    </div>
  `;

  renderPreview();

  container.querySelectorAll('[data-exp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fmt = btn.getAttribute('data-exp');
      if (fmt === 'pdf') exportToPDF(docTitle, docMarkdown);
      else if (fmt === 'docx') await exportToDOCX(docTitle, docMarkdown);
      else if (fmt === 'xlsx') exportToXLSX(docTitle, docMarkdown);
      else if (fmt === 'csv') exportToCSV(docTitle, docMarkdown);
      else if (fmt === 'md') exportTextFile(docMarkdown, docTitle, 'md');
      else if (fmt === 'txt') exportTextFile(docMarkdown.replace(/[#*`]/g, ''), docTitle, 'txt');
      else if (fmt === 'zip') {
        await exportChatArchiveZip(docTitle, [{ role: 'assistant', content: docMarkdown, timestamp: new Date().toISOString() }]);
      }
      ctx.toast(`Exported ${fmt?.toUpperCase()}`, 'ok');
    });
  });

  container.querySelector('#doc-chat-md')?.addEventListener('click', () => {
    const conv = getActiveConversation(ctx.state);
    const md = conv.messages.map((m) => `### ${m.role.toUpperCase()}\n\n${m.content}`).join('\n\n---\n\n');
    exportTextFile(`# ${conv.title}\n\n${md || 'Empty conversation.'}`, conv.title, 'md');
    ctx.toast('Exported chat Markdown (.md)', 'ok');
  });
  container.querySelector('#doc-chat-pdf')?.addEventListener('click', () => {
    const conv = getActiveConversation(ctx.state);
    exportChatToPDF(conv.title, conv.messages);
    ctx.toast('Exported chat PDF (.pdf)', 'ok');
  });
  container.querySelector('#doc-chat-zip')?.addEventListener('click', async () => {
    const conv = getActiveConversation(ctx.state);
    await exportChatArchiveZip(conv.title, conv.messages);
    ctx.toast('Exported chat + code ZIP archive', 'ok');
  });

  container.querySelector('#doc-gen-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    docTitle = (container.querySelector('#doc-title') as HTMLInputElement).value.trim() || 'Report';
    const docType = (container.querySelector('#doc-type') as HTMLSelectElement).value;
    const instructions = (container.querySelector('#doc-inst') as HTMLTextAreaElement).value.trim();
    const includeTables = (container.querySelector('#doc-tables') as HTMLInputElement).checked;
    const btn = container.querySelector('#doc-gen-btn') as HTMLButtonElement;
    if (!instructions) return;
    btn.disabled = true;
    btn.textContent = 'Generating Report...';
    try {
      const res = await fetch('/api/generate-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: docTitle, docType, instructions, includeTables }),
      });
      const data = (await res.json()) as { markdown?: string; error?: string };
      if (!res.ok || !data.markdown) throw new Error(data.error || 'Document generation failed');
      docMarkdown = data.markdown;
      renderPreview();
      ctx.toast('Document generated — ready to export!', 'ok');
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : 'Generation error', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Generate Document';
    }
  });

  container.querySelector('#file-an-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = (container.querySelector('#file-an-input') as HTMLInputElement).files?.[0];
    const prompt = (container.querySelector('#file-an-prompt') as HTMLTextAreaElement).value.trim() || 'Summarize key points and structured tables.';
    const out = container.querySelector('#file-an-out') as HTMLElement;
    if (!file) {
      ctx.toast('Please choose a file first.', 'err');
      return;
    }
    out.classList.remove('hidden');
    out.textContent = `Uploading and analyzing ${file.name}...`;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64 = String(reader.result || '').split(',')[1] || '';
        const res = await fetch('/api/analyze-file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            mimeType: file.type || 'application/octet-stream',
            dataBase64: base64,
            fileName: file.name,
            model: 'gemini-helium',
          }),
        });
        const data = (await res.json()) as { analysis?: string; error?: string };
        if (!res.ok || !data.analysis) throw new Error(data.error || 'Analysis failed');
        out.innerHTML = renderMarkdownSafe(data.analysis);
        docTitle = `Analysis - ${file.name}`;
        docMarkdown = data.analysis;
        renderPreview();
      } catch (err) {
        out.textContent = err instanceof Error ? err.message : 'File analysis failed.';
      }
    };
    reader.readAsDataURL(file);
  });
}
