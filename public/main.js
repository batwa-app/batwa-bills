// Starts the website version: saved in localStorage. With the Chrome extension installed, it fetches
// the bill and shows it here; otherwise it copies the number and opens the official page.
import { start } from './app.js';
import { checker } from './extension-bridge.js';
import { KEY, Store } from './store.js';
import { h } from './ui.js';

const welcome = () => [
  h('section', { class: 'welcome' },
    h('h1', {}, 'Stop retyping your bill numbers'),
    h('p', {}, 'Save each electricity, gas, water or PTCL number once, on this device. After that, one click checks it.'),
    h('p', {}, 'With the free ', h('a', { href: '/extension/' }, 'Chrome extension'), ', the bill is fetched and shown right here. Without it, your number is copied and the official page opens.')),
];

const app = start({
  store: new Store(localStorage),
  checker,
  welcome,
  onSaved: () => navigator.storage?.persist?.(), // Asks the browser not to clear the list when space is low.
});

window.addEventListener('storage', (event) => { if (event.key === KEY || event.key === null) app.refresh(); });

const install = document.getElementById('install');
let prompt;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  prompt = event;
  install.hidden = false;
});
install.addEventListener('click', () => {
  install.hidden = true;
  prompt?.prompt();
});

navigator.serviceWorker?.register('/sw.js').catch(() => {}); // Without it the site works, just not offline.
