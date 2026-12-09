import { mkdtemp, mkdir, readFile, rename, rm, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanUploadJpeg } from '../netlify/functions/printer-application.mjs';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = path.join(root, 'content', 'approved-printers.json');
const approvedPhotos = path.join(root, 'content', 'approved-printer-photos');
const fields = ['slug','name','town','region','summary','services','website','publishWhatsapp','photoPermissionConfirmed','photos'];
const exists = async file => stat(file).then(() => true).catch(err => { if (err.code === 'ENOENT') return false; throw err; });
function checked(value, name, max) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error('Invalid ' + name);
  }
  return value;
}
export function packApproval(input, application, availablePhotos) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !fields.includes(k)) ||
      input.photoPermissionConfirmed !== true || application.photo_consent !== true || typeof input.publishWhatsapp !== 'boolean') {
    throw new Error('Provide only public listing fields and confirm photo permission first.');
  }
  const slug = checked(input.slug, 'slug', 64);
  if (!slugPattern.test(slug) || ['join','received','index','assets','images'].includes(slug)) throw new Error('Use a unique directory slug.');
  if (!Array.isArray(input.services) || input.services.length < 1 || input.services.length > 12 ||
      !Array.isArray(input.photos) || input.photos.length < 6 || input.photos.length > 10) {
    throw new Error('Provide 1–12 services and choose 6–10 photos with descriptions.');
  }
  if (input.publishWhatsapp && (!application.publish_whatsapp || !/^\+[1-9]\d{7,14}$/.test(application.whatsapp))) {
    throw new Error('The applicant did not opt in to a public WhatsApp number.');
  }
  const publicEntry = {
    slug, name: checked(input.name, 'public name', 120), town: checked(input.town,'town',100),
    region: checked(input.region, 'region', 100), summary: checked(input.summary,'public summary',650),
    services: input.services.map(s => checked(s,'public service',90)),
  };
  if (input.website !== undefined) {
    const url = URL.parse(checked(input.website, 'public website', 500));
    if (!url || url.protocol !== 'https:' || url.username || url.password) throw new Error('Use a public HTTPS website without credentials.');
    publicEntry.website = url.href;
  }
  if (input.publishWhatsapp) publicEntry.publicWhatsapp = application.whatsapp;
  const used = new Set();
  const images = input.photos.map((item,i) => {
    if (!item || Object.keys(item).some(k => !['position','alt'].includes(k)) ||
        !Number.isInteger(item.position) || item.position < 1 || item.position > 10 || used.has(item.position)) {
      throw new Error('Choose each photo once by its review position.');
    }
    used.add(item.position);
    const encoded = availablePhotos.get(item.position);
    if (!cleanUploadJpeg(encoded)) throw new Error('An approved photo is missing or invalid.');
    return {
      file: String(i + 1).padStart(2,'0') + '.jpg',
      alt: checked(item.alt,'photo description',160),
      bytes: Buffer.from(encoded,'base64'),
    };
  });
  publicEntry.photos = images.map(({file,alt}) => ({file,alt}));
  return { publicEntry, images };
}

async function readPrivate(sql, id) {
  const [application] = await sql`
    SELECT request_id, business_name, town, contact_name, contact_email, phone, whatsapp,
           website, services, photo_consent, publish_whatsapp, received_at
    FROM print_network.printer_applications WHERE request_id = ${id}::uuid
  `;
  if (!application) throw new Error('Application not found.');
  const images = await sql`
    SELECT position, replace(encode(jpeg, 'base64'), E'\\n', '') AS data
    FROM print_network.printer_application_photos WHERE request_id = ${id}::uuid ORDER BY position
  `;
  return { application, photos: new Map(images.map(({position,data}) => [Number(position), data])) };
}

async function main() {
  const [command,id,options] = process.argv.slice(2);
  if (!['list','review','approve'].includes(command) || (command !== 'list' && !uuid.test(id || '')) ||
      (command === 'approve' && !options)) {
    throw new Error('Usage: review-printer-application.mjs list | review <uuid> | approve <uuid> <reviewed-public-json>');
  }
  if (!process.env.PRINT_NETWORK_REVIEW_DATABASE_URL) {
    throw new Error('Set PRINT_NETWORK_REVIEW_DATABASE_URL privately for this local session.');
  }
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(process.env.PRINT_NETWORK_REVIEW_DATABASE_URL);
  if (command === 'list') {
    const rows = await sql`
      SELECT request_id, business_name, town, received_at
      FROM print_network.printer_applications ORDER BY received_at DESC LIMIT 50
    `;
    console.log(JSON.stringify(rows,null,2));
    return;
  }

  const { application, photos } = await readPrivate(sql,id);
  if (command === 'review') {
    const tmp = await mkdtemp(path.join((await import('node:os')).tmpdir(), 'eyiyce-private-printer-'));
    await writeFile(path.join(tmp,'private-details.json'), JSON.stringify(application,null,2), {mode:0o600});
    for (const [position,data] of photos) {
      if (!cleanUploadJpeg(data)) continue;
      await writeFile(path.join(tmp,String(position).padStart(2,'0') + '.jpg'), Buffer.from(data,'base64'), {mode:0o600});
    }
    console.log('Private review folder (do not share or commit): ' + tmp);
    return;
  }

  const input = JSON.parse(await readFile(path.resolve(options),'utf8'));
  const {publicEntry,images} = packApproval(input,application,photos);
  const listings = JSON.parse(await readFile(manifest,'utf8'));
  const destination = path.join(approvedPhotos,publicEntry.slug);
  const reserved = path.join(root,'public','print-network',publicEntry.slug);
  if (!Array.isArray(listings) || listings.some(item => item.slug === publicEntry.slug) ||
      await exists(destination) || await exists(reserved)) throw new Error('That public directory slug or photo folder already exists.');
  await mkdir(approvedPhotos,{recursive:true});
  await mkdir(destination);
  const nextManifest = manifest + '.pending';
  let ownsPending = false;
  try {
    for (const {file,bytes} of images) await writeFile(path.join(destination,file),bytes,{flag:'wx'});
    const pending = await import('node:fs/promises').then(fs => fs.open(nextManifest,'wx'));
    ownsPending = true;
    try { await pending.writeFile(JSON.stringify([...listings, publicEntry],null,2) + '\n'); }
    finally { await pending.close(); }
    if (await readFile(manifest,'utf8').then(JSON.parse).then(v => JSON.stringify(v)) !== JSON.stringify(listings)) {
      throw new Error('The listing file changed during approval. Retry after the other update finishes.');
    }
    await rename(nextManifest,manifest);
    ownsPending = false;
  } catch (err) {
    if (ownsPending) await rm(nextManifest,{force:true});
    for (const {file} of images) await rm(path.join(destination,file),{force:true});
    await import('node:fs/promises').then(fs => fs.rmdir(destination)).catch(() => {});
    throw err;
  }
  console.log('Prepared approved listing ' + publicEntry.slug + '. Review the diff and run the build before publishing.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Do not expose remote database response details or connection information.
    const databaseError = error?.name === 'NeonDbError' || error instanceof TypeError;
    console.error(databaseError ? 'The review database request failed. Check the connection and its review permissions.' : error.message);
    process.exitCode = 1;
  });
}
