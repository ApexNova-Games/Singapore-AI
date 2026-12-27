import { MARKETPLACE_CATALOG, SHOP_CATEGORIES, searchMarketplace } from '../../lib/marketplace';
import { SUPPORTED_CURRENCIES, escapeHtml, formatMoneyFromINR } from '../../lib/coreUtils';
import {
  deleteAllUserCloudData,
  signInWithGoogleAccount,
  signOutAccount,
  submitSupportTicket,
} from '../../lib/firebase';
import { exportTextFile } from '../../lib/exportDoc';
import { mountSingaporeSkyline, type XRSceneHandle } from '../../xr/SingaporeXRScene';
import { launchWebXRCompanion } from '../../xr/SingaporeXRApp';
import { savePersisted } from '../state';
import { BRAND_BANNER_URL, BRAND_ICON_URL } from '../icons';
import { SUPPORTED_LANGUAGES, t } from '../i18n';
import { getAdConsent, getAdSenseScriptCount, setAdConsent } from '../../lib/adsense';
import { getPlatformPolicySummary, isWebAdSenseAllowed } from '../../lib/platform';
import type { CurrencyCode, LanguageCode, ShopProduct } from '../../types';
import type { ViewContext } from './coreViews';

let activeSkyline: XRSceneHandle | null = null;
export function unmountXRScene() {
  if (activeSkyline) {
    activeSkyline.dispose();
    activeSkyline = null;
  }
}

function openApexNovaCheckoutModal(
  modal: HTMLElement,
  product: ShopProduct,
  ctx: ViewContext,
) {
  const pay = ctx.state.publicConfig?.payments;
  const payeeName = ctx.state.publicConfig?.merchantName || 'ApexNova Games';
  modal.classList.remove('hidden');

  if (product.priceINR <= 0) {
    modal.innerHTML = `
      <div class="sg-surface rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
        <div class="flex justify-between items-start gap-2">
          <div>
            <div class="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Free Forever Tier</div>
            <h3 class="font-display font-bold text-lg mt-0.5">${escapeHtml(product.name)}</h3>
          </div>
          <button id="modal-close" class="text-slate-400 hover:text-white text-2xl leading-none cursor-pointer">×</button>
        </div>
        <p class="text-xs text-slate-400 leading-relaxed">${escapeHtml(product.description)}</p>
        <div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
          ✓ Already active for every guest &amp; signed-in user. No payment required.
        </div>
        <button id="modal-done" class="an-btn-primary w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer">Start Using Singapore AI</button>
      </div>
    `;
    modal.querySelector('#modal-close')?.addEventListener('click', () => modal.classList.add('hidden'));
    modal.querySelector('#modal-done')?.addEventListener('click', () => {
      modal.classList.add('hidden');
      ctx.navigate('chat');
    });
    return;
  }

  modal.innerHTML = `
    <div class="sg-surface rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto sg-scrollbar p-5 sm:p-6 space-y-4 shadow-2xl border-[#2e7bff]/40">
      <div class="flex justify-between items-start gap-2">
        <div>
          <div class="text-[11px] uppercase tracking-wider text-sky-400 font-semibold">ApexNova Games · Honest Checkout</div>
          <h3 class="font-display font-bold text-lg mt-0.5">${escapeHtml(product.name)}</h3>
        </div>
        <button id="modal-close" class="text-slate-400 hover:text-white text-2xl leading-none cursor-pointer">×</button>
      </div>

      <p class="text-xs text-slate-400 leading-relaxed">${escapeHtml(product.description)}</p>
      ${
        product.honestNote
          ? `<div class="rounded-lg p-2.5 bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-300">Note: ${escapeHtml(product.honestNote)}</div>`
          : ''
      }

      <div class="sg-subtle rounded-xl p-3.5 space-y-1.5 text-xs">
        <div class="flex justify-between items-center">
          <span class="text-slate-400">Paying To</span>
          <strong class="text-emerald-300 text-sm">${escapeHtml(payeeName)}</strong>
        </div>
        <div class="flex justify-between items-center">
          <span class="text-slate-400">Selected Currency (${escapeHtml(ctx.state.currency)})</span>
          <strong class="font-display text-base tabular-nums">${formatMoneyFromINR(product.priceINR, ctx.state.currency)}</strong>
        </div>
        <div class="flex justify-between items-center pt-1 border-t border-slate-700/50">
          <span class="text-slate-400">Exact UPI Charge (INR)</span>
          <strong class="font-display text-base text-sky-400 tabular-nums">${formatMoneyFromINR(product.priceINR, 'INR')}</strong>
        </div>
      </div>

      <div id="upi-zone" class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button id="btn-gen-upi" type="button" class="an-btn-primary py-2.5 px-3 rounded-xl text-xs font-semibold cursor-pointer">
            Pay via UPI → ${escapeHtml(payeeName)}
          </button>
          <button id="btn-pay-card" type="button" class="py-2.5 px-3 rounded-xl sg-subtle text-xs font-semibold cursor-pointer">
            Card (Stripe) ${pay?.stripeConfigured ? '✓' : '(Setup Req.)'}
          </button>
        </div>
        <button id="btn-pay-play" type="button" class="w-full py-2 rounded-xl sg-subtle text-[11px] font-medium cursor-pointer">
          Android Google Play Billing Info
        </button>
      </div>

      <div id="modal-status" class="text-xs text-slate-300"></div>
    </div>
  `;

  modal.querySelector('#modal-close')?.addEventListener('click', () => modal.classList.add('hidden'));
  modal.onclick = (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  };

  const statusBox = modal.querySelector('#modal-status') as HTMLElement;

  modal.querySelector('#btn-gen-upi')?.addEventListener('click', async () => {
    statusBox.innerHTML = `<div class="text-sky-400">Generating real UPI QR paying to <strong>${escapeHtml(payeeName)}</strong>...</div>`;
    try {
      const res = await fetch('/api/shop/upi-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: product.id,
          title: product.name,
          amountINR: product.priceINR,
        }),
      });
      const data = (await res.json()) as {
        refId?: string;
        payeeName?: string;
        upiId?: string;
        upiUrl?: string;
        qrDataUrl?: string;
        amountINR?: number;
        error?: string;
      };
      if (!res.ok || !data.qrDataUrl || !data.upiUrl) {
        statusBox.innerHTML = `<div class="rounded-xl p-3 bg-amber-500/10 border border-amber-500/40 text-amber-200 leading-relaxed">
          ${escapeHtml(data.error || 'UPI_ID is not yet configured in Secrets.')}
          <div class="mt-2 text-[11px] text-slate-300">Add <code>UPI_ID</code> (e.g. your merchant VPA) and optional <code>UPI_PAYEE_NAME=ApexNova Games</code> in <strong>Settings &gt; Secrets</strong>, then click again.</div>
        </div>`;
        return;
      }

      statusBox.innerHTML = `
        <div class="rounded-xl p-4 bg-white text-slate-900 space-y-3 text-center">
          <div class="text-xs font-semibold uppercase tracking-wider text-slate-500">Scan with GPay / PhonePe / Paytm / BHIM</div>
          <div class="text-base font-extrabold text-slate-900">Paying to: ${escapeHtml(data.payeeName || payeeName)}</div>
          <img src="${escapeHtml(data.qrDataUrl)}" alt="UPI QR for ${escapeHtml(data.payeeName || payeeName)}" class="mx-auto w-52 h-52 rounded-lg border border-slate-200" />
          <div class="text-sm font-bold">₹${Number(data.amountINR || product.priceINR).toLocaleString('en-IN')} · Order ${escapeHtml(data.refId || '')}</div>
          <div class="text-[11px] text-slate-600 font-mono-code break-all">${escapeHtml(data.upiId || '')}</div>
          <a href="${escapeHtml(data.upiUrl)}" class="inline-block w-full py-2.5 px-4 rounded-xl bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold">Open UPI App (Pay ${escapeHtml(data.payeeName || payeeName)})</a>
        </div>
        <form id="utr-form" class="mt-3 p-3 rounded-xl sg-subtle space-y-2">
          <div class="text-xs font-semibold">After paying, submit your 12-digit UTR for honest verification:</div>
          <input id="utr-email" type="email" value="${escapeHtml(ctx.state.user?.email || '')}" placeholder="Your email (links subscription to your account)" class="w-full px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-600 text-xs" />
          <div class="flex gap-2">
            <input id="utr-input" type="text" maxlength="12" inputmode="numeric" placeholder="12-digit UTR number" class="flex-1 px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-600 text-xs font-mono-code" />
            <button type="submit" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">Submit UTR</button>
          </div>
          <div id="utr-status" class="text-[11px] text-slate-400">Your plan activates ONLY after ApexNova Games confirms bank receipt.</div>
        </form>
      `;

      statusBox.querySelector('#utr-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const utr = (statusBox.querySelector('#utr-input') as HTMLInputElement).value.trim();
        const buyerEmail = (statusBox.querySelector('#utr-email') as HTMLInputElement).value.trim();
        const utrSt = statusBox.querySelector('#utr-status') as HTMLElement;
        if (!/^\d{12}$/.test(utr)) {
          utrSt.textContent = 'Enter exactly 12 numeric digits from your UPI receipt.';
          utrSt.className = 'text-[11px] text-rose-400';
          return;
        }
        try {
          const r = await fetch('/api/shop/upi-submit-utr', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              refId: data.refId,
              sku: product.id,
              title: product.name,
              amountINR: product.priceINR,
              buyerEmail: buyerEmail || undefined,
              utr,
            }),
          });
          const d = (await r.json()) as { message?: string; error?: string };
          utrSt.textContent = r.ok ? (d.message || 'Submitted for verification.') : (d.error || 'Submission failed.');
          utrSt.className = r.ok ? 'text-[11px] text-emerald-300 font-semibold' : 'text-[11px] text-rose-400';
        } catch (err) {
          utrSt.textContent = err instanceof Error ? err.message : 'Network error.';
        }
      });
    } catch (err) {
      statusBox.textContent = err instanceof Error ? err.message : 'UPI request failed.';
    }
  });

  const handleOtherMethod = async (method: 'card' | 'google-play') => {
    statusBox.textContent = 'Checking server payment gateway...';
    try {
      const res = await fetch('/api/shop/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: product.id,
          title: product.name,
          amount: product.priceINR,
          currency: ctx.state.currency,
          method,
        }),
      });
      const data = (await res.json()) as { error?: string };
      statusBox.innerHTML = `<div class="rounded-lg p-2.5 sg-subtle text-amber-300">${escapeHtml(data.error || 'Gateway response received.')}</div>`;
    } catch (err) {
      statusBox.textContent = err instanceof Error ? err.message : 'Checkout check failed.';
    }
  };
  modal.querySelector('#btn-pay-card')?.addEventListener('click', () => handleOtherMethod('card'));
  modal.querySelector('#btn-pay-play')?.addEventListener('click', () => handleOtherMethod('google-play'));
}

