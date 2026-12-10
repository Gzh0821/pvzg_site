import { writeFile } from 'node:fs/promises';

const repo = 'NanGarden31415926/PvZ2-Gardendless-GitHubLevels';
const headers = { Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function latestBeta() {
  for (let page = 1; ; page++) {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30&page=${page}`, {
      headers,
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) throw new Error(`GitHub releases: HTTP ${response.status}`);

    const releases = await response.json();
    const release = releases.find(item => item.prerelease && !item.draft);
    if (release) {
      const installer = release.assets.find(asset =>
        asset.state === 'uploaded' && /^PvZ2_GE[ .]Setup[ .].*\.exe$/i.test(asset.name)
      );
      if (!installer || !release.tag_name || !installer.browser_download_url?.startsWith(`https://github.com/${repo}/releases/download/`)) {
        throw new Error(`No Windows installer for ${release.tag_name}`);
      }
      return { version: release.tag_name, href: installer.browser_download_url };
    }
    if (releases.length < 30) throw new Error('No published beta found');
  }
}

const beta = await latestBeta();
const snapshot = new URL('../src/components/download-page/windows-beta.json', import.meta.url);
await writeFile(snapshot, JSON.stringify(beta, null, 2) + '\n');
