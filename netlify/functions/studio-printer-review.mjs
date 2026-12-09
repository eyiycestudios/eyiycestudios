import { cleanUploadJpeg, normalizeWhatsapp } from './printer-application.mjs';

export const config = { path: [
  '/api/studio-desk/printers', '/api/studio-desk/printers/:id', '/api/studio-desk/printers/:id/photos/:position',
] };
const base = '/api/studio-desk/printers';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statuses = new Set(['all','pending','approved','queued','rejected']);
const publicStatuses = new Set(['approved','queued']);
const privateHeaders = {
  'cache-control':'private, no-store, max-age=0', 'netlify-cdn-cache-control':'no-store',
  'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer',
  'cross-origin-resource-policy':'same-origin', 'x-robots-tag':'noindex, nofollow, noarchive',
};
const reply = (value,status=200,headers={}) => Response.json(value,{status,headers:{...privateHeaders,...headers}});
const fail = (status,error,headers) => reply({ok:false,error},status,headers);
const denied = () => fail(403,'You do not have access to this part of Studio Desk.');
const missing = () => fail(404,'Printer application not found.');
const invalidProfile = () => fail(422,'Check the public fields, WhatsApp permission and photo selections.');
const fields = ['slug','name','town','region','summary','services','website','publicWhatsapp','photos'];
const actions = {
  save:{from:['pending'],to:'pending',profile:true},
  approve:{from:['pending'],to:'approved',profile:true},
  reject:{from:['pending'],to:'rejected'},
  reopen:{from:['approved','rejected'],to:'pending'},
  queue:{from:['approved'],to:'queued',publisher:true},
  unqueue:{from:['queued'],to:'approved',publisher:true},
};
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
function str(value,max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) return null;
  return value.trim();
}

function normalizeProfile(raw, complete) {
  if (!isObject(raw) || Object.keys(raw).some(key=>!fields.includes(key))) return null;
  const clean = {};
  for (const [key,cap] of Object.entries({slug:64,name:120,town:100,region:100,summary:250})) {
    if (!complete && (raw[key] === undefined || raw[key] === '')) continue;
    const value = str(raw[key],cap);
    if (!value) return null;
    clean[key] = value;
  }
  if (clean.slug && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean.slug) ||
      /^(join|received|index|assets|images|profile-template|con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(clean.slug))) return null;
  if (complete || raw.services !== undefined) {
    if (!Array.isArray(raw.services) || raw.services.length < (complete ? 1 : 0) || raw.services.length > 12) return null;
    clean.services = raw.services.map(value=>str(value,90));
    if (clean.services.some(value=>!value)) return null;
  }
  if (raw.website !== undefined && raw.website !== '') {
    const url = URL.parse(str(raw.website,500) || '');
    if (!url || url.protocol !== 'https:' || url.username || url.password) return null;
    clean.website = url.href;
  }
  if (raw.publicWhatsapp !== undefined && raw.publicWhatsapp !== '') {
    if (typeof raw.publicWhatsapp !== 'string' || normalizeWhatsapp(raw.publicWhatsapp) !== raw.publicWhatsapp) return null;
    clean.publicWhatsapp = raw.publicWhatsapp;
  }
  if (complete || raw.photos !== undefined) {
    if (!Array.isArray(raw.photos) || raw.photos.length < (complete ? 6 : 0) || raw.photos.length > 10) return null;
    const used = new Set();
    clean.photos = [];
    for (const item of raw.photos) {
      if (!isObject(item) || Object.keys(item).length !== 2 || !Object.hasOwn(item,'ordinal') || !Object.hasOwn(item,'alt') ||
          !Number.isInteger(item.ordinal) || item.ordinal < 1 || item.ordinal > 10 || used.has(item.ordinal)) return null;
      const alt = str(item.alt,160);
      if (!alt) return null;
      used.add(item.ordinal);
      clean.photos.push({ordinal:item.ordinal,alt});
    }
  }
  return clean;
}

function containsPrivateContacts(profile,row) {
  const texts = [profile.name, profile.town, profile.region, profile.summary, profile.website,
    ...(profile.services ?? []), ...(profile.photos ?? []).map(photo=>photo.alt)].filter(Boolean);
  if (row.contactEmail && texts.some(text=>text.toLowerCase().includes(row.contactEmail.toLowerCase()))) return true;
  const phones = [row.phone,row.whatsapp].filter(Boolean).map(phone=>phone.replace(/\D/g,'')).filter(phone=>phone.length >= 8);
  return texts.some(text=>phones.some(phone=>text.replace(/\D/g,'').includes(phone)));
}

