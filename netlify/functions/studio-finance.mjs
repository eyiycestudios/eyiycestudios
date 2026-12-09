import { authorizeStudio } from '../shared/studio-auth.mjs';

const BODY_LIMIT = 16_384;
const MAX_FCFA = 2_147_483_647;
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS = ['sale', 'expense'];
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit'
});
const capabilities = {
  sales_read: 'finance:sales-read',
  expense_read: 'finance:expense-read',
  sales_write: 'finance:sales-write',
  expense_write: 'finance:expense-write',
  confirm: 'finance:confirm'
};
const recordKeys = ['action','kind','request_id','amount_fcfa','description','entry_date','counterparty','reference'];
const confirmKeys = ['action','entry_id','request_id','paid_on','payment_reference'];
const voidKeys = ['action','entry_id','request_id','reason'];
const headers = {
  'Cache-Control': 'private, no-store',
  'Vary': 'Cookie, Authorization',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};
export const config = { path: '/api/studio/finance' };

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function bad(message) { throw new HttpError(400, message); }
function json(data, status, extra = {}) {
  return Response.json(data, { status, headers: { ...headers, ...extra } });
}
function denied() { throw new HttpError(403, 'Your account cannot perform this finance action.'); }

function textField(value, label, max, min = 0) {
  if ((value === '' || value == null) && min === 0) return null;
  if (typeof value !== 'string') bad(label + ' must be text.');
  const clean = value.normalize('NFC').trim();
  if (clean.length === 0 && min === 0) return null;
  if (clean.length < min || clean.length > max || /[\x00-\x1f\x7f]/.test(clean)) {
    bad(label + ' must be between ' + Math.max(1,min) + ' and ' + max + ' characters on one line.');
  }
  return clean;
}
function dateField(value, label, now) {
  if (typeof value !== 'string' || !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(value)) bad('Enter a real ' + label + '.');
  const date = new Date(value + 'T00:00:00.000Z');
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0,10) !== value) bad('Enter a real ' + label + '.');
  const parts = Object.fromEntries(dateFormatter.formatToParts(now).map(x => [x.type, x.value]));
  if (value > [parts.year, parts.month, parts.day].join('-')) bad('The ' + label + ' cannot be in the future.');
  return value;
}
function uuid(value, label) {
  if (typeof value !== 'string' || !UUID4.test(value)) bad('Invalid ' + label + '.');
  return value.toLowerCase();
}
function integer(value, label, max, min) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    bad(label + ' must be a whole number from ' + min + ' to ' + max + '.');
  }
  return value;
}
function queryInteger(searchParams, key, fallback, max, min) {
  const raw = searchParams.get(key);
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) bad('Invalid ' + key + '.');
  return integer(Number(raw), key, max, min);
}
function exactKeys(data, allowed) {
  if (Object.keys(data).some(key => !allowed.includes(key))) bad('Unexpected finance field.');
}
function actorId(actor) {
  const id = actor?.id;
  if (typeof id !== 'string' || id.length < 1 || id.length > 200 || /[\x00-\x1f\x7f]/.test(id)) denied();
  return id;
}
async function bodyJson(request) {
  if (request.headers.get('content-type')?.split(';',1)[0].trim().toLowerCase() !== 'application/json') {
    throw new HttpError(415, 'Send finance requests as JSON.');
  }
  const contentLength = request.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > BODY_LIMIT) {
    throw new HttpError(413, 'This finance request is too large.');
  }
  if (!request.body) bad('Enter finance details.');
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > BODY_LIMIT) {
        await reader.cancel().catch(() => {});
        throw new HttpError(413, 'This finance request is too large.');
      }
      chunks.push(value);
    }
    let parsed;
    try { parsed = JSON.parse(Buffer.concat(chunks, length).toString('utf8')); }
    catch { bad('The finance form could not be read.'); }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) bad('Enter finance details.');
    return parsed;
  } finally { reader.releaseLock(); }
}
async function getDefaultStore() {
  const databaseUrl = process.env.EYIYCE_STUDIO_DATABASE_URL;
  if (!databaseUrl) throw new Error('studio DB unavailable');
  const { neon } = await import('@neondatabase/serverless');
  return createFinanceStore(neon(databaseUrl));
}
function statusField(value) {
  if (!['awaiting','confirmed','voided'].includes(value)) throw new Error('invalid DB status');
  return value;
}
function totalField(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('invalid finance total');
  return n;
}
const emptyTotals = () => ({ awaiting_fcfa:0, confirmed_fcfa:0, voided_fcfa:0 });
function side(kind) {
  if (kind === 'sale') return 'sales';
  if (kind === 'expense') return 'expenses';
  throw new Error('invalid DB kind');
}

