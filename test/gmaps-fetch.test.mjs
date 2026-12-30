import { test } from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { fetchStatus, fetchText } from '../gmaps/fetch.mjs';

// Offline, deterministic: spin up a local server serving text/plain so we can
// prove the anyType option changes fetchText's behavior without hitting the network.
test('fetchText: default rejects non-text/html, anyType:true accepts it', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('User-agent: *\nDisallow: /private');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/robots.txt`, lookup = async () => [{ address: '203.0.114.9' }]; // stands in for a public address
  try {
    const defaultResult = await fetchText(url, { timeoutMs: 2000, lookup });
    assert.equal(defaultResult, null, 'text/plain is rejected without anyType');

    const relaxedResult = await fetchText(url, { timeoutMs: 2000, anyType: true, lookup });
    assert.equal(relaxedResult, 'User-agent: *\nDisallow: /private');
    assert.equal(await fetchText(url, { timeoutMs: 2000, anyType: true }), null, 'this PC itself is never opened');
    assert.equal(await fetchStatus(url, { timeoutMs: 2000 }), 0); assert.equal(await fetchStatus(url, { timeoutMs: 2000, lookup }), 200);
  } finally {
    server.close();
  }
});

test('a public page that sends us to this PC is not followed', async () => {
  const seen = [], server = http.createServer((req, res) => { seen.push(req.url); if (req.url === '/') res.writeHead(302, { location: `http://localhost:${server.address().port}/secret` }); res.end('x'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const lookup = async (host) => [{ address: host === '127.0.0.1' ? '203.0.114.9' : '127.0.0.1' }];
  try { assert.equal(await fetchText(`http://127.0.0.1:${server.address().port}/`, { lookup, anyType: true }), null); assert.deepEqual(seen, ['/']); } finally { server.close(); }
});
