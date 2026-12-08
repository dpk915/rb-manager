/* Restaurant & Banquet Manager — offline single-page app.
   Talks to the Spring Boot backend (/api). Data is shared by all staff. */
'use strict';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const ROLE = { owner: 'Owner / Admin', operator: 'Booking Operator', cashier: 'Cashier' };
const STATUSES = ['Enquiry', 'Confirmed', 'Event Completed', 'Cancelled'];
const STATUS_TAG = { 'Enquiry': 't-blue', 'Confirmed': 't-green', 'Event Completed': 't-grey', 'Cancelled': 't-red' };
const MODES = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Cheque', 'Other'];

const PERMS = {
  dashboard: ['owner'],
  collections: ['owner', 'cashier'],
  sales: ['owner', 'cashier'],
  bookings_view: ['owner', 'operator', 'cashier'],
  bookings_edit: ['owner', 'operator'],
  services: ['owner', 'operator'],
  payments: ['owner', 'cashier'],
  payment_delete: ['owner'],
  expenses: ['owner', 'cashier'],
  gst_report: ['owner'],
  staff: ['owner'], settings: ['owner'], audit: ['owner'], backup: ['owner']
};

const app = document.getElementById('app');
const TOKEN_KEY = 'rbms_token';
let db = null;      // data from the server for this user's role
let me = null;      // signed-in staff member
let pub = null;     // { setupDone, businessName } before sign-in
const state = { month: ymd(new Date()).slice(0, 7), bkFilter: 'All', bkSearch: '', hall: null, calMonth: ymd(new Date()).slice(0, 7), selDay: ymd(new Date()), collDate: ymd(new Date()), auditFilter: 'All' };

/* ---------- server ---------- */
function getToken() { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } }
function setToken(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) { } }
async function api(method, path, body) {
  const headers = { 'Accept': 'application/json' };
  const t = getToken();
  if (t) headers['Authorization'] = 'Bearer ' + t;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new Error('No connection to the server. Check internet and try again.');
  }
  let data = null;
  try { data = await res.json(); } catch (e) { }
  if (res.status === 401 && !path.startsWith('/api/public/')) {
    setToken(null); me = null; db = null;
    setTimeout(() => go('#/login'), 0);
    throw new Error((data && data.error) || 'Please sign in again.');
  }
  if (!res.ok) throw new Error((data && data.error) || ('Server error (' + res.status + ')'));
  return data;
}
async function loadAll() {
  const d = await api('GET', '/api/bootstrap');
  const ids = list => (list || []).forEach(x => { x.id = String(x.id); });
  ids(d.users); ids(d.sales); ids(d.bookings); ids(d.expenses);
  d.me.id = String(d.me.id);
  me = d.me;
  db = migrate({ settings: d.settings, users: d.users, sales: d.sales, bookings: d.bookings, expenses: d.expenses, audit: [] });
  return db;
}
// Run a server change, reload data, then show the next screen. Errors appear in errEl or as a toast.
let busy = false;
async function mutate(fn, okMsg, nextHash, errEl) {
  if (busy) return;
  busy = true;
  document.body.style.cursor = 'progress';
  try {
    const result = await fn();
    await loadAll();
    if (okMsg) toast(okMsg);
    const next = typeof nextHash === 'function' ? nextHash(result) : nextHash;
    if (next) go(next); else render();
  } catch (e) {
    const el = errEl && document.getElementById(errEl);
    if (el) el.innerHTML = '<div class="note err">' + h(e.message) + '</div>';
    else toast(e.message);
  } finally {
    busy = false;
    document.body.style.cursor = '';
  }
}
function save() { /* data is saved on the server */ }
function audit() { /* the server writes audit history */ }