export function renderShopView(container: HTMLElement, ctx: ViewContext) {
  let query = '';
  let category = 'all';
  let sortBy: 'featured' | 'price-asc' | 'price-desc' | 'name' = 'featured';
  let page = 1;
  const pageSize = 24;

  const drawResults = () => {
    const matches = searchMarketplace(MARKETPLACE_CATALOG, query, category, sortBy);
    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    if (page > totalPages) page = totalPages;
    const slice = matches.slice((page - 1) * pageSize, page * pageSize);

    const grid = container.querySelector('#shop-grid') as HTMLElement;
    const countEl = container.querySelector('#shop-count') as HTMLElement;
    countEl.textContent = `${matches.length.toLocaleString()} items · Page ${page} of ${totalPages}`;
    grid.innerHTML = slice
      .map(
        (item) => `
        <article class="sg-surface rounded-xl p-4 flex flex-col gap-2.5 justify-between">
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-[10px]">
              <span class="uppercase tracking-wider text-sky-400 font-semibold truncate">${escapeHtml(item.category)}</span>
              <span class="font-mono-code text-slate-400 shrink-0 whitespace-nowrap">${escapeHtml(item.id.slice(0, 14))}</span>
            </div>
            <h3 class="font-display font-semibold text-sm leading-snug">${escapeHtml(item.name)}</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${escapeHtml(item.description)}</p>
            ${
              item.honestNote
                ? `<div class="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-md px-2 py-1">${escapeHtml(item.honestNote)}</div>`
                : ''
            }
          </div>
          <div class="pt-3 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2">
            <div>
              <div class="font-display font-bold text-base tabular-nums">${formatMoneyFromINR(item.priceINR, ctx.state.currency)}</div>
              <div class="text-[10px] text-slate-500">${item.billing}${item.creditsIncluded ? ` · ${item.creditsIncluded.toLocaleString('en-IN')} cr` : ''}${ctx.state.currency !== 'INR' && item.priceINR > 0 ? ` · ₹${item.priceINR.toLocaleString('en-IN')}` : ''}</div>
            </div>
            ${
              ctx.state.unlockedAllShop
                ? `<span class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold whitespace-nowrap">✓ Activated (Founder)</span>`
                : `<button data-buy-sku="${escapeHtml(item.id)}" class="px-3 py-2 rounded-lg bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                    ${item.priceINR <= 0 ? 'Active' : 'Pay UPI'}
                  </button>`
            }
          </div>
        </article>`,
      )
      .join('');

    grid.querySelectorAll('[data-buy-sku]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sku = btn.getAttribute('data-buy-sku');
        const product = MARKETPLACE_CATALOG.find((p) => p.id === sku);
        const modal = container.querySelector('#shop-modal') as HTMLElement;
        if (product && modal) openApexNovaCheckoutModal(modal, product, ctx);
      });
    });

    (container.querySelector('#shop-prev') as HTMLButtonElement).disabled = page <= 1;
    (container.querySelector('#shop-next') as HTMLButtonElement).disabled = page >= totalPages;
  };

  container.innerHTML = `
    <div class="max-w-7xl mx-auto space-y-5 sg-fade-up pb-10">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">ApexNova Games · Honest Store</div>
          <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Singapore AI Marketplace</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">
            100% honest catalog (${MARKETPLACE_CATALOG.length.toLocaleString()} items) with subscriptions from <strong>₹25 to ₹8,000/mo</strong>. Auto-currency by country, real UPI paying to <strong>ApexNova Games</strong>.
          </p>
        </div>
        <select id="shop-currency" class="px-3 py-2 rounded-lg sg-subtle text-xs font-semibold">
          ${SUPPORTED_CURRENCIES.map((c) => `<option value="${c.code}" ${ctx.state.currency === c.code ? 'selected' : ''}>${escapeHtml(c.label)} · ${escapeHtml(c.country)}</option>`).join('')}
        </select>
      </div>

      ${
        ctx.state.unlockedAllShop
          ? `<div class="rounded-2xl p-4 bg-gradient-to-r from-emerald-500/15 via-sky-500/15 to-amber-500/15 border border-emerald-400/40 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div class="font-semibold text-emerald-300">★ Founder Account Active — ALL ${MARKETPLACE_CATALOG.length.toLocaleString()} subscriptions, shop items &amp; Singapore Max 2 are activated!</div>
              <button id="shop-founder-chat" class="an-btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer">Open Singapore Max 2</button>
            </div>`
          : ''
      }
      <div class="sg-surface rounded-xl p-4 flex flex-col sm:flex-row gap-2.5">
        <input id="shop-search" type="text" placeholder="Search subscriptions (₹50–₹8,000), credits, SVG kits, templates..." class="flex-1 px-3.5 py-2 rounded-lg sg-subtle text-sm" />
        <select id="shop-cat" class="px-3 py-2 rounded-lg sg-subtle text-xs font-medium">
          <option value="all">All Categories</option>
          ${SHOP_CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
        </select>
        <select id="shop-sort" class="px-3 py-2 rounded-lg sg-subtle text-xs font-medium">
          <option value="featured">Sort: Featured</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
          <option value="name">Name: A–Z</option>
        </select>
      </div>

      <div class="flex items-center justify-between text-xs text-slate-500">
        <span id="shop-count"></span>
        <div class="flex gap-2">
          <button id="shop-prev" class="px-3 py-1 rounded sg-subtle cursor-pointer disabled:opacity-40">← Prev</button>
          <button id="shop-next" class="px-3 py-1 rounded sg-subtle cursor-pointer disabled:opacity-40">Next →</button>
        </div>
      </div>

      <div id="shop-grid" class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"></div>
      <div id="shop-modal" class="hidden fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"></div>
    </div>
  `;

  container.querySelector('#shop-search')?.addEventListener('input', (e) => {
    query = (e.target as HTMLInputElement).value;
    page = 1;
    drawResults();
  });
  container.querySelector('#shop-cat')?.addEventListener('change', (e) => {
    category = (e.target as HTMLSelectElement).value;
    page = 1;
    drawResults();
  });
  container.querySelector('#shop-sort')?.addEventListener('change', (e) => {
    sortBy = (e.target as HTMLSelectElement).value as typeof sortBy;
    page = 1;
    drawResults();
  });
  container.querySelector('#shop-currency')?.addEventListener('change', (e) => {
    ctx.state.currency = (e.target as HTMLSelectElement).value as CurrencyCode;
    savePersisted(ctx.state);
    drawResults();
  });
  container.querySelector('#shop-prev')?.addEventListener('click', () => { page -= 1; drawResults(); });
  container.querySelector('#shop-next')?.addEventListener('click', () => { page += 1; drawResults(); });

  container.querySelector('#shop-founder-chat')?.addEventListener('click', () => ctx.navigate('chat'));
  drawResults();
}

export function renderPricingView(container: HTMLElement, ctx: ViewContext) {
  let billing: 'monthly' | 'annual' = 'monthly';

  const draw = () => {
    const subs = MARKETPLACE_CATALOG.filter(
      (p) => p.category === 'AI Subscriptions' && p.billing === billing,
    ).sort((a, b) => a.priceINR - b.priceINR);

    container.innerHTML = `
      <div class="max-w-7xl mx-auto space-y-6 sg-fade-up pb-10">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">100% Honest Plans · ₹25 to ₹8,000 / mo</div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Singapore AI Pricing</h1>
            <p class="text-sm text-slate-500 dark:text-slate-400">
              Auto-localized to <strong>${escapeHtml(ctx.state.currency)}</strong> · Direct UPI displays payee <strong>ApexNova Games</strong>. Every tier clearly states what works right now.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex rounded-xl sg-subtle p-1">
              <button id="bill-monthly" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${billing === 'monthly' ? 'bg-[#2e7bff] text-white' : 'text-slate-400'}">Monthly</button>
              <button id="bill-annual" class="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${billing === 'annual' ? 'bg-[#2e7bff] text-white' : 'text-slate-400'}">Annual (2 mo free)</button>
            </div>
            <select id="price-currency" class="px-3 py-2 rounded-xl sg-subtle text-xs font-semibold">
              ${SUPPORTED_CURRENCIES.map((c) => `<option value="${c.code}" ${ctx.state.currency === c.code ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        ${
          ctx.state.unlockedAllShop
            ? `<div class="rounded-2xl p-4 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs sm:text-sm font-semibold">
                ★ Founder Active: ALL ${subs.length} subscriptions are activated for your account!
              </div>`
            : ''
        }

        <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          ${subs
            .map(
              (s) => `<div class="sg-surface rounded-2xl p-5 flex flex-col gap-3 ${s.id.startsWith('sub-sovereign') ? 'border-amber-400/60 shadow-lg shadow-amber-500/10' : s.featured ? 'border-[#2e7bff]/70' : ''}">
                <div class="font-display font-bold text-lg flex items-center justify-between gap-2">
                  <span>${escapeHtml(s.name.replace(/ \(Monthly\)| \(Annual.*\)/g, ''))}</span>
                  ${s.id.startsWith('sub-sovereign') ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold whitespace-nowrap">MAX 1</span>` : ''}
                </div>
                <div>
                  <div class="font-display text-2xl sm:text-3xl font-bold tabular-nums">${formatMoneyFromINR(s.priceINR, ctx.state.currency)}<span class="text-xs font-normal text-slate-500"> / ${billing === 'monthly' ? 'mo' : 'yr'}</span></div>
                  ${ctx.state.currency !== 'INR' && s.priceINR > 0 ? `<div class="text-[11px] text-slate-400">UPI Charge: ₹${s.priceINR.toLocaleString('en-IN')}</div>` : ''}
                </div>
                <div class="text-xs font-semibold text-sky-400">${(s.creditsIncluded || 0).toLocaleString('en-IN')} credits included</div>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${escapeHtml(s.description)}</p>
                ${
                  s.deliverableNow && s.deliverableNow.length > 0
                    ? `<ul class="space-y-1 text-[11px] text-emerald-300/90 flex-1">
                        ${s.deliverableNow.map((d) => `<li>✓ ${escapeHtml(d)}</li>`).join('')}
                      </ul>`
                    : '<div class="flex-1"></div>'
                }
                ${
                  s.honestNote
                    ? `<div class="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-md px-2 py-1">${escapeHtml(s.honestNote)}</div>`
                    : ''
                }
                ${
                  ctx.state.unlockedAllShop
                    ? `<div class="w-full py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold text-center">✓ Activated (Founder)</div>`
                    : `<button data-checkout-sub="${escapeHtml(s.id)}" class="w-full py-2.5 rounded-xl bg-[#2e7bff] hover:bg-[#1d6bf3] text-white text-xs font-semibold cursor-pointer">${s.priceINR <= 0 ? 'Active Free Tier' : `Pay via UPI (${escapeHtml(ctx.state.publicConfig?.merchantName || 'ApexNova Games')})`}</button>`
                }
              </div>`,
            )
            .join('')}
        </div>

        <div class="sg-surface rounded-xl p-4 text-xs text-slate-400 flex flex-wrap justify-between gap-2">
          <span>All payments go strictly to <strong>ApexNova Games</strong>. Zero fake unlocks — paid orders activate only after verified bank/UTR receipt.</span>
          <span class="flex gap-3"><a href="/privacy" target="_blank" class="underline hover:text-sky-400">Privacy Policy</a><a href="/terms" target="_blank" class="underline hover:text-sky-400">Terms</a></span>
        </div>
        <div id="pricing-modal" class="hidden fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"></div>
      </div>
    `;

    container.querySelector('#bill-monthly')?.addEventListener('click', () => { billing = 'monthly'; draw(); });
    container.querySelector('#bill-annual')?.addEventListener('click', () => { billing = 'annual'; draw(); });
    container.querySelector('#price-currency')?.addEventListener('change', (e) => {
      ctx.state.currency = (e.target as HTMLSelectElement).value as CurrencyCode;
      savePersisted(ctx.state);
      draw();
    });
    container.querySelectorAll('[data-checkout-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sku = btn.getAttribute('data-checkout-sub');
        const product = MARKETPLACE_CATALOG.find((p) => p.id === sku);
        const modal = container.querySelector('#pricing-modal') as HTMLElement;
        if (product && modal) openApexNovaCheckoutModal(modal, product, ctx);
      });
    });
  };

  draw();
}

export async function renderModelsView(container: HTMLElement, ctx: ViewContext) {
  let payload: { providers: typeof ctx.state.providers; metrics?: Record<string, string | number> } = {
    providers: ctx.state.providers,
  };
  try {
    const res = await fetch('/api/models/status');
    if (res.ok) payload = await res.json();
    ctx.state.providers = payload.providers;
  } catch {
    // keep cached
  }

  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-6 sg-fade-up pb-10">
      <div>
        <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Infrastructure</div>
        <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">Multi-Model Router &amp; Live Status</h1>
        <p class="text-sm text-slate-500 dark:text-slate-400">Real availability computed server-side from <code>Settings &gt; Secrets</code>. Keys are never sent to the browser.</p>
      </div>
      <div class="sg-surface rounded-xl overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="border-b border-slate-200/60 dark:border-slate-700/60 uppercase tracking-wider text-slate-500">
            <tr>
              <th class="p-3.5">Provider</th>
              <th class="p-3.5">Model</th>
              <th class="p-3.5">Status</th>
              <th class="p-3.5">Capabilities</th>
              <th class="p-3.5">Notes</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200/40 dark:divide-slate-800">
            ${payload.providers
              .map(
                (p) => `<tr>
                  <td class="p-3.5 font-semibold">${escapeHtml(p.provider)}</td>
                  <td class="p-3.5 font-mono-code">${escapeHtml(p.model)}</td>
                  <td class="p-3.5"><span class="px-2 py-0.5 rounded font-semibold ${
                    p.tier === 'paid-required'
                      ? 'bg-amber-500/15 text-amber-400'
                      : p.available
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-slate-500/15 text-slate-400'
                  }">${p.tier === 'paid-required' ? 'Paid Key Required' : p.available ? 'Configured' : 'Not Configured'}</span></td>
                  <td class="p-3.5 text-slate-500 dark:text-slate-400">${escapeHtml(p.capabilities.join(' · '))}</td>
                  <td class="p-3.5 text-slate-500">${escapeHtml(p.note)}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderAccountView(container: HTMLElement, ctx: ViewContext) {
  const { state } = ctx;
  const tr = t(state.language);
  container.innerHTML = `
    <div class="max-w-4xl mx-auto space-y-6 sg-fade-up pb-10">
      <div>
        <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">${escapeHtml(tr.settings)}</div>
        <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">${escapeHtml(tr.settingsTitle)}</h1>
      </div>

      <!-- Language & Appearance Settings (Instant Switching) -->
      <section class="sg-surface rounded-2xl p-5 sm:p-6 space-y-5 border-[#2e7bff]/35">
        <div class="space-y-1">
          <h2 class="font-display font-bold text-lg">${escapeHtml(tr.settingsLangTitle)}</h2>
          <p class="text-xs text-[var(--text-muted)]">${escapeHtml(tr.settingsLangSub)}</p>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          ${SUPPORTED_LANGUAGES.map(
            (l) => `<button type="button" data-set-lang="${l.code}" data-testid="lang-btn-${l.code}" class="px-3 py-3 rounded-xl border text-left transition cursor-pointer ${
              state.language === l.code
                ? 'bg-[#2e7bff] text-white border-[#2e7bff] shadow-md shadow-blue-600/30'
                : 'sg-subtle hover:border-[#2e7bff]/60 text-[var(--text-primary)]'
            }">
              <div class="font-semibold text-sm">${escapeHtml(l.nativeName)}</div>
              <div class="text-[11px] ${state.language === l.code ? 'text-blue-100' : 'text-[var(--text-muted)]'} mt-0.5">${escapeHtml(l.englishName)}</div>
            </button>`,
          ).join('')}
        </div>

        <div class="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
          <div class="space-y-2">
            <div class="text-xs font-semibold text-[var(--text-secondary)]">${escapeHtml(tr.settingsAppearance)}</div>
            <div class="flex gap-2">
              <button type="button" data-set-theme="dark" class="flex-1 py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                state.theme === 'dark' ? 'bg-[#2e7bff] text-white border-[#2e7bff]' : 'sg-subtle text-[var(--text-secondary)]'
              }">${escapeHtml(tr.darkTheme)}</button>
              <button type="button" data-set-theme="light" class="flex-1 py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                state.theme === 'light' ? 'bg-[#2e7bff] text-white border-[#2e7bff]' : 'sg-subtle text-[var(--text-secondary)]'
              }">${escapeHtml(tr.lightTheme)}</button>
            </div>
          </div>
          <div class="space-y-2">
            <div class="text-xs font-semibold text-[var(--text-secondary)]">${escapeHtml(tr.settingsCurrency)} (Auto by country)</div>
            <select id="acc-currency-select" class="w-full py-2.5 px-3 rounded-xl sg-subtle text-xs font-semibold">
              ${SUPPORTED_CURRENCIES.map(
                (c) => `<option value="${c.code}" ${state.currency === c.code ? 'selected' : ''}>${escapeHtml(c.label)} — ${escapeHtml(c.country)}</option>`,
              ).join('')}
            </select>
          </div>
        </div>
      </section>

      <section class="sg-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div class="font-display font-bold text-lg">${state.user ? escapeHtml(state.user.displayName || state.user.email || 'User') : escapeHtml(tr.guestModeActive)}</div>
          <p class="text-xs text-[var(--text-muted)] mt-1">
            ${
              state.user
                ? escapeHtml(tr.cloudSyncNote)
                : escapeHtml(tr.guestSyncNote)
            }
          </p>
        </div>
        <div class="flex gap-2">
          ${
            state.user
              ? `<button id="acc-signout" class="px-4 py-2 rounded-xl sg-subtle text-xs font-semibold cursor-pointer">${escapeHtml(tr.signOut)}</button>`
              : `<button id="acc-signin" class="an-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer">${escapeHtml(tr.signInGoogle)}</button>`
          }
        </div>
      </section>

      <section class="sg-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${state.isFounder ? 'border-emerald-400/50 bg-emerald-500/5' : 'border-amber-400/35'}">
        <div>
          <div class="font-display font-bold text-base sm:text-lg ${state.isFounder ? 'text-emerald-300' : 'text-amber-300'}">
            ${state.isFounder ? '★ Founder Account Active' : (state.language === 'hi' ? 'फ़ाउंडर साइन-इन (Singapore Max 2)' : 'Founder Sign-In (Singapore Max 2)')}
          </div>
          <p class="text-xs text-[var(--text-muted)] mt-1">
            ${
              state.isFounder
                ? 'All 1,039+ Marketplace items, Sovereign tier, Singapore Max 1, and Singapore Max 2 are activated for this session.'
                : 'Enter your Founder Code to activate every shop item and unlock Singapore Max 2. Skipping or entering the wrong code logs you out immediately.'
            }
          </p>
        </div>
        <div class="flex gap-2 shrink-0">
          ${
            state.isFounder
              ? `<button id="acc-founder-logout" class="px-4 py-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer">${escapeHtml(tr.signOut)}</button>`
              : `<button id="acc-founder-open" class="an-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer">${state.language === 'hi' ? 'फ़ाउंडर साइन-इन' : 'Founder Sign-In'}</button>`
          }
        </div>
      </section>

      <div class="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div class="sg-surface rounded-2xl p-3 sm:p-4"><div class="text-[11px] sm:text-xs text-[var(--text-muted)]">${escapeHtml(tr.planLabel)}</div><div class="font-display text-base sm:text-xl font-bold uppercase mt-1">${state.isFounder ? 'FOUNDER' : escapeHtml(state.plan)}</div></div>
        <div class="sg-surface rounded-2xl p-3 sm:p-4"><div class="text-[11px] sm:text-xs text-[var(--text-muted)]">${escapeHtml(tr.creditsLabel)}</div><div class="font-display text-base sm:text-xl font-bold tabular-nums mt-1">${state.isFounder ? '∞' : state.credits}</div></div>
        <div class="sg-surface rounded-2xl p-3 sm:p-4"><div class="text-[11px] sm:text-xs text-[var(--text-muted)] truncate">${escapeHtml(tr.recentChats)}</div><div class="font-display text-base sm:text-xl font-bold tabular-nums mt-1">${state.conversations.length}</div></div>
      </div>

      <section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-3">
        <h2 class="font-display font-bold text-lg">${escapeHtml(tr.toolAccountTitle)}</h2>
        <form id="sup-form" class="space-y-3">
          <div class="grid sm:grid-cols-2 gap-2">
            <select id="sup-cat" class="px-3 py-2 rounded-xl sg-subtle text-xs">
              <option value="support">${escapeHtml(tr.supGeneral)}</option>
              <option value="bug">${escapeHtml(tr.supBug)}</option>
              <option value="feature">${escapeHtml(tr.supFeature)}</option>
              <option value="billing">${escapeHtml(tr.supBilling)}</option>
              <option value="privacy">${escapeHtml(tr.supPrivacy)}</option>
            </select>
            <input id="sup-sub" type="text" placeholder="${escapeHtml(tr.supportSubject)}" class="px-3 py-2 rounded-xl sg-subtle text-xs" />
          </div>
          <textarea id="sup-msg" rows="3" placeholder="${escapeHtml(tr.supportMsgPlaceholder)}" class="w-full px-3 py-2 rounded-xl sg-subtle text-xs"></textarea>
          <button type="submit" class="an-btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">${escapeHtml(tr.submitTicket)}</button>
        </form>
      </section>

      <section class="sg-surface rounded-2xl p-5 space-y-3">
        <h2 class="font-display font-bold text-lg">${escapeHtml(tr.catPrivacy)}</h2>
        <div class="flex flex-wrap gap-2">
          <button id="acc-export" class="px-3.5 py-2 rounded-xl sg-subtle text-xs font-semibold cursor-pointer">${escapeHtml(tr.exportData)}</button>
          <button id="acc-delete" class="px-3.5 py-2 rounded-xl bg-red-600/20 border border-red-500/40 text-red-400 text-xs font-semibold cursor-pointer">${escapeHtml(tr.deleteData)}</button>
          <a href="/privacy" target="_blank" class="px-3.5 py-2 rounded-xl sg-subtle text-xs font-semibold">${escapeHtml(tr.privacyPolicy)} ↗</a>
          <a href="/terms" target="_blank" class="px-3.5 py-2 rounded-xl sg-subtle text-xs font-semibold">${escapeHtml(tr.termsOfService)} ↗</a>
          <a href="/ads.txt" target="_blank" class="px-3.5 py-2 rounded-xl sg-subtle text-xs font-semibold">ads.txt ↗</a>
        </div>
      </section>

      <section class="sg-surface rounded-2xl p-5 space-y-3 border-sky-400/25">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-display font-bold text-lg">Web Advertising &amp; Consent Preferences</h2>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${isWebAdSenseAllowed() ? 'bg-sky-500/15 text-sky-300' : 'bg-emerald-500/15 text-emerald-300'}">
            ${escapeHtml(getPlatformPolicySummary().platform.toUpperCase())} · ${isWebAdSenseAllowed() ? `Scripts: ${getAdSenseScriptCount()}` : 'AdSense Excluded'}
          </span>
        </div>
        <p class="text-xs text-[var(--text-muted)] leading-relaxed">${escapeHtml(getPlatformPolicySummary().adsenseStatus)}. ${escapeHtml(getPlatformPolicySummary().rewardedAdsPolicy)}</p>
        ${
          isWebAdSenseAllowed()
            ? `<div class="space-y-2">
                <div class="text-xs font-semibold">Current Choice: <span class="text-sky-400 uppercase">${escapeHtml(getAdConsent())}</span></div>
                <div class="flex flex-wrap gap-2">
                  <button type="button" data-acc-consent="personalized" class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${getAdConsent() === 'personalized' ? 'bg-[#2e7bff] text-white border-[#2e7bff]' : 'sg-subtle'}">Personalized Ads</button>
                  <button type="button" data-acc-consent="non_personalized" class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${getAdConsent() === 'non_personalized' ? 'bg-[#2e7bff] text-white border-[#2e7bff]' : 'sg-subtle'}">Non-Personalized</button>
                  <button type="button" data-acc-consent="declined" class="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${getAdConsent() === 'declined' ? 'bg-rose-600 text-white border-rose-500' : 'sg-subtle'}">Decline Ad Cookies</button>
                </div>
              </div>`
            : ''
        }
      </section>
    </div>
  `;

  container.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = (btn.getAttribute('data-set-lang') as LanguageCode) || 'hi';
      state.language = lang;
      document.documentElement.lang = lang === 'auto' ? 'hi' : lang;
      savePersisted(state);
      ctx.render();
      ctx.toast(
        lang === 'hi'
          ? 'भाषा हिन्दी पर सेट की गई'
          : lang === 'en'
            ? 'Language set to English'
            : `Language updated (${lang.toUpperCase()})`,
        'ok',
      );
    });
  });

  container.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme = (btn.getAttribute('data-set-theme') as 'dark' | 'light') || 'dark';
      savePersisted(state);
      ctx.render();
    });
  });

  container.querySelectorAll('[data-acc-consent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.getAttribute('data-acc-consent') as 'personalized' | 'non_personalized' | 'declined';
      if (choice) {
        setAdConsent(choice);
        ctx.toast(`Ad preference saved: ${choice.replace('_', ' ')}`, 'ok');
        ctx.render();
      }
    });
  });

  container.querySelector('#acc-currency-select')?.addEventListener('change', (e) => {
    state.currency = ((e.target as HTMLSelectElement).value as CurrencyCode) || 'INR';
    savePersisted(state);
    ctx.render();
  });

  container.querySelector('#acc-signin')?.addEventListener('click', async () => {
    try {
      await signInWithGoogleAccount();
      ctx.toast('Signed in with Google', 'ok');
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : 'Sign-in cancelled', 'err');
    }
  });
  container.querySelector('#acc-founder-open')?.addEventListener('click', () => ctx.openFounderModal());
  container.querySelector('#acc-founder-logout')?.addEventListener('click', () => {
    void ctx.forceFounderLogout('Signed out from Founder account.');
  });
  container.querySelector('#acc-signout')?.addEventListener('click', async () => {
    if (state.isFounder) {
      await ctx.forceFounderLogout('Signed out — Guest Mode active');
      return;
    }
    await signOutAccount();
    ctx.toast('Signed out — Guest Mode active', 'info');
  });
  container.querySelector('#acc-export')?.addEventListener('click', () => {
    exportTextFile(JSON.stringify({ conversations: state.conversations, projects: state.projects }, null, 2), 'singapore-ai-export', 'json');
    ctx.toast('Data exported', 'ok');
  });
  container.querySelector('#acc-delete')?.addEventListener('click', async () => {
    if (state.user) {
      try {
        await deleteAllUserCloudData(state.user);
      } catch (err) {
        ctx.toast(err instanceof Error ? err.message : 'Cloud delete error', 'err');
      }
    }
    localStorage.clear();
    state.conversations = [];
    state.projects = [];
    ctx.toast('Local and cloud records cleared', 'ok');
    ctx.render();
  });

  container.querySelector('#sup-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cat = (container.querySelector('#sup-cat') as HTMLSelectElement).value as 'support' | 'bug' | 'feature' | 'billing' | 'privacy';
    const sub = (container.querySelector('#sup-sub') as HTMLInputElement).value.trim();
    const msg = (container.querySelector('#sup-msg') as HTMLTextAreaElement).value.trim();
    if (sub.length < 3 || msg.length < 10) {
      ctx.toast('Please enter a subject and at least 10 characters.', 'err');
      return;
    }
    if (!state.user) {
      ctx.toast('Please sign in with Google above to submit a cloud support ticket.', 'info');
      return;
    }
    try {
      await submitSupportTicket(state.user, cat, sub, msg);
      ctx.toast('Support ticket saved to Cloud Firestore.', 'ok');
      (container.querySelector('#sup-sub') as HTMLInputElement).value = '';
      (container.querySelector('#sup-msg') as HTMLTextAreaElement).value = '';
    } catch (err) {
      ctx.toast(err instanceof Error ? err.message : 'Could not save ticket', 'err');
    }
  });
}

export async function renderAdminView(container: HTMLElement, ctx: ViewContext) {
  if (!ctx.state.adminToken) {
    container.innerHTML = `
      <div class="max-w-md mx-auto mt-10 sg-surface rounded-2xl p-6 space-y-4 sg-fade-up">
        <div class="an-logo-glow w-14 h-14 rounded-2xl overflow-hidden border border-sky-400/40"><img src="${BRAND_ICON_URL}" alt="Singapore AI" class="w-full h-full object-cover" /></div>
        <h1 class="font-display text-xl font-bold">Owner &amp; Founder Console</h1>
        <p class="text-xs text-[var(--text-muted)]">Protected by server-side verification against <code>FOUNDER_CODE</code> / <code>OWNER_CODE</code> in Settings &gt; Secrets. No code is stored in frontend code.</p>
        <form id="admin-auth-form" class="space-y-3">
          <input id="admin-code" type="password" placeholder="Enter founder/owner code" class="w-full px-3.5 py-2.5 rounded-lg sg-subtle text-sm" />
          <button type="submit" class="an-btn-primary w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer">Unlock Console</button>
        </form>
        <div id="admin-err" class="text-xs text-rose-400"></div>
      </div>
    `;
    container.querySelector('#admin-auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = (container.querySelector('#admin-code') as HTMLInputElement).value;
      const errEl = container.querySelector('#admin-err') as HTMLElement;
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        errEl.textContent = data.error || 'Verification failed.';
        await ctx.forceFounderLogout(data.error || 'Invalid Founder Code — logged out immediately.');
        return;
      }
      ctx.state.adminToken = data.token;
      ctx.state.founderToken = data.token;
      ctx.state.isFounder = true;
      ctx.state.unlockedAllShop = true;
      ctx.state.plan = 'sovereign';
      ctx.state.credits = 999999;
      ctx.state.chatModel = 'singapore-max-2';
      savePersisted(ctx.state);
      ctx.render();
    });
    return;
  }

  let overview: {
    metrics: {
      requestsTotal: number;
      chatRequests: number;
      researchRequests: number;
      studioRequests: number;
      errorsTotal: number;
      auditEvents: Array<{ time: string; action: string; detail: string }>;
      pendingUpiOrders?: Array<{ refId: string; sku: string; title: string; amountINR: number; utr: string; buyerEmail?: string; status: string; createdAt: string }>;
    };
    backend?: { storage: string; counts: { users: number; verifiedOrders: number; activeSubscriptions: number; openTickets: number; projects: number }; revenueINR: number };
    users?: Array<{ id: string; email: string; displayName: string; role: string; plan: string; credits: number; lastLoginAt: string }>;
    activeSubscriptions?: Array<{ id: string; orderRefId: string; planCode: string; buyerEmail: string; amountINR: number; creditsGranted: number; activatedAt: string }>;
    supportTickets?: Array<{ id: string; email: string; category: string; subject: string; message: string; status: string; createdAt: string }>;
    revenue: { grossINR?: number; grossSGD: number; netSGD: number; refundsSGD: number; completedOrders: number; pendingUpiCount?: number; note: string };
    merchantName: string;
  } | null = null;
  let monetisation: {
    adsense: {
      publisherId: string;
      webOnlyEnforced: boolean;
      adsTxtPresent: boolean;
      slotsConfigured: Record<string, boolean>;
      scriptLoadedCount: number;
      scriptErrorCount: number;
      slotRequested: number;
      slotFilled: number;
      slotUnfilled: number;
      slotErrors: number;
      reportingApiConnected: boolean;
      estimatedRevenueUSD: number | null;
      finalisedRevenueUSD: number | null;
      revenueNote: string;
    };
    rewardedAds: {
      gamConfigured: boolean;
      challengesIssued: number;
      verifiedCompletions: number;
      rejectedAttempts: number;
      unavailableHits: number;
      dailyCapPerAccount: number;
    };
    rewards: {
      catalogSize: number;
      accountsCount: number;
      totalGranted: number;
      totalUsed: number;
      activeCount: number;
      expiredCount: number;
    };
    consent: { personalized: number; nonPersonalized: number; declined: number };
    platforms: { eventsByPlatform: Record<string, number>; policy: Record<string, string> };
    verifiedShopRevenueINR: number;
  } | null = null;
  try {
    const [res, monRes] = await Promise.all([
      fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${ctx.state.adminToken}` },
      }),
      fetch('/api/admin/monetisation', {
        headers: { Authorization: `Bearer ${ctx.state.adminToken}` },
      }),
    ]);
    if (res.status === 401 || monRes.status === 401) {
      ctx.state.adminToken = null;
      ctx.render();
      return;
    }
    overview = await res.json();
    if (monRes.ok) monetisation = await monRes.json();
  } catch {
    overview = null;
  }

  const pendingUpi = overview?.metrics.pendingUpiOrders || [];
  const users = overview?.users || [];
  const subs = overview?.activeSubscriptions || [];
  const tickets = overview?.supportTickets || [];
  const grossINR = overview?.revenue.grossINR ?? overview?.backend?.revenueINR ?? 0;

  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-6 sg-fade-up pb-10">
      <div class="flex flex-wrap justify-between items-center gap-2">
        <div>
          <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Protected Backend Console · Persistent DB</div>
          <h1 class="font-display text-2xl font-bold">ApexNova Backend, Users &amp; Revenue</h1>
        </div>
        <div class="flex gap-2">
          <button id="admin-refresh" class="px-3.5 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Refresh</button>
          <button id="admin-lock" class="px-3.5 py-1.5 rounded-lg sg-subtle text-xs font-semibold cursor-pointer">Lock Console</button>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div class="sg-surface rounded-xl p-4"><div class="text-[11px] text-slate-400">Verified Revenue</div><div class="font-display text-xl sm:text-2xl font-bold text-emerald-300 tabular-nums mt-1">₹${grossINR.toLocaleString('en-IN')}</div></div>
        <div class="sg-surface rounded-xl p-4"><div class="text-[11px] text-slate-400">Pending UPI UTRs</div><div class="font-display text-xl sm:text-2xl font-bold text-amber-300 tabular-nums mt-1">${pendingUpi.length}</div></div>
        <div class="sg-surface rounded-xl p-4"><div class="text-[11px] text-slate-400">Registered Users</div><div class="font-display text-xl sm:text-2xl font-bold tabular-nums mt-1">${users.length}</div></div>
        <div class="sg-surface rounded-xl p-4"><div class="text-[11px] text-slate-400">Active Subs</div><div class="font-display text-xl sm:text-2xl font-bold text-sky-400 tabular-nums mt-1">${subs.length}</div></div>
        <div class="sg-surface rounded-xl p-4"><div class="text-[11px] text-slate-400">Open Tickets</div><div class="font-display text-xl sm:text-2xl font-bold tabular-nums mt-1">${overview?.backend?.counts.openTickets ?? tickets.filter((t) => t.status === 'open').length}</div></div>
      </div>

      <div class="sg-surface rounded-xl p-4 text-xs text-slate-400">
        Payee: <strong class="text-white">${escapeHtml(overview?.merchantName || 'ApexNova Games')}</strong> ·
        Storage: <code>${escapeHtml(overview?.backend?.storage || 'persistent-json-file')}</code> —
        ${escapeHtml(overview?.revenue.note || '')}
      </div>

      ${
        monetisation
          ? `<section class="sg-surface rounded-2xl p-4 sm:p-5 space-y-4 border-sky-400/35">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div class="text-[11px] uppercase tracking-wider text-sky-400 font-semibold">Owner-Only · Honest Telemetry (No Fake Earnings)</div>
                  <h2 class="font-display font-bold text-lg">Monetisation, AdSense &amp; Rewards Analytics</h2>
                </div>
                <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${monetisation.adsense.adsTxtPresent ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}">
                  ${escapeHtml(monetisation.adsense.publisherId)} · ${monetisation.adsense.adsTxtPresent ? 'ads.txt OK' : 'ads.txt missing'}
                </span>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div class="sg-subtle rounded-xl p-3">
                  <div class="text-[11px] text-slate-400">AdSense Script Loads / Errors</div>
                  <div class="font-display font-bold text-lg tabular-nums mt-0.5">${monetisation.adsense.scriptLoadedCount} / <span class="text-rose-400">${monetisation.adsense.scriptErrorCount}</span></div>
                </div>
                <div class="sg-subtle rounded-xl p-3">
                  <div class="text-[11px] text-slate-400">Slots Req / Filled / Unfilled</div>
                  <div class="font-display font-bold text-lg tabular-nums mt-0.5">${monetisation.adsense.slotRequested} / <span class="text-emerald-300">${monetisation.adsense.slotFilled}</span> / <span class="text-amber-300">${monetisation.adsense.slotUnfilled}</span></div>
                </div>
                <div class="sg-subtle rounded-xl p-3">
                  <div class="text-[11px] text-slate-400">Rewarded Ad Funnel</div>
                  <div class="font-display font-bold text-lg tabular-nums mt-0.5">${monetisation.rewardedAds.verifiedCompletions} ok / <span class="text-rose-400">${monetisation.rewardedAds.rejectedAttempts} rej</span></div>
                  <div class="text-[10px] text-slate-400">GAM: ${monetisation.rewardedAds.gamConfigured ? 'Configured' : 'Not configured'} · Cap ${monetisation.rewardedAds.dailyCapPerAccount}/d</div>
                </div>
                <div class="sg-subtle rounded-xl p-3">
                  <div class="text-[11px] text-slate-400">Rewards Granted / Used / Exp</div>
                  <div class="font-display font-bold text-lg tabular-nums mt-0.5">${monetisation.rewards.totalGranted} / <span class="text-sky-400">${monetisation.rewards.totalUsed}</span> / <span class="text-amber-300">${monetisation.rewards.expiredCount}</span></div>
                  <div class="text-[10px] text-slate-400">${monetisation.rewards.catalogSize} SKUs · ${monetisation.rewards.accountsCount} wallets</div>
                </div>
              </div>

              <div class="grid md:grid-cols-3 gap-3 text-xs">
                <div class="sg-subtle rounded-xl p-3 space-y-1">
                  <div class="font-semibold text-white">Estimated &amp; Finalised Ad Revenue</div>
                  <div class="font-display font-bold text-base text-slate-300">${monetisation.adsense.estimatedRevenueUSD !== null ? `$${monetisation.adsense.estimatedRevenueUSD.toFixed(2)}` : 'N/A — API not connected'}</div>
                  <p class="text-[11px] text-slate-400 leading-relaxed">${escapeHtml(monetisation.adsense.revenueNote)}</p>
                </div>
                <div class="sg-subtle rounded-xl p-3 space-y-1">
                  <div class="font-semibold text-white">Consent Breakdown (Web)</div>
                  <div>Personalized: <strong>${monetisation.consent.personalized}</strong></div>
                  <div>Non-Personalized: <strong>${monetisation.consent.nonPersonalized}</strong></div>
                  <div>Declined: <strong>${monetisation.consent.declined}</strong></div>
                </div>
                <div class="sg-subtle rounded-xl p-3 space-y-1">
                  <div class="font-semibold text-white">Platform Policy &amp; Separation</div>
                  <div>Web (${monetisation.platforms.eventsByPlatform.web || 0} ev): <span class="text-emerald-300">AdSense Enabled</span></div>
                  <div>Android (${monetisation.platforms.eventsByPlatform.android || 0} ev): <span class="text-sky-300">Excluded</span></div>
                  <div>iOS (${monetisation.platforms.eventsByPlatform.ios || 0} ev): <span class="text-sky-300">Excluded</span></div>
                </div>
              </div>
            </section>`
          : ''
      }

      <div class="sg-surface rounded-xl p-4 space-y-2">
        <h2 class="font-display font-bold text-base">Pending UPI Payments (Approve After Confirming Bank Receipt)</h2>
        ${
          pendingUpi.length === 0
            ? '<div class="text-xs text-slate-500">No UPI UTR submissions awaiting verification right now.</div>'
            : `<div class="overflow-x-auto sg-scrollbar-x"><table class="w-full text-left text-xs"><thead class="border-b border-slate-700 text-slate-400"><tr><th class="p-2">Ref</th><th class="p-2">Plan / Item</th><th class="p-2">Buyer</th><th class="p-2">Amount</th><th class="p-2">UTR</th><th class="p-2">Actions</th></tr></thead><tbody class="divide-y divide-slate-800">${pendingUpi
                .map(
                  (o) => `<tr><td class="p-2 font-mono-code">${escapeHtml(o.refId)}</td><td class="p-2">${escapeHtml(o.title)}</td><td class="p-2 text-slate-300">${escapeHtml(o.buyerEmail || '—')}</td><td class="p-2 font-semibold">₹${o.amountINR.toLocaleString('en-IN')}</td><td class="p-2 font-mono-code text-sky-300">${escapeHtml(o.utr)}</td><td class="p-2 flex gap-1.5"><button data-approve-ref="${escapeHtml(o.refId)}" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer">Approve ✓</button><button data-reject-ref="${escapeHtml(o.refId)}" class="px-2.5 py-1 rounded bg-rose-600/80 hover:bg-rose-500 text-white font-semibold cursor-pointer">Reject</button></td></tr>`,
                )
                .join('')}</tbody></table></div>`
        }
      </div>

      <div class="grid lg:grid-cols-2 gap-4">
        <div class="sg-surface rounded-xl p-4 space-y-2">
          <h2 class="font-display font-bold text-base">Registered Backend Users (${users.length})</h2>
          ${
            users.length === 0
              ? '<div class="text-xs text-slate-500">No backend email/password accounts registered yet.</div>'
              : `<div class="overflow-x-auto sg-scrollbar-x"><table class="w-full text-left text-xs"><thead class="border-b border-slate-700 text-slate-400"><tr><th class="p-2">Email</th><th class="p-2">Plan</th><th class="p-2">Credits</th></tr></thead><tbody class="divide-y divide-slate-800">${users
                  .map((u) => `<tr><td class="p-2">${escapeHtml(u.email)}</td><td class="p-2 uppercase font-semibold text-sky-400">${escapeHtml(u.plan)}</td><td class="p-2 tabular-nums">${u.credits.toLocaleString('en-IN')}</td></tr>`)
                  .join('')}</tbody></table></div>`
          }
        </div>
        <div class="sg-surface rounded-xl p-4 space-y-2">
          <h2 class="font-display font-bold text-base">Active Verified Subscriptions (${subs.length})</h2>
          ${
            subs.length === 0
              ? '<div class="text-xs text-slate-500">No verified subscriptions activated yet.</div>'
              : `<div class="overflow-x-auto sg-scrollbar-x"><table class="w-full text-left text-xs"><thead class="border-b border-slate-700 text-slate-400"><tr><th class="p-2">ID</th><th class="p-2">Plan</th><th class="p-2">Buyer</th><th class="p-2">₹</th></tr></thead><tbody class="divide-y divide-slate-800">${subs
                  .map((s) => `<tr><td class="p-2 font-mono-code">${escapeHtml(s.id)}</td><td class="p-2 font-semibold text-emerald-300">${escapeHtml(s.planCode)}</td><td class="p-2">${escapeHtml(s.buyerEmail)}</td><td class="p-2 tabular-nums">₹${s.amountINR.toLocaleString('en-IN')}</td></tr>`)
                  .join('')}</tbody></table></div>`
          }
        </div>
      </div>

      <div class="sg-surface rounded-xl p-4 space-y-2">
        <h2 class="font-display font-bold text-base">Support Tickets (${tickets.length})</h2>
        ${
          tickets.length === 0
            ? '<div class="text-xs text-slate-500">No support tickets yet.</div>'
            : `<div class="space-y-2">${tickets
                .map(
                  (tk) => `<div class="p-2.5 rounded-lg sg-subtle flex flex-wrap justify-between items-center gap-2 text-xs"><div><strong>${escapeHtml(tk.subject)}</strong> <span class="text-slate-400">(${escapeHtml(tk.email)} · ${escapeHtml(tk.category)})</span><div class="text-slate-400 mt-0.5">${escapeHtml(tk.message)}</div></div>${tk.status === 'resolved' ? '<span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">resolved</span>' : `<button data-resolve-ticket="${escapeHtml(tk.id)}" class="px-2.5 py-1 rounded bg-[#2e7bff] text-white font-semibold cursor-pointer">Mark Resolved</button>`}</div>`,
                )
                .join('')}</div>`
        }
      </div>

      <div class="sg-surface rounded-xl p-4 space-y-2">
        <h2 class="font-display font-bold text-base">Recent Security &amp; Backend Audit Log</h2>
        <div class="text-xs font-mono-code space-y-1 max-h-64 overflow-y-auto sg-scrollbar">
          ${(overview?.metrics.auditEvents || []).length === 0 ? '<div class="text-slate-500">No events logged yet.</div>' : (overview?.metrics.auditEvents || []).map((ev) => `<div>[${escapeHtml(ev.time)}] <strong>${escapeHtml(ev.action)}</strong> — ${escapeHtml(ev.detail)}</div>`).join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelector('#admin-refresh')?.addEventListener('click', () => ctx.render());
  container.querySelector('#admin-lock')?.addEventListener('click', () => {
    ctx.state.adminToken = null;
    ctx.render();
  });
  container.querySelectorAll('[data-approve-ref]').forEach((b) => {
    b.addEventListener('click', async () => {
      const ref = b.getAttribute('data-approve-ref');
      const r = await fetch(`/api/admin/upi-orders/${encodeURIComponent(ref || '')}/approve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ctx.state.adminToken}` },
      });
      if (r.ok) { ctx.toast(`Approved ${ref}`, 'ok'); ctx.render(); } else ctx.toast('Approval failed', 'err');
    });
  });
  container.querySelectorAll('[data-reject-ref]').forEach((b) => {
    b.addEventListener('click', async () => {
      const ref = b.getAttribute('data-reject-ref');
      const r = await fetch(`/api/admin/upi-orders/${encodeURIComponent(ref || '')}/reject`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ctx.state.adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'UTR not matched' }),
      });
      if (r.ok) { ctx.toast(`Rejected ${ref}`, 'info'); ctx.render(); } else ctx.toast('Reject failed', 'err');
    });
  });
  container.querySelectorAll('[data-resolve-ticket]').forEach((b) => {
    b.addEventListener('click', async () => {
      const id = b.getAttribute('data-resolve-ticket');
      const r = await fetch(`/api/admin/tickets/${encodeURIComponent(id || '')}/resolve`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ctx.state.adminToken}` },
      });
      if (r.ok) { ctx.toast(`Resolved ${id}`, 'ok'); ctx.render(); }
    });
  });
}

