'use strict';

/* ============ Ρυθμίσεις ============ */
const API = 'https://photo-of-the-year-api.loukianos-mais.workers.dev';
const MB = 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * MB;
const MAX_VIDEO_SECONDS = 60;
const TOKEN_KEY = 'poty_token';

/* ============ Βοηθητικά ============ */
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const helpBtn = document.getElementById('help-btn');

function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, String(v));
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

const ICONS = {
  star: '<svg width="40" height="22" viewBox="0 0 40 22" fill="none" stroke="#C9A24A" stroke-width="1.4" aria-hidden="true"><path d="M0 11h13M27 11h13"/><path d="M20 2l2.2 6.3L29 11l-6.8 2.7L20 20l-2.2-6.3L11 11l6.8-2.7z"/></svg>',
  back: '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4l-7 7 7 7"/></svg>',
  plus: '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 4v14M4 11h14"/></svg>',
  share: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v8M5 5l3-3 3 3"/><path d="M3 8v5h10V8"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 3l-6 6 6 6"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3l6 6-6 6"/></svg>',
  muted: '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5h3.5L11 4.5v13l-4.5-4H3z"/><path d="M15 8l5 6M20 8l-5 6"/></svg>',
  sound: '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5h3.5L11 4.5v13l-4.5-4H3z"/><path d="M14.5 8a4 4 0 010 6M17 5.5a7.5 7.5 0 010 11"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>',
  play: '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 4l10 6-10 6z"/></svg>',
  x: '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l8 8M11 3l-8 8"/></svg>',
};
const icon = (name) => el('span', { class: 'icon', html: ICONS[name] });

let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4500);
}

function confirmDialog(text, okLabel = 'Ναι', danger = false) {
  return new Promise((resolve) => {
    const close = (v) => { overlay.remove(); resolve(v); };
    const overlay = el('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) close(false); } },
      el('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true' },
        el('p', {}, text),
        el('div', { class: 'row' },
          el('button', { class: 'btn ghost', type: 'button', onclick: () => close(false) }, 'Άκυρο'),
          el('button', { class: danger ? 'btn danger' : 'btn', type: 'button', onclick: () => close(true) }, okLabel))));
    document.body.append(overlay);
  });
}

async function withBusy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('busy');
  try { await fn(); } catch (e) { toast(e.message || 'Κάτι πήγε στραβά.'); }
  finally { btn.disabled = false; btn.classList.remove('busy'); }
}

const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} };

async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Δεν υπάρχει σύνδεση. Έλεγξε το internet και δοκίμασε ξανά.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    setToken(null);
    go('#/login');
  }
  if (!res.ok) throw new Error(data.error || 'Κάτι πήγε στραβά.');
  return data;
}

const dateFmt = new Intl.DateTimeFormat('el-GR', { day: 'numeric', month: 'long' });
const fmtDate = (iso) => dateFmt.format(new Date(iso + 'T12:00:00'));
function tomorrowISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const inviteLink = (code) => `${location.origin}${location.pathname}#/join/${code}`;

function field(label, input, hint) {
  return el('label', { class: 'field' }, el('span', {}, label), input, hint ? el('span', { class: 'hint' }, hint) : null);
}
const pinInput = (id) => el('input', { id, class: 'pin', type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '4', autocomplete: 'off', required: true });

function brand(subtitle) {
  return el('header', { class: 'brand' }, icon('star'), el('h1', {}, 'Η Φωτογραφία', el('br'), 'της Χρονιάς'), subtitle ? el('p', {}, subtitle) : null);
}
function screen(...kids) {
  app.replaceChildren(el('main', { class: 'screen' }, ...kids));
  window.scrollTo(0, 0);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = el('script', { src });
    s.onload = resolve;
    s.onerror = () => reject(new Error('Δεν φόρτωσε το απαραίτητο εργαλείο. Δοκίμασε ξανά.'));
    document.head.append(s);
  });
}

/* Χιόνι */
(function snow() {
  const box = document.getElementById('snow');
  for (let i = 0; i < 16; i++) {
    const size = 3 + Math.random() * 3;
    box.append(el('span', {
      class: 'flake',
      style: `left:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${11 + Math.random() * 8}s;animation-delay:-${Math.random() * 15}s`,
    }));
  }
})();

/* Όχι αποθήκευση με παρατεταμένο πάτημα / δεξί κλικ */
document.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.protected')) e.preventDefault(); });
document.addEventListener('dragstart', (e) => { if (e.target.closest && e.target.closest('.protected')) e.preventDefault(); });

