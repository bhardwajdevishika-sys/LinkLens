// Dependency-free wiring test: minimal DOM event/state model, not a browser layout test.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

class Element {
  constructor() {
    this.textContent = ''; this.value = ''; this.hidden = false; this.children = [];
    this.dataset = {}; this.attrs = {}; this.handlers = {}; this.style = { setProperty: (k,v) => { this.style[k] = v; } };
    const set = new Set();
    this.classList = { add: s => set.add(s), remove: s => set.delete(s), toggle: (s, active) => active ? set.add(s) : set.delete(s) };
  }
  addEventListener(name, fn) { this.handlers[name] = fn; }
  fire(name = 'click') { return this.handlers[name]?.({ preventDefault() {} }); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this.attrs[name] = value; }
  removeAttribute(name) { delete this.attrs[name]; }
  focus() {}
  click() { return this.fire(); }
  select() {}
  remove() {}
}
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const appScript = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function harness() {
  const elements = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], new Element()]));
  const root = new Element();
  const examples = ['simple','review','elevated'].map(example => Object.assign(new Element(), { dataset: { example } }));
  const nav = ['scan','history','guide'].map(view => Object.assign(new Element(), { dataset: { view } }));
  let clipboard = '', downloaded;
  const document = {
    documentElement: root, body: new Element(),
    getElementById(id) { assert.ok(elements[id], 'unknown DOM ID: ' + id); return elements[id]; },
    createElement() { return new Element(); },
    querySelectorAll(selector) {
      if (selector === '.nav-link' || selector === '[data-view]') return nav;
      if (selector === '[data-example]') return examples;
      throw new Error('Unexpected selector: ' + selector);
    }
  };
  class TestURL extends URL {
    static createObjectURL(blob) { downloaded = blob; return 'blob:local-report'; }
    static revokeObjectURL() {}
  }
  vm.runInNewContext(appScript, {
    document, window: { scrollTo() {} }, URL: TestURL, Blob,
    navigator: { clipboard: { writeText: async value => { clipboard = value; } } },
    setTimeout: () => 1, clearTimeout() {}
  });
  return { e: elements, root, examples, nav, getClipboard: () => clipboard, getDownload: () => downloaded };
}

test('built application wires input, examples, scores, validation and history', () => {
  const { e, examples, nav } = harness();
  examples[2].click();
  assert.equal(e['score-number'].textContent, 50);
  assert.equal(e['findings'].children.length, 4);
  assert.equal(e['result-area'].hidden, false);
  e['show-all'].click();
  assert.equal(e['findings'].children.length, 13);
  assert.equal(e['show-all'].attrs['aria-pressed'], 'true');
  e['url-input'].value = 'javascript:alert(1)';
  e['url-input'].fire('input');
  e['scan-form'].fire('submit');
  assert.match(e['input-error'].textContent, /HTTP/);
  assert.equal(e['result-area'].hidden, true);
  examples[0].click();
  assert.equal(e['score-number'].textContent, 0);
  nav[1].click();
  assert.equal(e['view-history'].hidden, false);
  assert.equal(e['hist-total'].textContent, 2);
  assert.equal(e['hist-average'].textContent, 25);
  e['history-list'].children[1].children[2].click();
  assert.equal(e['view-scan'].hidden, false);
  assert.equal(e['score-number'].textContent, 50);
  assert.equal(e['url-input'].value, '');
  nav[1].click();
  e['clear-history'].click();
  assert.equal(e['nav-count'].textContent, 0);
  assert.equal(e['clear-history'].disabled, true);
});

test('built application exports redacted reports, switches themes and clears input', async () => {
  const { e, root, nav, getClipboard, getDownload } = harness();
  e['url-input'].value = 'https://PRIVATE:SECRET@example.test/HIDDEN?password=TOKEN';
  e['scan-form'].fire('submit');
  await e['copy-report'].click();
  assert.match(getClipboard(), /example\.test/);
  assert.doesNotMatch(getClipboard(), /PRIVATE|SECRET|HIDDEN|TOKEN/);
  e['download-report'].click();
  const file = JSON.parse(await getDownload().text());
  assert.equal(file.result.hostname, 'example.test');
  assert.doesNotMatch(JSON.stringify(file), /PRIVATE|SECRET|HIDDEN|TOKEN/);
  e['theme-toggle'].click();
  assert.equal(root.dataset.theme, 'light');
  e['theme-toggle'].click();
  assert.equal(root.dataset.theme, 'dark');
  nav[2].click();
  assert.equal(e['view-guide'].hidden, false);
  nav[0].click();
  assert.equal(e['view-scan'].hidden, false);
  e['clear-input'].click();
  assert.equal(e['url-input'].value, '');
  assert.equal(e['result-area'].hidden, true);
});
