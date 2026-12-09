import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const load = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const page = load('events.html');
const features = [
  ['african-christmas-market-douala-2026','2026-12-13'],
  ['biztech-conf-online-2026','2026-12-18'],
];

test('the Events landing page introduces itself and features two valid illustrated article links', () => {
  const feature = page.match(/<section[^>]*data-events-slider[\s\S]*?<\/section>/)?.[0];
  assert.ok(feature, 'Events slider is missing');
  assert.ok(page.indexOf(feature) < page.indexOf('id="upcoming"'), 'Slider should precede the full listing');
  assert.equal([...feature.matchAll(/data-event-slide(?:\s|>)/g)].length, 3);
  assert.match(feature, /href="#upcoming"/);
  for (const [slug] of features) {
    assert.ok(feature.includes('href="event-' + slug + '.html"'));
    assert.ok(existsSync(new URL('../public/event-' + slug + '.html', import.meta.url)));
  }
  for (const [, image] of feature.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    assert.ok(existsSync(new URL('../public/' + image, import.meta.url)), image);
  }
});

test('slider starts on intro and wraps in either direction using its buttons', () => {
  const script = load('js/events-slider.js');
  const controls = {};
  const slides = [0, 1, 2].map(() => ({ hidden: false }));
  const counter = {};
  const buttons = { hidden: true };
  const root = {
    querySelectorAll: () => slides,
    querySelector(sel) {
      if (sel === '[data-slider-status]') return counter;
      if (sel === '[data-slider-controls]') return buttons;
      return { addEventListener: (_, fn) => { controls[sel] = fn; } };
    },
  };
  runInNewContext(script, { document: { querySelector: () => root } });
  assert.deepEqual(slides.map(s => s.hidden), [false, true, true]);
  assert.equal(buttons.hidden, false);
  controls['[data-slider-prev]']();
  assert.deepEqual(slides.map(s => s.hidden), [true, true, false]);
  assert.equal(counter.textContent, '3 / 3');
  controls['[data-slider-next]']();
  controls['[data-slider-next]']();
  assert.deepEqual(slides.map(s => s.hidden), [true, false, true]);
  assert.equal(counter.textContent, '2 / 3');
});

test('multi-day events stay upcoming until their last day', () => {
  for (const [slug, end] of features) {
    const card = [...page.matchAll(/<article[^>]+>/g)].find(([tag]) => tag.includes('data-event-id="' + slug + '"'));
    assert.ok(card?.[0].includes('data-event-end="' + end + '"'), slug);
  }
});

test('BizTech SEO descriptions agree with the public dates', () => {
  const article = load('event-biztech-conf-online-2026.html');
  assert.doesNotMatch(article, /17 and 19 December/);
  assert.equal([...article.matchAll(/17 and 18 December 2026/g)].length >= 3, true);
});
