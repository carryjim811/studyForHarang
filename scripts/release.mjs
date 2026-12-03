import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function releaseNotes(version, changelog) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid release version');
  const sections = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})\s*$/gm)];
  const matches = sections.filter(s => s[1] === version);
  if (matches.length !== 1) throw new Error(`Expected exactly one changelog entry for ${version}`);
  if (sections[0] !== matches[0]) throw new Error('Package version must match the newest changelog entry');
  const entry = matches[0], next = sections[sections.indexOf(entry) + 1];
  const body = changelog.slice(entry.index + entry[0].length, next?.index ?? changelog.length).trim();
  if (!body) throw new Error('Release notes must not be empty');
  return { tag: `v${version}`, name: `로봇 수학 공방 v${version}`, body };
}

export async function publishRelease({ version, changelog, repository, sha, token, request = fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !/^[a-f0-9]{40}$/.test(sha || '') || !token) throw new Error('Missing or invalid GitHub release environment');
  const notes = releaseNotes(version, changelog);
  const api = async (path, method = 'GET', data) => {
    const response = await request(`https://api.github.com/repos/${repository}${path}`, {
      method,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2026-03-10', 'Content-Type': 'application/json' },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    if (response.status === 404 && method === 'GET') return null;
    if (!response.ok) throw new Error(`GitHub ${method} ${path} failed (${response.status})`);
    return response.json();
  };
  const existing = await api(`/releases/tags/${notes.tag}`);
  if (existing) return { created: false, url: existing.html_url };
  const tag = await api(`/git/ref/tags/${notes.tag}`);
  if (tag && (tag.object.type !== 'commit' || tag.object.sha !== sha)) throw new Error('Existing tag differs from this commit; publish a new version instead');
  const release = await api('/releases', 'POST', { tag_name: notes.tag, target_commitish: sha, name: notes.name, body: notes.body, draft: false, prerelease: false, make_latest: 'true' });
  return { created: true, url: release.html_url };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version } = JSON.parse(await readFile('package.json', 'utf8'));
  const result = await publishRelease({ version, changelog: await readFile('CHANGELOG.md', 'utf8'), repository: process.env.GITHUB_REPOSITORY, sha: process.env.GITHUB_SHA, token: process.env.GITHUB_TOKEN });
  console.log(`${result.created ? 'Published' : 'Already published'}: ${result.url}`);
}