export function renderXRView(container: HTMLElement) {
  container.innerHTML = `
    <div class="max-w-6xl mx-auto space-y-5 sg-fade-up pb-10">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div class="text-xs uppercase tracking-widest text-sky-400 font-semibold">Spatial Computing · XR Blocks</div>
          <h1 class="font-display text-2xl sm:text-3xl font-bold mt-1">3D Marina Bay Spatial Showcase</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400">Drag to orbit our procedural composite Marina Bay Sands, ArtScience Museum, Supertree Grove, and Singapore Flyer — or launch WebXR Companion.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button data-tod="dusk" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-medium cursor-pointer">Dusk</button>
          <button data-tod="night" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-medium cursor-pointer">Night</button>
          <button data-tod="day" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-medium cursor-pointer">Day</button>
          <button id="xr-spin" class="px-3 py-1.5 rounded-lg sg-subtle text-xs font-medium cursor-pointer">Toggle Spin</button>
          <button id="xr-launch-btn" class="an-btn-primary px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer">Launch WebXR Mode</button>
        </div>
      </div>
      <div id="xr-canvas-host" data-testid="xr-canvas-host" class="w-full h-[460px] rounded-2xl overflow-hidden border border-slate-700/60 bg-[#0b162a]"></div>
      <div id="xr-studio-stage" class="text-xs text-slate-400">The XR app is best viewed in an Android XR device like Galaxy XR or XREAL AURA. On desktop, enjoy the interactive 3D preview above.</div>
    </div>
  `;

  const host = container.querySelector('#xr-canvas-host') as HTMLElement;
  unmountXRScene();
  activeSkyline = mountSingaporeSkyline(host);

  container.querySelectorAll('[data-tod]').forEach((b) => {
    b.addEventListener('click', () => {
      activeSkyline?.setTimeOfDay(b.getAttribute('data-tod') as 'dusk' | 'night' | 'day');
    });
  });
  container.querySelector('#xr-spin')?.addEventListener('click', () => activeSkyline?.toggleSpin());
  container.querySelector('#xr-launch-btn')?.addEventListener('click', () => {
    launchWebXRCompanion().catch(() => {});
  });
}

