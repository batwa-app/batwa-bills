// Reads the code in a captcha image on this device, with the ddddocr model (MIT) and ONNX Runtime Web (MIT).
import * as ort from './vendor/ort.wasm.min.mjs';
import { modelInput, readScores, toGrey } from './image.js';

ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
ort.env.wasm.numThreads = 1;

let model;

/** Loads the model once. Safe to call early, so it is ready by the time the portal has loaded. */
export function loadModel() {
  model ??= Promise.all([
    ort.InferenceSession.create(new URL('./models/ddddocr-old-int8.onnx', import.meta.url).href, {
      executionProviders: ['wasm'],
      logSeverityLevel: 3, // The model declares a wrong output shape, which would log a warning per image.
    }),
    fetch(new URL('./models/alphabet.json', import.meta.url)).then((r) => r.json()),
  ]).then(([session, alphabet]) => ({ session, alphabet })).catch((error) => {
    model = undefined;
    throw error;
  });
  return model;
}

/** @param base64 the bytes of a PNG or JPEG */
export async function readCode(base64) {
  const { session, alphabet } = await loadModel();
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes]));
  const { width, height } = bitmap;
  const canvas = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  canvas.drawImage(bitmap, 0, 0);
  bitmap.close();
  const input = modelInput({ data: toGrey(canvas.getImageData(0, 0, width, height).data), width, height });
  const output = await session.run({ input1: new ort.Tensor('float32', input.data, [1, 1, 64, input.width]) });
  const { data, dims } = output[session.outputNames[0]];
  return readScores(data, dims[0], alphabet);
}
