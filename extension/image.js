// Image steps before the model. They follow Pillow's, which the model's accuracy was measured with;
// a browser's own canvas scaling differs between machines.

/** RGBA bytes to one grey byte per pixel. */
export function toGrey(rgba) {
  const grey = new Uint8Array(rgba.length / 4);
  for (let i = 0; i < grey.length; i += 1) {
    grey[i] = (rgba[i * 4] * 19595 + rgba[i * 4 + 1] * 38470 + rgba[i * 4 + 2] * 7471 + 32768) >> 16;
  }
  return grey;
}

const sinc = (x) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
const lanczos = (x) => (Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0);

/** For each output position: the first input position it uses, and the weight of each. */
function weights(from, to) {
  const scale = from / to;
  const stretch = Math.max(scale, 1);
  return Array.from({ length: to }, (_, i) => {
    const centre = (i + 0.5) * scale;
    const start = Math.max(0, Math.trunc(centre - 3 * stretch + 0.5));
    const end = Math.min(from, Math.trunc(centre + 3 * stretch + 0.5));
    const w = Array.from({ length: end - start }, (_, k) => lanczos((start + k + 0.5 - centre) / stretch));
    const sum = w.reduce((a, b) => a + b, 0);
    return { start, w: w.map((v) => v / sum) };
  });
}

/** Lanczos resize of a grey image. */
export function resize({ data, width, height }, newWidth, newHeight) {
  const across = new Uint8ClampedArray(newWidth * height);
  weights(width, newWidth).forEach(({ start, w }, x) => {
    for (let y = 0; y < height; y += 1) {
      let sum = 0;
      for (let k = 0; k < w.length; k += 1) sum += data[y * width + start + k] * w[k];
      across[y * newWidth + x] = sum;
    }
  });
  const out = new Uint8ClampedArray(newWidth * newHeight);
  weights(height, newHeight).forEach(({ start, w }, y) => {
    for (let x = 0; x < newWidth; x += 1) {
      let sum = 0;
      for (let k = 0; k < w.length; k += 1) sum += across[(start + k) * newWidth + x] * w[k];
      out[y * newWidth + x] = sum;
    }
  });
  return { data: out, width: newWidth, height: newHeight };
}

/** The model's input: enlarged twice, then scaled to 64 pixels high, as numbers from 0 to 1. */
export function modelInput(grey) {
  const big = resize(grey, grey.width * 2, grey.height * 2);
  const small = resize(big, Math.trunc((big.width * 64) / big.height), 64);
  return { data: Float32Array.from(small.data, (v) => v / 255), width: small.width };
}

/**
 * The model scores every character for each slice of the image, left to right. Take the best letter or
 * digit per slice, drop repeats, and drop slices where "nothing here" (index 0) wins.
 * @param alphabet { index: character } for the characters a code can contain
 */
export function readScores(scores, slices, alphabet) {
  const size = scores.length / slices;
  const candidates = [0, ...Object.keys(alphabet).map(Number)];
  let text = '';
  let previous = 0;
  for (let s = 0; s < slices; s += 1) {
    const best = candidates.reduce((a, b) => (scores[s * size + b] > scores[s * size + a] ? b : a));
    if (best !== previous && best !== 0) text += alphabet[best];
    previous = best;
  }
  return text;
}