/* ---------- helpers ---------- */
function migrate(d) {
  d.users = d.users || []; d.sales = d.sales || []; d.bookings = d.bookings || [];
  d.expenses = d.expenses || []; d.audit = d.audit || [];
  const s = d.settings;
  s.halls = s.halls || ['Hall A', 'Hall B'];
  s.eventTypes = s.eventTypes || ['Wedding', 'Reception', 'Engagement', 'Birthday', 'Anniversary', 'Corporate', 'Other'];
  s.expenseCategories = s.expenseCategories || ['Groceries', 'Staff Salary', 'Electricity', 'Gas / Fuel', 'Rent', 'Maintenance', 'Decoration', 'Marketing', 'Others'];
  s.nextBookingNo = s.nextBookingNo || 1001;
  if (s.defaultBanquetGst == null) s.defaultBanquetGst = 18;
  if (s.restaurantGst == null) s.restaurantGst = 5;
  return d;
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function nowIso() { return new Date().toISOString(); }
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function today() { return ymd(new Date()); }
const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
function money(n) { return INR.format(round2(n)); }
function round2(n) { return Math.round((+n || 0) * 100) / 100; }
function num(v) { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function h(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fdate(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return d + ' ' + MONTHS[+m - 1] + ' ' + y; }
function fdateShort(s) { if (!s) return ''; const [, m, d] = s.split('-'); return d + ' ' + MONTHS[+m - 1]; }
function fmonth(ym) { const [y, m] = ym.split('-'); return MONTHS[+m - 1] + ' ' + y; }
function ftime(t) { if (!t) return ''; let [H, M] = t.split(':').map(Number); const ap = H >= 12 ? 'PM' : 'AM'; H = H % 12 || 12; return H + ':' + String(M).padStart(2, '0') + ' ' + ap; }
function fdt(iso) { const d = new Date(iso); return fdateShort(ymd(d)) + ' ' + d.getFullYear() + ', ' + ftime(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')); }
function can(p) { return !!me && PERMS[p].includes(me.role); }
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function initials(n) { return String(n).trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
function shiftMonth(ym, delta) { let [y, m] = ym.split('-').map(Number); m += delta; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return y + '-' + String(m).padStart(2, '0'); }
function formData(form) { return Object.fromEntries(new FormData(form).entries()); }

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
function openModal(html) { const m = document.getElementById('modal'); m.innerHTML = '<div class="sheet">' + html + '</div>'; m.hidden = false; }
function closeModal() { const m = document.getElementById('modal'); m.hidden = true; m.innerHTML = ''; }
document.getElementById('modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
function confirmDialog(msg, yesLabel, onYes) {
  openModal('<div style="font-weight:700;font-size:16px">' + h(msg) + '</div><div class="btns"><button class="btn sec" onclick="closeModal()">Cancel</button><button class="btn danger" id="cfYes">' + h(yesLabel) + '</button></div>');
  document.getElementById('cfYes').onclick = () => { closeModal(); onYes(); };
}

function diff(a, b, fields) {
  const out = [];
  for (const [k, label, isMoney] of fields) {
    const x = a[k] ?? '', y = b[k] ?? '';
    if (String(x) !== String(y)) out.push(label + ': ' + (isMoney ? money(x) : (x || '—')) + ' → ' + (isMoney ? money(y) : (y || '—')));
  }
  return out.join('; ');
}

function shareText(filename, text) {
  if (window.Android && window.Android.shareText) { window.Android.shareText(filename, text); return; }
  openModal('<div style="font-weight:800;font-size:17px">' + h(filename) + '</div><div class="muted">Copy this text and paste it into WhatsApp, email or a note to keep it.</div>' +
    '<textarea id="shareTxt" class="in" style="height:180px" readonly aria-label="Text to copy">' + h(text) + '</textarea>' +
    '<div class="btns"><button class="btn sec" onclick="closeModal()">Close</button><button class="btn" id="copyBtn">Copy</button></div>');
  document.getElementById('copyBtn').onclick = () => {
    const ta = document.getElementById('shareTxt');
    const done = () => toast('Copied');
    try { navigator.clipboard.writeText(text).then(done, () => { ta.select(); document.execCommand('copy'); done(); }); }
    catch (e) { ta.select(); document.execCommand('copy'); done(); }
  };
}
function csv(rows) { return rows.map(r => r.map(c => { const s = String(c ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'); }

/* ---------- icons ---------- */
const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  sales: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  book: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
  chev: '<path d="M9 6l6 6-6 6"/>'
};
function icon(name, size) { size = size || 22; return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>'; }

/* ---------- layout ---------- */
function page(title, body, opts) {
  opts = opts || {};
  const back = opts.back ? '<a class="iconbtn" href="' + opts.back + '" aria-label="Back">' + icon('back') + '</a>' : '<span style="width:6px"></span>';
  const action = opts.action || '';
  let nav = '';
  if (opts.nav !== false) {
    const items = [
      ['#/home', 'home', 'Home', true],
      ['#/sales', 'sales', 'Sales', can('sales')],
      ['#/bookings', 'book', 'Bookings', can('bookings_view')],
      ['#/expenses', 'wallet', 'Expenses', can('expenses')],
      ['#/more', 'more', 'More', true]
    ].filter(i => i[3]);
    nav = '<nav class="nav"><div class="in2">' + items.map(i => '<a href="' + i[0] + '" class="' + (opts.tab === i[0] ? 'on' : '') + '">' + icon(i[1]) + i[2] + '</a>').join('') + '</div></nav>';
  }
  app.innerHTML = '<header class="top">' + back + '<h1>' + h(title) + '</h1>' + action + '</header><main class="main">' + body + '</main>' + (opts.fab || '') + nav;
  window.scrollTo(0, 0);
}
function field(label, name, value, type, attrs) {
  type = type || 'text';
  return '<div><label class="lbl" for="f_' + name + '">' + h(label) + '</label><input id="f_' + name + '" name="' + name + '" class="in" type="' + type + '" value="' + h(value ?? '') + '" ' + (attrs || '') + '></div>';
}
function moneyField(label, name, value, attrs) {
  return field(label, name, value === 0 || value ? value : '', 'number', 'inputmode="decimal" step="0.01" min="0" placeholder="0" ' + (attrs || ''));
}
function selectField(label, name, options, value, attrs) {
  return '<div><label class="lbl" for="f_' + name + '">' + h(label) + '</label><select id="f_' + name + '" name="' + name + '" class="in" ' + (attrs || '') + '>' + options.map(o => '<option' + (o === value ? ' selected' : '') + '>' + h(o) + '</option>').join('') + '</select></div>';
}
function textArea(label, name, value, ph) {
  return '<div><label class="lbl" for="f_' + name + '">' + h(label) + '</label><textarea id="f_' + name + '" name="' + name + '" class="in" placeholder="' + h(ph || '') + '">' + h(value || '') + '</textarea></div>';
}
function monthPicker() {
  return '<div style="display:flex;gap:8px;align-items:center"><button class="btn sec sm" onclick="setMonth(-1)" aria-label="Previous month">' + icon('left', 18) + '</button><input class="in" type="month" value="' + state.month + '" onchange="state.month=this.value||state.month;render()" aria-label="Month"><button class="btn sec sm" onclick="setMonth(1)" aria-label="Next month">' + icon('right', 18) + '</button></div>';
}
function setMonth(d) { state.month = shiftMonth(state.month, d); render(); }
function denied() { page('Not allowed', '<div class="card"><div>Your role (' + h(ROLE[me.role]) + ') does not have access to this screen.</div><a class="btn" href="#/home">Go home</a></div>', { tab: '' }); }

/* ---------- calculations ---------- */
function bill(b) {
  const agreed = round2(num(b.initial) - num(b.discount));
  const services = round2((b.services || []).reduce((s, x) => s + num(x.qty) * num(x.rate), 0));
  const subtotal = round2(agreed + services);
  const gstRate = num(b.gstRate);
  const gst = round2(subtotal * gstRate / 100);
  const final = round2(subtotal + gst);
  const paid = round2((b.payments || []).reduce((s, p) => s + num(p.amount), 0));
  return { agreed, services, subtotal, gstRate, gst, final, paid, balance: round2(final - paid) };
}
function saleCollections(s) { return num(s.cash) + num(s.upi) + num(s.card) + num(s.other); }
function monthStats(ym) {
  const sales = db.sales.filter(s => s.date.startsWith(ym));
  const restSales = sales.reduce((a, s) => a + num(s.total), 0);
  const restColl = sales.reduce((a, s) => a + saleCollections(s), 0);
  const bks = db.bookings.filter(b => b.date.startsWith(ym) && b.status !== 'Cancelled');
  const banqRev = bks.reduce((a, b) => a + bill(b).final, 0);
  let banqColl = 0;
  db.bookings.forEach(b => (b.payments || []).forEach(p => { if (p.date.startsWith(ym)) banqColl += num(p.amount); }));
  const exp = db.expenses.filter(e => e.date.startsWith(ym)).reduce((a, e) => a + num(e.amount), 0);
  const expCount = db.expenses.filter(e => e.date.startsWith(ym)).length;
  return { restSales, restColl, banqRev, banqColl, revenue: restSales + banqRev, collections: restColl + banqColl, expenses: exp, expCount, profit: restSales + banqRev - exp };
}
function dayCollections(date) {
  const modes = {};
  const add = (m, v) => { if (v) modes[m] = (modes[m] || 0) + v; };
  const s = db.sales.find(x => x.date === date);
  if (s) { add('Cash', num(s.cash)); add('UPI', num(s.upi)); add('Card', num(s.card)); add('Other', num(s.other)); }
  const pays = [];
  db.bookings.forEach(b => (b.payments || []).forEach(p => { if (p.date === date) { add(p.mode, num(p.amount)); pays.push({ b, p }); } }));
  const exps = db.expenses.filter(e => e.date === date);
  return { sale: s, pays, modes, rest: s ? saleCollections(s) : 0, banq: pays.reduce((a, x) => a + num(x.p.amount), 0), exp: exps.reduce((a, e) => a + num(e.amount), 0) };
}
function overlapping(b) {
  return db.bookings.filter(o => o.id !== b.id && o.status === 'Confirmed' && o.hall === b.hall && o.date === b.date && b.start < o.end && o.start < b.end);
}

/* ---------- setup & login ---------- */
function viewSetup() {
  app.innerHTML = '<div class="login"><div class="brand">Restaurant &amp; Banquet Manager</div><div class="muted">First-time setup. Create the owner account.</div>' +
    '<form class="card" onsubmit="return doSetup(event)">' +
    field('Business name', 'business', '', 'text', 'required') +
    field('Owner name', 'name', '', 'text', 'required') +
    field('Owner PIN (4–6 digits)', 'pin', '', 'password', 'inputmode="numeric" pattern="[0-9]{4,6}" required') +
    field('Banquet halls (comma separated)', 'halls', 'Hall A, Hall B', 'text', 'required') +
    '<div id="setupErr"></div><button class="btn" type="submit">Start</button></form></div>';
}
function doSetup(e) {
  e.preventDefault();
  const f = formData(e.target);
  mutate(async () => {
    const r = await api('POST', '/api/public/setup', { business: f.business.trim(), name: f.name.trim(), pin: f.pin, halls: f.halls.split(',').map(x => x.trim()).filter(Boolean) });
    setToken(r.token);
    pub = { setupDone: true, businessName: f.business.trim() };
  }, 'Welcome!', '#/home', 'setupErr');
  return false;
}
async function viewLogin() {
  app.innerHTML = '<div class="login"><div class="brand">' + h(pub ? pub.businessName : '') + '</div><div class="muted">Loading staff list…</div></div>';
  let users = [];
  try { users = await api('GET', '/api/public/users'); }
  catch (e) { return viewOffline(e.message); }
  app.innerHTML = '<div class="login"><div class="brand">' + h(pub ? pub.businessName : '') + '</div><div class="muted">Sign in to continue</div>' +
    '<form class="card" onsubmit="return doLogin(event)">' +
    '<div><label class="lbl" for="f_user">Staff member</label><select id="f_user" name="user" class="in">' +
    users.map(u => '<option value="' + h(u.id) + '">' + h(u.name + ' — ' + ROLE[u.role]) + '</option>').join('') + '</select></div>' +
    field('PIN', 'pin', '', 'password', 'inputmode="numeric" autocomplete="off" required') +
    '<div id="loginErr"></div><button class="btn" type="submit">Sign in</button></form></div>';
}
function doLogin(e) {
  e.preventDefault();
  const f = formData(e.target);
  mutate(async () => {
    const r = await api('POST', '/api/public/login', { userId: Number(f.user), pin: f.pin });
    setToken(r.token);
  }, '', '#/home', 'loginErr');
  return false;
}
function logout() { setToken(null); me = null; db = null; go('#/login'); }
function viewOffline(msg) {
  app.innerHTML = '<div class="login"><div class="brand">Can\'t reach the server</div><div class="muted">' + h(msg || '') + '</div>' +
    '<div class="muted small">If the server was idle it can take up to a minute to wake up.</div>' +
    '<button class="btn" onclick="boot()">Try again</button></div>';
}

/* ---------- home ---------- */
function viewHome() {
  let body = '<div class="row"><div><div class="muted">Hello, ' + h(me.name) + '</div><div style="font-size:21px;font-weight:800">' + h(db.settings.businessName) + '</div></div><span class="tag t-green">' + h(ROLE[me.role]) + '</span></div>';
  if (can('dashboard')) {
    const m = monthStats(state.month);
    const t = dayCollections(today());
    const pending = db.bookings.filter(b => b.status !== 'Cancelled' && bill(b).balance > 0.009);
    body += monthPicker() +
      '<div class="kpis">' +
      '<div class="kpi"><div class="muted small">Revenue</div><div class="v">' + money(m.revenue) + '</div><div class="muted small">Restaurant ' + money(m.restSales) + ' · Banquet ' + money(m.banqRev) + '</div></div>' +
      '<div class="kpi"><div class="muted small">Collections</div><div class="v">' + money(m.collections) + '</div><div class="muted small">Restaurant ' + money(m.restColl) + ' · Banquet ' + money(m.banqColl) + '</div></div>' +
      '<div class="kpi"><div class="muted small">Expenses</div><div class="v">' + money(m.expenses) + '</div><div class="muted small">' + m.expCount + ' entries</div></div>' +
      '<div class="kpi dark"><div class="muted small">Net profit</div><div class="v">' + money(m.profit) + '</div><div class="muted small">Revenue − Expenses</div></div></div>' +
      '<div class="card"><div class="ctitle"><span>Today</span><span class="muted">' + fdate(today()) + '</span></div>' +
      '<div class="row"><span>Restaurant sales</span><b>' + (t.sale ? money(t.sale.total) : '<a href="#/sales/new">Not entered</a>') + '</b></div>' +
      '<div class="row"><span>Banquet payments received</span><b>' + money(t.banq) + '</b></div>' +
      '<div class="row"><span>Expenses</span><b style="color:#A3341F">' + money(t.exp) + '</b></div></div>' +
      '<div class="g2"><a class="btn sec" href="#/gst">GST report</a><a class="btn sec" href="#/dues">Pending dues (' + pending.length + ')</a></div>';
  } else if (can('collections')) {
    body += collectionReport();
    body += '<div class="g2"><a class="btn" href="#/sales/new">Daily sales</a><a class="btn sec" href="#/expenses">Add expense</a></div>';
  }
  if (can('bookings_view')) body += upcomingCard();
  if (can('bookings_edit') && !can('dashboard')) body += '<a class="btn" href="#/bookings/new">' + icon('plus', 18) + 'New booking</a>';
  page('Home', body, { tab: '#/home' });
}
function collectionReport() {
  const d = dayCollections(state.collDate);
  let html = '<div class="card"><div class="ctitle"><span>Daily collection report</span></div>' +
    '<input class="in" type="date" value="' + state.collDate + '" onchange="state.collDate=this.value||state.collDate;render()" aria-label="Date">' +
    '<div class="row"><span>Restaurant collections</span><b>' + money(d.rest) + '</b></div>' +
    '<div class="row"><span>Banquet payments (' + d.pays.length + ')</span><b>' + money(d.banq) + '</b></div>';
  Object.keys(d.modes).forEach(k => { html += '<div class="row muted"><span>• ' + h(k) + '</span><span>' + money(d.modes[k]) + '</span></div>'; });
  html += '<div class="total"><span>Total collected</span><span class="v">' + money(d.rest + d.banq) + '</span></div>' +
    '<div class="row"><span>Expenses paid</span><b style="color:#A3341F">' + money(d.exp) + '</b></div></div>';
  return html;
}
function upcomingCard() {
  const t = today();
  const list = db.bookings.filter(b => b.date >= t && (b.status === 'Confirmed' || b.status === 'Enquiry')).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).slice(0, 5);
  let html = '<div class="card"><div class="ctitle"><span>Upcoming events</span><a href="#/bookings" class="small">View all</a></div>';
  if (!list.length) html += '<div class="empty">No upcoming events</div>';
  list.forEach(b => { html += bookingItem(b); });
  return html + '</div>';
}
function bookingItem(b) {
  const bl = bill(b);
  let due;
  if (b.status === 'Cancelled') due = '<span class="muted">' + (bl.paid ? 'Paid ' + money(bl.paid) : 'No payment') + '</span>';
  else if (bl.balance > 0.009) due = '<b style="color:#7A4F00">Due ' + money(bl.balance) + '</b>';
  else if (bl.balance < -0.009) due = '<b style="color:#24477A">Excess ' + money(-bl.balance) + '</b>';
  else due = '<b style="color:#15553A">Fully paid</b>';
  return '<a class="item" href="#/booking/' + b.id + '"><div class="row"><b style="font-size:15px">' + h(b.customer) + '</b><span class="tag ' + STATUS_TAG[b.status] + '">' + h(b.status) + '</span></div>' +
    '<div class="muted">' + h(b.no) + ' · ' + h(b.eventType) + ' · ' + h(b.hall) + '</div>' +
    '<div class="row" style="font-size:13px"><span>' + fdateShort(b.date) + ' · ' + ftime(b.start) + '–' + ftime(b.end) + '</span>' + due + '</div></a>';
}
function viewDues() {
  if (!can('bookings_view')) return denied();
  const list = db.bookings.filter(b => b.status !== 'Cancelled' && bill(b).balance > 0.009).sort((a, b) => a.date.localeCompare(b.date));
  const tot = list.reduce((s, b) => s + bill(b).balance, 0);
  page('Pending dues', '<div class="total"><span>Total pending</span><span class="v">' + money(tot) + '</span></div><div class="card flush">' + (list.length ? list.map(bookingItem).join('') : '<div class="empty">No pending dues</div>') + '</div>', { back: '#/home', tab: '#/home' });
}

/* ---------- restaurant daily sales ---------- */
function viewSales() {
  if (!can('sales')) return denied();
  const list = db.sales.filter(s => s.date.startsWith(state.month)).sort((a, b) => b.date.localeCompare(a.date));
  const tot = list.reduce((a, s) => a + num(s.total), 0);
  const gst = list.reduce((a, s) => a + num(s.cgst) + num(s.sgst) + num(s.igst), 0);
  let body = monthPicker() +
    '<div class="kpis"><div class="kpi"><div class="muted small">Sales · ' + fmonth(state.month) + '</div><div class="v">' + money(tot) + '</div><div class="muted small">' + list.length + ' days entered</div></div>' +
    '<div class="kpi"><div class="muted small">GST collected</div><div class="v">' + money(gst) + '</div></div></div>' +
    '<div class="card flush">';
  if (!list.length) body += '<div class="empty">No sales entered for this month</div>';
  list.forEach(s => {
    const c = saleCollections(s);
    const mismatch = Math.abs(c - num(s.total)) > 0.009;
    body += '<a class="item" href="#/sales/edit/' + s.id + '"><div class="row"><b>' + fdate(s.date) + '</b><b>' + money(s.total) + '</b></div>' +
      '<div class="row muted small"><span>Cash ' + money(s.cash) + ' · UPI ' + money(s.upi) + ' · Card ' + money(s.card) + (num(s.other) ? ' · Other ' + money(s.other) : '') + '</span>' + (mismatch ? '<span class="tag t-amber">Mismatch</span>' : '') + '</div></a>';
  });
  body += '</div>';
  page('Restaurant sales', body, { tab: '#/sales', fab: '<a class="fab" href="#/sales/new">' + icon('plus', 18) + 'Add day</a>' });
}
function viewSaleForm(id) {
  if (!can('sales')) return denied();
  const s = id ? db.sales.find(x => x.id === id) : null;
  if (id && !s) return go('#/sales');
  const v = s || { date: today() };
  const body = '<form class="main" style="padding:0" onsubmit="return saveSale(event,\'' + (id || '') + '\')" oninput="saleCheck()">' +
    '<div class="muted">One summary per business day. Changes are recorded in audit history.</div>' +
    '<div class="card">' + field('Sales date', 'date', v.date, 'date', 'required') +
    moneyField('Total sales amount', 'total', v.total, 'required') +
    '<div class="g2">' + moneyField('Taxable amount', 'taxable', v.taxable) + moneyField('Discount (if any)', 'discount', v.discount) +
    moneyField('CGST', 'cgst', v.cgst) + moneyField('SGST', 'sgst', v.sgst) + moneyField('IGST (if applicable)', 'igst', v.igst) +
    '<div><label class="lbl" for="f_rate">Auto GST %</label><div style="display:flex;gap:6px"><input id="f_rate" class="in" type="number" step="0.01" value="' + h(db.settings.restaurantGst) + '" style="min-width:0"><button type="button" class="btn sec sm" onclick="autoGst()">Calc</button></div></div></div>' +
    '<div class="muted small">“Calc” splits the total (GST inclusive) into taxable amount, CGST and SGST.</div></div>' +
    '<div class="card"><div class="ctitle">Collections</div><div class="g2">' +
    moneyField('Cash', 'cash', v.cash) + moneyField('UPI', 'upi', v.upi) + moneyField('Card', 'card', v.card) + moneyField('Other', 'other', v.other) +
    '</div><div id="collCheck"></div></div>' +
    textArea('Remarks', 'remarks', v.remarks) +
    '<div id="saleErr"></div><button class="btn" type="submit">' + (s ? 'Save changes' : 'Save daily summary') + '</button>' +
    (s ? '<div class="muted small" style="text-align:center">Created by ' + h(s.createdBy) + ' · ' + fdt(s.createdAt) + (s.updatedAt ? '<br>Last edited by ' + h(s.updatedBy) + ' · ' + fdt(s.updatedAt) : '') + '</div>' : '') +
    (s && me.role === 'owner' ? '<button type="button" class="btn danger" onclick="deleteSale(\'' + s.id + '\')">Delete entry</button>' : '') +
    '</form>';
  page(s ? 'Edit sales · ' + fdate(s.date) : 'Add daily sales', body, { back: '#/sales', tab: '#/sales' });
  saleCheck();
}
function saleCheck() {
  const g = n => num((document.getElementById('f_' + n) || {}).value);
  const el = document.getElementById('collCheck'); if (!el) return;
  const c = g('cash') + g('upi') + g('card') + g('other'), t = g('total');
  if (!t) { el.innerHTML = ''; return; }
  el.innerHTML = Math.abs(c - t) < 0.01 ? '<div class="note ok">Collections ' + money(c) + ' match total sales</div>' : '<div class="note warn">Collections ' + money(c) + ' differ from total ' + money(t) + ' by ' + money(Math.abs(t - c)) + '</div>';
}
function autoGst() {
  const t = num(document.getElementById('f_total').value), r = num(document.getElementById('f_rate').value);
  if (!t) return toast('Enter total sales first');
  const taxable = round2(t / (1 + r / 100)); const g = round2((t - taxable) / 2);
  document.getElementById('f_taxable').value = taxable;
  document.getElementById('f_cgst').value = g; document.getElementById('f_sgst').value = round2(t - taxable - g);
  document.getElementById('f_igst').value = 0;
}
function saveSale(e, id) {
  e.preventDefault();
  const f = formData(e.target);
  const dup = db.sales.find(s => s.date === f.date && s.id !== id);
  if (dup) { document.getElementById('saleErr').innerHTML = '<div class="note warn">A summary for ' + fdate(f.date) + ' already exists. <a href="#/sales/edit/' + dup.id + '">Edit it instead</a></div>'; return false; }
  const rec = { date: f.date, remarks: f.remarks.trim() };
  ['total', 'taxable', 'cgst', 'sgst', 'igst', 'cash', 'upi', 'card', 'other', 'discount'].forEach(k => rec[k] = round2(num(f[k])));
  state.month = f.date.slice(0, 7);
  mutate(() => id ? api('PUT', '/api/sales/' + id, rec) : api('POST', '/api/sales', rec), 'Sales saved', '#/sales', 'saleErr');
  return false;
}
function deleteSale(id) {
  confirmDialog('Delete this daily sales entry?', 'Delete', () => {
    mutate(() => api('DELETE', '/api/sales/' + id), 'Deleted', '#/sales');
  });
}

/* ---------- bookings ---------- */
function viewBookings() {
  if (!can('bookings_view')) return denied();
  const q = state.bkSearch.toLowerCase();
  const counts = {}; db.bookings.forEach(b => counts[b.status] = (counts[b.status] || 0) + 1);
  const t = today();
  let list = db.bookings.filter(b => (state.bkFilter === 'All' || b.status === state.bkFilter) &&
    (!q || [b.customer, b.mobile, b.alt, b.no, b.eventType].join(' ').toLowerCase().includes(q)));
  const up = list.filter(b => b.date >= t).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const past = list.filter(b => b.date < t).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  let body = '<input class="in" type="search" placeholder="Search name, mobile or booking ID" value="' + h(state.bkSearch) + '" oninput="state.bkSearch=this.value;bkListOnly()" aria-label="Search bookings">' +
    '<div class="chips">' + ['All'].concat(STATUSES).map(s => '<button class="chip' + (state.bkFilter === s ? ' on' : '') + '" onclick="state.bkFilter=\'' + s + '\';render()">' + h(s) + ' · ' + (s === 'All' ? db.bookings.length : (counts[s] || 0)) + '</button>').join('') + '</div>' +
    '<div id="bkList">' + bkListHtml(up, past) + '</div>';
  page('Bookings', body, {
    tab: '#/bookings', action: '<a class="btn sec sm" href="#/halls">Hall availability</a>',
    fab: can('bookings_edit') ? '<a class="fab" href="#/bookings/new">' + icon('plus', 18) + 'New booking</a>' : ''
  });
}
function bkListHtml(up, past) {
  let html = '';
  if (up.length) html += '<div class="muted small" style="font-weight:700;margin:4px 0 6px">UPCOMING</div><div class="card flush">' + up.map(bookingItem).join('') + '</div>';
  if (past.length) html += '<div class="muted small" style="font-weight:700;margin:14px 0 6px">PAST</div><div class="card flush">' + past.map(bookingItem).join('') + '</div>';
  if (!up.length && !past.length) html = '<div class="card"><div class="empty">No bookings found</div></div>';
  return html;
}
function bkListOnly() {
  // re-render only the list to keep keyboard focus in the search box
  const q = state.bkSearch.toLowerCase(), t = today();
  const list = db.bookings.filter(b => (state.bkFilter === 'All' || b.status === state.bkFilter) && (!q || [b.customer, b.mobile, b.alt, b.no, b.eventType].join(' ').toLowerCase().includes(q)));
  document.getElementById('bkList').innerHTML = bkListHtml(
    list.filter(b => b.date >= t).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    list.filter(b => b.date < t).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)));
}
function viewBookingForm(id, preDate) {
  if (!can('bookings_edit')) return denied();
  const b = id ? db.bookings.find(x => x.id === id) : null;
  if (id && !b) return go('#/bookings');
  const s = db.settings;
  const v = b || { date: preDate || today(), start: '19:00', end: '23:00', hall: state.hall || s.halls[0], status: 'Enquiry', eventType: s.eventTypes[0], gstRate: s.defaultBanquetGst };
  const body = '<form class="main" style="padding:0" onsubmit="return saveBooking(event,\'' + (id || '') + '\')" oninput="bkCalc()">' +
    '<div class="card"><div class="ctitle"><span>Customer</span><span class="muted small">ID ' + h(b ? b.no : 'BQ-' + s.nextBookingNo + ' (auto)') + '</span></div>' +
    field('Customer name', 'customer', v.customer, 'text', 'required') +
    '<div class="g2">' + field('Mobile number', 'mobile', v.mobile, 'tel', 'required inputmode="tel" pattern="[0-9+ ]{10,15}"') + field('Alternate mobile', 'alt', v.alt, 'tel', 'inputmode="tel" placeholder="Optional"') + '</div></div>' +
    '<div class="card"><div class="ctitle">Event</div><div class="g2">' +
    selectField('Event type', 'eventType', s.eventTypes.includes(v.eventType) ? s.eventTypes : s.eventTypes.concat([v.eventType]), v.eventType) +
    field('Event date', 'date', v.date, 'date', 'required') +
    field('Start time', 'start', v.start, 'time', 'required') + field('End time', 'end', v.end, 'time', 'required') +
    selectField('Banquet hall', 'hall', s.halls.includes(v.hall) ? s.halls : s.halls.concat([v.hall]), v.hall) +
    field('Expected guests', 'guests', v.guests, 'number', 'inputmode="numeric" min="0"') +
    '</div><div id="availNote"></div></div>' +
    '<div class="card"><div class="ctitle">Amount</div><div class="g2">' +
    moneyField('Initial booking amount', 'initial', v.initial, 'required') + moneyField('Discount', 'discount', v.discount) +
    moneyField('GST % on bill', 'gstRate', v.gstRate) + '<div></div></div>' +
    '<div class="row sep"><span style="font-weight:600">Agreed booking amount</span><span id="agreedOut" style="font-size:20px;font-weight:800"></span></div></div>' +
    '<div><div class="lbl">Booking status</div><div class="seg" id="statusSeg">' + STATUSES.map(st => '<button type="button" class="' + (st === v.status ? 'on' : '') + '" onclick="pickStatus(this,\'' + st + '\')">' + st.replace('Event ', '') + '</button>').join('') + '</div><input type="hidden" name="status" id="f_status" value="' + h(v.status) + '"></div>' +
    textArea('Special instructions', 'instructions', v.instructions, 'Menu, decoration, seating…') +
    textArea('Remarks', 'remarks', v.remarks, 'Internal notes') +
    '<div id="bkErr"></div><button class="btn" type="submit">' + (b ? 'Save changes' : 'Save booking') + '</button>' +
    (b && me.role === 'owner' ? '<button type="button" class="btn danger" onclick="deleteBooking(\'' + b.id + '\')">Delete booking</button>' : '') +
    '</form>';
  page(b ? 'Edit ' + b.no : 'New booking', body, { back: b ? '#/booking/' + b.id : '#/bookings', tab: '#/bookings', nav: false });
  bkCalc();
}
function pickStatus(btn, st) {
  document.querySelectorAll('#statusSeg button').forEach(x => x.classList.remove('on'));
  btn.classList.add('on'); document.getElementById('f_status').value = st; bkCalc();
}
function bkCalc() {
  const g = n => (document.getElementById('f_' + n) || {}).value;
  const out = document.getElementById('agreedOut'); if (!out) return;
  out.textContent = money(num(g('initial')) - num(g('discount')));
  const m = location.hash.match(/^#\/bookings\/edit\/(.+)$/);
  const probe = { id: m ? m[1] : null, hall: g('hall'), date: g('date'), start: g('start'), end: g('end') };
  const el = document.getElementById('availNote');
  if (!probe.date || !probe.start || !probe.end) { el.innerHTML = ''; return; }
  if (probe.end <= probe.start) { el.innerHTML = '<div class="note warn">End time must be after start time</div>'; return; }
  const clash = overlapping(probe);
  el.innerHTML = clash.length ? '<div class="note err">' + h(probe.hall) + ' already confirmed for ' + clash.map(c => h(c.customer) + ' (' + ftime(c.start) + '–' + ftime(c.end) + ')').join(', ') + '</div>'
    : '<div class="note ok">' + h(probe.hall) + ' is free for this slot · <a href="#/halls" onclick="state.hall=\'' + h(probe.hall) + '\';state.calMonth=\'' + probe.date.slice(0, 7) + '\';state.selDay=\'' + probe.date + '\'">View calendar</a></div>';
}
function saveBooking(e, id) {
  e.preventDefault();
  const f = formData(e.target);
  const err = m => { document.getElementById('bkErr').innerHTML = '<div class="note err">' + m + '</div>'; return false; };
  if (f.end <= f.start) return err('End time must be after start time.');
  const rec = {
    customer: f.customer.trim(), mobile: f.mobile.trim(), alt: f.alt.trim(), eventType: f.eventType, date: f.date, start: f.start, end: f.end,
    hall: f.hall, guests: f.guests ? parseInt(f.guests, 10) : null, initial: round2(num(f.initial)), discount: round2(num(f.discount)), gstRate: num(f.gstRate),
    status: f.status, instructions: f.instructions.trim(), remarks: f.remarks.trim()
  };
  if (rec.discount > rec.initial) return err('Discount cannot be more than the initial booking amount.');
  if (rec.status === 'Confirmed') {
    const clash = overlapping(Object.assign({ id }, rec));
    if (clash.length) return err('Cannot confirm: ' + h(rec.hall) + ' is already booked for ' + clash.map(c => h(c.no) + ' ' + h(c.customer)).join(', ') + ' at an overlapping time.');
  }
  mutate(() => id ? api('PUT', '/api/bookings/' + id, rec) : api('POST', '/api/bookings', rec),
    'Booking saved', r => '#/booking/' + r.id, 'bkErr');
  return false;
}
function deleteBooking(id) {
  confirmDialog('Delete this booking and all its payments?', 'Delete', () => {
    mutate(() => api('DELETE', '/api/bookings/' + id), 'Booking deleted', '#/bookings');
  });
}
function viewBooking(id) {
  if (!can('bookings_view')) return denied();
  const b = db.bookings.find(x => x.id === id);
  if (!b) return go('#/bookings');
  const bl = bill(b);
  let body = '<div class="card"><div class="row"><b style="font-size:17px">' + h(b.customer) + '</b><span class="tag ' + STATUS_TAG[b.status] + '">' + h(b.status) + '</span></div>' +
    '<div class="muted">' + h(b.eventType) + ' · ' + h(b.hall) + (b.guests ? ' · ' + h(b.guests) + ' guests' : '') + '</div>' +
    '<div class="muted">' + fdate(b.date) + ' · ' + ftime(b.start) + ' – ' + ftime(b.end) + '</div>' +
    '<div class="row"><a href="tel:' + h(b.mobile) + '">Call ' + h(b.mobile) + '</a>' + (b.alt ? '<a href="tel:' + h(b.alt) + '">' + h(b.alt) + '</a>' : '') + '</div>' +
    (b.instructions ? '<div class="small"><b>Instructions:</b> ' + h(b.instructions) + '</div>' : '') +
    (b.remarks ? '<div class="small muted"><b>Remarks:</b> ' + h(b.remarks) + '</div>' : '') +
    '<div class="muted small">Created by ' + h(b.createdBy) + ' · ' + fdt(b.createdAt) + '</div></div>';
  if (can('bookings_edit')) {
    body += '<div><div class="lbl">Change status</div><div class="seg">' + STATUSES.map(st => '<button class="' + (st === b.status ? 'on' : '') + '" onclick="setStatus(\'' + b.id + '\',\'' + st + '\')">' + st.replace('Event ', '') + '</button>').join('') + '</div></div>';
  }
  body += '<div class="card"><div class="ctitle">Final bill</div>' +
    '<div class="row"><span>Initial booking amount</span><span>' + money(b.initial) + '</span></div>' +
    '<div class="row"><span>Discount</span><span style="color:#A3341F">− ' + money(b.discount) + '</span></div>' +
    '<div class="row b sep"><span>Agreed booking amount</span><span>' + money(bl.agreed) + '</span></div>' +
    '<div class="muted small" style="font-weight:700;padding-top:4px">ADDITIONAL SERVICES</div>';
  if (!(b.services || []).length) body += '<div class="muted small">None added</div>';
  (b.services || []).forEach(s => {
    body += '<div class="row"><span>' + h(s.name) + (num(s.qty) !== 1 ? ' · ' + h(s.qty) + ' × ' + money(s.rate) : '') + '</span><span style="display:flex;gap:10px;align-items:center">' + money(num(s.qty) * num(s.rate)) +
      (can('services') ? '<button class="link" style="color:#A3341F" onclick="removeService(\'' + b.id + '\',\'' + s.id + '\')" aria-label="Remove ' + h(s.name) + '">✕</button>' : '') + '</span></div>';
  });
  if (can('services')) body += '<button class="btn dashed" onclick="serviceSheet(\'' + b.id + '\')">+ Add service</button>';
  if (bl.services) body += '<div class="row sep"><span>Subtotal</span><span>' + money(bl.subtotal) + '</span></div>';
  if (bl.gstRate) body += '<div class="row"><span>GST ' + bl.gstRate + '% (CGST ' + money(bl.gst / 2) + ' + SGST ' + money(bl.gst / 2) + ')</span><span>' + money(bl.gst) + '</span></div>';
  body += '<div class="total"><span>Final payable</span><span class="v">' + money(bl.final) + '</span></div></div>';

  body += '<div class="card"><div class="ctitle">Payments received</div>';
  if (!(b.payments || []).length) body += '<div class="muted small">No payments yet</div>';
  (b.payments || []).slice().sort((x, y) => x.date.localeCompare(y.date)).forEach(p => {
    body += '<div class="row"><div><div style="font-weight:600">' + h(p.type) + '</div><div class="muted small">' + fdateShort(p.date) + ' · ' + h(p.mode) + (p.ref ? ' · ' + h(p.ref) : '') + ' · by ' + h(p.by) + '</div></div><span style="display:flex;gap:10px;align-items:center;font-weight:600">' + money(p.amount) +
      (can('payment_delete') ? '<button class="link" style="color:#A3341F" onclick="removePayment(\'' + b.id + '\',\'' + p.id + '\')" aria-label="Delete payment">✕</button>' : '') + '</span></div>';
  });
  body += '<div class="row b sep"><span>Total paid</span><span style="color:#15553A">' + money(bl.paid) + '</span></div>';
  if (bl.balance > 0.009) body += '<div class="note warn row"><span>Balance due</span><span style="font-size:18px;font-weight:800">' + money(bl.balance) + '</span></div>';
  else if (bl.balance < -0.009) body += '<div class="note ok row" style="background:#E8EEF8;color:#24477A"><span>Paid in excess</span><span style="font-size:18px;font-weight:800">' + money(-bl.balance) + '</span></div>';
  else if (bl.final > 0) body += '<div class="note ok">Fully paid</div>';
  body += '</div>';

  if (can('payments')) {
    const type = (b.payments || []).length ? 'Installment' : 'Advance';
    body += '<form class="card" onsubmit="return addPayment(event,\'' + b.id + '\')"><div class="ctitle">Record payment</div><div class="g2">' +
      moneyField('Amount', 'amount', bl.balance > 0 ? '' : '', 'required min="0.01"') +
      selectField('Mode', 'mode', MODES, 'Cash') +
      selectField('Type', 'type', ['Advance', 'Installment', 'Final settlement', 'Refund adjustment'], type) +
      field('Date', 'date', today(), 'date', 'required') +
      '</div>' + field('Reference / note', 'ref', '', 'text', 'placeholder="Txn ID, cheque no."') +
      '<button class="btn" type="submit">Save payment</button></form>';
  }
  body += '<button class="btn sec" onclick="shareBill(\'' + b.id + '\')">Share bill summary</button>';
  page(b.no + ' · Bill', body, { back: '#/bookings', tab: '#/bookings', action: can('bookings_edit') ? '<a class="btn sec sm" href="#/bookings/edit/' + b.id + '">Edit</a>' : '' });
}
function setStatus(id, st) {
  const b = db.bookings.find(x => x.id === id);
  if (b.status === st) return;
  if (st === 'Confirmed') {
    const clash = overlapping(Object.assign({}, b));
    if (clash.length) return toast('Cannot confirm: ' + b.hall + ' already booked for ' + clash[0].customer);
  }
  mutate(() => api('PUT', '/api/bookings/' + id + '/status', { status: st }), 'Status: ' + st);
}
function serviceSheet(id) {
  openModal('<form onsubmit="return addService(event,\'' + id + '\')" style="display:flex;flex-direction:column;gap:12px"><div style="font-weight:800;font-size:17px">Add service</div>' +
    field('Service', 'name', '', 'text', 'required placeholder="Decoration, extra plates, DJ…" list="svcList"') +
    '<datalist id="svcList"><option>Decoration</option><option>Extra plates</option><option>DJ &amp; sound</option><option>Lighting</option><option>Photography</option><option>Extra hours</option></datalist>' +
    '<div class="g2">' + field('Quantity', 'qty', '1', 'number', 'inputmode="decimal" step="0.01" min="0.01" required') + moneyField('Rate', 'rate', '', 'required') + '</div>' +
    '<div class="btns"><button type="button" class="btn sec" onclick="closeModal()">Cancel</button><button class="btn" type="submit">Add</button></div></form>');
  setTimeout(() => { const i = document.getElementById('f_name'); if (i) i.focus(); }, 50);
}
function addService(e, id) {
  e.preventDefault();
  const f = formData(e.target);
  mutate(() => api('POST', '/api/bookings/' + id + '/services', { name: f.name.trim(), qty: num(f.qty), rate: round2(num(f.rate)) }), 'Service added');
  return false;
}
function removeService(id, sid) {
  const b = db.bookings.find(x => x.id === id); const s = b.services.find(x => x.id === sid);
  confirmDialog('Remove “' + s.name + '”?', 'Remove', () => {
    mutate(() => api('DELETE', '/api/bookings/' + id + '/services/' + encodeURIComponent(sid)), 'Service removed');
  });
}
function addPayment(e, id) {
  e.preventDefault();
  const f = formData(e.target);
  const amt = round2(num(f.amount));
  if (amt <= 0) { toast('Enter an amount'); return false; }
  mutate(() => api('POST', '/api/bookings/' + id + '/payments', { amount: amt, mode: f.mode, type: f.type, date: f.date, ref: f.ref.trim() }), 'Payment saved');
  return false;
}
function removePayment(id, pid) {
  const b = db.bookings.find(x => x.id === id); const p = b.payments.find(x => x.id === pid);
  confirmDialog('Delete payment of ' + money(p.amount) + '?', 'Delete', () => {
    mutate(() => api('DELETE', '/api/bookings/' + id + '/payments/' + encodeURIComponent(pid)), 'Payment deleted');
  });
}
function shareBill(id) {
  const b = db.bookings.find(x => x.id === id); const bl = bill(b);
  const lines = [db.settings.businessName, 'Booking ' + b.no + ' — ' + b.customer, b.eventType + ', ' + b.hall + ', ' + fdate(b.date) + ' ' + ftime(b.start) + '–' + ftime(b.end), '',
    'Initial booking amount: ' + money(b.initial), 'Discount: ' + money(b.discount), 'Agreed amount: ' + money(bl.agreed)];
  (b.services || []).forEach(s => lines.push(s.name + ': ' + money(s.qty * s.rate)));
  if (bl.gstRate) lines.push('GST ' + bl.gstRate + '%: ' + money(bl.gst));
  lines.push('Final payable: ' + money(bl.final), 'Paid: ' + money(bl.paid), 'Balance: ' + money(bl.balance));
  shareText(b.no + '-bill.txt', lines.join('\n'));
}

/* ---------- hall availability ---------- */
function viewHalls() {
  if (!can('bookings_view')) return denied();
  const halls = db.settings.halls;
  if (!state.hall || !halls.includes(state.hall)) state.hall = halls[0];
  const ym = state.calMonth; const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1); const days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday first
  const inHall = db.bookings.filter(b => b.hall === state.hall && b.status !== 'Cancelled' && b.date.startsWith(ym));
  let cal = '<div class="cal">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => '<div class="wd">' + d + '</div>').join('');
  for (let i = 0; i < lead; i++) cal += '<div></div>';
  const t = today();
  for (let d = 1; d <= days; d++) {
    const ds = ym + '-' + String(d).padStart(2, '0');
    const conf = inHall.filter(b => b.date === ds && b.status !== 'Enquiry');
    const enq = inHall.filter(b => b.date === ds && b.status === 'Enquiry');
    const mins = conf.reduce((a, b) => a + (toMin(b.end) - toMin(b.start)), 0);
    let cls = mins >= 600 || conf.length >= 2 ? 'full' : (conf.length || enq.length ? 'part' : '');
    if (ds === state.selDay) cls += ' sel';
    if (ds === t) cls += ' today';
    cal += '<button class="' + cls + '" onclick="state.selDay=\'' + ds + '\';render()" aria-label="' + fdate(ds) + '">' + d + '</button>';
  }
  cal += '</div>';
  const dayList = db.bookings.filter(b => b.hall === state.hall && b.date === state.selDay && b.status !== 'Cancelled').sort((a, b) => a.start.localeCompare(b.start));
  let body = '<div class="seg">' + halls.map(hl => '<button class="' + (hl === state.hall ? 'on' : '') + '" onclick="state.hall=this.textContent;render()">' + h(hl) + '</button>').join('') + '</div>' +
    '<div class="card"><div class="row"><button class="btn sec sm" onclick="state.calMonth=shiftMonth(state.calMonth,-1);render()" aria-label="Previous month">' + icon('left', 18) + '</button><b style="font-size:16px">' + fmonth(ym) + '</b><button class="btn sec sm" onclick="state.calMonth=shiftMonth(state.calMonth,1);render()" aria-label="Next month">' + icon('right', 18) + '</button></div>' + cal +
    '<div class="legend"><span><i style="background:#C9472C"></i>Fully booked</span><span><i style="background:#FBE6BF"></i>Partly booked / enquiry</span><span><i style="border:1px solid #CFD6CF"></i>Free</span></div></div>' +
    '<div class="card"><div class="ctitle"><span>' + h(state.hall) + ' · ' + fdate(state.selDay) + '</span></div>';
  if (!dayList.length) body += '<div class="note ok">Free all day</div>';
  dayList.forEach(b => {
    body += '<a class="row" href="#/booking/' + b.id + '" style="border:1px solid #EEF1EC;border-radius:10px;padding:9px 12px;color:#17201B"><div><div style="font-weight:600">' + ftime(b.start) + ' – ' + ftime(b.end) + '</div><div class="muted small">' + h(b.customer) + ' · ' + h(b.eventType) + '</div></div><span class="tag ' + STATUS_TAG[b.status] + '">' + h(b.status) + '</span></a>';
  });
  if (can('bookings_edit') && state.selDay >= t) body += '<a class="btn" href="#/bookings/new?date=' + state.selDay + '">' + icon('plus', 18) + 'Book ' + h(state.hall) + ' on ' + fdateShort(state.selDay) + '</a>';
  body += '</div>';
  page('Hall availability', body, { back: '#/bookings', tab: '#/bookings' });
}
function toMin(t) { const [a, b] = t.split(':').map(Number); return a * 60 + b; }

/* ---------- expenses ---------- */
function viewExpenses(editId) {
  if (!can('expenses')) return denied();
  const cats = db.settings.expenseCategories;
  const list = db.expenses.filter(e => e.date.startsWith(state.month)).sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  const tot = list.reduce((a, e) => a + num(e.amount), 0);
  const byCat = {}; list.forEach(e => byCat[e.category] = (byCat[e.category] || 0) + num(e.amount));
  const maxC = Math.max(1, ...Object.values(byCat));
  const ed = editId ? db.expenses.find(x => x.id === editId) : null;
  const v = ed || { date: today(), category: cats[0], unit: 'Restaurant', mode: 'Cash' };
  let body = monthPicker() + '<div class="card"><div class="row"><span class="muted">' + fmonth(state.month) + '</span><span style="font-size:22px;font-weight:800">' + money(tot) + '</span></div>';
  Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]).forEach(c => {
    body += '<div class="bar"><span>' + h(c) + '</span><div class="trk"><div style="width:' + Math.max(3, byCat[c] / maxC * 100) + '%"></div></div><span style="text-align:right">' + money(byCat[c]) + '</span></div>';
  });
  if (!list.length) body += '<div class="muted small">No expenses this month</div>';
  body += '</div><form class="card" id="expForm" onsubmit="return saveExpense(event,\'' + (ed ? ed.id : '') + '\')"><div class="ctitle">' + (ed ? 'Edit expense' : 'Add expense') + '</div><div class="g2">' +
    moneyField('Amount', 'amount', v.amount, 'required min="0.01"') +
    selectField('Category', 'category', cats.includes(v.category) ? cats : cats.concat([v.category]), v.category) +
    selectField('Business unit', 'unit', ['Restaurant', 'Banquet', 'Common'], v.unit) +
    selectField('Paid via', 'mode', MODES, v.mode) +
    field('Date', 'date', v.date, 'date', 'required') + field('Paid to', 'payee', v.payee, 'text', 'placeholder="Vendor / person"') +
    '</div>' + field('Note', 'note', v.note, 'text', 'placeholder="Details"') +
    '<div class="btns">' + (ed ? '<a class="btn sec" href="#/expenses">Cancel</a>' : '') + '<button class="btn" type="submit">' + (ed ? 'Save changes' : 'Save expense') + '</button></div>' +
    (ed ? '<button type="button" class="btn danger" onclick="deleteExpense(\'' + ed.id + '\')">Delete expense</button>' : '') + '</form>' +
    '<div class="card flush">';
  list.forEach(e => {
    body += '<a class="item" href="#/expenses/edit/' + e.id + '"><div class="row"><b>' + h(e.note || e.category) + '</b><b>' + money(e.amount) + '</b></div><div class="muted small">' + fdateShort(e.date) + ' · ' + h(e.category) + ' · ' + h(e.unit) + ' · ' + h(e.mode) + (e.payee ? ' · ' + h(e.payee) : '') + '</div></a>';
  });
  if (!list.length) body += '<div class="empty">Nothing recorded yet</div>';
  body += '</div>';
  page('Expenses', body, { tab: '#/expenses' });
  if (ed) document.getElementById('expForm').scrollIntoView();
}
function saveExpense(e, id) {
  e.preventDefault();
  const f = formData(e.target);
  const rec = { amount: round2(num(f.amount)), category: f.category, unit: f.unit, mode: f.mode, date: f.date, payee: f.payee.trim(), note: f.note.trim() };
  if (rec.amount <= 0) { toast('Enter an amount'); return false; }
  state.month = rec.date.slice(0, 7);
  mutate(() => id ? api('PUT', '/api/expenses/' + id, rec) : api('POST', '/api/expenses', rec), 'Expense saved', '#/expenses');
  return false;
}
function deleteExpense(id) {
  confirmDialog('Delete this expense?', 'Delete', () => {
    mutate(() => api('DELETE', '/api/expenses/' + id), 'Deleted', '#/expenses');
  });
}

/* ---------- GST ---------- */
function gstData(ym) {
  const sales = db.sales.filter(s => s.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date));
  const r = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
  sales.forEach(s => { r.taxable += num(s.taxable); r.cgst += num(s.cgst); r.sgst += num(s.sgst); r.igst += num(s.igst); });
  const bks = db.bookings.filter(b => b.date.startsWith(ym) && b.status !== 'Cancelled').sort((a, b) => a.date.localeCompare(b.date));
  const q = { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
  bks.forEach(b => { const bl = bill(b); q.taxable += bl.subtotal; q.cgst += bl.gst / 2; q.sgst += bl.gst / 2; });
  return { sales, bks, r, q, t: { taxable: r.taxable + q.taxable, cgst: r.cgst + q.cgst, sgst: r.sgst + q.sgst, igst: r.igst } };
}
function viewGst() {
  if (!can('gst_report')) return denied();
  const g = gstData(state.month);
  const totalGst = g.t.cgst + g.t.sgst + g.t.igst;
  const tr = (n, x, cls) => '<tr' + (cls ? ' class="b"' : '') + '><td>' + n + '</td><td>' + money(x.taxable) + '</td><td>' + money(x.cgst) + '</td><td>' + money(x.sgst) + '</td><td>' + money(x.igst) + '</td></tr>';
  let body = monthPicker() +
    '<div class="kpis"><div class="kpi dark"><div class="muted small">Total GST</div><div class="v">' + money(totalGst) + '</div></div><div class="kpi"><div class="muted small">Taxable value</div><div class="v">' + money(g.t.taxable) + '</div></div></div>' +
    '<div class="card"><div class="ctitle">By business</div><div class="tscroll"><table><thead><tr><th>Unit</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th></tr></thead><tbody>' +
    tr('Restaurant', g.r) + tr('Banquet', g.q) + tr('Total', g.t, 1) + '</tbody></table></div></div>' +
    '<div class="card"><div class="ctitle">Restaurant · day-wise</div><div class="tscroll"><table><thead><tr><th>Date</th><th>Taxable</th><th>CGST</th><th>SGST</th><th>IGST</th></tr></thead><tbody>' +
    (g.sales.length ? g.sales.map(s => '<tr><td>' + fdateShort(s.date) + '</td><td>' + money(s.taxable) + '</td><td>' + money(s.cgst) + '</td><td>' + money(s.sgst) + '</td><td>' + money(s.igst) + '</td></tr>').join('') : '<tr><td colspan="5" class="muted" style="text-align:center">No entries</td></tr>') +
    '</tbody></table></div></div>' +
    '<div class="card"><div class="ctitle">Banquet · by event</div><div class="tscroll"><table><thead><tr><th>Booking</th><th>Taxable</th><th>GST %</th><th>GST</th></tr></thead><tbody>' +
    (g.bks.length ? g.bks.map(b => { const bl = bill(b); return '<tr><td>' + h(b.no) + ' · ' + fdateShort(b.date) + '</td><td>' + money(bl.subtotal) + '</td><td>' + bl.gstRate + '%</td><td>' + money(bl.gst) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="muted" style="text-align:center">No events</td></tr>') +
    '</tbody></table></div></div>' +
    '<button class="btn sec" onclick="exportGst()">Share as CSV (Excel)</button>' +
    '<div class="muted small" style="text-align:center">Figures update automatically from daily sales and banquet bills. Banquet GST uses the GST % set on each booking.</div>';
  page('GST report', body, { back: '#/home', tab: '#/home' });
}
function exportGst() {
  const g = gstData(state.month);
  const rows = [['GST report', fmonth(state.month), db.settings.businessName], [], ['Section', 'Date', 'Reference', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total']];
  g.sales.forEach(s => rows.push(['Restaurant', s.date, 'Daily sales', s.taxable, s.cgst, s.sgst, s.igst, s.total]));
  g.bks.forEach(b => { const bl = bill(b); rows.push(['Banquet', b.date, b.no + ' ' + b.customer, bl.subtotal, round2(bl.gst / 2), round2(bl.gst / 2), 0, bl.final]); });
  rows.push([], ['Total', '', '', round2(g.t.taxable), round2(g.t.cgst), round2(g.t.sgst), round2(g.t.igst), '']);
  shareText('GST-' + state.month + '.csv', csv(rows));
}

/* ---------- more / staff / settings / audit / backup ---------- */
function viewMore() {
  const items = [
    [can('bookings_view'), '#/halls', 'Hall availability'],
    [can('bookings_view'), '#/dues', 'Pending dues'],
    [can('gst_report'), '#/gst', 'GST report'],
    [can('staff'), '#/staff', 'Staff & permissions'],
    [can('settings'), '#/settings', 'Business settings'],
    [can('audit'), '#/audit', 'Audit history'],
    [can('backup'), '#/backup', 'Backup & restore'],
    [true, '#/pin', 'Change my PIN']
  ].filter(i => i[0]);
  const body = '<div class="card" style="flex-direction:row;align-items:center"><span class="av">' + h(initials(me.name)) + '</span><div style="flex:1"><b>' + h(me.name) + '</b><div class="muted small">' + h(ROLE[me.role]) + '</div></div></div>' +
    '<div class="card flush menu">' + items.map(i => '<a href="' + i[1] + '">' + h(i[2]) + icon('chev', 18) + '</a>').join('') + '</div>' +
    '<button class="btn danger" onclick="logout()">Sign out</button>' +
    '<div class="muted small" style="text-align:center">Data is saved on the server and shared with your staff.</div>';
  page('More', body, { tab: '#/more' });
}
function viewStaff() {
  if (!can('staff')) return denied();
  let body = '<div class="card flush">' + db.users.map(u => '<div class="item" style="flex-direction:row;align-items:center;gap:10px"><span class="av">' + h(initials(u.name)) + '</span><div style="flex:1"><b>' + h(u.name) + '</b><div class="muted small">' + h(ROLE[u.role]) + '</div></div>' +
    (u.id === me.id ? '<span class="tag t-green">You</span>' : '<button class="btn sec sm" onclick="staffSheet(\'' + u.id + '\')">' + (u.active ? 'Manage' : 'Inactive') + '</button>') + '</div>').join('') + '</div>' +
    '<button class="btn" onclick="staffSheet()">' + icon('plus', 18) + 'Add staff</button>' +
    '<div class="ctitle" style="padding-top:6px">Role permissions</div>' +
    '<div class="card tscroll"><table><thead><tr><th>Permission</th><th>Owner</th><th>Operator</th><th>Cashier</th></tr></thead><tbody>' +
    [['Dashboards & reports', 'dashboard'], ['Daily collection report', 'collections'], ['Manage staff', 'staff'], ['Bookings: view', 'bookings_view'], ['Bookings: create / edit', 'bookings_edit'], ['Additional services', 'services'], ['Restaurant daily sales', 'sales'], ['Record banquet payments', 'payments'], ['Expenses', 'expenses'], ['GST report', 'gst_report'], ['Business settings', 'settings']]
      .map(([n, p]) => '<tr><td>' + n + '</td>' + ['owner', 'operator', 'cashier'].map(r => '<td>' + (PERMS[p].includes(r) ? '✓' : '—') + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div><div class="muted small">Booking operators can see payment status on each booking but cannot record payments, expenses or view financial reports.</div>';
  page('Staff & permissions', body, { back: '#/more', tab: '#/more' });
}
function staffSheet(id) {
  const u = id ? db.users.find(x => x.id === id) : null;
  openModal('<form onsubmit="return saveStaff(event,\'' + (id || '') + '\')" style="display:flex;flex-direction:column;gap:12px"><div style="font-weight:800;font-size:17px">' + (u ? 'Manage ' + h(u.name) : 'Add staff') + '</div>' +
    field('Name', 'name', u ? u.name : '', 'text', 'required') +
    '<div><label class="lbl" for="f_role">Role</label><select id="f_role" name="role" class="in">' + Object.keys(ROLE).map(r => '<option value="' + r + '"' + (u && u.role === r ? ' selected' : '') + '>' + ROLE[r] + '</option>').join('') + '</select></div>' +
    field(u ? 'New PIN (leave blank to keep)' : 'PIN (4–6 digits)', 'pin', '', 'password', 'inputmode="numeric" pattern="[0-9]{4,6}" ' + (u ? '' : 'required')) +
    (u ? '<label class="row" style="justify-content:flex-start"><input type="checkbox" name="active" ' + (u.active ? 'checked' : '') + ' style="width:22px;height:22px"> Active (can sign in)</label>' : '') +
    '<div id="staffErr"></div><div class="btns"><button type="button" class="btn sec" onclick="closeModal()">Cancel</button><button class="btn" type="submit">Save</button></div></form>');
}
function saveStaff(e, id) {
  e.preventDefault();
  const f = formData(e.target);
  const body = { name: f.name.trim(), role: f.role, pin: f.pin || null, active: id ? !!f.active : true };
  mutate(() => id ? api('PUT', '/api/users/' + id, body) : api('POST', '/api/users', body), 'Saved', null, 'staffErr');
  return false;
}
function viewPin() {
  page('Change my PIN', '<form class="card" onsubmit="return savePin(event)">' + field('Current PIN', 'old', '', 'password', 'inputmode="numeric" required') + field('New PIN (4–6 digits)', 'pin', '', 'password', 'inputmode="numeric" pattern="[0-9]{4,6}" required') + '<button class="btn" type="submit">Save</button></form>', { back: '#/more', tab: '#/more' });
}
function savePin(e) {
  e.preventDefault(); const f = formData(e.target);
  mutate(() => api('POST', '/api/me/pin', { oldPin: f.old, newPin: f.pin }), 'PIN changed', '#/more');
  return false;
}
function viewSettings() {
  if (!can('settings')) return denied();
  const s = db.settings;
  page('Business settings', '<form class="card" onsubmit="return saveSettings(event)">' +
    field('Business name', 'businessName', s.businessName, 'text', 'required') +
    field('Banquet halls (comma separated)', 'halls', s.halls.join(', '), 'text', 'required') +
    field('Event types (comma separated)', 'eventTypes', s.eventTypes.join(', '), 'text', 'required') +
    field('Expense categories (comma separated)', 'expenseCategories', s.expenseCategories.join(', '), 'text', 'required') +
    '<div class="g2">' + moneyField('Restaurant GST % (for auto-calc)', 'restaurantGst', s.restaurantGst) + moneyField('Default banquet GST %', 'defaultBanquetGst', s.defaultBanquetGst) + '</div>' +
    field('Next booking number', 'nextBookingNo', s.nextBookingNo, 'number', 'min="1"') +
    '<button class="btn" type="submit">Save settings</button></form>', { back: '#/more', tab: '#/more' });
}
function saveSettings(e) {
  e.preventDefault(); const f = formData(e.target);
  const list = v => v.split(',').map(x => x.trim()).filter(Boolean);
  const body = { businessName: f.businessName.trim(), halls: list(f.halls), eventTypes: list(f.eventTypes), expenseCategories: list(f.expenseCategories),
    restaurantGst: num(f.restaurantGst), defaultBanquetGst: num(f.defaultBanquetGst), nextBookingNo: parseInt(f.nextBookingNo, 10) || 0 };
  mutate(() => api('PUT', '/api/settings', body), 'Settings saved', '#/more');
  return false;
}
async function viewAudit() {
  if (!can('audit')) return denied();
  const ents = ['All', 'Booking', 'Daily sales', 'Expense', 'Staff', 'Settings', 'Session'];
  const chips = '<div class="chips">' + ents.map(x => '<button class="chip' + (state.auditFilter === x ? ' on' : '') + '" onclick="state.auditFilter=this.dataset.v;render()" data-v="' + h(x) + '">' + h(x) + '</button>').join('') + '</div>';
  page('Audit history', chips + '<div class="card"><div class="empty">Loading…</div></div>', { back: '#/more', tab: '#/more' });
  let list = [];
  try { list = await api('GET', '/api/audit?entity=' + encodeURIComponent(state.auditFilter)); }
  catch (e) { return toast(e.message); }
  if (location.hash !== '#/audit') return;
  let body = chips + '<div class="card flush">';
  list.forEach(a => {
    body += '<div class="item"><div class="row"><b>' + h(a.action) + ' · ' + h(a.entity) + (a.ref ? ' ' + h(a.ref) : '') + '</b></div>' + (a.details ? '<div class="small">' + h(a.details) + '</div>' : '') + '<div class="muted small">' + h(a.user) + ' · ' + fdt(a.at) + '</div></div>';
  });
  if (!list.length) body += '<div class="empty">No history yet</div>';
  page('Audit history', body + '</div>', { back: '#/more', tab: '#/more' });
}
function viewBackup() {
  if (!can('backup')) return denied();
  page('Backup & restore', '<div class="note ok">All data is saved on the server and shared by your staff. Keep a backup copy too — especially before the free database expires.</div>' +
    '<div class="card"><div class="ctitle">Backup</div><div class="muted">Creates a file with all sales, bookings, payments, expenses, staff and history. Send it to WhatsApp, Gmail or Google Drive.</div><button class="btn" onclick="doBackup()">Create & share backup</button></div>' +
    '<div class="card"><div class="ctitle">Restore</div><div class="muted">Paste the text of a backup — from this server or from the earlier on-phone version. This <b>replaces all data</b> on the server for everyone.</div><textarea id="restoreTxt" class="in" style="height:120px" aria-label="Backup contents"></textarea><div id="restoreErr"></div><button class="btn danger" onclick="doRestore()">Restore backup</button></div>', { back: '#/more', tab: '#/more' });
}
async function doBackup() {
  try { const d = await api('GET', '/api/export'); shareText('rb-backup-' + today() + '.json', JSON.stringify(d)); }
  catch (e) { toast(e.message); }
}
function doRestore() {
  let d;
  try { d = JSON.parse(document.getElementById('restoreTxt').value); } catch (e) { return toast('That is not a valid backup'); }
  if (!d || !d.settings || !Array.isArray(d.users)) return toast('That is not a valid backup');
  confirmDialog('Replace ALL data on the server with this backup?', 'Restore', async () => {
    try {
      const r = await api('POST', '/api/import', d);
      toast('Restored ' + r.bookings + ' bookings, ' + r.sales + ' sales days. Please sign in.');
      logout();
    } catch (e) { const el = document.getElementById('restoreErr'); if (el) el.innerHTML = '<div class="note err">' + h(e.message) + '</div>'; else toast(e.message); }
  });
}

/* ---------- router ---------- */
async function boot() {
  app.innerHTML = '<div class="login"><div class="brand">RB Manager</div><div class="muted">Connecting…</div></div>';
  try { pub = await api('GET', '/api/public/status'); }
  catch (e) { pub = null; return viewOffline(e.message); }
  if (pub.setupDone && getToken()) {
    try { await loadAll(); }
    catch (e) { if (getToken()) return viewOffline(e.message); }
  }
  render();
}
function render() {
  closeModal();
  if (!pub) return boot();
  if (!pub.setupDone) return viewSetup();
  const hash = location.hash || '#/home';
  if (!me || !db) return viewLogin();
  const [path, query] = hash.slice(1).split('?');
  const qs = new URLSearchParams(query || '');
  const p = path.split('/').filter(Boolean);
  switch (p[0]) {
    case 'login': return go('#/home');
    case 'home': return viewHome();
    case 'dues': return viewDues();
    case 'sales':
      if (p[1] === 'new') return viewSaleForm(null);
      if (p[1] === 'edit') return viewSaleForm(p[2]);
      return viewSales();
    case 'bookings':
      if (p[1] === 'new') return viewBookingForm(null, qs.get('date'));
      if (p[1] === 'edit') return viewBookingForm(p[2]);
      return viewBookings();
    case 'booking': return viewBooking(p[1]);
    case 'halls': return viewHalls();
    case 'expenses': return viewExpenses(p[1] === 'edit' ? p[2] : null);
    case 'gst': return viewGst();
    case 'more': return viewMore();
    case 'staff': return viewStaff();
    case 'settings': return viewSettings();
    case 'audit': return viewAudit();
    case 'backup': return viewBackup();
    case 'pin': return viewPin();
    default: return go('#/home');
  }
}
window.addEventListener('hashchange', render);
// Android back button hook: returns true if handled
window.appBack = function () {
  if (!document.getElementById('modal').hidden) { closeModal(); return true; }
  const h0 = location.hash;
  if (!me || h0 === '' || h0 === '#/home' || h0 === '#/login') return false;
  history.back(); return true;
};
// Pick up changes made by other staff when the app comes back to the screen (not while typing in a form).
const LIVE_VIEWS = /^#\/(home|bookings|booking\/[^/]+|halls|dues|sales|gst|staff)?$/;
async function refreshIfIdle() {
  if (!me || busy || document.hidden) return;
  if (!document.getElementById('modal').hidden) return;
  try { await loadAll(); } catch (e) { return; }
  const ae = document.activeElement;
  const typing = ae && /INPUT|TEXTAREA|SELECT/.test(ae.tagName);
  if (!typing && LIVE_VIEWS.test(location.hash || '#/home')) render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfIdle(); });
setInterval(refreshIfIdle, 60000);
boot();
