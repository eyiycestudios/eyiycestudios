import { createHash, createHmac } from 'node:crypto';
import { isIP } from 'node:net';

export const config = { path: '/api/print-network/apply' };
const PHOTO_LIMIT = 230 * 1024;
const MAX_BODY = 3_300_000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hash = value => createHash('sha256').update(value).digest('hex');

export function normalizeWhatsapp(value) {
  if (!/^[+0-9 .()-]+$/.test(value)) return null;
  let number = value.replace(/[ .()-]/g, '');
  if (/^6\d{8}$/.test(number)) number = '+237' + number;
  else if (/^2376\d{8}$/.test(number)) number = '+' + number;
  else if (number.startsWith('00')) number = '+' + number.slice(2);
  if (!/^\+[1-9]\d{7,14}$/.test(number)) return null;
  if (number.startsWith('+237') && !/^\+2376\d{8}$/.test(number)) return null;
  return number;
}

// Only accept canvas-compatible JPEG streams. Reject metadata (including EXIF/GPS),
// embedded thumbnails, trailing bytes, and excessive dimensions before private storage.
export function cleanUploadJpeg(value) {
  if (typeof value !== 'string' || !value || value.length > Math.ceil(PHOTO_LIMIT / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) return false;
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < 32 || bytes.length > PHOTO_LIMIT || bytes.toString('base64') !== value ||
      bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2, frame = false, scan = false, entropy = false;
  while (offset < bytes.length) {
    if (entropy) {
      offset = bytes.indexOf(0xff, offset);
      if (offset < 0) return false;
    }
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (entropy && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    entropy = false;
    if (marker === 0xd9) return frame && scan && offset === bytes.length;
    if (offset + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return false;
    const data = offset + 2;
    if (marker === 0xe0) {
      if (length !== 16 || bytes.toString('ascii', data, data + 5) !== 'JFIF\0' ||
          bytes[data + 12] !== 0 || bytes[data + 13] !== 0) return false;
    } else if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (frame || length < 11 || bytes[data] !== 8) return false;
      const height = bytes.readUInt16BE(data + 1), width = bytes.readUInt16BE(data + 3), channels = bytes[data + 5];
      if (!height || height > 1400 || !width || width > 1400 || ![1, 3].includes(channels) || length !== 8 + 3 * channels) return false;
      frame = true;
    } else if (marker === 0xda) {
      if (!frame || length < 8) return false;
      scan = true;
      entropy = true;
    } else if (![0xc4, 0xdb, 0xdd].includes(marker)) return false;
    offset += length;
  }
  return false;
}

function normalize(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      typeof body.request_id !== 'string' || !uuid.test(body.request_id) ||
      body.bot_field !== '' || body.photo_consent !== true || typeof body.publish_whatsapp !== 'boolean') return null;
  const limits = {business_name:120, town:100, contact_name:120, contact_email:254, phone:32, whatsapp:32, website:500, services:1500};
  const details = {};
  for (const [field, cap] of Object.entries(limits)) {
    const value = body[field];
    const optional = ['phone', 'website'].includes(field);
    if (typeof value !== 'string' || value.length > cap || (!optional && !value.trim()) ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) ||
        (field !== 'services' && /[\n\r\t]/.test(value))) return null;
    details[field] = value.trim() || null;
  }
  const site = details.website && URL.parse(details.website);
  details.whatsapp = normalizeWhatsapp(details.whatsapp);
  if (!details.whatsapp || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.contact_email) ||
      (details.website && (!site || !['http:', 'https:'].includes(site.protocol) || site.username || site.password))) return null;
  details.photo_consent = true;
  details.publish_whatsapp = body.publish_whatsapp;
  return { id: body.request_id.toLowerCase(), details };
}

async function readJson(request) {
  const rawLength = request.headers.get('content-length');
  if (rawLength !== null && Number(rawLength) > MAX_BODY) return { tooLarge: true };
  if (!request.body) return {};
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BODY) { void reader.cancel().catch(() => {}); return { tooLarge: true }; }
      chunks.push(value);
    }
    return { data: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size))) };
  } catch { return {}; }
  finally { reader.releaseLock(); }
}

const response = (status, body, headers = {}) => Response.json(body, {
  status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
});
const problem = (status, error, headers) => response(status, { ok: false, error }, headers);

export function createApplicationHandler({ store, hashIp, reportError = () => {} }) {
  return async (request, context) => {
    if (request.method !== 'POST') return problem(405, 'Use the listing form to apply.', { Allow: 'POST' });
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return problem(403, 'Open the listing form on this site and try again.');
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return problem(415, 'Use the listing form to upload your photos.');
    }
    const ip = context?.ip;
    if (typeof ip !== 'string' || !isIP(ip)) return problem(503, 'Applications are temporarily unavailable. Please try again.');
    const { data, tooLarge } = await readJson(request);
    if (tooLarge) return problem(413, 'Your photos are too large to send together. Try smaller pictures.');
    if (!data) return problem(400, 'The application could not be read. Please try again.');
    const input = normalize(data);
    if (!input) return problem(422, 'Check your required details, WhatsApp number and photo permission.');
    if (!Array.isArray(data.photos) || data.photos.length < 6 || data.photos.length > 10 ||
        !data.photos.every(cleanUploadJpeg)) {
      return problem(422, 'Add 6 to 10 supported photos and let the form prepare them before sending.');
    }
    try {
      const payload = {
        ...input,
        photos: data.photos,
        fingerprint: hash(JSON.stringify([input.details, data.photos])),
        ipKey: hashIp(ip),
      };
      const result = await store(payload);
      if (result === 'saved' || result === 'same') return response(result === 'saved' ? 201 : 200, {ok:true});
      if (result === 'different') return problem(409, 'This application changed after an earlier send. Reload the form before starting a new application.');
      if (result === 'limited') return problem(429, 'The form has reached its submission limit. Please try again later.', {'retry-after':'3600'});
      throw new Error('Unexpected application storage result');
    } catch {
      reportError('Private printer application storage failed');
      return problem(503, 'We could not save your application. Your form is still here; please try again.');
    }
  };
}
const privateIpKey = ip => {
  const secret = process.env.PRINT_NETWORK_INTAKE_RATE_SECRET;
  if (!secret || secret.length < 32) throw new Error('Missing rate-limit secret');
  return createHmac('sha256', secret).update(ip).digest('hex');
};
async function saveInNeon({ id, details, photos, fingerprint, ipKey }) {
  const connection = process.env.PRINT_NETWORK_DATABASE_URL;
  if (!connection) throw new Error('Missing printer database connection');
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(connection);
  const rows = await sql`
    SELECT print_network.submit_printer_application(
      ${id}::uuid, ${JSON.stringify(details)}::jsonb, ${JSON.stringify(photos)}::jsonb,
      ${fingerprint}::text, ${ipKey}::text
    ) AS outcome
  `;
  return rows[0]?.outcome;
}
export default createApplicationHandler({ store: saveInNeon, hashIp: privateIpKey, reportError: message => console.error(message) });
