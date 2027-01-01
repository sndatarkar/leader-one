// Finds Claude Code, starts it locked down, and understands how it ended. It knows nothing of the database:
// Claude reaches the app only through the connector it is given.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { hidePeople } from '../text.mjs';

// The only names it gets from our environment. No key, and nothing of a Claude session the app may run in
const ENV = ['PATH', 'SystemRoot', 'SystemDrive', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramFiles', 'ProgramData'];
const WEB = ['WebSearch', 'WebFetch']; // the only tools of Claude Code itself that a run can ever get, and only with web: true
export const PREFIX = 'mcp__socket__'; // how Claude names the actions of the one server it gets
const LINE = 1_000_000, TRIES = 5, ERROR = 300, SAID = 2000, GRACE = 1000; // letters, tries without an answer (about 20 seconds) before it is ended, and the milliseconds its output may stay open after its end

// No test may start the real Claude, also not one that forgets its stand-in. This is the one place that sees to it: for a test, and with AGENTS_OFF=1, there is none.
// node --test sets NODE_TEST_CONTEXT, and what a test starts gets it too. startApp() in the tests sets it when it is missing, for a test started with node alone
const forbidden = (env) => env.AGENTS_OFF === '1' || !!env.NODE_TEST_CONTEXT || (env === process.env && /\.test\.mjs$/.test(process.argv[1] ?? ''));

// Never a .cmd: that would need a shell
export function findProgram(env = process.env, exists = fs.existsSync) {
  if (forbidden(env)) return null;
  const under = (dir, ...more) => (dir ? [path.join(dir, ...more)] : []);
  const folders = [...(env.PATH ?? '').split(path.delimiter), ...under(env.USERPROFILE, '.local', 'bin'), ...under(env.APPDATA, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin')];
  return folders.filter(d => path.isAbsolute(d)).map(d => path.join(d, 'claude.exe')).find(f => exists(f)) ?? null;
}

// Hidden first and cut afterwards, at a space, so half a number or address never stays
export function short(text, most = ERROR) { const s = hidePeople(text.slice(0, 10 * most)), at = s.length > most ? s.slice(0, most + 1).search(/\s\S*$/) : -1; return s.length <= most ? s : s.slice(0, at > 0 ? at : most); }
const isText = (s) => typeof s === 'string' && s.trim() !== '', number = (n) => (Number.isFinite(n) ? n : 0);
const errorOf = (end) => [end?.result, ...(Array.isArray(end?.errors) ? end.errors : [])].filter(isText).join('\n');
// For a run that failed. end: its result line, or null. text: what it printed as errors, which counts only when there is no result line.
// What isn't known is 'broken', with its own words. "Heap limit" is the PC's memory, not the plan
export function whyFailed({ end, text }) {
  const own = end ? errorOf(end) : text ?? '';
  return /failed to authenticate|not logged in|run \/login|oauth (session|token) (has )?expired/i.test(own) ? 'signed-out' : /(?<!heap )limit/i.test(own) ? 'limit' : 'broken';
}

// Calls each(line). Holds one line at most, and passes over a line that is too long to be one of Claude's
function readLines(stream, each) {
  let line = '', tooLong = false; const done = () => { if (line.trim()) each(line.replace(/\r$/, '')); line = ''; tooLong = false; };
  stream.setEncoding('utf8').on('data', (d) => {
    d.split('\n').forEach((part, i) => { if (i) done(); if (!tooLong) line += part; if (line.length > LINE) { line = ''; tooLong = true; } });
  }).on('end', done);
}

// program: [file, ...first arguments]. connector: { command, args, env }. actions: names without prefix. onLine(line, message or null): sees all it prints, for trying by hand. web: it may search the web and open pages.
// Returns { done, stop() }. done never rejects, and comes after the program is gone:
// { ok, state: 'done' | 'failed' | 'stopped', why: null | 'signed-out' | 'limit' | 'offline' | 'key' | 'missing' | 'time' | 'broken', error, said, turns, tokens }
export function start({ program, model, actions, system, prompt, connector, web = false, minutes = 15, onLine }) {
  let child, over = false, halted = null, fault = null, checked = false, rejected = false, tries = 0, end = null, words = null, stderr = '';
  // Its connector ends by itself when its input closes, which a test proves with the real one
  const kill = () => { if (!over) child?.kill('SIGKILL'); };
  const stop = (why) => { if (over) return; halted ??= { state: 'stopped', why }; kill(); }; // too late once it has ended

  function read(line) {
    let m = null; try { m = JSON.parse(line); } catch { /* not a message */ } if (typeof m !== 'object') m = null;
    onLine?.(line, m); if (!m) return;
    if (m.type === 'system' && m.subtype === 'init') {
      if (m.apiKeySource === 'none') checked = true; else { halted = { state: 'failed', why: 'key', error: `It would not use the plan's sign-in (apiKeySource: ${m.apiKeySource})`.slice(0, ERROR) }; kill(); } // whenever it is read: the last lines can come after its end
    }
    // It tries again by itself, for minutes. Without an answer, or with a fault on their side, Claude can't be reached. What it prints at the end is not known, so only these lines count
    if (m.type === 'system' && m.subtype === 'api_retry') {
      const status = m.error_status; tries = status === null || status >= 500 ? tries + 1 : 0; if (status === 429) rejected = true;
      if (tries >= TRIES && !halted) { halted = { state: 'failed', why: 'offline', error: "Claude couldn't be reached" }; kill(); }
    }
    if (m.type === 'rate_limit_event' && m.rate_limit_info?.status === 'rejected') rejected = true;
    if (m.type === 'result') end = m;
    if (m.type === 'assistant' && m.message?.model !== '<synthetic>' && Array.isArray(m.message?.content)) { // synthetic: an error that Claude Code writes as if Claude said it
      tries = 0;
      const said = m.message.content.filter(c => c?.type === 'text' && isText(c.text)).map(c => c.text).join('\n'); if (said) words = said;
    }
  }

  function result(code) {
    const good = end?.is_error === false, own = good && isText(end.result) ? end.result : words, said = own === null ? null : short(own, SAID), u = end?.usage;
    const told = { said, turns: Number.isFinite(end?.num_turns) ? end.num_turns : null, tokens: u ? number(u.input_tokens) + number(u.cache_creation_input_tokens) + number(u.cache_read_input_tokens) + number(u.output_tokens) : null };
    const failed = (why, error) => ({ ok: false, state: 'failed', why, error: short(error), ...told });
    if (halted) return { ok: false, error: null, ...halted, ...told };
    if (fault) return failed(fault.code === 'ENOENT' && fault.syscall?.startsWith('spawn') ? 'missing' : 'broken', String(fault.message ?? fault));
    if (good) return !checked ? failed('broken', 'It never said which sign-in it uses') : code !== 0 ? failed('broken', stderr.trim() || `It ended with exit code ${code}`) : { ok: true, state: 'done', why: null, error: null, ...told };
    // Claude's last words can be the result of a run that failed. They may be about a customer, so they say nothing about why,
    // except the one text that a real failed sign-in was seen to begin with
    const fail = end && end.result === words && !words?.startsWith('Failed to authenticate') ? { ...end, result: null } : end, why = whyFailed({ end: fail, text: stderr });
    return failed(end && tries ? 'offline' : why === 'broken' && rejected ? 'limit' : why, errorOf(fail) || stderr.trim() || (end ? `It failed without saying why${end.subtype && end.subtype !== 'success' ? ` (${end.subtype})` : ''}` : `It ended without a result (exit code ${code})`));
  }

  async function run() {
    let cwd, timer, gone, code = null;
    try {
      cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'socket-agent-'));
      const server = { command: connector.command, args: connector.args, env: connector.env };
      child = spawn(program[0], [...program.slice(1), '-p', '--restricted', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { socket: server } }), '--tools', web === true ? WEB.join() : '', '--allowedTools', [...actions.map(a => PREFIX + a), ...(web === true ? WEB : [])].join(),
        '--permission-mode', 'dontAsk', '--disable-slash-commands', '--no-session-persistence', '--model', model, '--system-prompt', system, '--output-format', 'stream-json', '--verbose'],
      { cwd, windowsHide: true, env: Object.fromEntries(ENV.filter(n => process.env[n] !== undefined).map(n => [n, process.env[n]])) });
      gone = new Promise((yes) => {
        child.on('error', (e) => { if (child.pid === undefined) { fault = e; over = true; yes(null); } });
        child.once('exit', (c) => { over = true; clearTimeout(timer); const late = setTimeout(yes, GRACE, c); child.once('close', () => { clearTimeout(late); yes(c); }); }); // something it started may hold its output open
      });
      timer = setTimeout(() => stop('time'), minutes * 60_000);
      child.stderr.setEncoding('utf8').on('data', (d) => { if (stderr.length < 10 * ERROR) stderr = (stderr + d).trimStart(); });
      readLines(child.stdout, read);
      child.stdin.on('error', () => {}); child.stdin.end(prompt); // it may be gone already
      code = await gone;
    } catch (e) { fault = e; if (gone) { kill(); await gone; } } finally {
      over = true; clearTimeout(timer); child?.stdout?.destroy(); child?.stderr?.destroy();
      if (cwd) await fs.promises.rm(cwd, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 }).catch(() => {}); // its connector may need a moment to leave it. An empty folder left behind harms nobody
    }
    return result(code);
  }

  if (!program?.[0]) return { done: Promise.resolve({ ok: false, state: 'failed', why: 'missing', error: "Can't find Claude Code on this PC", said: null, turns: null, tokens: null }), stop() {} };
  return { done: run(), stop: () => stop(null) };
}
