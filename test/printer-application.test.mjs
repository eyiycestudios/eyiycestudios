import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplicationHandler, config } from '../netlify/functions/printer-application.mjs';

const jpeg = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAMAAwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8rZpmncMwUEKq/IgUYAAHAHXjk9Sck5JplFFG2iG25Ntu7Z//2Q==';
const draft = {
  request_id: '46d8bae3-3605-4d4a-9a5b-31f036d8dd5e',
  business_name: 'Sample Press', town: 'Douala', contact_name: 'Sample User',
  contact_email: 'person@example.net', phone: '', whatsapp: '677 000 001',
  services: 'Printing and binding', website: '', photo_consent: true,
  publish_whatsapp: false, bot_field: '', photos: Array(6).fill(jpeg),
};
const origin = 'https://test.example';
const req = (data = draft, opts = {}) => new Request(origin + config.path, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin, ...opts.headers },
  body: typeof data === 'string' ? data : JSON.stringify(data),
});
const context = { ip: '192.0.2.27' };
const call = (fn) => createApplicationHandler({ store: fn, hashIp: () => 'a'.repeat(64), reportError: () => {} });

test('routes the public form and saves a private, normalized application', async () => {
  assert.equal(config.path, '/api/print-network/apply');
  const response = await call(async payload => {
    assert.equal(payload.details.whatsapp, '+237677000001');
    assert.equal(payload.details.publish_whatsapp, false);
    assert.equal(payload.details.contact_email, draft.contact_email);
    assert.equal(payload.photos.length, 6);
    assert.equal(typeof payload.fingerprint, 'string');
    assert.equal(payload.ipKey, 'a'.repeat(64));
    return 'saved';
  })(req(), context);
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {ok:true});
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('requires six to ten actual JPEGs, photo consent and a real-format WhatsApp number', async () => {
  for (const overrides of [
    {photos: draft.photos.slice(0, 5)}, {photos: Array(11).fill(jpeg)},
    {photos: ['PHN2Zz4=', ...draft.photos.slice(1)]},
    {photos: [jpeg + 'AAAA', ...draft.photos.slice(1)]}, {photo_consent: false},
    {whatsapp: '123'}, {website: 'javascript:alert(1)'}, {request_id: 'not-a-uuid'},
  ]) {
    const response = await call(async () => assert.fail('must not write'))(req({...draft, ...overrides}), context);
    assert.equal(response.status, 422);
  }
});

test('blocks cross-origin, spoofed IP header, bot field and oversized JSON before saving', async () => {
  const h = call(async () => assert.fail('must not write'));
  assert.equal((await h(req(draft, {headers:{origin:'https://elsewhere.example'}}), context)).status, 403);
  assert.equal((await h(req(draft, {headers:{'x-forwarded-for':'192.0.2.29'}}), {})).status, 503);
  assert.equal((await h(req({...draft, bot_field:'spam'}), context)).status, 422);
  assert.equal((await h(req('x'.repeat(3_300_001)), context)).status, 413);
});

test('safe retries, rate limits and failures do not disclose database details', async () => {
  for (const [state, status] of [['same', 200], ['different', 409], ['limited', 429]]) {
    assert.equal((await call(async () => state)(req(), context)).status, status);
  }
  const failed = await call(async () => { throw new Error('private database details'); })(req(), context);
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /private database details/);
});
