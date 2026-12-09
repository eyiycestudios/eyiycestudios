const printerForm = 'print-network-printer-submission';

function normalizeSubmission({ id, data }) {
  const read = (key) => typeof data?.[key] === 'string' ? data[key].trim() : '';
  const businessName = read('business_name');
  const town = read('town');
  const contactName = read('contact_name');
  const email = read('email');
  const phone = read('phone');
  const services = read('services');
  const website = read('website');

  if (typeof id !== 'string' || !id || id.length > 128 ||
      !businessName || businessName.length > 120 || !town || town.length > 100 ||
      !contactName || contactName.length > 120 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length > 32 ||
      !services || services.length > 1500 || website.length > 500 ||
      (website && !['http:', 'https:'].includes(URL.parse(website)?.protocol))) {
    return null;
  }

  return { id, businessName, town, contactName, email, phone: phone || null, services, website: website || null };
}

async function getSql() {
  const connectionString = process.env.PRINT_NETWORK_DATABASE_URL;
  if (!connectionString) throw new Error('Printer database connection is missing');

  const { neon } = await import('@neondatabase/serverless');
  return neon(connectionString);
}

export function createHandler(createSql) {
  return async (request) => {
    const body = await request.json().catch(() => null);
    const payload = body?.payload;
    if (!payload || typeof payload.form_name !== 'string') {
      return new Response('Invalid submission event', { status: 400 });
    }
    if (payload.form_name !== printerForm) return new Response(null, { status: 204 });

    const submission = normalizeSubmission(payload);
    if (!submission) {
      return new Response('Invalid printer submission', { status: 400 });
    }

    try {
      const sql = await createSql();
      await sql`
        INSERT INTO print_network.printer_submissions
          (netlify_submission_id, business_name, town, contact_name, email, phone, services, website)
        VALUES
          (${submission.id}, ${submission.businessName}, ${submission.town}, ${submission.contactName},
           ${submission.email}, ${submission.phone}, ${submission.services}, ${submission.website})
        ON CONFLICT (netlify_submission_id) DO NOTHING
      `;
    } catch {
      console.error('Print Network database write failed');
      return new Response('Unable to save the printer submission', { status: 503 });
    }

    return new Response(null, { status: 204 });
  };
}

// Netlify invokes this reserved-name function after verifying a form submission.
export default createHandler(getSql);
