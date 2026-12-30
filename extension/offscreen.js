// Runs the captcha model in an offscreen page. Service workers may not dynamic-import the
// WebAssembly loader that the model runtime needs, so the service worker asks this page instead.
import { loadModel, readCode } from './ocr.js';

loadModel().catch(() => {}); // Warm up while the portal tab loads.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== 'batwa-offscreen' || message.type !== 'read-code') return;
  readCode(message.base64)
    .then((text) => sendResponse({ ok: true, text }))
    .catch((error) => sendResponse({ ok: false, error: String(error?.message ?? error) }));
  return true;
});
