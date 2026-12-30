const $ = id => document.getElementById(id);
const root = document.documentElement;
const history = [];
let current = null;
let filter = 'signals';
let toastTimer;
const examples = Object.freeze({
  simple: 'https://example.test',
  review: 'http://account-check-login.example.test:8080/verify',
  elevated: 'http://192.0.2.10:8080/verify'
});
const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const set = (id, value) => { $(id).textContent = value; };
function notify(message) {
  clearTimeout(toastTimer);
  set('toast', message);
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3400);
}
function showError(message = '') {
  set('input-error', message);
  $('input-error').hidden = !message;
  $('url-input').setAttribute('aria-invalid', String(Boolean(message)));
}
function resetResult() {
  current = null;
  root.style.setProperty('--score', '0%');
  root.style.setProperty('--risk', 'var(--low)');
  set('score-number', '—');
  set('risk-label', 'Awaiting analysis');
  set('risk-advice', 'The score reflects the URL’s structure, not its actual reputation or safety.');
  set('signal-count', '13 checks available');
  set('result-tag', 'Ready');
  $('result-tag').classList.remove('is-analyzed');
  set('result-subtitle', 'Run a local inspection to see the result.');
  $('gauge').setAttribute('aria-label', 'No score yet');
  $('scale-marker').hidden = true;
  $('result-area').hidden = true;
  $('empty-state').hidden = false;
  $('findings').replaceChildren();
  set('destination-title', '—');
}
function renderFindings() {
  if (!current) return;
  const checks = filter === 'all' ? current.result.checks : current.result.checks.filter(c => c.triggered);
  const list = $('findings');
  list.replaceChildren();
  $('show-signals').setAttribute('aria-pressed', String(filter === 'signals'));
  $('show-all').setAttribute('aria-pressed', String(filter === 'all'));
  set('findings-subtitle', filter === 'all' ? 'All 13 rules and their individual contributions.' : 'What affected the score, and why.');
  if (!checks.length) {
    const box = make('div', 'no-findings');
    box.append(make('strong', '', 'No structural indicators detected'), make('p', '', 'This does not establish that the destination is safe. Verify unfamiliar links independently.'));
    list.append(box);
    return;
  }
  for (const check of checks) {
    const row = make('article', 'finding' + (check.triggered ? ' triggered' : ''));
    const symbol = make('span', 'finding-symbol', check.triggered ? '!' : '✓');
    symbol.setAttribute('aria-hidden', 'true');
    const body = make('div');
    body.append(make('h3', '', check.title), make('p', 'detail', check.detail), make('p', 'explanation', check.explanation));
    row.append(symbol, body, make('span', 'points', check.triggered ? '+' + check.points + ' pts' : '0 pts'));
    list.append(row);
  }
}
function showResult(report, restored = false) {
  current = report;
  const result = report.result;
  root.style.setProperty('--score', result.score + '%');
  root.style.setProperty('--risk', 'var(--' + result.risk + ')');
  set('score-number', result.score);
  set('risk-label', result.label);
  set('risk-advice', result.advice);
  set('signal-count', result.flags + ' of ' + result.checks.length + ' checks triggered');
  set('result-tag', 'Analyzed');
  $('result-tag').classList.add('is-analyzed');
  set('result-subtitle', restored ? 'Restored from session history.' : 'Local inspection complete.');
  $('gauge').setAttribute('aria-label', result.score + ' out of 100. ' + result.label);
  $('scale-marker').hidden = false;
  $('scale-marker').style.left = result.score + '%';
  set('destination-title', result.hostname);
  set('assumption-note', result.assumedScheme ? 'HTTPS was assumed because no scheme was supplied.' : 'Parsed from the URL you supplied.');
  set('fact-protocol', result.protocol);
  set('fact-type', result.addressType);
  set('fact-port', result.port);
  set('fact-query', result.queryCount);
  filter = 'signals';
  renderFindings();
  $('result-area').hidden = false;
  $('empty-state').hidden = true;
}
function runScan() {
  const result = analyzeUrl($('url-input').value);
  if (!result.ok) {
    resetResult();
    showError(result.error);
    $('url-input').focus();
    return;
  }
  showError();
  const report = createReport(result);
  history.unshift(report);
  if (history.length > 50) history.pop();
  showResult(report);
  updateHistory();
}
function updateHistory() {
  set('hist-total', history.length);
  set('nav-count', history.length);
  set('hist-elevated', history.filter(r => r.result.score >= 40).length);
  set('hist-average', history.length ? Math.round(history.reduce((sum, r) => sum + r.result.score, 0) / history.length) : '—');
  $('clear-history').disabled = history.length === 0;
  const list = $('history-list');
  list.replaceChildren();
  if (!history.length) {
    const empty = make('div', 'empty-state');
    const copy = make('div');
    copy.append(make('h3', '', 'No inspections yet'), make('p', '', 'Your local analyses will appear here until you reload or close this page.'));
    empty.append(copy);
    list.append(empty);
  } else {
    for (const report of history) {
      const result = report.result;
      const row = make('div', 'history-row');
      const info = make('div');
      info.append(make('strong', '', result.hostname), make('small', '', new Date(report.scannedAt).toLocaleString()));
      const badge = make('span', 'history-risk', result.score + '/100 · ' + result.label);
      badge.style.color = 'var(--' + result.risk + ')';
      const open = make('button', 'secondary-button', 'View');
      open.type = 'button';
      open.addEventListener('click', () => {
        $('url-input').value = '';
        showError();
        showResult(report, true);
        showView('scan');
      });
      row.append(info, badge, open);
      list.append(row);
    }
  }
}
function showView(view) {
  const titles = { scan: 'URL scanner', history: 'Scan history', guide: 'How it works' };
  if (!Object.hasOwn(titles, view)) return;
  for (const key of Object.keys(titles)) $('view-' + key).hidden = key !== view;
  for (const link of document.querySelectorAll('.nav-link')) {
    const active = link.dataset.view === view;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  set('breadcrumb', titles[view]);
  if (view === 'history') updateHistory();
  window.scrollTo({ top: 0, behavior: 'instant' });
}
async function copySummary() {
  if (!current) return;
  const text = reportText(current.result);
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(text);
    notify('Summary copied to clipboard.');
  } catch {
    const temp = make('textarea');
    temp.value = text;
    temp.setAttribute('readonly', '');
    temp.style.cssText = 'position:fixed;left:-10000px;top:0';
    document.body.append(temp);
    temp.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    temp.remove();
    $('copy-report').focus();
    notify(copied ? 'Summary copied to clipboard.' : 'Clipboard unavailable. Download the JSON report instead.');
  }
}
function downloadReport() {
  if (!current) return;
  const blob = new Blob([JSON.stringify(current, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = make('a');
  anchor.href = url;
  anchor.download = 'linklens-report.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('Report download requested.');
}
$('scan-form').addEventListener('submit', event => { event.preventDefault(); runScan(); });
$('url-input').addEventListener('input', () => { showError(); if (current) resetResult(); });
$('clear-input').addEventListener('click', () => { $('url-input').value = ''; showError(); resetResult(); $('url-input').focus(); });
for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => { $('url-input').value = examples[button.dataset.example]; runScan(); });
}
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => showView(button.dataset.view));
$('show-signals').addEventListener('click', () => { filter = 'signals'; renderFindings(); });
$('show-all').addEventListener('click', () => { filter = 'all'; renderFindings(); });
$('clear-history').addEventListener('click', () => { history.length = 0; updateHistory(); notify('Session history cleared.'); });
$('copy-report').addEventListener('click', copySummary);
$('download-report').addEventListener('click', downloadReport);
$('theme-toggle').addEventListener('click', () => {
  const light = root.dataset.theme !== 'light';
  root.dataset.theme = light ? 'light' : 'dark';
  set('theme-toggle', light ? '☾' : '☼');
  $('theme-toggle').setAttribute('aria-label', 'Switch to ' + (light ? 'dark' : 'light') + ' theme');
});
updateHistory();
