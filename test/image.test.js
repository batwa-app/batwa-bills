import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { modelInput, readScores, resize, toGrey } from '../extension/image.js';

test('grey uses the usual weights', () => {
  assert.deepEqual([...toGrey([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])], [255, 0, 76]);
});

test('resize matches Pillow’s Lanczos', async () => {
  const expected = JSON.parse(await readFile(new URL('./fixtures/pillow-resize.json', import.meta.url)));
  const [width, height] = [20, 6];
  const data = Uint8Array.from({ length: width * height }, (_, i) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    return (x * 37 + y * 91 + ((x * y) % 7) * 20) % 256;
  });
  for (const [name, w, h] of [['up', 40, 12], ['down', 13, 4]]) {
    const out = resize({ data, width, height }, w, h).data;
    const worst = Math.max(...expected[name].map((v, i) => Math.abs(v - out[i])));
    assert.ok(worst <= 1, `${name}: off by ${worst}`);
  }
});

test('model input is 64 high and keeps the shape', () => {
  const input = modelInput({ data: new Uint8Array(200 * 60).fill(255), width: 200, height: 60 });
  assert.equal(input.width, 213);
  assert.equal(input.data.length, 213 * 64);
  assert.ok(input.data.every((v) => v === 1));
});

test('scores become text: repeats merge, blanks split, other characters are ignored', () => {
  const alphabet = { 1: 'A', 2: 'B' };
  const slices = [[0, 9, 0, 0], [0, 9, 0, 0], [9, 0, 0, 0], [0, 9, 0, 0], [0, 0, 5, 9]];
  assert.equal(readScores(Float32Array.from(slices.flat()), slices.length, alphabet), 'AAB');
});
