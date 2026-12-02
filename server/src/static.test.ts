import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { sameOrigin, testApp } from './test/helpers.ts';

// A stand-in for client/dist: an index.html and one hashed asset, as `vite build` would produce.
const clientDir = mkdtempSync(join(tmpdir(), 'athenaeum-client-'));
writeFileSync(join(clientDir, 'index.html'), '<!doctype html><title>Athenaeum</title>');
mkdirSync(join(clientDir, 'assets'));
writeFileSync(join(clientDir, 'assets', 'index-abc123.js'), 'console.log(1)');
afterAll(() => rmSync(clientDir, { recursive: true, force: true }));

const { app } = await testApp({ clientDir });

describe('serving the built client', () => {
  it('serves index.html at / without long-term caching', async () => {
    const res = await app.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body).toContain('<title>Athenaeum</title>');
  });

  it('serves hashed files under assets/ as immutable', async () => {
    const res = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.body).toBe('console.log(1)');
  });

  it('answers client-side routes with index.html so the router can take over', async () => {
    const res = await app.inject({ method: 'GET', url: '/read/some-book/3' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.body).toContain('<title>Athenaeum</title>');
  });

  it('still routes /api requests to the API', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'ok' });
  });

  it('keeps unknown /api routes as JSON 404s instead of the page', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ message: 'Route GET:/api/nope not found', error: 'Not Found', statusCode: 404 });
  });

  it('keeps /api/admin a plain JSON 404 for someone who is not signed in', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/tables' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
  });

  it('answers non-GET requests to unknown paths with a JSON 404', async () => {
    const res = await app.inject({ method: 'POST', url: '/somewhere', headers: sameOrigin });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
  });
});

describe('without a built client', () => {
  it('serves no page at all', async () => {
    const { app: apiOnly } = await testApp();
    const res = await apiOnly.inject({ method: 'GET', url: '/' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
  });
});