/* ============ Βοήθεια (?) ============ */
const HELP = [
  ['1. Εγγραφή', [
    'Πάτα «Εγγραφή».',
    'Γράψε τον κωδικό πρόσκλησης που σου έστειλε ο host.',
    'Γράψε το όνομά σου. Αυτό θα φαίνεται κάτω από τις φωτογραφίες σου στην προβολή.',
    'Γράψε το email σου και πάτα «Συνέχεια».',
    'Θα σου έρθει email με έναν 6ψήφιο κωδικό. Αν δεν το βλέπεις, κοίτα στα Ανεπιθύμητα (Spam).',
    'Γράψε τον κωδικό, διάλεξε ένα 4ψήφιο PIN, γράψ’ το ξανά και πάτα «Ολοκλήρωση εγγραφής».',
  ]],
  ['2. Σύνδεση και PIN', [
    'Συνδέεσαι με το email σου και το 4ψήφιο PIN.',
    'Μένεις συνδεδεμένος. Μπορείς να είσαι συνδεδεμένος σε κινητό και υπολογιστή ταυτόχρονα.',
    'Μετά από 5 λάθος PIN, ο λογαριασμός κλειδώνει για 15 λεπτά.',
    'Ξέχασες το PIN; Πάτα «Ξέχασα το PIN μου», γράψε το email σου, βάλε τον κωδικό που θα σου έρθει και διάλεξε νέο PIN. Οι άλλες συσκευές σου θα αποσυνδεθούν για ασφάλεια.',
    'Στο iPhone, αν δεν ανοίξεις το site για 7 μέρες ή αν χρησιμοποιείς ιδιωτική περιήγηση, μπορεί να χρειαστεί να ξανασυνδεθείς.',
  ]],
  ['3. Μπαίνω σε δωμάτιο', [
    'Αν πατήσεις το λινκ πρόσκλησης, μπαίνεις στο δωμάτιο αυτόματα μόλις γραφτείς ή συνδεθείς.',
    'Αλλιώς, στην αρχική σελίδα πάτα «Συμμετοχή με κωδικό» και γράψε τον κωδικό του δωματίου (π.χ. K7MQ-2PXA).',
    'Όλα τα δωμάτια στα οποία συμμετέχεις φαίνονται στην αρχική σελίδα.',
  ]],
  ['4. Ανεβάζω φωτογραφία ή βίντεο', [
    'Μέσα στο δωμάτιο, πάτα το κουτί «+ Φωτογραφία ή βίντεο» και διάλεξε από τη συλλογή σου.',
    'Μπορείς να ανεβάσεις έως 2 αρχεία: 2 φωτογραφίες, 2 βίντεο ή ένα από το καθένα.',
    'Τα βίντεο πρέπει να είναι έως 60 δευτερόλεπτα και έως 100 MB.',
    'Μην κλείσεις τη σελίδα όσο φαίνεται το ποσοστό του ανεβάσματος.',
    'Αφού ανέβει, μπορείς να γράψεις έναν τίτλο (προαιρετικά). Αποθηκεύεται μόλις πατήσεις Enter ή έξω από το κουτί.',
    'Με το «Αλλαγή» βάζεις άλλο αρχείο στη θέση του και με το «Διαγραφή» το σβήνεις.',
  ]],
  ['5. Ποιος βλέπει τι', [
    'Τις φωτογραφίες και τα βίντεό σου τα βλέπεις μόνο εσύ μέχρι την προβολή. Ούτε ο host δεν μπορεί να τα δει.',
    'Οι υπόλοιποι βλέπουν μόνο ότι ανέβασες: ανάβει το λαμπάκι δίπλα στο όνομά σου.',
  ]],
  ['6. Πότε κλείνουν τα ανεβάσματα', [
    'Κάθε δωμάτιο έχει μια ημέρα προβολής.',
    'Στις 00:00 (ώρα Ελλάδας) εκείνης της ημέρας, τα ανεβάσματα κλείνουν οριστικά και η προβολή ξεκλειδώνει.',
    'Η αντίστροφη μέτρηση μέσα στο δωμάτιο δείχνει πόσος χρόνος σου μένει.',
  ]],
  ['7. Η προβολή', [
    'Την ώρα της γιορτής, μπες στο δωμάτιο και πάτα «Μπες στην προβολή» και μετά το κουμπί που θα εμφανιστεί.',
    'Ο host ξεκινάει την προβολή και αλλάζει τις φωτογραφίες. Όλοι βλέπετε την ίδια φωτογραφία την ίδια στιγμή, με τυχαία σειρά, μαζί με το όνομα και τον τίτλο.',
    'Η οθόνη δεν σβήνει μόνη της όσο βλέπεις την προβολή.',
    'Αν κλειδώσει το κινητό, ξεκλείδωσέ το και θα συνδεθεί ξανά αυτόματα στη φωτογραφία που βλέπουν όλοι.',
    'Αν σε κάποιο βίντεο δεις το κουμπί «Πάτα για να παίξει», πάτα το.',
  ]],
  ['8. Ο ήχος', [
    'Συνήθως ο ήχος των βίντεο ακούγεται μόνο από τη συσκευή του host (π.χ. την τηλεόραση), για να μην ακούγεται σαν ηχώ από όλα τα κινητά.',
    'Με το κουμπί του ηχείου κάνεις σίγαση στη δική σου συσκευή.',
    'Αν δεις το κουμπί «Πάτα για ήχο», πάτα το για να ακούσεις το βίντεο.',
  ]],
  ['9. Για τον host', [
    'Νέο δωμάτιο: στην αρχική πάτα «Νέο δωμάτιο», δώσε όνομα και διάλεξε την ημέρα της προβολής.',
    'Πρόσκληση: μέσα στο δωμάτιο πάτα τον κωδικό πάνω δεξιά, για να στείλεις το λινκ στην παρέα.',
    'Με τη «Διαχείριση συμμετεχόντων» αφαιρείς κάποιον. Σβήνονται και τα αρχεία του και δεν μπορεί να ξαναμπεί.',
    'Στην προβολή αλλάζεις φωτογραφία με τα κουμπιά «Επόμενη» και «Προηγούμενη», ή με τα βελάκια του πληκτρολογίου.',
    'Ο διακόπτης «Ήχος μόνο σε αυτή τη συσκευή» ορίζει αν ακούγεται ήχος και στα κινητά των άλλων.',
    'Αν συνδέσεις το laptop στην τηλεόραση, κάνε την προβολή από εκεί.',
    'Η «Διαγραφή δωματίου» σβήνει οριστικά όλες τις φωτογραφίες και τα βίντεο.',
  ]],
  ['10. Γκαλερί', [
    'Όταν τελειώσει η προβολή, ανοίγει η γκαλερί με όλες τις στιγμές, για να τις ξαναδείτε όποτε θέλετε.',
    'Το site δεν έχει λήψη αρχείων, για να μένουν οι στιγμές του καθενός μέσα στην παρέα.',
  ]],
  ['11. Κάτι δεν δουλεύει;', [
    'Δεν ήρθε το email; Κοίτα στα Ανεπιθύμητα (Spam), περίμενε ένα λεπτό και πάτα «Δεν ήρθε; Στείλε ξανά».',
    'Κόλλησε το ανέβασμα; Έλεγξε τη σύνδεσή σου στο internet και δοκίμασε ξανά.',
    'Ένα βίντεο δεν παίζει σε κάποια παλιά συσκευή; Θα δεις σχετικό μήνυμα και η προβολή θα συνεχίσει κανονικά.',
    'Για οτιδήποτε άλλο, ρώτα τον host του δωματίου σου.',
  ]],
];

function openHelp() {
  if (document.querySelector('.help-overlay')) return;
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); helpBtn.focus(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const closeBtn = el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Κλείσιμο βοήθειας', onclick: close }, icon('close'));
  const overlay = el('div', { class: 'overlay help-overlay', onclick: (e) => { if (e.target === overlay) close(); } },
    el('div', { class: 'help-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'help-title' },
      el('div', { class: 'help-head' }, el('h2', { id: 'help-title' }, 'Πώς λειτουργεί'), closeBtn),
      el('p', { class: 'help-intro' }, 'Κάθε καλεσμένος ανεβάζει έως 2 φωτογραφίες ή βίντεο από τη χρονιά του. Κανείς δεν τα βλέπει πριν από τη γιορτή, ούτε ο host. Τη μέρα της γιορτής τα βλέπουμε όλοι μαζί, ζωντανά, ένα-ένα. Πάτα σε κάθε ενότητα για να ανοίξει.'),
      HELP.map(([title, items], i) => el('details', { class: 'help-item', open: i === 0 },
        el('summary', {}, title),
        el('ul', {}, items.map((t) => el('li', {}, t))))),
      el('p', { class: 'small muted center' }, 'Κάτι άλλο; Ρώτα τον host του δωματίου σου.')));
  document.body.append(overlay);
  document.addEventListener('keydown', onKey);
  closeBtn.focus();
}
helpBtn.addEventListener('click', openHelp);

/* ============ Πλοήγηση ============ */
let cleanup = null;
function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}
window.addEventListener('hashchange', route);

async function route() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  document.querySelectorAll('.overlay, .lightbox').forEach((n) => n.remove());
  const [view = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const authed = !!getToken();
  helpBtn.hidden = view === 'present';

  if (view === 'join' && arg) {
    try { sessionStorage.setItem('pendingJoin', decodeURIComponent(arg)); } catch {}
    return authed ? doPendingJoin() : go('#/signup');
  }
  if (!authed && !['login', 'signup', 'forgot'].includes(view)) return go('#/login');
  if (authed && ['login', 'signup', 'forgot', ''].includes(view)) return go('#/home');

  switch (view) {
    case 'login': return viewLogin();
    case 'signup': return viewSignup();
    case 'forgot': return viewForgot();
    case 'home': return viewHome();
    case 'room': return viewRoom(arg);
    case 'present': return viewPresent(arg);
    case 'gallery': return viewGallery(arg);
    default: return go('#/home');
  }
}

