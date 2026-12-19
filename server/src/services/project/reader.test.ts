import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { filesFromTarGz } from './reader.js';

/** Builds a minimal tar archive: 512-byte headers, padded bodies, two empty blocks at the end. */
function tarOf(entries: { path: string; body: string; type?: string }[]): Buffer {
  const blocks: Buffer[] = [];
  for (const e of entries) {
    const body = Buffer.from(e.body);
    const h = Buffer.alloc(512);
    h.write(e.path, 0, 'utf8');
    h.write(body.length.toString(8).padStart(11, '0'), 124, 'ascii');
    h.write(e.type ?? '0', 156, 'ascii');
    blocks.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

test('code files are read and the wrapper folder is removed from their paths', () => {
  const files = filesFromTarGz(gzipSync(tarOf([
    { path: 'repo-main/', body: '', type: '5' },
    { path: 'repo-main/src/app.js', body: 'const a = 1;\n' },
    { path: 'repo-main/README.md', body: '# hi' },
    { path: 'repo-main/node_modules/x/index.js', body: 'skip me' },
    { path: 'repo-main/style.css', body: 'a { color: red; }' }
  ])));
  assert.deepEqual(files.map((f) => f.path), ['src/app.js', 'style.css']);
  assert.equal(files[0]?.content, 'const a = 1;\n');
});

test('files over the size limit and more than 40 files are left out', () => {
  const big = 'x'.repeat(210 * 1024);
  const many = Array.from({ length: 50 }, (_, i) => ({ path: `r/f${i}.js`, body: 'let a;' }));
  const files = filesFromTarGz(gzipSync(tarOf([{ path: 'r/big.js', body: big }, ...many])));
  assert.equal(files.length, 40);
  assert.ok(!files.some((f) => f.path === 'big.js'));
});
