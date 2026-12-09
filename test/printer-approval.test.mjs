import test from 'node:test';
import assert from 'node:assert/strict';
import { packApproval } from '../scripts/review-printer-application.mjs';

const jpeg = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAMAAwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8rZpmncMwUEKq/IgUYAAHAHXjk9Sck5JplFFG2iG25Ntu7Z//2Q==';
const run = ({ consent = true, updates = {} } = {}) => packApproval({
  slug: 'sample-press', name: 'Sample Press', town: 'Douala', region: 'Littoral',
  summary: 'A business printing studio in Douala.', services: ['Flyers'],
  photoPermissionConfirmed: true, publishWhatsapp: false,
  photos: [6, 1, 2, 3, 4, 5].map(position => ({position,alt:'Print sample ' + position})),
  ...updates,
}, {
  photo_consent: true, publish_whatsapp: consent, whatsapp: '+237677000001',
  contact_email: 'private@example.net', phone: '+237677000002',
}, new Map(Array.from({length:6}, (_,i) => [i + 1, jpeg])));

test('approval emits only allowlisted public fields and ordered JPEG filenames', () => {
  const { publicEntry, images } = run();
  assert.equal(images.length, 6);
  assert.deepEqual(publicEntry.photos[0], { file:'01.jpg', alt:'Print sample 6' });
  assert.doesNotMatch(JSON.stringify(publicEntry), /private@example|67700000|contact_email|photoPermissionConfirmed/);
});

test('requires separate photo permission and WhatsApp opt-in', () => {
  assert.throws(() => run({updates:{photoPermissionConfirmed:false}}), /photo permission/);
  assert.throws(() => run({consent:false,updates:{publishWhatsapp:true}}), /did not opt in/);
  assert.equal(run({updates:{publishWhatsapp:true}}).publicEntry.publicWhatsapp,'+237677000001');
});

test('approval rejects unsafe slug, nonpublic fields, repeated images and bad web links', () => {
  assert.throws(() => run({updates:{slug:'../elsewhere'}}), /unique/);
  assert.throws(() => run({updates:{contactEmail:'private@example.net'}}), /only public/);
  assert.throws(() => run({updates:{photos:Array(6).fill({position:1,alt:'duplicate'})}}), /once/);
  assert.throws(() => run({updates:{website:'javascript:alert(1)'}}), /HTTPS/);
});
