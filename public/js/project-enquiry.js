(() => {
  const form = document.getElementById('project-enquiry-form');
  if (!form) return;
  const errorBox = document.getElementById('enquiry-error');
  const status = document.getElementById('enquiry-status');
  const receipt = document.getElementById('enquiry-receipt');
  const reference = document.getElementById('enquiry-reference');
  const submit = form.querySelector('button[type=submit]');
  const fieldsets = Array.from(form.querySelectorAll('fieldset'));
  const fields = ['contact_name','contact_email','contact_whatsapp','business_name','project_type',
    'budget_range','timeline','project_brief','bot_field'];
  const referenceFormat = /^EY-[A-F0-9]{16}$/;
  let pending = false;
  let requestId;

  function showError(message) {
    errorBox.hidden = !message;
    errorBox.textContent = message;
    if (message) errorBox.focus();
  }

  function setBusy(value) {
    pending = value;
    submit.disabled = value;
    for (const fieldset of fieldsets) fieldset.disabled = value;
    status.textContent = value ? 'Sending your enquiry. Keep this page open.' : '';
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    showError('');
    try {
      requestId ??= globalThis.crypto.randomUUID();
    } catch {
      showError('Use a recent browser on the secure site, or use WhatsApp or the existing contact form.');
      return;
    }
    const input = new FormData(form);
    const payload = {
      request_id: requestId,
      contact_consent: input.has('contact_consent'),
      ...Object.fromEntries(fields.map(name => [name, String(input.get(name) ?? '').trim()])),
    };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    setBusy(true);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok === true && typeof result.reference === 'string' && referenceFormat.test(result.reference)) {
        form.reset();
        form.hidden = true;
        reference.textContent = result.reference;
        receipt.hidden = false;
        receipt.focus();
        return;
      }
      const message = typeof result?.error === 'string' ? result.error.slice(0,320) : '';
      showError(message || 'We could not confirm that your enquiry was saved. Your details are still here; try again.');
    } catch {
      showError('We could not confirm that your enquiry was saved. Check your connection and try again. Your details are still here.');
    } finally {
      clearTimeout(timeout);
      setBusy(false);
    }
  });

  document.getElementById('enquiry-fallback').hidden = true;
  form.hidden = false;
})();