function afterLogin(data) {
  setToken(data.token);
  let pending = null;
  try { pending = sessionStorage.getItem('pendingJoin'); } catch {}
  if (pending) doPendingJoin();
  else go('#/home');
}

async function doPendingJoin() {
  let code = null;
  try { code = sessionStorage.getItem('pendingJoin'); sessionStorage.removeItem('pendingJoin'); } catch {}
  if (!code) return go('#/home');
  try {
    const { room } = await api('/api/rooms/join', { method: 'POST', body: { code } });
    go(`#/room/${room.id}`);
  } catch (e) {
    toast(e.message);
    go('#/home');
  }
}

/* ============ Σύνδεση ============ */
function viewLogin() {
  const email = el('input', { type: 'email', autocomplete: 'email', inputmode: 'email', required: true });
  const pin = pinInput('pin');
  const submit = el('button', { class: 'btn', type: 'submit' }, 'Σύνδεση');
  const form = el('form', {
    onsubmit: (e) => {
      e.preventDefault();
      withBusy(submit, async () => {
        afterLogin(await api('/api/login', { method: 'POST', body: { email: email.value, pin: pin.value } }));
      });
    },
  }, field('Email', email), field('PIN (4 ψηφία)', pin), submit);

  let pending = null;
  try { pending = sessionStorage.getItem('pendingJoin'); } catch {}
  screen(
    brand(pending ? 'Σε προσκάλεσαν σε ένα δωμάτιο! Συνδέσου για να μπεις.' : 'Συνδέσου για να συνεχίσεις'),
    form,
    el('div', { class: 'stack center' },
      el('p', { class: 'muted' }, 'Δεν έχεις λογαριασμό;'),
      el('a', { class: 'btn ghost', href: '#/signup' }, 'Εγγραφή'),
      el('a', { href: '#/forgot', class: 'small' }, 'Ξέχασα το PIN μου')),
  );
}

function viewSignup() {
  const data = { inviteCode: '', name: '', email: '' };

  const step1 = () => {
    const invite = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', required: true, value: data.inviteCode });
    const name = el('input', { type: 'text', autocomplete: 'given-name', maxlength: '40', required: true, value: data.name });
    const email = el('input', { type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value: data.email });
    const submit = el('button', { class: 'btn', type: 'submit' }, 'Συνέχεια');
    const form = el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        withBusy(submit, async () => {
          Object.assign(data, { inviteCode: invite.value.trim(), name: name.value.trim(), email: email.value.trim() });
          await api('/api/signup/start', { method: 'POST', body: data });
          step2();
        });
      },
    },
      field('Κωδικός πρόσκλησης', invite, 'Θα τον βρεις στο μήνυμα που σου έστειλαν.'),
      field('Το όνομά σου', name, 'Έτσι θα σε βλέπουν οι άλλοι στην προβολή.'),
      field('Email', email),
      submit);
    screen(brand('Δημιουργία λογαριασμού'), form,
      el('p', { class: 'center muted' }, 'Έχεις ήδη λογαριασμό; ', el('a', { href: '#/login' }, 'Σύνδεση')));
  };

  const step2 = () => {
    const code = el('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', autocomplete: 'one-time-code', required: true, class: 'pin' });
    const pin1 = pinInput('pin1');
    const pin2 = pinInput('pin2');
    const submit = el('button', { class: 'btn', type: 'submit' }, 'Ολοκλήρωση εγγραφής');
    const resend = el('button', { class: 'link-btn', type: 'button' }, 'Δεν ήρθε; Στείλε ξανά');
    resend.addEventListener('click', () => withBusy(resend, async () => {
      await api('/api/signup/start', { method: 'POST', body: data });
      toast('Σου στείλαμε νέο κωδικό.');
    }));
    const form = el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        if (!/^\d{4}$/.test(pin1.value)) return toast('Το PIN πρέπει να είναι 4 ψηφία.');
        if (pin1.value !== pin2.value) return toast('Τα δύο PIN δεν είναι ίδια.');
        withBusy(submit, async () => {
          afterLogin(await api('/api/signup/finish', { method: 'POST', body: { ...data, code: code.value, pin: pin1.value } }));
        });
      },
    },
      el('p', {}, 'Στείλαμε έναν 6ψήφιο κωδικό στο ', el('b', {}, data.email), '. Αν δεν τον βλέπεις, κοίτα και στα Ανεπιθύμητα (Spam).'),
      field('Κωδικός από το email', code),
      field('Διάλεξε PIN (4 ψηφία)', pin1, 'Με αυτό θα συνδέεσαι μαζί με το email σου.'),
      field('Ξανά το PIN', pin2),
      submit);
    screen(brand('Επιβεβαίωση email'), form,
      el('div', { class: 'stack center' }, resend, el('button', { class: 'link-btn', type: 'button', onclick: step1 }, 'Πίσω')));
  };

  step1();
}

function viewForgot() {
  let email = '';
  const step1 = () => {
    const input = el('input', { type: 'email', autocomplete: 'email', inputmode: 'email', required: true, value: email });
    const submit = el('button', { class: 'btn', type: 'submit' }, 'Στείλε μου κωδικό');
    const form = el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        withBusy(submit, async () => {
          email = input.value.trim();
          await api('/api/pin/forgot', { method: 'POST', body: { email } });
          step2();
        });
      },
    }, field('Το email του λογαριασμού σου', input), submit);
    screen(brand('Ξέχασες το PIN;'), form, el('p', { class: 'center' }, el('a', { href: '#/login' }, 'Πίσω στη σύνδεση')));
  };
  const step2 = () => {
    const code = el('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', autocomplete: 'one-time-code', required: true, class: 'pin' });
    const pin1 = pinInput('np1');
    const pin2 = pinInput('np2');
    const submit = el('button', { class: 'btn', type: 'submit' }, 'Αποθήκευση νέου PIN');
    const form = el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        if (!/^\d{4}$/.test(pin1.value)) return toast('Το PIN πρέπει να είναι 4 ψηφία.');
        if (pin1.value !== pin2.value) return toast('Τα δύο PIN δεν είναι ίδια.');
        withBusy(submit, async () => {
          afterLogin(await api('/api/pin/reset', { method: 'POST', body: { email, code: code.value, pin: pin1.value } }));
          toast('Το PIN άλλαξε.');
        });
      },
    },
      el('p', {}, 'Αν υπάρχει λογαριασμός με το ', el('b', {}, email), ', σου στείλαμε έναν 6ψήφιο κωδικό. Κοίτα και στα Ανεπιθύμητα (Spam).'),
      field('Κωδικός από το email', code),
      field('Νέο PIN (4 ψηφία)', pin1),
      field('Ξανά το νέο PIN', pin2),
      submit);
    screen(brand('Νέο PIN'), form, el('p', { class: 'center' }, el('button', { class: 'link-btn', type: 'button', onclick: step1 }, 'Πίσω')));
  };
  step1();
}

