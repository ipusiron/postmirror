'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const html = read('index.html');
const app = read('app.js');

test('HTML: one local deferred classic script with no inline code', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.equal(/src="([^"]+)"/.exec(scripts[0][1])?.[1], 'postmirror.bundle.js');
  assert.match(scripts[0][1], /\bdefer\b/);
  assert.doesNotMatch(scripts[0][1], /\btype\s*=/);
  assert.equal(scripts[0][2].trim(), '');
});

test('HTML: no inline handlers, styles, or unsafe DOM insertion', () => {
  assert.doesNotMatch(html, /\s(?:on\w+|style)\s*=/i);
  assert.doesNotMatch(html + app, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test('HTML: input IDs are unique and text entry does not opt into form persistence', () => {
  for (const id of ['bar-grid', 'bar-palette', 'bar-text', 'sample-select', 'result', 'inspection']) {
    assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1);
  }
  const textarea = /<textarea\b[^>]*id="bar-text"[^>]*>/.exec(html)[0];
  assert.doesNotMatch(html, /<form\b/i);
  assert.doesNotMatch(textarea, /\bname\s*=/i);
  for (const attribute of ['autocomplete="off"', 'spellcheck="false"', 'autocapitalize="off"']) {
    assert.ok(textarea.includes(attribute));
  }
});

test('HTML: no result persistence, URL writes, clipboard API, or script networking', () => {
  assert.doesNotMatch(app, /sessionStorage|indexedDB|document\.cookie|history\.(?:pushState|replaceState)/);
  assert.doesNotMatch(app, /location\.hash\s*=|navigator\.clipboard|\bfetch\s*\(|XMLHttpRequest|WebSocket|\bWorker\s*\(/);
  assert.doesNotMatch(app, /\blocation(?:\.\w+)?\s*=(?!=)|\blocation(?:\.\w+)?\.(?:assign|replace)\s*\(/);
  assert.doesNotMatch(app, /\bsendBeacon\b|\bEventSource\b/);
  const storageCalls = [...app.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*['"]([^'"]+)['"]/g)];
  for (const call of storageCalls) assert.equal(call[1], 'postmirror.lang');
  const references = [...app.matchAll(/localStorage/g)];
  assert.equal(references.length, storageCalls.length);
});

test('HTML: exact restrictive CSP, referrer, bilingual noscript and empty favicon', () => {
  const csp = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)[1];
  assert.equal(csp, "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; base-uri 'none'; "
    + "form-action 'none'; frame-src 'none'; object-src 'none'; connect-src 'none'");
  assert.doesNotMatch(csp, /frame-ancestors/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /<link rel="icon" href="data:,">/);
  const noScript = /<noscript>([\s\S]+?)<\/noscript>/.exec(html)[1];
  assert.match(noScript, /lang="ja"/);
  assert.match(noScript, /lang="en"/);
  assert.doesNotMatch(html, /〒/);
});

test('HTML: accessible tabs and the breakdown within details', () => {
  const names = ['decode', 'lab', 'photo', 'input', 'learn', 'quiz'];
  for (const id of [...names.flatMap(name => [`tab-${name}`, `panel-${name}`]), 'lang-toggle']) {
    assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1);
  }
  assert.match(html, /role="tablist"/);
  for (const group of ['sample', 'own', 'study']) {
    assert.match(html, new RegExp(`id="group-tab-${group}"[^>]+role="tab"[^>]+aria-controls="group-${group}"`));
    assert.match(html, new RegExp(`id="group-${group}"[^>]+role="tabpanel"[^>]+aria-labelledby="group-tab-${group}"`));
  }
  assert.doesNotMatch(html, /id="(?:decode-results|decode-input|decode-sample|entry-photo|entry-text|entry-manual)"/);

  for (const name of names) {
    assert.match(html, new RegExp(`id="tab-${name}"[^>]+role="tab"[^>]+aria-controls="panel-${name}"`));
    assert.match(html, new RegExp(`id="panel-${name}"[^>]+role="tabpanel"[^>]+aria-labelledby="tab-${name}"`));
  }
  const details = /<details id="breakdown-details">([\s\S]+?)<\/details>/.exec(html)[1];
  assert.match(details, /<summary data-i18n="breakdown.summary">/);
  assert.match(details, /<table id="breakdown">/);
  assert.doesNotMatch(details, /id="(?:inspection|checksum)"/);
  assert.ok(read('style.css').replace(/\s/g, '').includes('[hidden]{display:none!important;}'));
});

test('HTML: Japanese sample annotations match the public examples and Q2 choices', () => {
  const samples = require('../samples.js');
  const allowed = new Set([...samples.extraction.map(sample => sample.addressB), samples.question2.addressB, ...samples.question2.choices]);
  const elements = [...html.matchAll(/<span\b([^>]*\bdata-ja-sample[^>]*)>([^<]*)<\/span>/g)];
  assert.ok(elements.length >= 10);
  assert.equal(elements.length, [...html.matchAll(/\bdata-ja-sample\b/g)].length);
  for (const [, attributes, value] of elements) {
    assert.match(attributes, /lang="ja"/);
    if (attributes.includes('data-extract-text')) {
      assert.equal(value, '');
      continue;
    }
    assert.ok(allowed.has(value.replace(/&amp;/g, '&')), value);
  }
});

test('HTML: both symbol-table renderers include a textual bar pattern in each row', () => {
  assert.match(app, /bars\.append\(lessonSvg\(symbol\.bars, 'figure\.symbols'\), node\('bdi', symbol\.bars\.join\(' '\)\)\)/);
  assert.match(app, /bars\.append\(lessonSvg\(pattern, 'figure\.letters'\), node\('bdi', pattern\.join\(' '\)\)\)/);
  assert.match(app, /container\.append\(bands, node\('p', translate\('overview\.legend'\), 'legend'\)\)/);
});

test('HTML: external links use the approved URLs and isolated new tabs', () => {
  const pages = ['06', '10', '11', '12', '13', '17', '18', '19', '20', '21', '22', '23', '25'];
  const allowed = new Map([
    ...pages.map(page => `https://www.post.japanpost.jp/service/search/zipcode/zipmanual/p${page}.html`),
    'https://www.post.japanpost.jp/service/discount/barcode.html',
    ...['image-exif-checker', 'image-diff-sec', 'qr-risk-radar'].map(slug => `https://ipusiron.github.io/${slug}/`)
  ].map(url => [url, 2]));
  allowed.set('https://github.com/ipusiron/postmirror', 1);
  allowed.set('https://ipusiron.github.io/codabar-lens/', 1);
  const links = [...html.matchAll(/<a\b([^>]+)>/g)];
  assert.equal(links.length, [...allowed.values()].reduce((sum, count) => sum + count, 0));
  const actual = new Map();
  for (const [, attributes] of links) {
    const href = /href="([^"]+)"/.exec(attributes)?.[1];
    assert.ok(allowed.has(href), href);
    actual.set(href, (actual.get(href) || 0) + 1);
    assert.match(attributes, /target="_blank"/);
    assert.match(attributes, /rel="noopener noreferrer"/);
  }
  assert.deepStrictEqual(actual, allowed);
});

