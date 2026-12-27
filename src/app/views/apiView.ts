import { escapeHtml } from '../../lib/coreUtils';
import { UI_ICONS } from '../uiIcons';
import type { ViewContext } from './coreViews';

interface DevOverviewPayload {
  rateLimit: {
    used: number;
    limit: number;
    remaining: number;
    resetAt: number;
    resetInSec: number;
  };
  analytics: {
    requestsTotal: number;
    chatRequests: number;
    researchRequests: number;
    studioRequests: number;
    errorsTotal: number;
    avgLatencyMs: number;
    errorRatePct: number;
    sampledEvents: number;
    topEndpoints: Array<{ endpoint: string; count: number }>;
    timeline: Array<{ label: string; count: number; errors: number }>;
  };
  keys: Array<{
    id: string;
    label: string;
    prefix: string;
    tier: 'standard' | 'pro' | 'founder';
    rateLimitPerMin: number;
    requestsTotal: number;
    createdAt: string;
    lastUsedAt?: string;
    revoked: boolean;
  }>;
  recentEvents: Array<{
    time: string;
    endpoint: string;
    method: string;
    status: number;
    latencyMs: number;
    apiKeyId?: string;
  }>;
}

let pollTimer: number | null = null;
let lastGeneratedSecret: { label: string; secret: string; prefix: string } | null = null;

