// Starts the extension version: the same app, saved in chrome.storage.local, with a bill checker.
import { start } from './app.js';
import { canCheck, check } from './checker.js';
import { openStorage } from './storage.js';
import { Store } from './store.js';
import { h } from './ui.js';

const welcome = () => [
  h('section', { class: 'welcome' },
    h('h1', {}, 'Save a bill once, then check it in one click'),
    h('p', {}, 'For electricity companies other than K-Electric, the amount and due date appear right here. For other billers, your number is copied and the official page opens.'),
    h('p', {}, 'Your numbers stay on this device.')),
];

let app;
const storage = await openStorage(
  () => app?.refresh(),
  () => app?.notify('Chrome could not save that change. Your disk may be full.'),
);
app = start({ store: new Store(storage), checker: { canCheck, check }, welcome });