/* ============ Αρχική ============ */
function roomStatus(r) {
  if (r.presentation === 2) return ['Η προβολή ολοκληρώθηκε · Γκαλερί', 'status-ok'];
  if (r.presentation === 1) return ['Η προβολή είναι σε εξέλιξη', 'status-live'];
  if (r.unlocked) return ['Ξεκλείδωσε · Έτοιμο για προβολή', 'status-ok'];
  if (r.myUploads > 0) return [`Ανέβασες ${r.myUploads}/2 ✓`, 'status-ok'];
  return ['Δεν έχεις ανεβάσει ακόμα', 'status-warn'];
}
function bulbs(total, on) {
  const shown = Math.min(total, 24);
  const lit = Math.min(on, shown);
  return el('span', { class: 'bulbs', 'aria-label': `${on} από ${total} έχουν ανεβάσει` },
    Array.from({ length: shown }, (_, i) => el('span', { class: i < lit ? 'bulb on' : 'bulb' })));
}

async function viewHome() {
  const here = location.hash;
  screen(brand('Φόρτωση…'));
  let data;
  try { data = await api('/api/me'); } catch (e) { toast(e.message); return; }
  if (location.hash !== here) return;

  const formBox = el('div');
  const showCreate = () => {
    const name = el('input', { type: 'text', maxlength: '60', required: true, placeholder: 'π.χ. Χριστουγεννιάτικο τραπέζι' });
    const date = el('input', { type: 'date', required: true, min: tomorrowISO() });
    const submit = el('button', { class: 'btn', type: 'submit' }, 'Δημιουργία');
    formBox.replaceChildren(el('div', { class: 'card' }, el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        withBusy(submit, async () => {
          const { room } = await api('/api/rooms', { method: 'POST', body: { name: name.value, unlockDate: date.value } });
          go(`#/room/${room.id}`);
        });
      },
    },
      el('h2', {}, 'Νέο δωμάτιο'),
      field('Όνομα δωματίου', name),
      field('Ημέρα προβολής', date, 'Τα ανεβάσματα κλείνουν και η προβολή ξεκλειδώνει στις 00:00 αυτής της ημέρας (ώρα Ελλάδας).'),
      el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => formBox.replaceChildren() }, 'Άκυρο'), submit))));
    name.focus();
  };
  const showJoin = () => {
    const code = el('input', { type: 'text', required: true, autocapitalize: 'characters', autocomplete: 'off', placeholder: 'π.χ. K7MQ-2PXA', style: 'text-transform:uppercase;letter-spacing:0.08em' });
    const submit = el('button', { class: 'btn', type: 'submit' }, 'Μπες');
    formBox.replaceChildren(el('div', { class: 'card' }, el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        withBusy(submit, async () => {
          const { room } = await api('/api/rooms/join', { method: 'POST', body: { code: code.value } });
          go(`#/room/${room.id}`);
        });
      },
    },
      el('h2', {}, 'Συμμετοχή σε δωμάτιο'),
      field('Κωδικός δωματίου', code),
      el('div', { class: 'row' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => formBox.replaceChildren() }, 'Άκυρο'), submit))));
    code.focus();
  };

  const rooms = data.rooms.length
    ? data.rooms.map((r) => {
      const [text, cls] = roomStatus(r);
      return el('a', { class: 'card room-card', href: `#/room/${r.id}` },
        el('div', { class: 'head' }, el('span', { class: 'name' }, r.name), r.isHost ? el('span', { class: 'badge' }, 'Host') : null),
        el('span', { class: 'small muted' }, `${r.memberCount} ${r.memberCount === 1 ? 'άτομο' : 'άτομα'} · ${r.unlocked ? 'Ξεκλείδωσε' : 'Ανοίγει'} ${fmtDate(r.unlockDate)}`),
        el('div', { class: 'foot' }, bulbs(r.memberCount, r.uploadedCount), el('span', { class: cls }, text)));
    })
    : [el('div', { class: 'card soft' }, el('p', { class: 'muted' }, 'Δεν είσαι ακόμα σε κανένα δωμάτιο. Φτιάξε ένα ή μπες με τον κωδικό που σου έστειλαν.'))];

  const logoutAll = el('button', { class: 'link-btn small', type: 'button' }, 'Αποσύνδεση από όλες τις συσκευές');
  logoutAll.addEventListener('click', async () => {
    if (!(await confirmDialog('Θα αποσυνδεθείς από όλες τις συσκευές σου, και από αυτή. Συνέχεια;', 'Αποσύνδεση'))) return;
    withBusy(logoutAll, async () => { await api('/api/logout-all', { method: 'POST' }); setToken(null); go('#/login'); });
  });
  const logout = el('button', { class: 'link-btn', type: 'button' }, 'Αποσύνδεση');
  logout.addEventListener('click', () => withBusy(logout, async () => {
    try { await api('/api/logout', { method: 'POST' }); } catch {}
    setToken(null);
    go('#/login');
  }));

  screen(
    brand(`Καλώς ήρθες, ${data.user.name}`),
    el('div', { class: 'stack' },
      el('button', { class: 'btn', type: 'button', onclick: showCreate }, icon('plus'), 'Νέο δωμάτιο'),
      el('button', { class: 'btn ghost', type: 'button', onclick: showJoin }, 'Συμμετοχή με κωδικό')),
    formBox,
    el('section', { class: 'stack' }, el('h2', {}, 'Τα δωμάτιά μου'), rooms),
    el('div', { class: 'stack center spacer' }, logout, logoutAll),
  );
}

