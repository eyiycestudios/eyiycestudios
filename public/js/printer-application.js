export const MAX_JPEG_BYTES = 230 * 1024;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_PHOTOS = 10;
const MIN_PHOTOS = 6;
const MAX_EDGE = 1400;
const JPEG_PREFIX = 'data:image/jpeg;base64,';
const PROTECTED_FIELDS = ['business_name', 'town', 'contact_name', 'contact_email', 'phone', 'whatsapp', 'website', 'services', 'bot_field'];

export function imageDimensions(width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 1 || height < 1 || width > 10000 || height > 10000 || width * height > 50_000_000) {
    throw new Error('Photo dimensions are too large or unreadable. Try a smaller copy.');
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function base64Size(base64) {
  return (base64.length / 4) * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
}

export function applicationPayload(formData, photos, requestId) {
  if (!formData.has('photo_consent')) throw new Error('Please give permission for private photo review.');
  if (photos.length < MIN_PHOTOS || photos.length > MAX_PHOTOS) {
    throw new Error('Please add between 6 and 10 photos.');
  }
  const encoded = photos.map(({ base64 }) => {
    if (typeof base64 !== 'string' || !base64.startsWith('/9j/') || base64.length % 4 !== 0) {
      throw new Error('A photo is unreadable. Remove it and choose another one.');
    }
    if (base64Size(base64) > MAX_JPEG_BYTES) {
      throw new Error('A photo is too large. Remove it and choose a smaller copy.');
    }
    return base64;
  });
  return {
    request_id: requestId,
    ...Object.fromEntries(PROTECTED_FIELDS.map(key => [key, String(formData.get(key) ?? '').trim()])),
    photo_consent: true,
    publish_whatsapp: formData.has('publish_whatsapp'),
    photos: encoded,
  };
}

// Canvas encoders can add ICC, JFIF or other application metadata.
// Keep only the JPEG's image data and structural markers, never that metadata.
export function stripJpegMetadata(encoded) {
  const binary = atob(encoded);
  const fail = () => { throw new Error('The JPEG encoder returned an unreadable photo. Try a different image.'); };
  if (!binary.startsWith('\xff\xd8')) fail();
  const parts = [];
  let cursor = 2;
  let start = 0;
  let scan = false;
  let entropy = false;
  while (cursor < binary.length) {
    const at = entropy ? binary.indexOf('\xff', cursor) : cursor;
    if (at < 0 || binary.charCodeAt(at) !== 0xff) fail();
    cursor = at + 1;
    while (binary.charCodeAt(cursor) === 0xff) cursor++;
    const marker = binary.charCodeAt(cursor++);
    if (entropy && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    entropy = false;
    if (marker === 0xd9) {
      if (!scan || cursor !== binary.length) fail();
      parts.push(binary.slice(start));
      return btoa(parts.join(''));
    }
    if (cursor + 2 > binary.length) fail();
    const length = binary.charCodeAt(cursor) * 256 + binary.charCodeAt(cursor + 1);
    if (length < 2 || cursor + length > binary.length) fail();
    const next = cursor + length;
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      parts.push(binary.slice(start, at));
      start = next;
    }
    if (marker === 0xda) {
      scan = true;
      entropy = true;
    }
    cursor = next;
  }
  return fail();
}

async function supportedImageType(file) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const hasBytes = (signature, offset = 0) => signature.every((byte, i) => header[i + offset] === byte);
  if (hasBytes([255, 216, 255])) return 'image/jpeg';
  if (hasBytes([137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png';
  if (hasBytes([82, 73, 70, 70]) && hasBytes([87, 69, 66, 80], 8)) return 'image/webp';
  throw new Error('Use a JPG, PNG or WebP photo. Convert HEIC or other formats first.');
}

async function preparePhoto(file) {
  if (!file.size || file.size > MAX_SOURCE_BYTES) {
    throw new Error('Use a nonempty photo no larger than 20 MB.');
  }
  const type = await supportedImageType(file);
  const url = URL.createObjectURL(file.slice(0, file.size, type));
  const img = new Image();
  try {
    img.src = url;
    try { await img.decode(); } catch {
      throw new Error('This image could not be opened. Save it again or choose another photo.');
    }
    const [width, height] = imageDimensions(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser cannot resize photos. Try a recent browser.');
    for (const scale of [1, 0.79, 0.62, 0.49]) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.73, 0.59]) {
        const data = canvas.toDataURL('image/jpeg', quality);
        if (!data.startsWith(JPEG_PREFIX)) break;
        const base64 = stripJpegMetadata(data.slice(JPEG_PREFIX.length));
        if (base64Size(base64) <= MAX_JPEG_BYTES) return base64;
      }
    }
    throw new Error('This photo could not be made small enough. Choose a smaller copy.');
  } finally {
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

function start() {
  const form = document.getElementById('printer-application-form');
  if (!form) return;
  const photos = [];
  const picker = document.getElementById('application-photos');
  const photoList = document.getElementById('application-photo-list');
  const photoStatus = document.getElementById('application-photo-status');
  const photoError = document.getElementById('application-photo-error');
  const submitError = document.getElementById('application-error');
  const submitStatus = document.getElementById('application-submit-status');
  const submitButton = form.querySelector('[type=submit]');
  const details = Array.from(form.querySelectorAll('fieldset'));
  let preparing = false;
  let sending = false;
  let ordinal = 0;
  let requestId;

  function showError(view, message, focus = false) {
    view.textContent = message;
    view.hidden = !message;
    if (message && focus) view.focus();
  }

  function focusPhoto(photo, action) {
    const buttons = Array.from(photoList.querySelectorAll('button:not(:disabled)'));
    const matching = buttons.find(button => button.dataset.photoId === String(photo?.id) && button.dataset.action === action);
    const fallback = buttons.find(button => button.dataset.photoId === String(photo?.id));
    (matching || fallback || picker).focus();
  }

  function renderPhotos() {
    photoStatus.textContent = preparing ? 'Preparing your photos…' :
      photos.length + ' of 10 photos added.' + (photos.length < MIN_PHOTOS ? ' At least 6 required.' : '');
    const entries = photos.map((photo, index) => {
      const item = document.createElement('li');
      const image = document.createElement('img');
      image.alt = '';
      image.src = JPEG_PREFIX + photo.base64;
      image.loading = 'lazy';
      const caption = document.createElement('span');
      caption.className = 'application-photo-name';
      caption.textContent = (index + 1) + '. ' + photo.name;
      const actions = document.createElement('div');
      actions.className = 'application-photo-actions';
      function button(label, action, title, unavailable = false) {
        const element = document.createElement('button');
        element.type = 'button';
        element.disabled = unavailable || preparing || sending;
        element.dataset.photoId = String(photo.id);
        element.dataset.action = action;
        element.textContent = label;
        element.setAttribute('aria-label', title + ' photo ' + (index + 1));
        element.addEventListener('click', () => {
          if (preparing || sending) return;
          if (action === 'remove') {
            photos.splice(index, 1);
            renderPhotos();
            focusPhoto(photos[Math.min(index, photos.length - 1)], 'remove');
          } else {
            const offset = action === 'earlier' ? -1 : 1;
            [photos[index], photos[index + offset]] = [photos[index + offset], photos[index]];
            renderPhotos();
            focusPhoto(photo, action);
          }
        });
        return element;
      }
      actions.append(
        button('↑', 'earlier', 'Move earlier', index === 0),
        button('↓', 'later', 'Move later', index === photos.length - 1),
        button('Remove', 'remove', 'Remove'),
      );
      item.append(image, caption, actions);
      return item;
    });
    photoList.replaceChildren(...entries);
  }

  function busy() {
    picker.disabled = preparing || sending;
    submitButton.disabled = preparing || sending;
    for (const entry of details) entry.disabled = sending;
    form.setAttribute('aria-busy', String(sending));
  }

  picker.addEventListener('change', async () => {
    if (preparing || sending) return;
    const files = Array.from(picker.files ?? []);
    if (!files.length) return;
    picker.value = '';
    preparing = true;
    busy();
    showError(photoError, '');
    showError(submitError, '');
    renderPhotos();
    const errors = [];
    let excess = 0;
    try {
      for (const file of files) {
        const name = file.name.slice(0, 160);
        const key = JSON.stringify([file.name, file.size, file.lastModified]);
        if (photos.some(photo => photo.key === key)) {
          errors.push(name + ' is already added.');
          continue;
        }
        if (photos.length === MAX_PHOTOS) {
          excess++;
          continue;
        }
        try {
          const base64 = await preparePhoto(file);
          photos.push({ id: ++ordinal, name, key, base64 });
        } catch (error) {
          errors.push(name + ': ' + (error?.message || 'Try a different photo.'));
        }
      }
    } finally {
      preparing = false;
      busy();
      renderPhotos();
      if (excess) errors.push('Only 10 photos can be added. Remove one before adding another.');
      const more = errors.length > 3 ? ' ' + (errors.length - 3) + ' more files were skipped.' : '';
      showError(photoError, errors.slice(0, 3).join(' ') + more);
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (preparing || sending || !form.reportValidity()) return;
    showError(submitError, '');
    if (photos.length < MIN_PHOTOS) {
      showError(photoError, 'Add at least 6 photos before submitting.');
      picker.focus();
      return;
    }
    let body;
    try {
      requestId ??= globalThis.crypto.randomUUID();
      body = applicationPayload(new FormData(form), photos, requestId);
    } catch (error) {
      showError(submitError, error.message, true);
      return;
    }
    sending = true;
    busy();
    renderPhotos();
    submitStatus.textContent = 'Sending your application. Please keep this page open.';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35_000);
    let accepted = false;
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok === true) {
        window.location.assign('/print-network/join/received/');
        accepted = true;
        return;
      }
      const error = typeof result?.error === 'string' ? result.error.slice(0, 300) : '';
      showError(submitError, error || 'We couldn’t confirm your application. Your details are still here. Please try again.', true);
    } catch {
      showError(submitError, 'We couldn’t confirm your application. Check your connection and try again. Your details are still here.', true);
    } finally {
      clearTimeout(timer);
      if (!accepted) {
        sending = false;
        busy();
        renderPhotos();
        submitStatus.textContent = '';
      }
    }
  });

  document.getElementById('application-loading').hidden = true;
  form.hidden = false;
}

if (typeof document !== 'undefined') start();
