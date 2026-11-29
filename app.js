(() => {
  // ---- vocabulary, as the board uses it ----
  const HZ = [['short', '3–6 months'], ['medium', '1–3 years'], ['long', '3+ years']];
  const HZL = Object.fromEntries(HZ);
  const IXS = [['n50', 'Nifty 50'], ['n100', 'Nifty 100'], ['mid150', 'Midcap 150'], ['n200', 'Nifty 200'], ['small250', 'Smallcap 250'], ['n500', 'Nifty 500']];
  const IXL = Object.fromEntries(IXS);
  const ROUTES = [['what', 'What to do'], ['stock', 'Look up a stock'], ['test', 'Does it work'], ['method', 'Method']];
  const SECS = [['levels', 'Levels'], ['why', 'Why these levels'], ['signals', 'Signals'], ['market', 'Market'], ['news', 'News']];
  const CALLS = ['All', 'Buy', 'Wait', 'No call'];
  const FILES = { five: 'n5_five.json', stocks: 'n5_stocks.json', ana: 'n5_analyst.json', news: 'n5_stock_news.json', uni: 'n5_universe.json', zmeta: 'n5_watchlist_meta.json', pt: 'ptest.json', ptg: 'ptest_gates.json', n2: 'n200.json', n2g: 'n200_gates.json', facts: 'facts.json' };

  // ---- helpers ----
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, d = 0) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const inr = (n, d = 0) => (n == null || isNaN(n) ? '—' : '₹' + num(n, d));
  const sgn = (n, d = 1) => (n == null || isNaN(n) ? '—' : (n >= 0 ? '+' : '−') + Math.abs(n).toFixed(d) + '%');
  const callCls = (c) => (c === 'Buy' ? 'buy' : c === 'Wait' ? 'wait' : 'none');
  const chip = (c) => `<span class="call ${callCls(c)}">${esc(c || '—')}</span>`;
  const dateTxt = (iso) => { if (!iso) return '—'; const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? esc(iso) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); };

  // ---- state ----
  const D = {};
  const BY = { five: {}, stock: {}, ana: {}, news: {} };
  const S = { hold: [], route: 'what', ix: 'n50', fh: 'any', fc: 'All', q: '', sym: null, h: 'short', sec: 'levels', test: 'n50', theme: 'system' };

  function index() {
    D.five.forEach((r) => { (BY.five[r.symbol] ||= {})[r.horizon] = r; });
    D.stocks.forEach((s) => { BY.stock[s.symbol] = s; });
    D.ana.forEach((a) => { BY.ana[a.symbol] = a; });
    D.news.forEach((n) => { (BY.news[n.symbol] ||= []).push(n); });
    Object.values(BY.news).forEach((a) => a.sort((x, y) => (y.date || '').localeCompare(x.date || '')));
    const first = D.stocks.filter((s) => (s.idx || []).includes('n50')).sort((a, b) => a.name.localeCompare(b.name))[0] || D.stocks[0];
    S.sym = first.symbol;
  }
  const call = (sym, h) => BY.five[sym]?.[h]?.call || null;
  const members = (ix) => D.stocks.filter((s) => (s.idx || []).includes(ix));
  const priceDate = () => D.five[0]?.price_date || '';
  const stock = () => BY.stock[S.sym] || D.stocks[0];

  // ---- Holdings: kept in this browser only (localStorage), never sent anywhere ----
  const HK = 'nifty.holdings';
  const RANK = { sell: 0, trim: 1, buy: 2, hold: 3, none: 4 };
  const ACT = { sell: 'Sell: exit', trim: 'Sell part: take profit', buy: 'Add', hold: 'Hold', none: 'No levels' };
  const n2 = (x) => parseFloat(String(x).replace(/,/g, ''));
  function loadHold() { try { return JSON.parse(localStorage.getItem(HK) || '[]').filter((h) => h && h.symbol); } catch (e) { return []; } }
  function saveHold() { try { localStorage.setItem(HK, JSON.stringify(S.hold)); } catch (e) { /* private mode: lasts for this visit only */ } }
  function tpOf(t) { const m = /(?:take profit at|trim at|reaches) ₹\s?([\d,.]+)/i.exec(t || ''); return m ? n2(m[1]) : null; }
  function exitOf(t) { const m = /^(?:if held: )?exit below ₹\s?([\d,.]+)/i.exec(t || ''); return m ? n2(m[1]) : null; }
  function entryOf(t) {
    const s = t || '';
    let m = /^₹\s?([\d,.]+) or below/i.exec(s); if (m) return n2(m[1]);
    m = /^₹\s?[\d,.]+ to ₹\s?([\d,.]+)$/i.exec(s); if (m) return n2(m[1]);
    return null;
  }
  // what the rules say to do with a holding at one horizon, at the latest close P
  function holdAct(sym, h, P) {
    const f = BY.five[sym]?.[h];
    if (!f) return { tag: 'none', note: 'The rules set no levels at this horizon.' };
    const T = tpOf(f.sell), E = exitOf(f.exit), en = entryOf(f.entry);
    if (P != null && E != null && P < E) return { tag: 'sell', note: `Price is below the exit level ${inr(E)}.` };
    if (P != null && T != null && P >= T) return { tag: 'trim', note: `Price is at or above the take-profit level ${inr(T)}.` };
    if (P != null && f.call === 'Buy' && en != null && P <= en) return { tag: 'buy', note: `Price is in the entry zone (at or below ${inr(en)}).` };
    const bits = [];
    if (T != null) bits.push(`take profit or trim at ${inr(T)}`);
    if (E != null) bits.push(`exit below ${inr(E)}`);
    if (en != null && f.call !== 'Buy') bits.push(`add at or below ${inr(en)}`);
    if (!bits.length) bits.push(f.exit && !/^none/i.test(f.exit) ? f.exit.split('. ')[0] : 'no price level set');
    return { tag: 'hold', note: bits.join('; ') + '.' };
  }
  function holdingsBlock() {
    const list = S.hold.filter((h) => BY.stock[h.symbol]);
    const form = `<form id="hform" class="hform">
        <label>Stock<input id="hsym" list="hlist" placeholder="Symbol or name" autocomplete="off" required></label>
        <label>Shares <span class="opt">optional</span><input id="hqty" inputmode="decimal" autocomplete="off"></label>
        <label>Average buy price (₹) <span class="opt">optional</span><input id="havg" inputmode="decimal" autocomplete="off"></label>
        <button type="submit" class="hbtn">Save holding</button>
      </form>
      <p class="err" id="herr" role="alert"></p>
      <datalist id="hlist">${D.stocks.map((s) => `<option value="${esc(s.symbol)}">${esc(s.name)}</option>`).join('')}</datalist>`;
    const all = list.map((h) => {
      const P = BY.stock[h.symbol].price ?? null;
      return HZ.map(([k, label]) => ({ k, label, a: holdAct(h.symbol, k, P) }));
    });
    const count = (tags) => all.flat().filter((x) => tags.includes(x.a.tag)).length;
    const cards = list.map((h, i) => {
      const st = BY.stock[h.symbol], P = st.price ?? null, acts = all[i];
      const top = acts.reduce((best, x) => (RANK[x.a.tag] < RANK[best.a.tag] ? x : best), acts[0]);
      const avg = h.avg > 0 ? h.avg : null, qty = h.qty > 0 ? h.qty : null;
      const pl = P != null && avg ? (P / avg - 1) * 100 : null;
      const facts = [P != null ? `Price ${inr(P, 2)} at the ${dateTxt(priceDate())} close` : 'No price',
        avg ? `bought at ${inr(avg, 2)}${pl != null ? ` (${sgn(pl)})` : ''}` : null,
        qty ? `${num(qty, qty % 1 ? 2 : 0)} shares${P != null ? `, worth ${inr(qty * P)}` : ''}` : null].filter(Boolean).join(' · ');
      return `<article class="hcard">
        <div class="hhead">
          <div><button class="name" data-act="open" data-sym="${esc(h.symbol)}" data-h="short">${esc(st.name)}</button> <span class="stamp mono">${esc(h.symbol)}</span></div>
          <span class="act ${top.a.tag}">${ACT[top.a.tag]} <span class="stamp">· ${top.label}</span></span>
        </div>
        <p class="stamp mono" style="margin:6px 0 10px">${esc(facts)}</p>
        <div class="tablewrap"><table class="htable">
          <thead><tr><th>Horizon</th><th>Rules</th><th>Do now</th><th>Levels to watch</th></tr></thead>
          <tbody>${acts.map((x) => `<tr><td>${x.label}</td><td>${chip(call(h.symbol, x.k))}</td><td><span class="act ${x.a.tag}">${ACT[x.a.tag]}</span></td><td>${esc(x.a.note)}</td></tr>`).join('')}</tbody>
        </table></div>
        <button class="linkbtn" data-act="hdel" data-sym="${esc(h.symbol)}">Remove</button>
      </article>`;
    }).join('');
    const summary = list.length
      ? `<p class="summary"><b>${count(['sell'])}</b> sell · <b>${count(['trim'])}</b> take profit · <b>${count(['buy'])}</b> add · <b>${count(['hold', 'none'])}</b> hold, across ${list.length} holding${list.length > 1 ? 's' : ''} and three horizons.</p>${cards}`
      : '<p class="empty">You have no holdings saved. Add one below: for each horizon the page will say whether the rules call for a sell, a take-profit, an add or a hold, and at which price.</p>';
    return `<section class="holdings" aria-labelledby="hold-h">
      <h2 id="hold-h">Your holdings</h2>
      <p class="stamp">Saved in this browser only. Levels come from the latest close, so check the live price before you act. Not personal advice: the rules do not know your tax, costs or goals.</p>
      ${summary}
      <h3 class="formhead">${list.length ? 'Add or change a holding' : 'Add a holding'}</h3>
      ${form}
    </section>`;
  }

  // ---- What to do ----
  function matches(s) {
    if (S.fc === 'All') return true;
    const hs = S.fh === 'any' ? HZ.map((x) => x[0]) : [S.fh];
    return hs.some((h) => call(s.symbol, h) === S.fc);
  }
  function viewWhat() {
    const uni = D.uni.find((u) => u.ix === S.ix) || {};
    const rows = members(S.ix).filter(matches).sort((a, b) => a.name.localeCompare(b.name));
    const body = rows.map((s) => `<tr>
        <td><button class="name" data-act="open" data-sym="${esc(s.symbol)}" data-h="short">${esc(s.name)}</button>
          <div class="stamp mono">${esc(s.symbol)} · ${inr(s.price, 2)}</div></td>
        ${HZ.map(([h, label]) => `<td><button class="callbtn" data-act="open" data-sym="${esc(s.symbol)}" data-h="${h}" aria-label="${esc(s.name)}, ${label}: ${esc(call(s.symbol, h) || 'no call')}">${chip(call(s.symbol, h))}</button></td>`).join('')}
      </tr>`).join('');
    return `
      <p class="kicker">What to do, by horizon</p>
      <h1>Calls for ${esc(IXL[S.ix])} stocks</h1>
      <p class="stamp mono">Prices at the ${dateTxt(priceDate())} close · rebuilt daily · ${num(uni.covered)} of ${num(uni.members)} members covered</p>
      ${holdingsBlock()}
      <div class="disc" role="note" aria-label="Disclaimer">
        <div><b>Not personal investment advice.</b> This is not from a licensed adviser and does not know your money, goals or risk. It applies fixed rules to public data.</div>
        <div><b>Buy</b> means the stock looks better than other stocks in this index on these rules. It does not mean the market will rise.<br><b>Wait</b> means no entry at today's price. <b>No call</b> means the rules give no view.</div>
        <div><b>The method currently fails its backtest gates.</b> See <button data-act="go" data-v="test" style="text-decoration:underline">Does it work</button> before you rely on any call.</div>
      </div>
      <div class="controls">
        <div class="seg" role="group" aria-label="Index">${IXS.map(([k, label]) => `<button aria-pressed="${k === S.ix}" data-act="ix" data-v="${k}">${label}</button>`).join('')}</div>
        <div class="stamp" style="display:flex;gap:14px;flex-wrap:wrap">
          <label>Horizon <select id="fh"><option value="any"${S.fh === 'any' ? ' selected' : ''}>Any</option>${HZ.map(([h, l]) => `<option value="${h}"${S.fh === h ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Call <select id="fc">${CALLS.map((c) => `<option${S.fc === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>
        </div>
      </div>
      ${rows.length ? `<div class="tablewrap"><table>
        <thead><tr><th>Stock</th>${HZ.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead>
        <tbody>${body}</tbody></table></div>
        <p class="stamp" style="margin-top:12px">${num(rows.length)} shown. Select a stock or a call to open it at that horizon.</p>`
        : `<p class="empty">No stock in ${esc(IXL[S.ix])} matches these filters. Clear the filters or pick another index.</p>`}`;
  }

  // ---- Look up a stock ----
  function viewStock() {
    const st = stock();
    const row = BY.five[st.symbol]?.[S.h] || {};
    const an = BY.ana[st.symbol] || {};
    const pre = S.h; // stock fields use the same keys: short_, medium_, long_
    let panel = '';
    if (S.sec === 'levels') {
      panel = `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><b>${esc(HZL[S.h])}</b>${chip(row.call)}</div>
        <dl class="kv">
          <dt>Entry</dt><dd class="mono">${esc(row.entry || '—')}</dd>
          <dt>Take profit or review</dt><dd>${esc(row.sell || '—')}</dd>
          <dt>Exit or reassess</dt><dd>${esc(row.exit || '—')}</dd>
        </dl>
        <p style="margin-top:14px;font-size:14px">${esc(row.action || '')}</p>
      </div>
      <div class="sec" style="margin-top:26px;max-width:620px">
        <h2>Valuation range</h2>
        <dl class="kv">
          <dt>Bear case</dt><dd class="mono">${inr(st.fv_bear)} (${sgn(st.fv_bear && ((st.fv_bear / st.price) - 1) * 100)})</dd>
          <dt>Base case</dt><dd class="mono">${inr(st.fv_base)} (${sgn(st.fv_base && ((st.fv_base / st.price) - 1) * 100)})</dd>
          <dt>Bull case</dt><dd class="mono">${inr(st.fv_bull)} (${sgn(st.fv_bull && ((st.fv_bull / st.price) - 1) * 100)})</dd>
          <dt>Today</dt><dd class="mono">${inr(st.price, 2)} · ${esc(st.valuation_label || '')}</dd>
        </dl>
        <p class="stamp" style="margin-top:12px">Next results: ${esc(an.next_results || st.next_results || '—')}. Latest quarter: ${esc(st.latest_quarter || '—')}.</p>
      </div>`;
    } else if (S.sec === 'why') {
      panel = `<p>${esc(row.why || 'No note for this horizon.')}</p>
        <h2 style="margin-top:20px">Analyst summary</h2>
        <p>${esc(an.summary || '—')}</p>`;
    } else if (S.sec === 'signals') {
      panel = `<div class="gridTwo">
        <section><h2>For this horizon</h2><ul>
          <li><b>Supports the call:</b> ${esc(String(st[pre + '_supports'] || '—').replace(/^Supports the call:\s*/, ''))}</li>
          <li><b>Against it:</b> ${esc(String(st[pre + '_against'] || '—').replace(/^Against it:\s*/, ''))}</li>
          <li><b>Conviction:</b> ${esc(st[pre + '_conviction'] || '—')}</li>
        </ul></section>
        <section><h2>Technical, fundamental, valuation</h2><ul>
          <li>${esc(st.tech_text || '—')}</li><li>${esc(st.fund_text || '—')}</li><li>${esc(st.val_text || '—')}</li>
        </ul></section></div>`;
    } else if (S.sec === 'market') {
      panel = `<dl class="kv">
          <dt>1 week</dt><dd class="mono">${sgn(st.chg_1w)}</dd>
          <dt>1 month</dt><dd class="mono">${sgn(st.chg_1m)}</dd>
          <dt>3 months</dt><dd class="mono">${sgn(st.chg_3m)}</dd>
          <dt>6 months</dt><dd class="mono">${sgn(st.chg_6m)}</dd>
          <dt>1 year</dt><dd class="mono">${sgn(st.chg_1y)}</dd>
          <dt>Against Nifty, 3 months</dt><dd class="mono">${sgn(st.rel_3m_nifty)}</dd>
          <dt>Against ${esc(st.sector_index || 'sector')}, 3 months</dt><dd class="mono">${sgn(st.rel_3m_sector)}</dd>
          <dt>From 52-week high</dt><dd class="mono">${sgn(st.from_52w_high)}</dd>
        </dl>
        <p class="stamp" style="margin-top:14px">Nifty 50 closed at ${num(D.facts.nifty, 2)} on ${dateTxt(D.facts.as_of)}, ${sgn(D.facts.nifty_1d, 2)} on the day.</p>`;
    } else {
      const items = (BY.news[st.symbol] || []).slice(0, 10);
      panel = `${st.news_read ? `<p>${esc(st.news_read)}</p>` : ''}${st.news_watch ? `<p class="stamp">Watch: ${esc(st.news_watch)}</p>` : ''}
        ${items.length ? items.map((n) => `<div class="news"><span class="stamp mono">${dateTxt(n.date)}<br>${esc(n.source || '')}</span><span><a href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a></span></div>`).join('') : '<p class="empty">No recent headlines for this stock.</p>'}`;
    }
    const up = (st.price && an.price) ? '' : '';
    return `
      <p class="kicker">Look up a stock</p>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:16px">
        <div>
          <h1>${esc(st.name)}</h1>
          <p class="stamp mono" style="margin:0">${esc(st.symbol)} · ${esc(st.sector || '')} · ${esc(st.industry || '')}</p>
        </div>
        <div style="text-align:right">
          <div class="mono" style="font-size:30px;font-weight:600">${inr(st.price, 2)}</div>
          <div class="stamp mono">Close ${dateTxt(priceDate())}</div>
        </div>
      </div>
      <div class="controls">
        <div class="seg" role="group" aria-label="Horizon">${HZ.map(([h, l]) => `<button aria-pressed="${h === S.h}" data-act="h" data-v="${h}">${l}</button>`).join('')}</div>
        <label class="stamp">Stock <select id="pick">${members('n500').concat(members('n50')).filter((s, i, a) => a.findIndex((x) => x.symbol === s.symbol) === i).sort((a, b) => a.name.localeCompare(b.name)).map((s) => `<option value="${esc(s.symbol)}"${s.symbol === st.symbol ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      </div>
      <div class="tabs" role="tablist">${SECS.map(([k, l]) => `<button role="tab" aria-selected="${k === S.sec}" data-act="sec" data-v="${k}">${l}</button>`).join('')}</div>
      <div role="tabpanel">${panel}</div>${up}`;
  }

  // ---- Does it work ----
  function viewTest() {
    const isN2 = S.test === 'n200';
    const T = isN2 ? D.n2 : D.pt;
    const G = isN2 ? D.n2g : D.ptg;
    const met = G.filter((g) => g.outcome === 'Met').length;
    const pass = T.verdict === 'Pass';
    const bench = isN2 ? 'Nifty 50 BeES' : 'NIFTYBEES';
    return `
      <p class="kicker">Does the method work</p>
      <h1>Test against the index fund</h1>
      <p class="stamp mono">Run ${dateTxt(T.run_on)} on rules frozen ${dateTxt(T.rules_frozen)} · ${dateTxt(T.first_trade)} to ${dateTxt(T.end)} · ${num(T.years, 1)} years</p>
      <div class="controls">
        <div class="seg" role="group" aria-label="Test">${[['n50', 'Nifty 50 test'], ['n200', 'Nifty 200 test']].map(([k, l]) => `<button aria-pressed="${k === S.test}" data-act="test" data-v="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="verdict ${pass ? 'pass' : ''}" role="status">
        <b>${esc(String(T.verdict || '').toUpperCase())}</b>
        <p>${pass ? 'The method passed its gates on this test.' : `The method did not pass its gates on this test. It met ${met} of ${G.length}. Do not read the calls as evidence that the rules add value.`}</p>
      </div>
      <div class="grid2">
        <section>
          <h2>Gates</h2>
          <p class="stamp" style="margin:0 0 10px">A gate counts only if it is met. The verdict needs every gate.</p>
          <div class="tablewrap"><table>
            <thead><tr><th>Gate</th><th>Required</th><th>Result</th><th class="num">Status</th></tr></thead>
            <tbody>${G.map((g) => `<tr><td>${esc(g.gate)}</td><td>${esc(g.required)}</td><td class="mono">${esc(g.result)}</td><td class="num"><span class="res ${g.outcome === 'Met' ? 'pass' : 'fail'}">${esc(g.outcome)}</span></td></tr>`).join('')}</tbody>
          </table></div>
        </section>
        <section>
          <h2>Figures, a year after costs and tax</h2>
          <dl class="figs">
            <div><dt>Method</dt><dd class="mono">${num(T.strategy_cagr, 2)}%</dd></div>
            <div><dt>Index fund (${bench})</dt><dd class="mono">${num(T.benchmark_cagr, 2)}%</dd></div>
            <div><dt>Margin over the index fund</dt><dd class="mono">${sgn(T.excess, 2).replace('%', ' pts')}</dd></div>
            <div><dt>Worst fall: method / index fund</dt><dd class="mono">${num(T.strategy_max_fall, 1)}% / ${num(T.benchmark_max_fall, 1)}%</dd></div>
          </dl>
          <p class="stamp" style="margin-top:14px">Hurdle set in advance: ${sgn(T.hurdle, 1).replace('%', ' pts')} a year. Starting capital ${inr(T.capital)}. Figures are the backtest's own; they describe past rule outputs and do not predict returns.</p>
        </section>
      </div>`;
  }

  // ---- Method ----
  function viewMethod() {
    return `
      <p class="kicker">Method and limits</p>
      <h1>How the calls are made, and what they cannot do</h1>
      <p class="stamp mono">Rules version ${esc(D.zmeta?.version || '—')} · prices at the ${dateTxt(priceDate())} close · rebuilt daily</p>
      <div class="gridTwo" style="margin-top:26px">
        <section class="sec">
          <h2>What the calls mean</h2>
          <dl class="def">
            <dt>${chip('Buy')}</dt><dd>Better than the other stocks in this index on these rules. It does not mean the market will rise.</dd>
            <dt>${chip('Wait')}</dt><dd>No entry at today's price. The entry zone, where shown, is the price the rules would look again at.</dd>
            <dt>${chip('No call')}</dt><dd>The rules give no view at this horizon.</dd>
          </dl>
        </section>
        <section class="sec">
          <h2>The three horizons</h2>
          <p>Each horizon has a call, an entry, a take-profit or review level and an exit or reassessment condition. Levels come from price history, momentum and a valuation range, rounded to the nearest rupee.</p>
          <p class="stamp mono">${HZ.map((x) => x[1]).join(' · ')}</p>
        </section>
        <section class="sec">
          <h2>Limits</h2>
          <ul>
            <li>Built only from public prices, filings and news. No private information and no company meetings.</li>
            <li>The current backtests do not pass their gates. See <button data-act="go" data-v="test" style="text-decoration:underline">does the method work</button>.</li>
            <li>Past rule outputs do not predict future returns. Costs and taxes are simplified.</li>
            <li>Fundamentals update with each filing and can be months old. Each figure shows its date.</li>
            <li>One rule set for all stocks. It can be wrong for banks, cyclicals or companies with unusual accounts.</li>
          </ul>
        </section>
        <section class="sec">
          <h2>Who this is for</h2>
          <p>An individual investor who wants to check a stock quickly and then read the reasoning. Not a trader or a professional. This is not personal investment advice and is not from a licensed adviser. Decisions about your own money are yours.</p>
        </section>
      </div>`;
  }

  // ---- chrome ----
  function renderChrome() {
    $('#nav').innerHTML = ROUTES.map(([k, l]) => `<button data-act="go" data-v="${k}"${S.route === k ? ' aria-current="page"' : ''}>${l}</button>`).join('');
    const opts = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
    $('#theme').innerHTML = opts.map(([k, l]) => `<button aria-pressed="${S.theme === k}" data-act="theme" data-v="${k}">${l}</button>`).join('');
    $('#foot').textContent = 'Rule-based research from public data. Not personal investment advice, and not prepared by a licensed adviser. Links to news open the publisher’s page.';
  }
  function renderSearch() {
    const q = S.q.trim().toLowerCase();
    const box = $('#gres');
    if (!q) { box.innerHTML = ''; return; }
    const m = D.stocks.filter((s) => s.name.toLowerCase().includes(q) || s.symbol.toLowerCase().includes(q)).slice(0, 6);
    box.innerHTML = m.length
      ? m.map((s) => `<button data-act="open" data-sym="${esc(s.symbol)}" data-h="short"><span>${esc(s.name)} <span class="stamp mono">${esc(s.symbol)}</span></span><span class="stamp mono">${inr(s.price, 2)}</span></button>`).join('')
      : `<div class="empty" style="padding:10px 14px">No stock matches “${esc(S.q)}”.</div>`;
  }
  function render() {
    renderChrome();
    const v = { what: viewWhat, stock: viewStock, test: viewTest, method: viewMethod }[S.route];
    $('#app').innerHTML = v();
    renderSearch();
  }
  function applyTheme() {
    const r = document.documentElement;
    if (S.theme === 'system') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.theme);
  }
  function go(route, opts = {}) {
    S.route = route;
    if (opts.sym) S.sym = opts.sym;
    if (opts.h) S.h = opts.h;
    if (opts.sec) S.sec = opts.sec;
    if (opts.q !== undefined) { S.q = opts.q; const g = $('#gq'); if (g) g.value = opts.q; }
    const hash = route === 'stock' ? `#stock:${S.sym}` : '#' + route;
    try { history.replaceState(null, '', hash); } catch (e) { /* private mode */ }
    render();
    window.scrollTo(0, 0);
  }
  function parseHash() {
    const raw = (location.hash || '').slice(1);
    const [r, arg] = raw.split(':');
    if (r === 'stock' && arg && BY.stock[arg]) { S.route = 'stock'; S.sym = arg; }
    else if (ROUTES.some(([k]) => k === r)) S.route = r;
  }

  // ---- events ----
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const a = el.dataset.act, v = el.dataset.v;
    if (a === 'go') return go(v, { q: '' });
    if (a === 'open') return go('stock', { sym: el.dataset.sym, h: el.dataset.h, sec: 'levels', q: '' });
    if (a === 'ix') { S.ix = v; return render(); }
    if (a === 'h') { S.h = v; return render(); }
    if (a === 'sec') { S.sec = v; return render(); }
    if (a === 'test') { S.test = v; return render(); }
    if (a === 'hdel') { S.hold = S.hold.filter((h) => h.symbol !== el.dataset.sym); saveHold(); return render(); }
    if (a === 'theme') { S.theme = v; applyTheme(); return render(); }
  });
  document.addEventListener('change', (e) => {
    const id = e.target.id;
    if (id === 'fh') { S.fh = e.target.value; render(); }
    if (id === 'fc') { S.fc = e.target.value; render(); }
    if (id === 'pick') { S.sym = e.target.value; S.sec = S.sec; render(); }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'gq') { S.q = e.target.value; renderSearch(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'gq') { const f = document.querySelector('#gres button'); if (f) f.click(); }
    if (e.key === 'Escape' && e.target.id === 'gq') { e.target.value = ''; S.q = ''; renderSearch(); }
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'hform') return;
    e.preventDefault();
    const raw = ($('#hsym').value || '').trim(), q = raw.toLowerCase();
    const s = q && (D.stocks.find((x) => x.symbol.toLowerCase() === q) || D.stocks.find((x) => x.name.toLowerCase() === q));
    if (!s) { $('#herr').textContent = `No stock called “${raw}”. Pick one from the list, for example RELIANCE.`; return; }
    const qty = parseFloat($('#hqty').value), avg = parseFloat($('#havg').value);
    S.hold = S.hold.filter((h) => h.symbol !== s.symbol).concat([{ symbol: s.symbol, qty: qty > 0 ? qty : null, avg: avg > 0 ? avg : null }]);
    saveHold(); render();
  });
  window.addEventListener('hashchange', () => { parseHash(); render(); });

  // ---- start ----
  async function start() {
    applyTheme();
    try {
      const entries = await Promise.all(Object.entries(FILES).map(async ([k, f]) => [k, await (await fetch('data/' + f)).json()]));
      entries.forEach(([k, v]) => { D[k] = v; });
      index();
      S.hold = loadHold();
      parseHash();
      render();
    } catch (err) {
      console.error(err);
      $('#app').innerHTML = '<p class="err">The board data did not load. Refresh the page; if it keeps failing, the daily build is being redeployed.</p>';
    }
  }
  start();
})();