/* ============ Ανέβασμα αρχείων ============ */
function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
    img.src = url;
  });
}
async function toJpeg(blob) {
  const img = await loadImage(blob);
  const max = 2560;
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('jpeg'))), 'image/jpeg', 0.88));
}
async function preparePhoto(file, isHeic) {
  try {
    return await toJpeg(file);
  } catch {
    if (!isHeic) {
      if (file.type === 'image/jpeg') return file;
      throw new Error('Δεν ήταν δυνατή η επεξεργασία της φωτογραφίας.');
    }
  }
  await loadScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js');
  const out = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
  const jpeg = Array.isArray(out) ? out[0] : out;
  try { return await toJpeg(jpeg); } catch { return jpeg; }
}
function videoDuration(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (d) => { if (done) return; done = true; URL.revokeObjectURL(url); resolve(d); };
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => finish(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => finish(0);
    setTimeout(() => finish(0), 8000);
    v.src = url;
  });
}
function putWithProgress(url, blob, mime, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', mime);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress('Ανέβασμα…', e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Το ανέβασμα απέτυχε. Δοκίμασε ξανά.')));
    xhr.onerror = () => reject(new Error('Το ανέβασμα διακόπηκε. Έλεγξε τη σύνδεση και δοκίμασε ξανά.'));
    xhr.send(blob);
  });
}
async function uploadFile(roomId, slot, file, title, onProgress) {
  const name = (file.name || '').toLowerCase();
  const type = file.type || '';
  const isHeic = /image\/hei[cf]/.test(type) || /\.(heic|heif)$/.test(name);
  let blob = file;
  let kind;
  let mime;
  if (type.startsWith('video/') || /\.(mov|mp4|m4v|webm)$/.test(name)) {
    kind = 'video';
    mime = type === 'video/x-m4v' ? 'video/mp4' : type;
    if (!mime) mime = name.endsWith('.mov') ? 'video/quicktime' : name.endsWith('.webm') ? 'video/webm' : 'video/mp4';
    if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(mime)) throw new Error('Αυτός ο τύπος βίντεο δεν υποστηρίζεται.');
    if (file.size > MAX_VIDEO_BYTES) throw new Error('Το βίντεο ξεπερνά τα 100 MB. Διάλεξε ένα πιο μικρό.');
    onProgress('Έλεγχος βίντεο…', 0);
    const seconds = await videoDuration(file);
    if (seconds > MAX_VIDEO_SECONDS + 0.5) throw new Error('Το βίντεο πρέπει να είναι έως 60 δευτερόλεπτα.');
  } else if (type.startsWith('image/') || isHeic) {
    kind = 'photo';
    onProgress('Προετοιμασία φωτογραφίας…', 0);
    blob = await preparePhoto(file, isHeic);
    mime = 'image/jpeg';
  } else {
    throw new Error('Διάλεξε φωτογραφία ή βίντεο.');
  }
  const start = await api(`/api/rooms/${roomId}/uploads/start`, { method: 'POST', body: { slot, kind, mime, size: blob.size } });
  await putWithProgress(start.putUrl, blob, mime, onProgress);
  onProgress('Ολοκλήρωση…', 1);
  return api(`/api/rooms/${roomId}/uploads/complete`, { method: 'POST', body: { slot, key: start.key, kind, title } });
}

function mediaEl(item, { thumb = false } = {}) {
  if (item.kind === 'video') {
    const v = el('video', { playsinline: true, preload: 'metadata', disablepictureinpicture: true, controlslist: 'nodownload noplaybackrate noremoteplayback', draggable: 'false' });
    v.muted = true;
    v.controls = !thumb;
    v.src = thumb ? `${item.url}#t=0.1` : item.url;
    v.addEventListener('error', () => v.replaceWith(el('div', { class: 'media-error' }, 'Αυτό το βίντεο δεν παίζει σε αυτή τη συσκευή.')));
    return v;
  }
  const img = el('img', { src: item.url, alt: '', draggable: 'false' });
  img.addEventListener('error', () => img.replaceWith(el('div', { class: 'media-error' }, 'Η φωτογραφία δεν φόρτωσε.')));
  return img;
}

