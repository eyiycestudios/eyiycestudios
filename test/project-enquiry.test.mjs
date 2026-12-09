import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const endpoint = 'https://test.example/api/studio-desk/enquiries';
const requestId = 'briefer';
const valid = Object.freeze({
  request_id: '6bc7d4be-c088-4afb-8d17-56e37e844d9c',
  contact_name: 'Demo Owner',
  contact_email: 'owner@example.test',
  contact_whatsapp: '699 999 999',
  business_name: 'Demo Paper',
  project_type: 'website',
  budget_range: 'not_sure',
  timeline: 'not_sure',
  project_brief: 'We need a new website for our printing business.',
  contact_consent: true,
  bot_field: '',
});
const reference = 'EY-42C290567910ACDF';
function request(overrides = {}, config = {}) {
  const { method = 'POST', origin = 'https://test.example', contentType = 'application/json', body, extraHeaders = {} } = config;
  return new Request(endpoint, {
    method,
    headers: { origin, 'content-type': contentType, ...extraHeaders },
    ...(method !== 'GET' ? { body: body ?? JSON.stringify({ ...valid, ...overrides }) } : {}),
  });
}
const context = { ip: '192.0.2.12' };

test('project enquiry only confirms after storage and exposes no contact details', async () => {
  const { createEnquiryHandler } = await import('../netlify/functions/project-enquiry.mjs');
  const calls = [];
  const response = await createEnquiryHandler({
    store: async input => { calls.push(input); return { outcome: 'saved', reference }; },
    hashIp: () => 'some_private_ip_key',
  })(request({ contact_name: ' Demo Owner ', other: 'never store this' }), context);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { ok: true, reference });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].id, valid.request_id);
  assert.equal(calls[0].details.contact_name, 'Demo Owner');
  assert.equal(calls[0].details.contact_whatsapp, '+237699999999');
  assert.equal(calls[0].details.other, undefined);
  assert.match(calls[0].fingerprint, /^[a-f0-9]{64}$/);
});

test('missing consent, cross-site requests, invalid submissions, spam and oversize bodies cannot reach storage', async () => {
  const { createEnquiryHandler } = await import('../netlify/functions/project-enquiry.mjs');
  let calls = 0;
  const handle = createEnquiryHandler({ store: () => { calls++; }, hashIp: () => 'key' });
  const cases = [
    [request({ contact_consent: false }), 422],
    [request({ project_brief: requestId }), 422],
    [request({ request_id: requestId }), 422],
    [request({ bot_field: 'spam' }), 422],
    [request({ contact_whatsapp: '1bogus' }), 422],
    [request({ project_type: 'invalid' }), 422],
    [request({}, { method: 'GET' }), 405],
    [request({}, { origin: 'https://not-the-site.example' }), 403],
    [request({}, { contentType: 'text/plain' }), 415],
    [request({}, { body: '{' }), 400],
    [request({}, { body: 'x'.repeat(30_000) }), 413],
  ];
  for (const [req, status] of cases) assert.equal((await handle(req, context)).status, status);
  assert.equal((await handle(request(), undefined)).status, 503);
  assert.equal(calls, 0);
});

test('idempotent retry, edited repeat, rate-limited and failed storage map to safe responses', async () => {
  const { createEnquiryHandler } = await import('../netlify/functions/project-enquiry.mjs');
  const calls = [];
  const outcomes = [
    { outcome: 'saved', reference },
    { outcome: 'same', reference },
    { outcome: 'different' },
    { outcome: 'limited' },
    Error('hide [private credential]'),
  ];
  const reports = [];
  const handle = createEnquiryHandler({
    store: async input => {
      calls.push(input);
      const outcome = outcomes.shift();
      if (outcome instanceof Error) throw outcome;
      return outcome;
    },
    hashIp: () => 'key',
    reportError: value => reports.push(value),
  });
  assert.equal((await handle(request(), context)).status, 201);
  assert.deepEqual(await (await handle(request(), context)).json(), { ok: true, reference });
  assert.equal(calls[0].fingerprint, calls[1].fingerprint);
  assert.equal((await handle(request({project_brief:'Updated business enquiry content.'}), context)).status, 409);
  assert.notEqual(calls[0].fingerprint, calls[2].fingerprint);
  const capped = await handle(request(), context);
  assert.equal(capped.status, 429);
  assert.equal(capped.headers.get('retry-after'), '3600');
  const failure = await handle(request(), context);
  assert.equal(failure.status, 503);
  assert.doesNotMatch(await failure.text(), /credential/);
  assert.equal(reports.length, 1);
  assert.doesNotMatch(reports[0], /credential/);
});

test('public enquiry page retains the existing contact routes and declares no initial success state', async () => {
  const html = await readFile(new URL('../public/start-a-project/index.html', import.meta.url), 'utf8');
  assert.match(html, /action="\/api\/studio-desk\/enquiries"/);
  assert.match(html, /name="contact_consent"[^>]+required/);
  assert.match(html, /id="enquiry-receipt"[^>]+hidden/);
  assert.match(html, /https:\/\/wa\.me\/237696291408\b/);
  assert.match(html, /https:\/\/forms\.gle\/5vLBgTVcrcjBM2bi9\b/);
  const previous = await readFile(new URL('../public/contact.html', import.meta.url), 'utf8');
  assert.match(previous, /href="\/start-a-project\/"/);
  assert.match(previous, /https:\/\/wa\.me\/237696291408\b/);
  assert.match(previous, /https:\/\/forms\.gle\/5vLBgTVcrcjBM2bi9\b/);
});
