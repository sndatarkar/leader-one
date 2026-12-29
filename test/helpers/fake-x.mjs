// A stand-in for X's API that behaves as its documentation says. No test ever talks to the real one.
import http from 'node:http';

export function fakeX() {
  const x = { posts: [], calls: [], who: 'sndatarkar', next: null, down: false, tokens: new Map(), codes: new Map(), n: 0 };
  const IDS = { sndatarkar: '11', meeticulous: '22' };
  const reply = (status, body, headers = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
  const issue = (who) => { const access = `access-${++x.n}`, refresh = `refresh-${x.n}`; x.tokens.set(access, who); x.codes.set(refresh, who); return { token_type: 'bearer', expires_in: 7200, access_token: access, refresh_token: refresh, scope: 'tweet.write users.read tweet.read offline.access' }; };

  x.send = async (url, o = {}) => {
    const u = new URL(url), at = `${o.method || 'GET'} ${u.pathname}`, auth = String(new Headers(o.headers).get('authorization') || '');
    x.calls.push({ at, url: String(url), auth, body: o.body && String(o.body) });
    await x.during?.(at, String(o.body));
    if (x.down) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    if (at === 'POST /2/oauth2/token') {
      const f = new URLSearchParams(String(o.body)), key = f.get('grant_type') === 'refresh_token' ? f.get('refresh_token') : f.get('code');
      if (auth !== `Basic ${Buffer.from('the-id:the-secret').toString('base64')}`) return reply(401, { error: 'unauthorized_client' });
      if (f.get('grant_type') === 'authorization_code' && key === 'good-code' && f.get('code_verifier') && f.get('redirect_uri')) return reply(200, issue(x.who));
      const who = x.codes.get(key); x.codes.delete(key); // a refresh token works once
      return who ? reply(200, issue(who)) : reply(400, { error: 'invalid_request' });
    }
    if (at === 'POST /2/oauth2/revoke') return reply(200, { revoked: true });
    const who = x.tokens.get(auth.replace('Bearer ', '')); if (!who) return reply(401, { title: 'Unauthorized', status: 401 });
    if (at === 'GET /2/users/me') return reply(200, { data: { id: IDS[who], username: who } });
    if (at === 'POST /2/tweets') {
      if (x.broken) { const code = x.broken; x.broken = null; throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); }
      if (x.lock === who) return reply(403, { detail: 'Your account is temporarily locked.' });
      const how = x.next; x.next = null; const { text } = JSON.parse(o.body);
      const keep = () => { const p = { id: String(9000 + x.posts.length), text, who, created_at: new Date(x.now?.() ?? Date.now()).toISOString() }; x.posts.push(p); return p; };
      if (how === 'lost') { keep(); throw new DOMException('timed out', 'TimeoutError'); }
      if (how) return reply(how.status, how.body ?? {}, how.headers);
      const p = keep(); return reply(201, { data: { id: p.id, text } });
    }
    const mine = u.pathname.match(/^\/2\/users\/(\d+)\/tweets$/);
    if (mine) return reply(200, { data: x.posts.filter(p => IDS[p.who] === mine[1]).map(({ id, text, created_at }) => ({ id, created_at, text: text.replace(/&/g, '&amp;') })).reverse() });
    if (at === 'GET /2/tweets') return reply(200, { data: u.searchParams.get('ids').split(',').filter(i => i !== '404').map(id => ({ id, public_metrics: { impression_count: 1200, like_count: 9, reply_count: 2, bookmark_count: 1 } })) });
    return reply(404, { title: 'Not Found' });
  };
  return x;
}

// the same stand-in on a real port, for the whole app
export async function serveFakeX() {
  const x = fakeX(), server = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    try { const r = await x.send(`http://x.test${req.url}`, { method: req.method, headers: req.headers, body: body || undefined }); res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(await r.text()); } catch { res.destroy(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return Object.assign(x, { base: `http://127.0.0.1:${server.address().port}`, stop: () => { server.closeAllConnections(); server.close(); } });
}