/* ============ Δωμάτιο ============ */
async function viewRoom(roomId) {
  const here = location.hash;
  screen(brand('Φόρτωση…'));
  let data;
  try { data = await api(`/api/rooms/${roomId}`); } catch (e) { toast(e.message); return go('#/home'); }
  if (location.hash !== here) return;
  const { room, members, myUploads } = data;
  const offset = data.serverNow - Date.now();
  const locked = room.unlocked;
  let manage = false;
  let timer = null;
  cleanup = () => clearInterval(timer);

  /* Κεφαλίδα */
  const share = el('button', { class: 'chip-btn', type: 'button', 'aria-label': `Πρόσκληση με κωδικό ${room.code}` }, icon('share'), room.code);
  share.addEventListener('click', async () => {
    const link = inviteLink(room.code);
    const text = `Έλα στο δωμάτιο «${room.name}» της Φωτογραφίας της Χρονιάς! Κωδικός: ${room.code}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Η Φωτογραφία της Χρονιάς', text, url: link });
      else { await navigator.clipboard.writeText(`${text}\n${link}`); toast('Η πρόσκληση αντιγράφηκε.'); }
    } catch {}
  });
  const top = el('header', { class: 'topbar' },
    el('a', { class: 'icon-btn', href: '#/home', 'aria-label': 'Πίσω' }, icon('back')),
    el('h1', {}, room.name),
    share);

  /* Αντίστροφη μέτρηση ή κατάσταση προβολής */
  let statusCard;
  if (!locked) {
    const d = el('b', {}, '–');
    const h = el('b', {}, '–');
    const m = el('b', {}, '–');
    const tick = () => {
      const left = room.unlockAt - (Date.now() + offset);
      if (left <= 0) { clearInterval(timer); route(); return; }
      d.textContent = Math.floor(left / 86400e3);
      h.textContent = String(Math.floor((left % 86400e3) / 3600e3)).padStart(2, '0');
      m.textContent = String(Math.floor((left % 3600e3) / 60e3)).padStart(2, '0');
    };
    tick();
    timer = setInterval(tick, 15000);
    statusCard = el('section', { class: 'card countdown' },
      el('span', { class: 'small muted' }, 'Η προβολή ξεκλειδώνει σε'),
      el('div', { class: 'cd' },
        el('div', {}, d, el('span', {}, 'μέρες')),
        el('div', {}, h, el('span', {}, 'ώρες')),
        el('div', {}, m, el('span', {}, 'λεπτά'))),
      el('span', { class: 'small muted' }, `Τα ανεβάσματα κλείνουν ${fmtDate(room.unlockDate)} στις 00:00`));
  } else {
    const buttons = [];
    if (room.presentation === 2) {
      buttons.push(el('a', { class: 'btn', href: `#/gallery/${roomId}` }, 'Γκαλερί'));
      buttons.push(el('a', { class: 'btn ghost', href: `#/present/${roomId}` }, 'Άνοιγμα προβολής'));
    } else {
      buttons.push(el('a', { class: 'btn', href: `#/present/${roomId}` }, room.isHost && room.presentation === 0 ? 'Έναρξη προβολής' : 'Μπες στην προβολή'));
    }
    const msg = room.presentation === 2 ? 'Η προβολή ολοκληρώθηκε.'
      : room.presentation === 1 ? 'Η προβολή είναι σε εξέλιξη!'
        : room.isHost ? 'Το δωμάτιο ξεκλείδωσε! Ξεκίνα την προβολή όταν είστε όλοι έτοιμοι.'
          : 'Το δωμάτιο ξεκλείδωσε! Μπες στην προβολή και περίμενε τον host.';
    statusCard = el('section', { class: 'card countdown' }, el('p', { class: 'serif', style: 'font-size:19px' }, msg), el('div', { class: 'stack', style: 'width:100%' }, buttons));
  }

  /* Οι στιγμές μου */
  const bySlot = Object.fromEntries(myUploads.map((u) => [u.slot, u]));
  const slotBoxes = [1, 2].map((slot) => renderSlot(slot));

  function pickFile(slot) {
    const input = el('input', { type: 'file', accept: 'image/*,video/*', hidden: true });
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      if (file) startUpload(slot, file);
    });
    document.body.append(input);
    input.click();
  }

  async function startUpload(slot, file) {
    const box = slotBoxes[slot - 1];
    const label = el('span', {}, 'Προετοιμασία…');
    const bar = el('i');
    box.replaceChildren(el('div', { class: 'slot-empty locked' }, label, el('div', { class: 'progress' }, bar)));
    const title = bySlot[slot] ? bySlot[slot].title : null;
    try {
      await uploadFile(roomId, slot, file, title, (text, frac) => {
        label.textContent = frac > 0 && frac < 1 ? `${text} ${Math.round(frac * 100)}%` : text;
        bar.style.width = `${Math.round((frac || 0) * 100)}%`;
      });
      toast('Ανέβηκε!');
      route();
    } catch (e) {
      toast(e.message);
      box.replaceWith(slotBoxes[slot - 1] = renderSlot(slot));
    }
  }

  function renderSlot(slot) {
    const up = bySlot[slot];
    if (!up) {
      if (locked) return el('div', { class: 'slot' }, el('div', { class: 'slot-empty locked' }, 'Κενό'));
      return el('div', { class: 'slot' },
        el('button', { class: 'slot-empty', type: 'button', onclick: () => pickFile(slot) }, icon('plus'), 'Φωτογραφία', el('br'), 'ή βίντεο'));
    }
    const frame = el('div', { class: 'frame protected' }, el('div', { class: 'placeholder' }, 'Φόρτωση…'));
    api(`/api/rooms/${roomId}/uploads/${slot}/view`)
      .then((v) => frame.replaceChildren(mediaEl(v, { thumb: true })))
      .catch(() => frame.replaceChildren(el('div', { class: 'media-error' }, 'Δεν φόρτωσε')));

    if (locked) {
      return el('div', { class: 'slot' }, frame, up.title ? el('span', { class: 'title-text' }, up.title) : null);
    }
    const titleInput = el('input', { class: 'title-input', type: 'text', maxlength: '80', placeholder: 'Τίτλος (προαιρετικό)', value: up.title || '', 'aria-label': 'Τίτλος' });
    titleInput.addEventListener('change', async () => {
      try {
        const r = await api(`/api/rooms/${roomId}/uploads/${slot}/title`, { method: 'POST', body: { title: titleInput.value } });
        up.title = r.title;
        toast('Ο τίτλος αποθηκεύτηκε.');
      } catch (e) { toast(e.message); }
    });
    titleInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') titleInput.blur(); });
    const del = el('button', { class: 'link-btn danger', type: 'button' }, 'Διαγραφή');
    del.addEventListener('click', async () => {
      if (!(await confirmDialog('Να διαγραφεί αυτό το αρχείο;', 'Διαγραφή', true))) return;
      withBusy(del, async () => { await api(`/api/rooms/${roomId}/uploads/${slot}`, { method: 'DELETE' }); route(); });
    });
    return el('div', { class: 'slot' }, frame, titleInput,
      el('div', { class: 'slot-actions' }, el('button', { class: 'link-btn', type: 'button', onclick: () => pickFile(slot) }, 'Αλλαγή'), del));
  }

  /* Γιρλάντα συμμετεχόντων */
  const uploadedCount = members.filter((x) => x.uploaded).length;
  const chipsBox = el('div', { class: 'chips' });
  const drawChips = () => {
    chipsBox.replaceChildren(...members.map((mbr) => {
      const chip = el('span', { class: mbr.uploaded ? 'chip' : 'chip off' },
        el('span', { class: mbr.uploaded ? 'bulb on' : 'bulb' }), mbr.name, mbr.isHost ? el('span', { class: 'small muted' }, '· host') : null);
      if (manage && !mbr.isHost) {
        const rm = el('button', { class: 'remove', type: 'button', 'aria-label': `Αφαίρεση ${mbr.name}` }, icon('x'));
        rm.addEventListener('click', async () => {
          if (!(await confirmDialog(`Να αφαιρεθεί ο/η ${mbr.name}; Θα σβηστούν και τα αρχεία του/της, και δεν θα μπορεί να ξαναμπεί.`, 'Αφαίρεση', true))) return;
          try {
            await api(`/api/rooms/${roomId}/remove`, { method: 'POST', body: { userId: mbr.id } });
            toast(`Ο/Η ${mbr.name} αφαιρέθηκε.`);
            route();
          } catch (e) { toast(e.message); }
        });
        chip.append(rm);
      }
      return chip;
    }));
  };
  drawChips();

  /* Επιλογές host */
  let hostTools = null;
  if (room.isHost) {
    const manageBtn = el('button', { class: 'link-btn', type: 'button' }, 'Διαχείριση συμμετεχόντων');
    manageBtn.addEventListener('click', () => {
      manage = !manage;
      manageBtn.textContent = manage ? 'Τέλος διαχείρισης' : 'Διαχείριση συμμετεχόντων';
      drawChips();
    });
    const delRoom = el('button', { class: 'link-btn danger', type: 'button' }, 'Διαγραφή δωματίου');
    delRoom.addEventListener('click', async () => {
      if (!(await confirmDialog(`Να διαγραφεί οριστικά το δωμάτιο «${room.name}»; Θα σβηστούν όλες οι φωτογραφίες και τα βίντεο.`, 'Διαγραφή', true))) return;
      withBusy(delRoom, async () => {
        await api(`/api/rooms/${roomId}`, { method: 'DELETE' });
        toast('Το δωμάτιο διαγράφηκε.');
        go('#/home');
      });
    });
    hostTools = el('div', { class: 'stack spacer', style: 'align-items:flex-start;gap:4px' }, manageBtn, delRoom);
  }

  screen(
    top,
    statusCard,
    el('section', { class: 'stack' },
      el('h2', {}, 'Οι στιγμές σου ', el('span', { class: 'count' }, `· ${myUploads.length} από 2`)),
      locked ? el('p', { class: 'small muted' }, 'Τα ανεβάσματα έκλεισαν.') : el('p', { class: 'small muted' }, 'Μέχρι 2 φωτογραφίες ή βίντεο (βίντεο έως 60″ και 100 MB). Μόνο εσύ τα βλέπεις μέχρι την προβολή.'),
      el('div', { class: 'slots' }, slotBoxes)),
    el('section', { class: 'stack' },
      el('h2', {}, 'Ποιοι έχουν ανεβάσει ', el('span', { class: 'count' }, `· ${uploadedCount} από ${members.length}`)),
      chipsBox),
    hostTools,
  );
}

