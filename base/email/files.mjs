// Files that go with an email: PDF and PNG from the app's own folder, data/ beside the database. Their fingerprint is
// saved with the approval, so what a person approved is what leaves.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const TYPES = { '.pdf': ['application/pdf', '%PDF-'], '.png': ['image/png', '\x89PNG\r\n\x1a\n'] }, MAX = 10 * 1024 * 1024;
// The app's own folder for pictures, quotes and reports, beside the database
export const dataDir = (b) => b.outside?.data ?? path.join(path.dirname(b.db.location() || '.'), 'data');
const no = (message) => { throw new Error(message); };

// name: the file in the folder. as: what the customer sees. Throws in words a person can act on
export function readFiles(dir, files) {
  let total = 0;
  return files.map(({ name, as, sha }) => {
    const type = TYPES[path.extname(String(name)).toLowerCase()]; if (!type) no('Only PDF and PNG files can go with an email.');
    let real, root; try { root = fs.realpathSync(dir); real = fs.realpathSync(path.resolve(root, String(name))); } catch { no('A file that goes with this email is missing.'); }
    if (!real.startsWith(root + path.sep)) no("This file is not in the app's own folder.");
    if ((total += fs.statSync(real).size) > MAX) no('The files are larger than 10 MB together.');
    const content = fs.readFileSync(real), is = crypto.createHash('sha256').update(content).digest('hex');
    if (content.subarray(0, type[1].length).toString('latin1') !== type[1]) no('Only PDF and PNG files can go with an email.');
    if (sha && sha !== is) no('A file was changed after this email was approved.');
    return { name: String(name), as: String(as || path.basename(real)).replace(/[\\/\r\n"]/g, ' ').slice(0, 120), sha: is, type: type[0], content };
  });
}
// Deletes the PDFs in a tool's folder that nothing needs any more. kept: files_json-like texts of the tool's own rows. An email that went out keeps its file
export function tidyPdfs(b, tool, folder, kept) {
  const dir = path.join(dataDir(b), folder); if (!fs.existsSync(dir)) return;
  const sent = b.db.prepare(`SELECT f.value v FROM emails_out e, json_each(e.files_json) f WHERE e.tool=? AND e.state<>'back'`).all(tool).map(r => r.v), used = new Set([...kept, ...sent].map(f => path.basename(JSON.parse(f).name)));
  for (const f of fs.readdirSync(dir)) if (/^[0-9a-f-]{36}\.pdf$/.test(f) && !used.has(f)) fs.rmSync(path.join(dir, f), { force: true });
}