export function unmountApiView() {
  if (pollTimer !== null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function renderTimelineSvg(timeline: Array<{ label: string; count: number; errors: number }>): string {
  const maxVal = Math.max(4, ...timeline.map((b) => b.count));
  const w = 560;
  const h = 150;
  const padX = 28;
  const padY = 18;
  const barGap = 10;
  const slotW = (w - padX * 2) / Math.max(1, timeline.length);
  const barW = Math.max(14, slotW - barGap);

  const bars = timeline
    .map((b, i) => {
      const bh = Math.max(b.count > 0 ? 6 : 2, Math.round((b.count / maxVal) * (h - padY * 2 - 14)));
      const x = padX + i * slotW + barGap / 2;
      const y = h - padY - 14 - bh;
      const fill = b.errors > 0 ? '#f43f5e' : '#38bdf8';
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh}" rx="6" fill="${fill}" fill-opacity="${b.count > 0 ? '0.9' : '0.22'}" />
          <text x="${(x + barW / 2).toFixed(1)}" y="${h - 8}" text-anchor="middle" fill="#94a3b8" font-size="10">${escapeHtml(b.label)}</text>
          ${b.count > 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="10" font-weight="600">${b.count}</text>` : ''}
        </g>
      `;
    })
    .join('');

  return `<svg viewBox="0 0 ${w} ${h}" class="w-full h-40 block" role="img" aria-label="API requests over the last 10 minutes">
    <line x1="${padX}" y1="${h - padY - 14}" x2="${w - padX}" y2="${h - padY - 14}" stroke="#334155" stroke-width="1" />
    ${bars}
  </svg>`;
}

export async function renderApiDashboardView(container: HTMLElement, ctx: ViewContext) {
  unmountApiView();
  const isHi = ctx.state.language === 'hi';
  let autoRefresh = true;
  let lastTestResult = '';

  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-5 sg-fade-up pb-10">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">${isHi ? 'डेवलपर प्लेटफ़ॉर्म · लाइव API' : 'Developer Platform · Live API'}</div>
          <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1 flex items-center gap-2.5">
            ${UI_ICONS.activity('w-7 h-7 text-sky-400')}
            <span>${isHi ? 'API डैशबोर्ड और रेट लिमिट मॉनिटर' : 'API Dashboard & Rate Limit Monitor'}</span>
          </h1>
          <p class="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            ${isHi ? 'रीयल-टाइम रेट लिमिट, SHA-256 सुरक्षित API की जनरेशन, और लाइव उपयोग विश्लेषण।' : 'Real-time rate limit monitoring, SHA-256 hashed API key generation, and live usage analytics.'}
          </p>
        </div>
        <div class="flex items-center gap-2">
          <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg sg-subtle text-xs cursor-pointer">
            <input id="api-auto-refresh" type="checkbox" checked class="accent-[#2e7bff]" />
            <span>${isHi ? 'लाइव पोल (3s)' : 'Live Poll (3s)'}</span>
          </label>
          <button type="button" id="api-refresh-btn" class="px-3.5 py-1.5 rounded-lg sg-subtle hover:border-sky-400/60 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
            ${UI_ICONS.refresh('w-3.5 h-3.5')}
            <span>${isHi ? 'रिफ्रेश' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      <div id="api-dashboard-body" class="space-y-5">
        <div class="sg-surface rounded-2xl p-6 text-sm text-[var(--text-muted)]">${isHi ? 'लाइव API डेटा लोड हो रहा है...' : 'Loading live API telemetry...'}</div>
      </div>
    </div>
  `;

  const bodyEl = container.querySelector('#api-dashboard-body') as HTMLElement;

  const paint = (data: DevOverviewPayload) => {
    const rl = data.rateLimit;
    const an = data.analytics;
    const usedPct = Math.min(100, Math.round((rl.used / Math.max(1, rl.limit)) * 100));
    const barTone =
      usedPct >= 85 ? 'bg-rose-500' : usedPct >= 60 ? 'bg-amber-400' : 'bg-gradient-to-r from-[#2e7bff] via-sky-400 to-emerald-400';
    const activeKeys = data.keys.filter((k) => !k.revoked);

    bodyEl.innerHTML = `
      <!-- Top Real-Time Rate Limit Banner -->
      <section class="sg-surface rounded-2xl p-5 space-y-3 border border-sky-400/30">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <h2 class="font-display font-bold text-base">${isHi ? 'रीयल-टाइम रेट लिमिट विंडो' : 'Real-Time Rate Limit Window'}</h2>
          </div>
          <span class="text-xs font-mono-code text-sky-400">${rl.used} / ${rl.limit} req/min · Reset in ${rl.resetInSec}s</span>
        </div>
        <div class="h-3 w-full rounded-full bg-slate-800/80 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-300 ${barTone}" style="width: ${Math.max(2, usedPct)}%"></div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div class="sg-subtle rounded-xl p-3">
            <div class="text-[11px] text-[var(--text-muted)]">${isHi ? 'कुल अनुरोध' : 'Total Requests'}</div>
            <div class="font-display text-2xl font-bold mt-0.5">${an.requestsTotal}</div>
          </div>
          <div class="sg-subtle rounded-xl p-3">
            <div class="text-[11px] text-[var(--text-muted)]">${isHi ? 'शेष कोटा / मिनट' : 'Remaining / Min'}</div>
            <div class="font-display text-2xl font-bold text-emerald-400 mt-0.5">${rl.remaining}</div>
          </div>
          <div class="sg-subtle rounded-xl p-3">
            <div class="text-[11px] text-[var(--text-muted)]">${isHi ? 'औसत लेटेंसी' : 'Avg Latency'}</div>
            <div class="font-display text-2xl font-bold text-sky-400 mt-0.5">${an.avgLatencyMs} ms</div>
          </div>
          <div class="sg-subtle rounded-xl p-3">
            <div class="text-[11px] text-[var(--text-muted)]">${isHi ? 'त्रुटि दर' : 'Error Rate'}</div>
            <div class="font-display text-2xl font-bold ${an.errorRatePct > 5 ? 'text-rose-400' : 'text-emerald-400'} mt-0.5">${an.errorRatePct}%</div>
          </div>
        </div>
      </section>

      <!-- Usage Analytics Charts -->
      <div class="grid lg:grid-cols-5 gap-4">
        <section class="lg:col-span-3 sg-surface rounded-2xl p-5 space-y-3">
          <div class="flex items-center justify-between">
            <h2 class="font-display font-bold text-base">${isHi ? 'ट्रैफ़िक टाइमलाइन (पिछले 10 मिनट)' : 'Traffic Timeline (Last 10 Min)'}</h2>
            <span class="text-[11px] text-[var(--text-muted)]">${an.sampledEvents} sampled calls</span>
          </div>
          <div class="sg-subtle rounded-xl p-3">
            ${renderTimelineSvg(an.timeline)}
          </div>
        </section>

        <section class="lg:col-span-2 sg-surface rounded-2xl p-5 space-y-3">
          <h2 class="font-display font-bold text-base">${isHi ? 'शीर्ष एंडपॉइंट्स' : 'Top Endpoints'}</h2>
          <div class="space-y-2.5">
            ${
              an.topEndpoints.length === 0
                ? `<div class="text-xs text-[var(--text-muted)]">${isHi ? 'अभी तक कोई कॉल दर्ज नहीं हुई है।' : 'No API calls recorded yet.'}</div>`
                : an.topEndpoints
                    .map((ep) => {
                      const pct = Math.max(6, Math.round((ep.count / Math.max(1, an.topEndpoints[0].count)) * 100));
                      return `<div class="space-y-1">
                        <div class="flex items-center justify-between text-xs font-mono-code">
                          <span class="truncate pr-2">${escapeHtml(ep.endpoint)}</span>
                          <span class="text-sky-400 font-semibold">${ep.count}</span>
                        </div>
                        <div class="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div class="h-full rounded-full bg-[#2e7bff]" style="width:${pct}%"></div>
                        </div>
                      </div>`;
                    })
                    .join('')
            }
          </div>
        </section>
      </div>

      <!-- API Key Generator & Secret Reveal -->
      <section class="sg-surface rounded-2xl p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-display font-bold text-base flex items-center gap-2">${UI_ICONS.key('w-4 h-4 text-amber-400')}<span>${isHi ? 'API की जनरेटर और प्रबंधन' : 'API Key Generator & Management'}</span></h2>
            <p class="text-xs text-[var(--text-muted)] mt-0.5">${isHi ? 'केवल SHA-256 हैश सर्वर पर सेव होता है; नई की केवल एक बार दिखाई जाती है।' : 'Only the SHA-256 hash is persisted on the server; raw secrets are shown once.'}</p>
          </div>
          <span class="text-xs font-semibold text-emerald-400">${activeKeys.length} Active</span>
        </div>

        <form id="api-key-form" class="flex flex-col sm:flex-row gap-2.5">
          <input id="api-key-label" type="text" required minlength="2" maxlength="60" placeholder="${isHi ? 'की लेबल (जैसे Production App)' : 'Key label (e.g., Production Web App)'}" class="flex-1 px-3.5 py-2.5 rounded-xl sg-subtle text-sm focus:outline-none focus:border-[#2e7bff]" />
          <select id="api-key-tier" class="px-3 py-2.5 rounded-xl sg-subtle text-xs font-medium">
            <option value="standard">Standard (30 req/min)</option>
            <option value="pro">Pro (120 req/min)</option>
            <option value="founder" ${ctx.state.isFounder ? '' : 'disabled'}>Founder (300 req/min)${ctx.state.isFounder ? '' : ' 🔒'}</option>
          </select>
          <button type="submit" class="an-btn-primary px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0">
            ${isHi ? '+ नई API की बनाएँ' : '+ Generate API Key'}
          </button>
        </form>

        ${
          lastGeneratedSecret
            ? `<div class="rounded-xl p-4 bg-emerald-500/12 border border-emerald-500/40 space-y-2">
                <div class="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-300">
                  <span>${isHi ? `नई की तैयार: ${escapeHtml(lastGeneratedSecret.label)}` : `New Key Ready: ${escapeHtml(lastGeneratedSecret.label)}`}</span>
                  <button type="button" id="api-dismiss-secret" class="text-xs text-slate-300 hover:text-white cursor-pointer">×</button>
                </div>
                <div class="flex flex-col sm:flex-row gap-2">
                  <code class="flex-1 px-3 py-2 rounded-lg bg-[#030712] border border-slate-700 font-mono-code text-xs text-sky-300 break-all">${escapeHtml(lastGeneratedSecret.secret)}</code>
                  <button type="button" id="api-copy-secret" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer shrink-0">Copy</button>
                  <button type="button" id="api-test-secret" class="px-3.5 py-2 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer shrink-0">Test /api/v1/status</button>
                </div>
                ${lastTestResult ? `<pre class="mt-2 p-2.5 rounded-lg bg-[#030712] text-[11px] font-mono-code text-emerald-300 overflow-x-auto sg-scrollbar-x">${escapeHtml(lastTestResult)}</pre>` : ''}
              </div>`
            : ''
        }

        <div class="overflow-x-auto sg-scrollbar-x">
          <table class="w-full text-xs">
            <thead>
              <tr class="text-left text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <th class="py-2 pr-3">Label</th>
                <th class="py-2 pr-3">Masked Prefix</th>
                <th class="py-2 pr-3">Tier / Limit</th>
                <th class="py-2 pr-3">Requests</th>
                <th class="py-2 pr-3">Status</th>
                <th class="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-subtle)]/50">
              ${
                data.keys.length === 0
                  ? `<tr><td colspan="6" class="py-4 text-center text-[var(--text-muted)]">${isHi ? 'अभी कोई API की नहीं बनाई गई है।' : 'No API keys created yet. Generate one above.'}</td></tr>`
                  : data.keys
                      .map(
                        (k) => `<tr>
                          <td class="py-2.5 pr-3 font-semibold">${escapeHtml(k.label)}</td>
                          <td class="py-2.5 pr-3 font-mono-code text-sky-400">${escapeHtml(k.prefix)}</td>
                          <td class="py-2.5 pr-3 uppercase">${escapeHtml(k.tier)} · ${k.rateLimitPerMin}/m</td>
                          <td class="py-2.5 pr-3 font-mono-code">${k.requestsTotal}</td>
                          <td class="py-2.5 pr-3">
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${k.revoked ? 'bg-rose-500/15 text-rose-400' : 'bg-emerald-500/15 text-emerald-400'}">${k.revoked ? 'Revoked' : 'Active'}</span>
                          </td>
                          <td class="py-2.5 text-right">
                            ${
                              k.revoked
                                ? '<span class="text-[var(--text-muted)]">—</span>'
                                : `<button type="button" data-revoke-key="${escapeHtml(k.id)}" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 cursor-pointer">Revoke</button>`
                            }
                          </td>
                        </tr>`,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </section>

      <!-- Recent Request Log -->
      <section class="sg-surface rounded-2xl p-5 space-y-3">
        <h2 class="font-display font-bold text-base">${isHi ? 'हाल की API गतिविधि' : 'Recent API Requests'}</h2>
        <div class="overflow-x-auto sg-scrollbar-x">
          <table class="w-full text-xs font-mono-code">
            <thead>
              <tr class="text-left text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <th class="py-1.5 pr-3">Time</th>
                <th class="py-1.5 pr-3">Method</th>
                <th class="py-1.5 pr-3">Endpoint</th>
                <th class="py-1.5 pr-3">Status</th>
                <th class="py-1.5 text-right">Latency</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--border-subtle)]/40">
              ${data.recentEvents
                .map(
                  (e) => `<tr>
                    <td class="py-1.5 pr-3 text-[var(--text-muted)]">${escapeHtml(new Date(e.time).toLocaleTimeString())}</td>
                    <td class="py-1.5 pr-3 text-sky-400">${escapeHtml(e.method)}</td>
                    <td class="py-1.5 pr-3">${escapeHtml(e.endpoint)}</td>
                    <td class="py-1.5 pr-3 ${e.status >= 400 ? 'text-rose-400' : 'text-emerald-400'}">${e.status}</td>
                    <td class="py-1.5 text-right">${e.latencyMs}ms</td>
                  </tr>`,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    bodyEl.querySelector('#api-key-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const label = (bodyEl.querySelector('#api-key-label') as HTMLInputElement).value.trim();
      const tier = (bodyEl.querySelector('#api-key-tier') as HTMLSelectElement).value;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (ctx.state.founderToken) headers.Authorization = `Bearer ${ctx.state.founderToken}`;
      const res = await fetch('/api/developer/keys', {
        method: 'POST',
        headers,
        body: JSON.stringify({ label, tier }),
      });
      const out = (await res.json()) as { secret?: string; key?: { label: string; prefix: string }; error?: string };
      if (!res.ok || !out.secret || !out.key) {
        ctx.toast(out.error || 'Could not generate API key', 'err');
        return;
      }
      lastGeneratedSecret = { label: out.key.label, secret: out.secret, prefix: out.key.prefix };
      lastTestResult = '';
      ctx.toast('API key generated — copy it now!', 'ok');
      await refresh();
    });

    bodyEl.querySelector('#api-dismiss-secret')?.addEventListener('click', () => {
      lastGeneratedSecret = null;
      lastTestResult = '';
      void refresh();
    });

    bodyEl.querySelector('#api-copy-secret')?.addEventListener('click', () => {
      if (lastGeneratedSecret) {
        navigator.clipboard?.writeText(lastGeneratedSecret.secret);
        ctx.toast('Secret copied to clipboard', 'ok');
      }
    });

    bodyEl.querySelector('#api-test-secret')?.addEventListener('click', async () => {
      if (!lastGeneratedSecret) return;
      const r = await fetch('/api/v1/status', {
        headers: { 'x-api-key': lastGeneratedSecret.secret },
      });
      const d = await r.json();
      lastTestResult = `HTTP ${r.status} · X-RateLimit-Remaining: ${r.headers.get('X-RateLimit-Remaining')}\n${JSON.stringify(d, null, 2)}`;
      await refresh();
    });

    bodyEl.querySelectorAll('[data-revoke-key]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-revoke-key');
        if (!id) return;
        const r = await fetch(`/api/developer/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (r.ok) {
          ctx.toast('API key revoked', 'ok');
          await refresh();
        }
      });
    });
  };

  const refresh = async () => {
    if (!document.body.contains(bodyEl)) {
      unmountApiView();
      return;
    }
    try {
      const res = await fetch('/api/developer/overview');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as DevOverviewPayload;
      paint(data);
    } catch (err) {
      bodyEl.innerHTML = `<div class="sg-surface rounded-2xl p-5 text-sm text-rose-400">${escapeHtml(err instanceof Error ? err.message : 'Failed to load API telemetry')}</div>`;
    }
  };

  container.querySelector('#api-refresh-btn')?.addEventListener('click', () => void refresh());
  container.querySelector('#api-auto-refresh')?.addEventListener('change', (e) => {
    autoRefresh = (e.target as HTMLInputElement).checked;
  });

  await refresh();
  pollTimer = window.setInterval(() => {
    if (!document.body.contains(bodyEl)) {
      unmountApiView();
      return;
    }
    if (autoRefresh) void refresh();
  }, 3000);
}
