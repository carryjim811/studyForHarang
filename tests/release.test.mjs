import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { releaseNotes, publishRelease } from '../scripts/release.mjs';

const changelog = '# History\n\n## [0.4.0] - 2026-12-03\n\n### Changed\n- New lessons.\n\n## [0.3.0] - 2026-12-03\n\n- Old lessons.\n';
const options = { version: '0.4.0', changelog, repository: 'example/math', sha: 'a'.repeat(40), token: 'test-only' };
const response = (status, data) => new Response(JSON.stringify(data), { status });

test('release notes select only the latest matching version', async () => {
  const notes = releaseNotes('0.4.0', changelog);
  assert.equal(notes.tag, 'v0.4.0'); assert.match(notes.body, /New lessons/); assert.doesNotMatch(notes.body, /Old lessons/);
  for (const version of ['0.3.0', '0.5.0', 'bad']) assert.throws(() => releaseNotes(version, changelog));
  assert.throws(() => releaseNotes('0.4.0', changelog + '\n## [0.4.0] - 2026-12-03\nDuplicate'));
  assert.throws(() => releaseNotes('0.4.0', '## [0.4.0] - 2026-12-03\n'));
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  assert.equal(releaseNotes(pkg.version, await readFile('CHANGELOG.md', 'utf8')).tag, `v${pkg.version}`);
});

test('existing releases are never overwritten or retagged on reruns', async () => {
  const calls = [];
  const result = await publishRelease({ ...options, request: async (url, init) => { calls.push(init.method); return response(200, { html_url: 'https://example/release' }); } });
  assert.equal(result.created, false); assert.deepEqual(calls, ['GET']);
});

test('new releases point at the exact workflow commit and use matching notes', async () => {
  const calls = [];
  const result = await publishRelease({ ...options, request: async (url, init) => {
    calls.push({ url, ...init });
    return init.method === 'GET' ? response(404, {}) : response(201, { html_url: 'https://example/release' });
  } });
  assert.equal(result.created, true);
  const payload = JSON.parse(calls[2].body);
  assert.equal(payload.target_commitish, options.sha); assert.equal(payload.tag_name, 'v0.4.0');
  assert.equal(payload.draft, false); assert.equal(payload.prerelease, false); assert.match(payload.body, /New lessons/);
});

test('conflicting tags and API failures stop publication', async () => {
  let call = 0;
  await assert.rejects(publishRelease({ ...options, request: async () => ++call === 1 ? response(404, {}) : response(200, { object: { type: 'commit', sha: 'b'.repeat(40) } }) }), /Existing tag differs/);
  await assert.rejects(publishRelease({ ...options, request: async () => response(403, {}) }), /failed \(403\)/);
});
