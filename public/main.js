// Starts the website version: saved in localStorage, opens official pages, never fetches a bill.
import { start } from './app.js';
import { KEY, Store } from './store.js';
import { h } from './ui.js';

const welcome = () => [
  h('section', { class: 'welcome' },
    h('h1', {}, 'Stop retyping your bill numbers'),
    h('p', {}, 'Save each electricity, gas, water or PTCL number once, on this device. After that, one tap copies it and opens the official bill page.'),
    h('p', {}, 'On a computer, the free ', h('a', { href: '/extension/' }, 'Chrome extension'), ' goes further: it checks electricity bills for you and shows the amount and due date.')),
];

const app = start({
  store: new Store(localStorage),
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