export function createFinanceStore(sql) {
  return {
    async list({ kinds, limit, offset }) {
      const [entries, totals] = await Promise.all([
        sql.query(
          'SELECT id, kind, description, counterparty, reference, amount_fcfa, entry_date::text, recorded_at, recorded_by, status, confirmed_at, confirmed_by, paid_on::text, payment_reference, voided_at, voided_by, void_reason FROM studio_desk.finance_ledger WHERE kind = ANY($1::text[]) ORDER BY entry_date DESC, recorded_at DESC, id DESC LIMIT $2 OFFSET $3',
          [kinds, limit+1, offset]
        ),
        sql.query(
          'SELECT kind, status, SUM(amount_fcfa)::text AS total FROM studio_desk.finance_ledger WHERE kind = ANY($1::text[]) GROUP BY kind, status',
          [kinds]
        )
      ]);
      const summary = Object.fromEntries(kinds.map(k => [side(k), emptyTotals()]));
      for (const row of totals) summary[side(row.kind)][statusField(row.status) + '_fcfa'] = totalField(row.total);
      return { entries: entries.slice(0,limit), summary, has_more: entries.length > limit };
    },
    async record(x) {
      const args = [x.request_id,x.kind,x.amount_fcfa,x.description,x.entry_date,x.counterparty,x.reference,x.actor_id];
      const rows = await sql.query(
        'INSERT INTO studio_desk.finance_entries (request_id,kind,amount_fcfa,description,entry_date,counterparty,reference,recorded_by) VALUES ($1::uuid,$2,$3::integer,$4,$5::date,$6,$7,$8) ON CONFLICT (request_id) DO NOTHING RETURNING id',
        args
      );
      if (rows[0]) return { id: rows[0].id, status: 'awaiting', idempotent: false };
      const same = await sql.query(
        'SELECT id, status FROM studio_desk.finance_ledger WHERE request_id=$1::uuid AND kind=$2 AND amount_fcfa=$3::integer AND description=$4 AND entry_date=$5::date AND counterparty IS NOT DISTINCT FROM $6::text AND reference IS NOT DISTINCT FROM $7::text AND recorded_by=$8',
        args
      );
      if (!same[0]) throw new HttpError(409,'This request identifier was already used. Reload before recording another entry.');
      return { id:same[0].id, status:statusField(same[0].status), idempotent:true };
    },
    async action(x) {
      const rows = await sql.query(
        'SELECT entry_key AS id, resulting_status AS status, is_retry AS idempotent FROM studio_desk.finance_apply_action($1::uuid,$2::uuid,$3::text,$4::text,$5::date,$6::text,$7::text)',
        [x.entry_id,x.request_id,x.action,x.actor_id,x.paid_on,x.payment_reference,x.reason]
      );
      const row = rows[0];
      if (row?.status === 'conflict') throw new HttpError(409,'This entry already changed or the request was used. Refresh the ledger.');
      if (row?.status === 'missing') throw new HttpError(404,'Finance entry not found.');
      if (!row) throw new Error('missing action result');
      return { id:row.id, status:statusField(row.status), idempotent:row.idempotent };
    }
  };
}

export function createFinanceHandler({authorize = authorizeStudio, getStore = getDefaultStore, now = () => new Date()} = {}) {
  return async (request, context) => {
    try {
      const url = new URL(request.url);
      if (request.method === 'GET') {
        const access = Object.fromEntries(await Promise.all(
          Object.entries(capabilities).map(async ([key,capability]) => [key, Boolean(await authorize(request,capability,context))])
        ));
        if (!access.sales_read && !access.expense_read) denied();
        const kind = url.searchParams.get('kind') ?? 'all';
        if (kind !== 'all' && !KINDS.includes(kind)) bad('Unknown finance entry type.');
        const kinds = [];
        if (access.sales_read && (kind === 'all' || kind === 'sale')) kinds.push('sale');
        if (access.expense_read && (kind === 'all' || kind === 'expense')) kinds.push('expense');
        if (!kinds.length) denied();
        const limit = queryInteger(url.searchParams,'limit',50,100,1);
        const offset = queryInteger(url.searchParams,'offset',0,1_000_000,0);
        return json({ok:true,...await (await getStore()).list({kinds,limit,offset}),access,limit,offset},200);
      }
      if (request.method !== 'POST') return json({ok:false,error:'Method not allowed.'},405,{Allow:'GET, POST'});
      if (request.headers.get('origin') !== url.origin ||
          request.headers.get('sec-fetch-site') === 'cross-site') denied();
      const data = await bodyJson(request);
      if (data.action === 'record') {
        exactKeys(data, recordKeys);
        if (!KINDS.includes(data.kind)) bad('Select a sale or expense.');
        const actor = await authorize(request,data.kind === 'sale'?capabilities.sales_write:capabilities.expense_write,context);
        const actor_id = actorId(actor);
        const entry = {
          actor_id,
          kind: data.kind,
          request_id: uuid(data.request_id,'request identifier'),
          entry_date: dateField(data.entry_date,'entry date',now()),
          amount_fcfa: integer(data.amount_fcfa,'Amount (FCFA)',MAX_FCFA,1),
          description: textField(data.description,'Description',240,2),
          counterparty: textField(data.counterparty,'Counterparty',160),
          reference: textField(data.reference,'Reference',120)
        };
        const result = await (await getStore()).record(entry);
        return json({ok:true,...result},result.idempotent?200:201);
      }
      if (data.action === 'confirm' || data.action === 'void') {
        exactKeys(data, data.action === 'confirm' ? confirmKeys : voidKeys);
        const actor = await authorize(request,capabilities.confirm,context);
        const correction = {
          actor_id: actorId(actor),
          action: data.action,
          request_id: uuid(data.request_id,'request identifier'),
          entry_id: uuid(data.entry_id,'entry identifier'),
          paid_on: data.action === 'confirm' ? dateField(data.paid_on,'payment date',now()) : null,
          payment_reference: data.action === 'confirm' ? textField(data.payment_reference,'Payment reference',120) : null,
          reason: data.action === 'void' ? textField(data.reason,'Correction reason',300,4) : null
        };
        return json({ok:true,...await (await getStore()).action(correction)},200);
      }
      bad('Unknown finance action.');
    } catch(error) {
      if (error instanceof HttpError) return json({ok:false,error:error.message},error.status);
      return json({ok:false,error:'Finance ledger is temporarily unavailable. Try again later.'},503);
    }
  };
}
export default createFinanceHandler();
