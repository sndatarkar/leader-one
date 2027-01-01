// A stand-in for X's API that behaves as its documentation says. No test ever talks to the real one.
import http from 'node:http';

export function fakeX() {
  const x = { posts: [], calls: [], who: 'sndatarkar', next: null, no: null, people: [], feed: null, mentions: [], down: false, tokens: new Map(), codes: new Map(), n: 0 };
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
    // what Listener reads. feed(query): the posts { id, text, author_id, created_at } of one search, newest first. X gives no fewer than 10 for a search, and 5 for mentions
    const asked = u.pathname.match(/^\/2\/users\/(\d+)\/mentions$/);
    if (asked || (x.feed && at === 'GET /2/tweets/search/recent')) {
      if (x.broken) { const code = x.broken; x.broken = null; throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); }
      if (x.no) { const no = x.no; x.no = null; return reply(no.status, no.body ?? {}); }
      const max = Number(u.searchParams.get('max_results')), q = u.searchParams.get('query'); if (max < (asked ? 5 : 10) || (!asked && (!q || q.length > 512)) || (asked && asked[1] !== IDS[who])) return reply(400, { title: 'Invalid Request' });
      const page = (asked ? x.mentions : x.feed(q)).slice(0, max); return reply(200, { ...(page.length && { data: page }), meta: { result_count: page.length } });
    }
    // people: { id, username, name, bio, link, last, followers, posts, since, shared }. link is what X shows as the profile's address, shared is the id of a post of the last 7 days with it
    if (at === 'GET /2/users/search' || at === 'GET /2/tweets/search/recent') {
      if (x.no) { const no = x.no; x.no = null; return reply(no.status, no.body ?? {}); }
      const q = u.searchParams.get('query'), posts = at.includes('tweets'), word = posts ? q.match(/^url:"([^"]+)" -is:retweet$/)?.[1] : q, max = Number(u.searchParams.get('max_results')); if (!word || (posts && max < 10)) return reply(400, { title: 'Invalid Request' });
      const all = x.people.filter(p => posts ? p.shared : (p.bio ?? '').includes(word)), from = Number(u.searchParams.get('next_token') || 0), page = all.slice(from, from + max), meta = { result_count: page.length, ...(from + max < all.length && { next_token: String(from + max) }) };
      const user = (p) => ({ id: p.id, username: p.username, name: p.name ?? p.username, protected: !!p.closed, location: p.location, created_at: p.since ?? '2024-12-27T00:00:00.000Z', description: (p.bio ?? '').replace(/\S+\.example\S*/g, 'https://t.co/a'), url: p.link && 'https://t.co/b', public_metrics: { followers_count: p.followers ?? 0, post_count: p.posts ?? 0 },
        entities: { description: { urls: ((p.bio ?? '').match(/\S+\.example\S*/g) ?? []).map(e => ({ url: 'https://t.co/a', expanded_url: `https://${e}` })) }, url: { urls: p.link ? [{ url: 'https://t.co/b', expanded_url: p.link }] : [] } } });
      return reply(200, posts ? { data: page.map(p => ({ id: p.shared, author_id: p.id, text: 'Sample' })), includes: { users: page.map(user) }, meta } : { data: page.map(p => ({ ...user(p), most_recent_post_id: p.last })), includes: { posts: page.filter(p => p.last).map(p => ({ id: p.last })) }, meta });
    }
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
