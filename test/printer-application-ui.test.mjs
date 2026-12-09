import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('../public/js/printer-application.js', import.meta.url));
const loadUi = () => import('data:text/javascript;base64,' + source.toString('base64'));

test('printer image policy preserves proportions without enlarging photos', async () => {
  const { imageDimensions } = await loadUi();
  assert.deepEqual(imageDimensions(2800, 1400), [1400, 700]);
  assert.deepEqual(imageDimensions(700, 1400), [700, 1400]);
  assert.deepEqual(imageDimensions(1600, 3200), [700, 1400]);
  assert.throws(() => imageDimensions(0, 10));
  assert.throws(() => imageDimensions(100000, 100000));
});

test('application serialization enforces consent, count and JPEG size and preserves photo order', async () => {
  const { applicationPayload, MAX_JPEG_BYTES } = await loadUi();
  assert.equal(MAX_JPEG_BYTES, 230 * 1024);
  const jpeg = value => ({ base64: Buffer.from([255, 216, 255, value, 255, 217]).toString('base64') });
  const photos = Array.from({ length: 10 }, (_, index) => jpeg(index));
  const form = new FormData();
  form.set('contact_email', ' review@example.test ');
  form.set('whatsapp', '699999999');
  form.set('business_name', 'Printer QA');
  const make = values => applicationPayload(form, values, 'c23bc79b-2d8f-42ed-95f0-847c31fb8850');
  assert.throws(() => make(photos.slice(0, 6)), /consent|permission/i);
  form.set('photo_consent', 'on');
  assert.throws(() => make(photos.slice(0, 5)), /6/);
  assert.throws(() => make([...photos, jpeg(10)]), /10/);
  assert.throws(() => make([...photos.slice(0,5), { base64: '/9j/' + 'A'.repeat(320000) }]), /size|large/i);
  const payload = make([photos[1], photos[0], ...photos.slice(2, 6)]);
  assert.equal(payload.contact_email, 'review@example.test');
  assert.equal(payload.whatsapp, '699999999');
  assert.equal(payload.request_id, 'c23bc79b-2d8f-42ed-95f0-847c31fb8850');
  assert.equal(payload.photo_consent, true);
  assert.equal(payload.publish_whatsapp, false);
  assert.deepEqual(payload.photos.slice(0, 2), [photos[1].base64, photos[0].base64]);
  form.set('publish_whatsapp', 'on');
  assert.equal(make(photos).publish_whatsapp, true);
});

test('application route is private by default, with separate consent and WhatsApp fields', async () => {
  const html = await readFile(new URL('../public/print-network/join/index.html', import.meta.url), 'utf8');
  assert.match(html, /name="whatsapp"[^>]+required/);
  assert.match(html, /name="photos"[^>]+multiple/);
  assert.match(html, /name="photo_consent"[^>]+required/);
  assert.match(html, /name="publish_whatsapp"/);
  assert.match(html, /<noscript>/);
  assert.match(html, /action="\/api\/print-network\/apply"/);
  assert.doesNotMatch(html, /data-netlify|netlify-honeypot|name="form-name"/);
});

test('canvas JPEG EXIF and ICC metadata are discarded before upload', async () => {
  const { stripJpegMetadata } = await loadUi();
  const core = Buffer.from('ffd8ffdb00040001ffda000802010100003f11ff0012ffd013ffd9','hex');
  const extras = Buffer.from('ffd8ffe20005524157ffe10005475053ffdb00040001ffda000802010100003f11ff0012ffd013fffe00064e4f5445ffd9','hex');
  assert.equal(stripJpegMetadata(extras.toString('base64')), core.toString('base64'));
  assert.throws(() => stripJpegMetadata('dGhpcyBpcyBub3QgYSBwaWN0dXJl'), /JPEG/);
});
