// Always-on sync: a small Google Apps Script that the workbook's owner deploys from their own account.
// It reads and writes the one workbook for whoever has its key, so the app needs no Google sign-in.
// The key and workbook ID are filled in on the device. They are never in this repository.
export const newKey = () => [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join('');

// "https://script.google.com/macros/s/…/exec#key", or the address alone together with a key made here
export function parseLink(s, key = '') {
  const m = String(s).trim().match(/(https:\/\/script\.google\.com\/(?:a\/[\w.-]+\/)?macros\/s\/[\w-]+\/exec)(?:#([0-9a-f]{64}))?(?=\s|$)/), k = m && (m[2] || key);
  return k ? { url: m[1], key: k } : null;
}
export const linkText = l => l.url + '#' + l.key;

export const script = (book, key) => `// Ducao Holdings sync. Anyone with KEY can read and change this workbook, so don't share this script.
const KEY = '${key}';
const BOOK = '${book}';
const CAN_WRITE = /^('?)(Ledger|Scheduled|Budget Log|Policies|Credit Log)\\1!/;
const NEVER_READ = /Login|SignIn|Prefs|Audit|Report Log/i;

function doPost(e) {
  let out;
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.key !== KEY) throw new Error('wrong key');
    const values = Sheets.Spreadsheets.Values;
    const opt = { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' };
    if (q.write) {
      if (!q.write.every(d => CAN_WRITE.test(d.range))) throw new Error('not allowed');
      values.batchUpdate({ valueInputOption: 'RAW', data: q.write }, BOOK);
      out = { ok: true };
    } else {
      if (q.read.some(r => NEVER_READ.test(r))) throw new Error('not allowed');
      out = { ok: true, read: values.batchGet(BOOK, { ranges: q.read, ...opt }).valueRanges.map(v => v.values || []) };
    }
  } catch (err) {
    out = { error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
`;