/* ============ Προβολή ============ */
async function viewPresent(roomId) {
  const here = location.hash;
  screen(brand('Φόρτωση…'));
  let room;
  try { room = (await api(`/api/rooms/${roomId}`)).room; } catch (e) { toast(e.message); return go('#/home'); }
  if (location.hash !== here) return;
  if (!room.unlocked) { toast('Η προβολή δεν έχει ξεκλειδώσει ακόμα.'); return go(`#/room/${roomId}`); }
  const isHost = room.isHost;

  let ws = null;
  let closedByUs = false;
  let retry = 0;
  let pingTimer = null;
  let retryTimer = null;
  let wakeLock = null;
  let userMuted = false;
  let last = null;
  let shownKey = null;
  let currentVideo = null;

  const liveBadge = el('span', { class: 'live off' }, el('span', { class: 'dot' }), 'ΣΥΝΔΕΣΗ…');
  const counter = el('span', { class: 'small muted' });
  const stage = el('div', { class: 'stage protected' });
  const caption = el('div', { class: 'caption' });
  const controls = el('div', { class: 'controls' });
  const preloadBox = el('div', { hidden: true, 'aria-hidden': 'true' });
  let tapMode = null;
  const soundTap = el('button', { class: 'btn sound-tap', type: 'button', hidden: true });
  const showTap = (mode) => {
    tapMode = mode;
    soundTap.replaceChildren(icon(mode === 'sound' ? 'sound' : 'play'), mode === 'sound' ? 'Πάτα για ήχο' : 'Πάτα για να παίξει');
    soundTap.hidden = false;
  };
  const hideTap = () => { tapMode = null; soundTap.hidden = true; };
  soundTap.addEventListener('click', () => {
    const v = currentVideo;
    if (v) {
      v.muted = tapMode === 'sound' ? false : shouldMute();
      v.play().catch(() => {});
    }
    hideTap();
  });

  /* Ένα σταθερό βίντεο για όλη την προβολή. Το «ξεκλειδώνει» το πάτημα «Μπες στην προβολή»,
     ώστε τα κινητά (ειδικά τα iPhone) να το αφήνουν να παίζει αυτόματα. */
  let currentFrame = null;
  const liveVideo = el('video', { playsinline: true, 'webkit-playsinline': true, muted: true, preload: 'auto', disablepictureinpicture: true, controlslist: 'nodownload noplaybackrate noremoteplayback', draggable: 'false' });
  liveVideo.muted = true;
  liveVideo.addEventListener('error', () => {
    if (!liveVideo.getAttribute('src') || currentVideo !== liveVideo || !currentFrame) return;
    currentFrame.replaceChildren(el('div', { class: 'media-error' }, 'Αυτό το βίντεο δεν παίζει σε αυτή τη συσκευή.'));
    currentVideo = null;
    hideTap();
  });
  const stopVideo = () => {
    try { liveVideo.pause(); } catch {}
    currentVideo = null;
    hideTap();
  };

  const setLive = (on) => {
    liveBadge.className = on ? 'live' : 'live off';
    liveBadge.lastChild.textContent = on ? 'ΖΩΝΤΑΝΑ' : 'ΣΥΝΔΕΣΗ…';
  };
  const shouldMute = () => userMuted || (!!last && last.soundHostOnly && !isHost);

  async function lockScreen() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  }

  function connect() {
    if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;
    const u = new URL(API);
    const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${u.host}/api/rooms/${roomId}/live?token=${encodeURIComponent(getToken() || '')}`);
    ws.onopen = () => {
      retry = 0;
      setLive(true);
      ws.send('hello');
      clearInterval(pingTimer);
      pingTimer = setInterval(() => { try { ws.send('ping'); } catch {} }, 25000);
    };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') return;
      try { const s = JSON.parse(ev.data); if (s.type === 'state') draw(s); } catch {}
    };
    ws.onclose = (ev) => {
      setLive(false);
      clearInterval(pingTimer);
      if (closedByUs) return;
      if (ev.code === 4003) { toast('Ο host σε αφαίρεσε από το δωμάτιο.'); return go('#/home'); }
      if (ev.code === 4004) { toast('Το δωμάτιο διαγράφηκε.'); return go('#/home'); }
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, Math.min(1000 * 2 ** retry++, 8000));
    };
  }

  async function control(action, value) {
    try { await api(`/api/rooms/${roomId}/present/control`, { method: 'POST', body: { action, value } }); }
    catch (e) { toast(e.message); }
  }

  function drawControls(s) {
    if (isHost) {
      const kids = [];
      if (!s.started) {
        const startBtn = el('button', { class: 'btn', type: 'button' }, 'Έναρξη προβολής');
        startBtn.addEventListener('click', () => withBusy(startBtn, () => api(`/api/rooms/${roomId}/present/start`, { method: 'POST' })));
        kids.push(startBtn);
      } else {
        const prev = el('button', { class: 'btn ghost', type: 'button', disabled: s.index <= 0 }, icon('prev'), 'Προηγούμενη');
        const next = el('button', { class: 'btn', type: 'button', disabled: s.atEnd }, s.index >= s.total - 1 ? 'Τέλος' : 'Επόμενη', icon('next'));
        prev.addEventListener('click', () => withBusy(prev, () => control('prev')));
        next.addEventListener('click', () => withBusy(next, () => control('next')));
        kids.push(el('div', { class: 'row' }, prev, next));
      }
      const sw = el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(s.soundHostOnly) },
        el('span', {}, 'Ήχος μόνο σε αυτή τη συσκευή'), el('span', { class: 'track' }));
      sw.addEventListener('click', () => control('sound', !s.soundHostOnly));
      kids.push(sw);
      kids.push(el('span', { class: 'small muted' }, `${s.devices} ${s.devices === 1 ? 'συσκευή συνδεδεμένη' : 'συσκευές συνδεδεμένες'} · Βελάκια πληκτρολογίου: αλλαγή`));
      controls.replaceChildren(...kids);
    } else {
      const muteBtn = el('button', { class: 'round-btn', type: 'button', 'aria-label': userMuted ? 'Άνοιγμα ήχου σε αυτή τη συσκευή' : 'Σίγαση σε αυτή τη συσκευή' }, icon(userMuted ? 'muted' : 'sound'));
      muteBtn.addEventListener('click', () => {
        userMuted = !userMuted;
        if (currentVideo) {
          currentVideo.muted = shouldMute();
          if (!currentVideo.muted) currentVideo.play().catch(() => {});
        }
        drawControls(last);
      });
      const info = s.soundHostOnly ? 'Ο host αλλάζει τις φωτογραφίες. Ήχος μόνο στη συσκευή του host.' : 'Ο host αλλάζει τις φωτογραφίες.';
      controls.replaceChildren(el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', { class: 'small muted', style: 'flex:1' }, info), muteBtn));
    }
  }

  async function playVideo() {
    const v = currentVideo;
    if (!v) return;
    v.muted = shouldMute();
    try { await v.play(); if (currentVideo === v) hideTap(); return; } catch {}
    if (currentVideo !== v) return;
    if (!v.muted) {
      v.muted = true;
      try { await v.play(); if (currentVideo === v) showTap('sound'); return; } catch {}
      if (currentVideo !== v) return;
    }
    showTap('play');
  }

  function applyMute() {
    const v = currentVideo;
    if (!v) return;
    if (shouldMute()) {
      v.muted = true;
      if (tapMode === 'sound') hideTap();
      return;
    }
    if (!v.muted || tapMode) return;
    v.muted = false;
    if (v.paused && !v.ended) {
      v.muted = true;
      v.play().catch(() => {});
      showTap('sound');
    }
  }

  function preload(next) {
    preloadBox.replaceChildren();
    if (!next) return;
    if (next.kind === 'photo') { const i = new Image(); i.src = next.url; }
    else { const v = document.createElement('video'); v.preload = 'auto'; v.muted = true; v.src = next.url; preloadBox.append(v); }
  }

  function showItem(item) {
    stopVideo();
    const frame = el('div', { class: 'frame' });
    currentFrame = frame;
    if (item.kind === 'video') {
      liveVideo.controls = isHost;
      liveVideo.src = item.url;
      try { liveVideo.load(); } catch {}
      frame.append(liveVideo);
      currentVideo = liveVideo;
    } else {
      frame.append(mediaEl(item));
    }
    stage.replaceChildren(frame, soundTap);
    caption.replaceChildren(el('div', { class: 'cap-name' }, item.name), item.title ? el('div', { class: 'cap-title' }, item.title) : null);
    if (currentVideo) playVideo();
  }

  function draw(s) {
    last = s;
    counter.textContent = s.started && s.total ? `${Math.min(s.index + 1, s.total)} / ${s.total}` : '';
    drawControls(s);
    const key = !s.started ? 'waiting' : s.atEnd ? 'end' : `i${s.index}`;
    if (key === shownKey) {
      applyMute();
      return;
    }
    shownKey = key;
    if (!s.started) {
      stopVideo();
      stage.replaceChildren(el('div', { class: 'waiting' },
        el('p', { class: 'serif big' }, 'Ετοιμαζόμαστε…'),
        el('p', { class: 'muted' }, isHost ? 'Πάτα «Έναρξη προβολής» όταν είστε όλοι έτοιμοι.' : 'Η προβολή θα ξεκινήσει μόλις πατήσει ο host.')));
      caption.replaceChildren();
      preloadBox.replaceChildren();
      return;
    }
    if (s.atEnd) {
      stopVideo();
      stage.replaceChildren(el('div', { class: 'waiting' },
        icon('star'),
        el('p', { class: 'serif big' }, 'Τέλος της προβολής'),
        el('p', { class: 'muted' }, 'Καλές γιορτές σε όλους!'),
        el('a', { class: 'btn', href: `#/gallery/${roomId}` }, 'Δες τη γκαλερί')));
      caption.replaceChildren();
      preloadBox.replaceChildren();
      return;
    }
    if (s.item) showItem(s.item);
    preload(s.next);
  }

  const onKey = (e) => {
    if (!isHost || !last || !last.started) return;
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); if (!last.atEnd) control('next'); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); if (last.index > 0) control('prev'); }
  };
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    lockScreen();
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      clearTimeout(retryTimer);
      retry = 0;
      connect();
    }
  };

  cleanup = () => {
    closedByUs = true;
    clearInterval(pingTimer);
    clearTimeout(retryTimer);
    try { if (ws) ws.close(1000); } catch {}
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisible);
    try { if (wakeLock) wakeLock.release(); } catch {}
    try { liveVideo.pause(); liveVideo.removeAttribute('src'); liveVideo.load(); } catch {}
  };

  const enter = el('button', { class: 'btn', type: 'button' }, 'Μπες στην προβολή');
  enter.addEventListener('click', () => {
    try { const Ctx = window.AudioContext || window.webkitAudioContext; if (Ctx) new Ctx().resume(); } catch {}
    try { liveVideo.load(); const p = liveVideo.play(); if (p && p.catch) p.catch(() => {}); } catch {}
    lockScreen();
    app.replaceChildren(el('main', { class: 'present' },
      el('header', { class: 'present-top' },
        el('a', { class: 'icon-btn', href: `#/room/${roomId}`, 'aria-label': 'Έξοδος από την προβολή' }, icon('back')),
        liveBadge, counter),
      el('h1', { style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);margin:0' }, `Προβολή: ${room.name}`),
      el('div', { class: 'present-body' }, stage, el('div', { class: 'side' }, caption, controls)),
      preloadBox));
    stage.replaceChildren(el('div', { class: 'waiting' }, el('p', { class: 'muted' }, 'Σύνδεση…')));
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisible);
    connect();
  });

  app.replaceChildren(el('main', { class: 'gate' },
    icon('star'),
    el('h1', {}, room.name),
    el('p', { class: 'muted' }, isHost
      ? 'Είσαι ο host: εσύ ξεκινάς την προβολή και αλλάζεις τις φωτογραφίες. Σύνδεσε αυτή τη συσκευή στην τηλεόραση αν θέλεις.'
      : 'Θα βλέπεις τις φωτογραφίες ζωντανά, μαζί με όλους. Τις αλλάζει ο host.'),
    enter,
    el('a', { href: `#/room/${roomId}`, class: 'small' }, 'Πίσω στο δωμάτιο')));
}

