import { readFile, readdir, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

async function walk(path) {
  const files = [];
  for (const entry of await readdir(path, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const name = `${path}/${entry.name}`;
    if (entry.isDirectory()) files.push(...await walk(name));
    else files.push(name);
  }
  return files;
}
const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.deepEqual(manifest.permissions, ['sidePanel', 'scripting', 'storage']);
assert.equal(manifest.action.default_popup, undefined);
for (const path of [manifest.background.service_worker, manifest.side_panel.default_path, ...manifest.content_scripts.flatMap(c => c.js), ...(manifest.web_accessible_resources || []).flatMap(r => r.resources)]) await access(path);
const files = await walk('.');
for (const file of files.filter(f => f.endsWith('.js'))) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${file}: ${result.stderr}`);
}
console.log('Manifest references, minimal permissions, and JavaScript syntax passed.');
