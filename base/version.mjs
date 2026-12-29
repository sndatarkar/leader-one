// Which version of the code is running. The app and Claude's connection each load the files when they start, so after an
// update one of them can still be the old one. The version is a fingerprint of the files: nobody has to raise a number.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME } from './name.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), FOLDERS = ['base', 'gmaps', 'outreach', 'poster', 'prospects', 'tools']; // what the connection can load. Not base/ui: only a browser does

export function codeVersion(root = ROOT) {
  const files = FOLDERS.flatMap(f => fs.existsSync(path.join(root, f)) ? fs.readdirSync(path.join(root, f), { recursive: true }).map(x => path.join(f, x)) : []);
  const hash = crypto.createHash('sha256');
  for (const f of ['claude-connector.mjs', ...files.filter(x => x.endsWith('.mjs') && !x.startsWith(path.join('base', 'ui') + path.sep)).sort()]) hash.update(f + '\0').update(fs.readFileSync(path.join(root, f))).update('\0');
  return hash.digest('hex').slice(0, 16);
}

// mine: what this connection loaded. Null when it and the app are the same. Otherwise the files show which of the two is old
export function whatToRestart(O, mine, onDisk = codeVersion) {
  const app = O.getSetting('appVersion', null); if (app === mine) return null;
  const now = onDisk(), start = "close the app's window and start it again", claude = 'quit the Claude app fully and open it again';
  const todo = [app !== now && start, mine !== now && claude].filter(Boolean).join(', then ');
  return `${NAME} was updated, and one part still runs the old version. Nothing was read or saved. Ask the person to do this: ${todo}.`;
}
