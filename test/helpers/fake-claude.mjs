// A stand-in for Claude Code: fake-claude.mjs <scene>, with the arguments the real one gets. It starts the connector and speaks with it
// as the real one does, and prints the same kind of lines. --pids <file> after the scene also writes its two process ids there. Without a scene it ends at once, because node --test opens every file in test/.
import fs from 'node:fs';
import readline from 'node:readline';
import { spawn } from 'node:child_process';

const scene = process.argv[2], given = process.argv.slice(3), after = (name) => given[given.indexOf(name) + 1];
const SIGNED_OUT = 'Failed to authenticate: OAuth session expired and could not be refreshed', LIMIT = "You've hit your session limit · resets 3:30pm";
const LINES = { say_mr: 'नमस्कार, मी राजमुद्रा कडून बोलत आहे.\nतुम्ही वेबसाइटबद्दल विचारलं होतं, आत्ता बोलायला वेळ आहे का?', say_hi: 'नमस्ते, हम राजमुद्रा से बोल रहे हैं।\nआपने वेबसाइट के बारे में पूछा था, क्या अभी बात कर सकते हैं?', say_en: 'Hello, this is Rajmudra.\nYou asked about a website. Is this a good time to talk?',
  whatsapp: 'नमस्कार, आमच्याशी बोलल्याबद्दल धन्यवाद. वेबसाइटची माहिती इथे पाठवत आहोत.', language: 'mr', facts_used: [] };

const print = (o) => new Promise(r => process.stdout.write((typeof o === 'string' ? o : JSON.stringify(o)) + '\n', r));
const init = (d = {}) => print({ type: 'system', subtype: 'init', apiKeySource: 'none', model: 'claude-fake', tools: [], mcp_servers: [], ...d });
const result = (d) => print({ type: 'result', subtype: 'success', is_error: false, num_turns: 1, permission_denials: [], usage: { input_tokens: 1, cache_creation_input_tokens: 2, cache_read_input_tokens: 3, output_tokens: 4 }, ...d });
const words = (text, model = 'claude-fake') => print({ type: 'assistant', message: { model, role: 'assistant', content: [{ type: 'text', text }] } });
const failed = async (text) => { await words(text, '<synthetic>'); await result({ is_error: true, result: text }); process.exitCode = 1; };
// As the real one prints it while it can't reach Claude. status: null without an answer, else what Claude's side said
const retry = (attempt, status = null) => print({ type: 'system', subtype: 'api_retry', attempt, max_retries: 10, retry_delay_ms: 587 * attempt, error_status: status, error: status === 529 ? 'overloaded' : 'unknown' });
const forever = () => new Promise(() => { setInterval(() => {}, 1000); });

async function withConnector() {
  const { command, args, env } = JSON.parse(after('--mcp-config')).mcpServers.socket, c = spawn(command, args, { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  await print({ type: 'system', subtype: 'fake', pids: [process.pid, c.pid], cwd: process.cwd() }); // for the tests: what must be gone afterwards
  if (given.includes('--pids')) fs.appendFileSync(after('--pids'), `${process.pid} ${c.pid}\n`);
  const waiting = new Map(), gone = new Promise(r => c.once('exit', r)); let n = 0, turns = 1;
  readline.createInterface({ input: c.stdout }).on('line', (line) => { const m = JSON.parse(line); waiting.get(m.id)?.(m.result); });
  const ask = (method, params) => new Promise(r => { waiting.set(++n, r); c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); });
  const use = async (action, input) => {
    const id = `toolu_${++turns}`, name = `mcp__socket__${action}`; await print({ type: 'assistant', message: { model: 'claude-fake', role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
    const r = await ask('tools/call', { name: action, arguments: input }); await print({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: r.content, ...(r.isError && { is_error: true }) }] } });
    return JSON.parse(r.content[0].text);
  };
  await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'fake-claude', version: '1' } });
  const { tools } = await ask('tools/list'); await init({ tools: tools.map(t => `mcp__socket__${t.name}`), mcp_servers: [{ name: 'socket', status: 'connected' }] });
  if (scene === 'hangs') await forever();
  const { calls = [] } = await use('calls_to_prepare', { count: 5 }); let saved = 0;
  if (scene === 'foreign') await use('save_call_notes', { id: 999999, ...LINES });
  for (const { id } of calls) { if ((await use('save_call_notes', { id, ...LINES })).ok) saved++; if (scene === 'dies') process.exit(1); }
  c.stdin.end(); await gone;
  const said = `Saved ${saved} of ${calls.length}.`; await words(said); await result({ num_turns: turns, result: said });
}

const SCENES = {
  works: withConnector, foreign: withConnector, hangs: withConnector, dies: withConnector,
  'signed-out': async () => { await init(); await failed(SIGNED_OUT); },
  limit: async () => { await init(); await print({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour' } }); await failed(LIMIT); },
  key: async () => { await init({ apiKeySource: 'ANTHROPIC_API_KEY' }); await forever(); }, // it would go on, so it has to be stopped
  offline: async () => { await init(); for (let i = 1; i <= 8; i++) await retry(i); await forever(); }, // it goes on for minutes, so it has to be stopped
  overloaded: async () => { await init(); await retry(1, 529); await retry(2, 529); await failed('API Error: Repeated 529 Overloaded errors'); },
  garbage: () => print('Welcome!\n{"type": "res'),
  silent: () => init(),
  env: async () => { await init(); await result({ result: JSON.stringify({ env: Object.keys(process.env), args: given }) }); },
};
if (scene) {
  if (!SCENES[scene]) throw new Error(`no scene called ${scene}`);
  for await (const _ of process.stdin); // the real one reads its whole prompt first
  await SCENES[scene]();
}