test('HTML: image experiments use accessible canvases and one local file input', () => {
  for (const id of ['lab-sample', 'lab-mask', 'lab-character', 'lab-canvas', 'lab-status', 'lab-known', 'lab-judgment', 'lab-transfer']) {
    assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1);
  }
  const samplePanel = html.split('id="panel-lab"')[1].split('id="panel-photo"')[0];
  const photoPanel = html.split('id="panel-photo"')[1].split('id="panel-learn"')[0];
  assert.match(samplePanel, /id="lab-canvas"/);
  assert.doesNotMatch(samplePanel, /id="photo-/);
  assert.match(photoPanel, /id="photo-file"/);
  assert.doesNotMatch(photoPanel, /id="lab-/);
  assert.ok(photoPanel.indexOf('id="photo-format"') < photoPanel.indexOf('<details'));
  assert.match(html, /<canvas[^>]+id="lab-canvas"[^>]+role="img"/);
  assert.match(app, /setAttribute\('aria-label', translate\('lab\.canvas'/);
  const files = [...html.matchAll(/<input\b[^>]*type="file"[^>]*>/g)];
  assert.equal(files.length, 1);
  assert.match(files[0][0], /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.doesNotMatch(files[0][0], /\s(?:capture|multiple)(?:\s|=|>)/i);
  assert.doesNotMatch(html, /<img[^>]+src="blob:/);
  for (const id of ['photo-overview', 'photo-zoom', 'photo-result']) {
    assert.equal([...html.matchAll(new RegExp(`id="${id}"`, 'g'))].length, 1);
    assert.match(html, new RegExp(`<canvas[^>]+id="${id}"[^>]+role="img"`));
  }
  assert.doesNotMatch(app, /\.(?:capture|multiple)\s*=/);
  assert.doesNotMatch(app, /setAttribute\(\s*['"](?:capture|multiple)['"]/);
  assert.doesNotMatch(app, /createObjectURL|toDataURL|toBlob|getUserMedia/);
});

test('Live regions: helpers skip writes when the sentences are unchanged', () => {
  const vm = require('node:vm');
  const source = ['setTextIfChanged', 'replaceChildrenIfChanged']
    .map(name => new RegExp(`  function ${name}\\([\\s\\S]*?\\n  }\\n`).exec(app)[0]).join('\n');
  const { setTextIfChanged, replaceChildrenIfChanged } = vm.runInNewContext(
    `${source}; ({ setTextIfChanged, replaceChildrenIfChanged })`);
  const paragraph = text => ({ nodeName: 'P', textContent: text });
  const target = {
    childNodes: [], writes: 0, get childElementCount() { return this.childNodes.filter(item => item.nodeName !== '#text').length; },
    get textContent() { return this.childNodes.map(item => item.textContent).join(''); },
    set textContent(text) { this.writes += 1; this.childNodes = text ? [{ nodeName: '#text', textContent: text }] : []; },
    replaceChildren(...children) { this.writes += 1; this.childNodes = children; }
  };
  assert.equal(setTextIfChanged(target, ''), false);
  assert.equal(setTextIfChanged(target, '20本'), true);
  assert.equal(setTextIfChanged(target, '20本'), false);
  assert.equal(target.writes, 1);
  target.childNodes = [paragraph('20本')];
  assert.equal(setTextIfChanged(target, '20本'), true, 'Element children are replaced by plain text');
  assert.equal(replaceChildrenIfChanged(target, [paragraph('a'), paragraph('b')]), true);
  assert.equal(replaceChildrenIfChanged(target, [paragraph('a'), paragraph('b')]), false);
  assert.equal(replaceChildrenIfChanged(target, [paragraph('ab')]), true);
  assert.equal(replaceChildrenIfChanged(target, []), true);
  assert.equal(replaceChildrenIfChanged(target, []), false);
  assert.equal(target.writes, 5);
  assert.match(app, /replaceChildrenIfChanged\(element\('text-errors'\), paragraphs\)/);
});

test('failed images are released for retry and clear returns focus to the file input', () => {
  assert.match(app, /function photoFailure\(\) \{\s*(?:\/\/[^\n]*\n\s*)?releasePhoto\(\);/);
  assert.match(app, /element\('photo-clear'\)\.addEventListener\('click', \(\) => \{\s*releasePhoto\(\);\s*element\('photo-file'\)\.focus\(\);/);
});