/* ============ Γκαλερί ============ */
async function viewGallery(roomId) {
  const here = location.hash;
  screen(brand('Φόρτωση…'));
  let room;
  let items;
  try {
    room = (await api(`/api/rooms/${roomId}`)).room;
    items = (await api(`/api/rooms/${roomId}/gallery`)).items;
  } catch (e) { toast(e.message); return go(`#/room/${roomId}`); }
  if (location.hash !== here) return;

  function openAt(i) {
    document.querySelectorAll('.lightbox').forEach((n) => n.remove());
    const it = items[i];
    const frame = el('div', { class: 'frame protected' }, mediaEl(it));
    const v = frame.querySelector('video');
    if (v) { v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
    const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight' && i < items.length - 1) { close(); openAt(i + 1); }
      if (e.key === 'ArrowLeft' && i > 0) { close(); openAt(i - 1); }
    };
    document.addEventListener('keydown', onKey);
    const box = el('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true' },
      el('div', { class: 'present-top' },
        el('span', { class: 'small muted' }, `${i + 1} / ${items.length}`),
        el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Κλείσιμο', onclick: close }, icon('close'))),
      el('div', { class: 'lb-stage' }, frame),
      el('div', { class: 'caption' }, el('div', { class: 'cap-name' }, it.name), it.title ? el('div', { class: 'cap-title' }, it.title) : null),
      el('div', { class: 'lb-nav' },
        el('button', { class: 'btn ghost', type: 'button', disabled: i === 0, onclick: () => { close(); openAt(i - 1); } }, icon('prev'), 'Προηγ.'),
        el('button', { class: 'btn ghost', type: 'button', disabled: i === items.length - 1, onclick: () => { close(); openAt(i + 1); } }, 'Επόμ.', icon('next'))));
    document.body.append(box);
  }

  screen(
    el('header', { class: 'topbar' },
      el('a', { class: 'icon-btn', href: `#/room/${roomId}`, 'aria-label': 'Πίσω' }, icon('back')),
      el('h1', {}, `Γκαλερί · ${room.name}`)),
    el('div', { class: 'gallery protected' }, items.map((it, i) =>
      el('button', { class: 'g-item', type: 'button', onclick: () => openAt(i) },
        el('div', { class: 'frame' }, mediaEl(it, { thumb: true })),
        el('span', { class: 'name' }, it.name),
        it.title ? el('span', { class: 't' }, it.title) : null))),
  );
  app.firstChild.classList.add('wide');
  cleanup = () => document.querySelectorAll('.lightbox').forEach((n) => n.remove());
}

/* ============ Εκκίνηση ============ */
route();
