import { createHash, createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';

export const config = { path: '/api/studio-desk/enquiries' };
const REQUEST_MAX_BYTES = 20_000;
const version4Uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const referencePattern = /^EY-[A-F0-9]{16}$/;
const fieldLimits = Object.freeze({
  contact_name: 120, contact_email: 254, contact_whatsapp: 32, business_name: 120,
  project_type: 32, budget_range: 32, timeline: 32, project_brief: 4000,
});
const required = new Set(['contact_name', 'contact_email', 'project_type', 'project_brief']);
const types = new Set(['website', 'branding', 'marketing', 'print', 'other']);
const budgets = new Set(['under_100k', '100k_to_300k', '300k_to_1m', 'over_1m', 'not_sure']);
const timelines = new Set(['within_month', 'one_to_three_months', 'three_or_more_months', 'not_sure']);
const unavailable = 'We could not save your enquiry. Keep this page open and try again, or use WhatsApp or the existing contact form.';
const invalid = 'Check your contact details, project information and permission to contact you.';

function cleanWhatsapp(value) {
  if (!/^[+0-9 .()-]+$/.test(value)) return null;
  let number = value.replace(/[ .()-]/g, '');
  if (/^6\d{8}$/.test(number)) number = '+237' + number;
  else if (/^2376\d{8}$/.test(number)) number = '+' + number;
  else if (number.startsWith('00')) number = '+' + number.slice(2);
  if (!/^\+[1-9]\d{7,14}$/.test(number)) return null;
  if (number.startsWith('+237') && !/^\+2376\d{8}$/.test(number)) return null;
  return number;
}

function normalize(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      typeof body.request_id !== 'string' || !version4Uuid.test(body.request_id) ||
      body.contact_consent !== true || body.bot_field !== '') return null;
  const details = {};
  for (const [key, max] of Object.entries(fieldLimits)) {
    const value = body[key];
    if (value === undefined && !required.has(key)) {
      details[key] = null;
      continue;
    }
    if (typeof value !== 'string' || value.length > max ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) || (key !== 'project_brief' && /[\r\n\t]/.test(value))) return null;
    details[key] = value.trim() || null;
    if (!details[key] && required.has(key)) return null;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.contact_email) ||
      !types.has(details.project_type) ||
      (details.budget_range && !budgets.has(details.budget_range)) ||
      (details.timeline && !timelines.has(details.timeline)) ||
      details.project_brief.length < 15) return null;
  if (details.contact_whatsapp) {
    details.contact_whatsapp = cleanWhatsapp(details.contact_whatsapp);
    if (!details.contact_whatsapp) return null;
  }
  details.project_brief = details.project_brief.replace(/\r\n?/g, '\n');
  details.contact_consent = true;
  return { id: body.request_id.toLowerCase(), details };
}

async function readBody(request) {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null && Number(contentLength) > REQUEST_MAX_BYTES) return { tooLarge: true };
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > REQUEST_MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return { tooLarge: true };
      }
      chunks.push(value);
    }
    return { data: JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks, size))) };
  } catch {
    return {};
  } finally {
    reader.releaseLock();
  }
}

const json = (status, body, headers = {}) => Response.json(body, {
  status,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const problem = (status, error, headers) => json(status, { ok:false, error }, headers);
const proposal = () => 'EY-' + randomBytes(8).toString('hex').toUpperCase();

export function createEnquiryHandler({ store, hashIp, reportError = () => {} }) {
  return async (request, context) => {
    if (request.method !== 'POST') return problem(405, 'Use the enquiry form to submit your project.', {Allow:'POST'});
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return problem(403, 'Open the project enquiry form on this site.');
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return problem(415, 'Use the project enquiry form to send these details.');
    }
    const ip = context?.ip;
    if (typeof ip !== 'string' || !isIP(ip)) return problem(503, unavailable);
    const { data, tooLarge } = await readBody(request);
    if (tooLarge) return problem(413, 'That enquiry is too long. Shorten the brief and try again.');
    if (data === undefined) return problem(400, 'We could not read the enquiry. Try submitting again.');
    const enquiry = normalize(data);
    if (!enquiry) return problem(422, invalid);
    try {
      const result = await store({
        ...enquiry,
        fingerprint: createHash('sha256').update(JSON.stringify(enquiry.details)).digest('hex'),
        proposedReference: proposal(),
        ipKey: hashIp(ip),
      });
      if ((result?.outcome === 'saved' || result?.outcome === 'same') && referencePattern.test(result.reference ?? '')) {
        return json(result.outcome === 'saved' ? 201 : 200, { ok:true, reference:result.reference });
      }
      if (result?.outcome === 'different') {
        return problem(409, 'An enquiry from this page may already be saved. If you changed the details after a failed send, contact us on WhatsApp before sending another copy.');
      }
      if (result?.outcome === 'limited') return problem(429, 'Too many enquiries have been sent. Try later or use WhatsApp.', {'retry-after':'3600'});
      throw new Error('Unexpected private enquiry outcome');
    } catch {
      reportError('Private project enquiry storage failed');
      return problem(503, unavailable);
    }
  };
}

const hashIp = ip => {
  const secret = process.env.EYIYCE_ENQUIRY_RATE_SECRET;
  if (!secret || secret.length < 32) throw new Error('Missing project enquiry rate-limit secret');
  return createHmac('sha256', secret).update('project-enquiry:' + new Date().toISOString().slice(0,10) + ':' + ip).digest('hex');
};

async function storeEnquiry({ id, details, fingerprint, proposedReference, ipKey }) {
  const connection = process.env.EYIYCE_ENQUIRY_DATABASE_URL;
  if (!connection) throw new Error('Missing project enquiry database connection');
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(connection);
  const rows = await sql`
    SELECT studio_desk.submit_project_enquiry(
      ${id}::uuid, ${JSON.stringify(details)}::jsonb, ${fingerprint}::text,
      ${proposedReference}::text, ${ipKey}::text
    ) AS result
  `;
  return rows[0]?.result;
}

export default createEnquiryHandler({
  store:storeEnquiry,
  hashIp,
  reportError:message => console.error(message),
});