export function renderAboutView(container: HTMLElement) {
  container.innerHTML = `
    <div class="max-w-4xl mx-auto space-y-6 sg-fade-up pb-10">
      <div class="sg-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5">
        <div class="an-logo-glow w-36 h-36 sm:w-44 sm:h-44 rounded-3xl overflow-hidden border border-sky-400/40 shrink-0 bg-[#040814]">
          <img src="${BRAND_BANNER_URL}" alt="Singapore AI by ApexNova Games" class="w-full h-full object-cover" />
        </div>
        <div class="text-center sm:text-left space-y-1.5">
          <h1 class="font-display text-2xl sm:text-3xl font-bold">Singapore AI</h1>
          <p class="text-sm text-sky-400 font-semibold">Intelligence Beyond Boundaries · Developed by ApexNova Games</p>
          <p class="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
            An independent commercial AI platform uniting multi-model reasoning, Singapore Intelligence across 10 domains, App &amp; Game Studios, Image/SVG/Video/Voice studios, documents export, marketplace, and interactive 3D WebXR.
          </p>
        </div>
      </div>
      <section class="sg-surface rounded-xl p-5 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        <p><strong>Singapore AI</strong> is a commercial artificial intelligence, research, and creative platform owned and operated by <strong>ApexNova Games</strong>. It is an independent technology product and does <strong>not</strong> claim government ownership, endorsement, or official ministry affiliation.</p>
        <p><strong>Core Mission:</strong> Intelligence, Innovation and Discovery for Singapore and the World.</p>
      </section>
      <section class="sg-surface rounded-xl p-5 space-y-2 text-xs">
        <h2 class="font-display font-bold text-base">Publishing Readiness &amp; Legal Links</h2>
        <ul class="list-disc list-inside space-y-1.5 text-slate-500 dark:text-slate-300">
          <li><strong>Web:</strong> Production Express + Vite build (<code>npm run build &amp;&amp; npm start</code>), standalone <code>/privacy</code> &amp; <code>/terms</code> routes ready.</li>
          <li><strong>Android (Google Play):</strong> Ready to wrap via TWA / Capacitor with Google Play Billing required for in-app digital purchases.</li>
          <li><strong>itch.io:</strong> Games generated in Game Studio export as standalone HTML5 files ready for itch.io upload.</li>
          <li><strong>Windows:</strong> Compatible with Electron / Tauri packaging pointing to your hosted production HTTPS origin.</li>
        </ul>
        <div class="flex gap-4 pt-3 font-semibold">
          <a href="/privacy" target="_blank" class="text-sky-400 underline">Standalone Privacy Policy ↗</a>
          <a href="/terms" target="_blank" class="text-sky-400 underline">Standalone Terms &amp; Conditions ↗</a>
        </div>
      </section>
    </div>
  `;
}
