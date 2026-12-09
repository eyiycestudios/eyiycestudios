import assert from 'node:assert/strict';
import test from 'node:test';
import { createHandler } from '../netlify/functions/submission-created.mjs';

const legalData = {
  business_name: '  Atelier fictif  ',
  town: 'Douala',
  contact_name: 'Test Contact',
  email: 'printer@example.org',
  services: 'Flyers and books',
  website: '',
  ip: '127.0.0.1',
};

function event(formName, data = legalData, id = 'test-verified-submission') {
  return new Request('http://localhost', {
    method: 'POST',
    body: JSON.stringify({ payload: { id, form_name: formName, data } }),
  });
}

test('ignores customer quote submissions without connecting to Neon', async () => {
  const handler = createHandler(() => assert.fail('An unrelated form must not reach Neon'));
  const response = await handler(event('print-network-enquiry'));
  assert.equal(response.status, 204);
});

test('writes only validated listing fields with the Netlify submission ID as the idempotency key', async () => {
  const inserts = [];
  const handler = createHandler(() => (strings, ...values) => inserts.push({ strings, values }));
  const response = await handler(event('print-network-printer-submission'));
  assert.equal(response.status, 204);
  assert.equal(inserts.length, 1);
  assert.match(inserts[0].strings.join('?'), /ON CONFLICT \(netlify_submission_id\) DO NOTHING/i);
  assert.deepEqual(inserts[0].values, [
    'test-verified-submission', 'Atelier fictif', 'Douala', 'Test Contact',
    'printer@example.org', null, 'Flyers and books', null,
  ]);
});

test('rejects printer submissions missing a required field before writing', async () => {
  const handler = createHandler(() => assert.fail('Invalid details must not reach Neon'));
  const response = await handler(event('print-network-printer-submission', { ...legalData, business_name: ' ' }));
  assert.equal(response.status, 400);
});

test('failed database writes do not return sensitive details', async () => {
  const handler = createHandler(() => async () => { throw new Error('private connection details'); });
  const response = await handler(event('print-network-printer-submission'));
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'Unable to save the printer submission');
});