async function boundedJson(request) {
  const max = 16000;
  if (Number(request.headers.get('content-length')) > max || !request.body) return null;
  const reader = request.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        void reader.cancel().catch(()=>{});
        return null;
      }
      chunks.push(value);
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

function summary(row,privateRead) {
  const current = privateRead ? null : normalizeProfile(row.publicProfile,false);
  return {id:row.id,status:row.status,version:Number(row.version),
    businessName:current?.name ?? row.businessName,town:current?.town ?? row.town,
    receivedAt:row.receivedAt ?? null,updatedAt:row.updatedAt ?? null};
}
function detail(row,{privateRead,contact}) {
  const info = {...summary(row,privateRead),publicProfile:normalizeProfile(row.publicProfile,false),photoPermissionConfirmed:row.photoPermissionConfirmed === true};
  if (privateRead) {
    info.photoPositions = Array.isArray(row.photoPositions) ? row.photoPositions : [];
    info.source = {website:row.website ?? null,services:row.services ?? null,canPublishWhatsapp:row.publishWhatsapp === true};
    if (contact) Object.assign(info.source,{contactName:row.contactName,contactEmail:row.contactEmail,phone:row.phone,whatsapp:row.whatsapp});
  }
  return info;
}

export function createPrinterReviewHandler({ authorize, store, reportError = () => {} }) {
  return async (request,context) => {
    const {pathname,searchParams,origin} = new URL(request.url);
    const rest = pathname === base || pathname === base + '/' ? [] :
      pathname.startsWith(base + '/') ? pathname.slice(base.length + 1).replace(/\/$/,'').split('/') : null;
    if (!rest || ![0,1,3].includes(rest.length)) return missing();
    const id = rest[0]?.toLowerCase();
    if (rest.length && !uuid.test(id)) return missing();
    if (rest.length === 3 && (rest[1] !== 'photos' || !/^(?:[1-9]|10)$/.test(rest[2]))) return missing();
    const auth = capability => authorize(request,capability,context);
    try {
      if (request.method === 'GET' && rest.length === 3) {
        const principal = await auth('printers:read');
        if (!principal) return denied();
        const encoded = await store.photo({id,position:Number(rest[2])});
        return cleanUploadJpeg(encoded)
          ? new Response(Buffer.from(encoded,'base64'),{headers:{...privateHeaders,'content-type':'image/jpeg'}})
          : missing();
      }
      if (request.method === 'GET') {
        const privateRead = Boolean(await auth('printers:read'));
        if (!privateRead && !await auth('printers:public-preview')) return denied();
        if (rest.length === 0) {
          const status = searchParams.get('status') ?? (privateRead ? 'pending' : 'approved');
          const limitInput = searchParams.get('limit') ?? '25';
          const offsetInput = searchParams.get('offset') ?? '0';
          if (!statuses.has(status) || !/^[1-9][0-9]?$/.test(limitInput) || !/^\d{1,4}$/.test(offsetInput) ||
              Number(limitInput) > 50 || Number(offsetInput) > 5000) return fail(400,'Check the list filters.');
          if (!privateRead && status !== 'all' && !publicStatuses.has(status)) return denied();
          const limit = Number(limitInput), offset = Number(offsetInput);
          const results = await store.list({status,limit:limit+1,offset,privateRead});
          const scoped = privateRead ? results : results.filter(row=>publicStatuses.has(row.status));
          return reply({ok:true,applications:scoped.slice(0,limit).map(row=>summary(row,privateRead)),
            nextOffset:scoped.length > limit && offset + limit <= 5000 ? offset + limit : null});
        }
        const row = await store.get({id,privateRead});
        if (!row || (!privateRead && !publicStatuses.has(row.status))) return missing();
        const contact = privateRead && Boolean(await auth('printers:contact'));
        return reply({ok:true,application:detail(row,{privateRead,contact})});
      }
      if (request.method !== 'PATCH' || rest.length !== 1) return fail(405,'Method not available.',{allow:rest.length === 1 ? 'GET, PATCH' : 'GET'});
      if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site') {
        return denied();
      }
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return fail(415,'Use the Studio Desk review form.');
      }
      const body = await boundedJson(request);
      if (!isObject(body) || Object.keys(body).some(key=>!['action','version','publicProfile','photoPermissionConfirmed'].includes(key)) ||
          typeof body.action !== 'string' || !Object.hasOwn(actions,body.action) || !Number.isInteger(body.version) || body.version < 0 || body.version >= 2147483647) {
        return fail(400,'Check the review action and version.');
      }
      const action = body.action, transition = actions[action];
      const principal = await auth(transition.publisher ? 'printers:queue' : 'printers:approve');
      if (!principal || typeof principal.id !== 'string' || !str(principal.id,255)) return denied();
      const privateRead = !transition.publisher;
      const row = await store.get({id,privateRead});
      if (!row || (!privateRead && !publicStatuses.has(row.status))) return missing();
      if (Number(row.version) !== body.version || !transition.from.includes(row.status)) {
        return fail(409,'This application has changed or cannot use that action. Reload it to see the current status.');
      }
      const photoPermissionConfirmed = action === 'approve' && body.photoPermissionConfirmed === true;
      if ((action === 'approve' && !photoPermissionConfirmed) ||
          (action !== 'approve' && Object.hasOwn(body,'photoPermissionConfirmed'))) return invalidProfile();
      let publicProfile = null;
      if (transition.profile) {
        publicProfile = normalizeProfile(body.publicProfile,action === 'approve');
        if (!publicProfile || containsPrivateContacts(publicProfile,row) ||
            (publicProfile.publicWhatsapp && (!row.publishWhatsapp || publicProfile.publicWhatsapp !== row.whatsapp)) ||
            (publicProfile.photos ?? []).some(photo=>!row.photoPositions?.includes(photo.ordinal))) return invalidProfile();
      } else if (Object.hasOwn(body,'publicProfile')) return invalidProfile();
      if (action === 'queue' && (row.photoPermissionConfirmed !== true || !normalizeProfile(row.publicProfile,true))) return invalidProfile();
      const result = await store.update({id,action,version:body.version,principalId:principal.id,publicProfile,photoPermissionConfirmed});
      if (result?.outcome === 'missing') return missing();
      if (result?.outcome === 'invalid') return invalidProfile();
      if (result?.outcome === 'slug_conflict') return fail(409,'That slug is already approved or queued for another application.');
      if (result?.outcome === 'conflict') return fail(409,'This application changed. Reload it before trying again.');
      if (result?.outcome !== 'saved' || result.status !== transition.to || Number(result.version) !== body.version + 1) throw new Error('Unexpected update result');
      return reply({ok:true,id,status:result.status,version:Number(result.version),published:false});
    } catch {
      reportError('Studio Desk printer review request failed');
      return fail(503,'Printer review is temporarily unavailable. Please try again.');
    }
  };
}

async function execute() {
  const url = process.env.EYIYCE_STUDIO_DATABASE_URL;
  if (!url) throw new Error('Studio Desk storage unavailable');
  return (await import('@neondatabase/serverless')).neon(url);
}
const db = {
  async list({status,limit,offset,privateRead}) {
    const sql = await execute();
    const [row] = await sql`SELECT print_network.studio_list_printer_reviews(${status},${limit},${offset},${privateRead}) AS entries`;
    return row?.entries ?? [];
  },
  async get({id,privateRead}) {
    const sql = await execute();
    const [row] = await sql`SELECT print_network.studio_get_printer_review(${id}::uuid,${privateRead}) AS entry`;
    return row?.entry ?? null;
  },
  async photo({id,position}) {
    const sql = await execute();
    const [row] = await sql`SELECT print_network.studio_get_printer_review_photo(${id}::uuid,${position}::smallint) AS image`;
    return row?.image;
  },
  async update({id,action,version,principalId,publicProfile,photoPermissionConfirmed}) {
    const sql = await execute();
    const [row] = await sql`SELECT print_network.studio_update_printer_review(${id}::uuid,${action},${version},${principalId},${publicProfile ? JSON.stringify(publicProfile) : null}::jsonb,${photoPermissionConfirmed}) AS entry`;
    return row?.entry;
  },
};
const verifiedAuthorize = async (...args) => (await import('../shared/studio-auth.mjs')).authorizeStudio(...args);
export default createPrinterReviewHandler({authorize:verifiedAuthorize,store:db,reportError:message=>console.error(message)});
