// The app itself. The site and the Chrome extension share it; the extension also passes in a checker.
import { BILLERS, TYPES, billerById, searchBillers } from './billers.js';
import { numberToCopy } from './store.js';
import { copy, day, daysUntil, h, icon, outside, rupees } from './ui.js';

const REPO = 'https://github.com/batwa-app/batwa-bills';

/**
 * @param store   a Store from store.js
 * @param checker { canCheck(biller), check({ biller, entry, onStep, signal }) } or undefined
 * @param welcome nodes shown above the biller list until something is saved
 * @param onSaved called after a biller is saved
 * @returns { refresh, notify }
 */
export function start({ store, checker, welcome = () => [], onSaved = () => {} }) {
  const view = document.getElementById('view');
  const notice = h('div', { class: 'notice', role: 'status', 'aria-live': 'polite', hidden: true });
  document.body.append(notice);

  const canCheck = (biller) => Boolean(checker?.canCheck(biller));
  const title = (entry, biller) => entry.nickname || biller.name;
  let checkOnArrival; // Id of the entry to check as soon as its page shows. Only set by a click.
  let running; // AbortController of the check in progress.
  let noticeTimer;

  function notify(...content) {
    clearTimeout(noticeTimer);
    notice.replaceChildren(...content);
    notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 7000);
  }

  function ask(question, action) {
    return new Promise((resolve) => {
      const dialog = h('dialog', { 'aria-labelledby': 'question' },
        h('form', { method: 'dialog' },
          h('p', { id: 'question' }, question),
          h('div', { class: 'row' },
            h('button', { value: 'no', class: 'btn', autofocus: true }, 'Cancel'),
            h('button', { value: 'yes', class: 'btn danger' }, action))));
      dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  /** Saving can fail when the browser blocks storage or it is full. */
  function attempt(action) {
    try {
      return action();
    } catch {
      return { error: 'This browser would not save it. Check that storage is allowed and not full.' };
    }
  }

  // ---- Opening the official page ----

  function openLink(entry, biller, props, ...children) {
    return outside(biller.url, {
      ...props,
      onclick: () => {
        const number = numberToCopy(entry.number);
        const copied = copy(number);
        attempt(() => store.markOpened(entry.id));
        notify(copied ? 'Number copied. Paste it on the official page.' : `Copy did not work. The number is ${number}.`);
      },
    }, ...children);
  }

  // ---- Screens ----

  function home() {
    const entries = store.list().filter((e) => billerById(e.biller));
    if (!entries.length) return [...welcome(), picker('h2')];
    const results = store.results();
    return [
      h('div', { class: 'head' }, h('h1', {}, 'Your bills'), h('a', { class: 'btn primary', href: '#add' }, 'Add a bill')),
      h('ul', { class: 'list' }, entries.map((entry) => row(entry, results[entry.id]))),
    ];
  }

  function row(entry, result) {
    const biller = billerById(entry.biller);
    const auto = canCheck(biller);
    const about = h('span', { class: 'row-text' },
      h('strong', {}, title(entry, biller)),
      h('span', { class: 'sub' }, entry.nickname ? `${biller.name} · ` : '', h('span', { class: 'number' }, entry.number)));
    const state = h('span', { class: 'row-end' },
      auto && result
        ? [h('strong', {}, rupees(result.amount)), h('span', { class: 'sub' }, result.dueDate && result.amount > 0 ? `due ${day(result.dueDate, true)}` : `checked ${day(result.checkedAt, true)}`)]
        : h('span', { class: 'sub' }, auto ? 'Check bill' : 'Copy and open'));
    const parts = [icon(biller.type), about, state];
    return h('li', {},
      auto
        ? h('a', { class: 'main', href: `#bill/${entry.id}`, onclick: () => { checkOnArrival = entry.id; } }, parts)
        : openLink(entry, biller, { class: 'main' }, parts),
      h('a', { class: 'more', href: `#bill/${entry.id}`, 'aria-label': `Details for ${title(entry, biller)}` }, 'Details'));
  }

  function picker(level = 'h1') {
    const results = h('div');
    const show = (query) => {
      const found = searchBillers(query);
      results.replaceChildren(...(found.length
        ? Object.entries(TYPES).flatMap(([type, name]) => {
          const list = found.filter((b) => b.type === type);
          return list.length ? [
            h('h3', { class: 'group' }, name),
            h('ul', { class: 'list' }, list.map((b) => h('li', {},
              h('a', { class: 'main', href: `#add/${b.id}` }, icon(b.type),
                h('span', { class: 'row-text' }, h('strong', {}, b.name), h('span', { class: 'sub' }, b.area)))))),
          ] : [];
        })
        : [h('p', {}, 'No biller matches that. ', outside(`${REPO}/issues`, {}, 'Ask for it on GitHub'), '.')]));
    };
    show('');
    return h('section', {},
      h(level, {}, 'Choose your biller'),
      h('input', {
        type: 'search', class: 'search', placeholder: 'Name or city, like LESCO or Lahore',
        'aria-label': 'Search billers', oninput: (e) => show(e.target.value),
      }),
      results);
  }

  function form(biller, entry) {
    const digitsOnly = biller.formats?.every((f) => !/[A-Z]/.test(f.pattern.source.replace('[UR]', '')));
    const error = h('p', { class: 'error', id: 'error', role: 'alert' });
    const field = (name, label, hint, props) => {
      const input = h('input', { id: name, name, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': hint ? `${name}-hint error` : 'error', ...props });
      input.value = entry?.[name] ?? '';
      return h('div', { class: 'field' }, h('label', { for: name }, label), input, hint && h('p', { class: 'hint', id: `${name}-hint` }, hint));
    };
    const auto = canCheck(biller);
    return [
      back(entry ? `#bill/${entry.id}` : '#add'),
      h('h1', {}, entry ? `Edit ${title(entry, biller)}` : biller.name),
      !entry && h('p', { class: 'sub' }, biller.fullName === biller.name ? biller.area : `${biller.fullName}, ${biller.area}`),
      h('form', {
        novalidate: true,
        onsubmit: (event) => {
          event.preventDefault();
          const values = Object.fromEntries(new FormData(event.target));
          const saved = attempt(() => store.save({ biller: biller.id, ...values }, entry?.id));
          if (saved.error) {
            error.replaceChildren(saved.error, saved.existing ? h('a', { href: `#bill/${saved.existing.id}` }, ' Open it') : '');
            event.target.elements.number.focus();
            return;
          }
          onSaved();
          if (entry || !auto) notify('Saved on this device.');
          if (auto && !entry) checkOnArrival = saved.entry.id;
          location.replace(`#bill/${saved.entry.id}`);
        },
      },
      field('number', biller.numberLabel, biller.hint, { required: true, inputmode: digitsOnly ? 'numeric' : 'text', maxlength: 60 }),
      biller.extra && field('extra', `${biller.extra.label} (optional)`, biller.extra.hint, { maxlength: 30 }),
      field('nickname', 'Nickname (optional)', 'Like “Home” or “Ammi’s house”.', { maxlength: 40 }),
      error,
      h('button', { class: 'btn primary' }, auto && !entry ? 'Save and check bill' : 'Save')),
    ];
  }

  function detail(entry) {
    const biller = billerById(entry.biller);
    const auto = canCheck(biller);
    const copyButton = (label, value) => h('button', { class: 'link', type: 'button', onclick: () => notify(copy(value) ? `${label} copied.` : 'Copy did not work. Select it and copy it yourself.') }, 'Copy');
    const manual = [
      h('h2', {}, auto ? 'Or look it up yourself' : 'See the bill'),
      h('ol', { class: 'steps' }, h('li', {}, 'Open the official page. The number is copied for you.'), biller.steps.map((s) => h('li', {}, s))),
      openLink(entry, biller, { class: auto ? 'btn' : 'btn primary' }, 'Copy number and open official page'),
    ];
    return [
      back('#'),
      h('div', { class: 'head' },
        h('h1', {}, title(entry, biller)),
        h('div', { class: 'row' },
          h('a', { class: 'link', href: `#edit/${entry.id}` }, 'Edit'),
          h('button', {
            class: 'link danger', type: 'button',
            onclick: async () => {
              if (!await ask(`Delete ${title(entry, biller)} from this device?`, 'Delete')) return;
              const gone = attempt(() => store.remove(entry.id));
              if (gone?.error) return notify(gone.error);
              location.replace('#');
              notify('Deleted.');
            },
          }, 'Delete'))),
      h('dl', { class: 'facts' },
        fact('Biller', biller.fullName),
        fact(biller.numberLabel, h('span', { class: 'number' }, entry.number), ' ', copyButton('Number', numberToCopy(entry.number))),
        entry.extra && fact(biller.extra.label, h('span', { class: 'number' }, entry.extra), ' ', copyButton(biller.extra.label, entry.extra))),
      auto && checkPanel(entry, biller),
      h('section', {}, manual),
    ];
  }

  function checkPanel(entry, biller) {
    const last = store.results()[entry.id];
    const panel = h('section', { class: 'check', 'aria-live': 'polite' });
    const button = (label) => h('button', { class: 'btn primary', type: 'button', onclick: run }, label);

    async function run() {
      const step = h('p', { class: 'step' }, 'Starting…');
      const controller = new AbortController();
      running = controller;
      panel.setAttribute('aria-busy', 'true');
      panel.replaceChildren(step, h('button', { class: 'btn', type: 'button', onclick: () => controller.abort() }, 'Stop'));
      try {
        const { bill, url } = await checker.check({
          biller, entry, signal: controller.signal, onStep: (text) => { step.textContent = text; },
        });
        attempt(() => store.saveResult(entry.id, bill));
        panel.replaceChildren(receipt(bill, biller), h('div', { class: 'row' }, outside(url, { class: 'btn' }, 'Open the full bill'), button('Check again')));
      } catch (error) {
        const known = typeof error.code === 'string';
        if (!known) console.error(error);
        panel.replaceChildren(
          error.code === 'cancelled' ? '' : h('p', { class: 'error' }, known ? error.message : 'Something went wrong while checking. You can still use the official page below.'),
          h('div', { class: 'row' },
            error.code === 'extension' && h('a', { class: 'btn primary', href: '/extension/' }, 'Install the extension'),
            error.url && outside(error.url, { class: 'btn' }, 'Open what it showed'),
            button(error.code === 'cancelled' ? 'Check bill' : 'Try again')));
      } finally {
        panel.removeAttribute('aria-busy');
        if (running === controller) running = undefined;
      }
    }

    panel.append(
      last ? h('p', {}, `When last checked on ${day(last.checkedAt)}: `, h('strong', {}, rupees(last.amount)),
        last.month ? ` for ${last.month}` : '', last.dueDate ? `, due ${day(last.dueDate)}.` : '.') : '',
      button(last ? 'Check again' : 'Check bill'));
    if (checkOnArrival === entry.id) run();
    checkOnArrival = undefined;
    return panel;
  }

  function receipt(bill, biller) {
    const left = bill.dueDate && daysUntil(bill.dueDate);
    const when = !bill.dueDate ? '' : left > 1 ? `Due ${day(bill.dueDate)}, in ${left} days`
      : left === 1 ? `Due tomorrow, ${day(bill.dueDate)}`
        : left === 0 ? `Due today, ${day(bill.dueDate)}` : `Was due ${day(bill.dueDate)}`;
    const line = (label, value) => value !== undefined && fact(label, value);
    return h('div', { class: 'receipt' },
      h('p', { class: 'receipt-top' }, h('span', {}, biller.name), h('span', {}, bill.month ?? '')),
      h('p', { class: 'amount' }, rupees(bill.amount)),
      h('p', { class: bill.status === 'due' && left < 0 ? 'when late' : 'when' },
        bill.status === 'credit' ? 'Nothing to pay. This is credit on your account.'
          : bill.status === 'nothing-due' ? 'Nothing to pay.' : when),
      h('dl', { class: 'facts' },
        bill.status === 'due' && line('After due date', bill.afterDue === undefined ? undefined : rupees(bill.afterDue)),
        line('Name', bill.name),
        line('Units', bill.units?.toLocaleString('en-PK')),
        line('This month’s bill', bill.currentBill === undefined ? undefined : rupees(bill.currentBill)),
        bill.arrears ? line(bill.arrears < 0 ? 'Credit brought forward' : 'Arrears', rupees(Math.abs(bill.arrears))) : undefined,
        line('Reading date', bill.readingDate && day(bill.readingDate)),
        line('Issue date', bill.issueDate && day(bill.issueDate)),
        line('Reference no.', bill.referenceNo),
        line('Customer ID', bill.customerId),
        line('Tariff', bill.tariff),
        line('Connection', bill.connection)),
      bill.status === 'due' && h('p', { class: 'hint' }, 'The official page does not say if this bill has been paid.'));
  }

  function about() {
    const file = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: async (event) => {
        const text = await event.target.files[0]?.text();
        event.target.value = '';
        if (text === undefined) return;
        const r = attempt(() => store.importText(text));
        if (r.added) onSaved();
        notify(r.error ?? [
          `${r.added} added.`,
          r.duplicates ? ` ${r.duplicates} already saved.` : '',
          r.invalid ? ` ${r.invalid} could not be read.` : '',
        ].join(''));
      },
    });
    return [
      back('#'),
      h('h1', {}, 'Privacy and backup'),
      h('p', {}, 'Your numbers are saved only on this device. There is no account, no tracking, and we have no server that receives them.'),
      checker
        ? h('p', {}, 'When you check a bill, the Chrome extension opens the biller’s official page in a background tab, sends your number to that page as its own form would, reads the code in the image on this device, and closes the tab. The last amount and due date are kept here so the list can show them.')
        : h('p', {}, 'When you open a bill, the number is copied and the biller’s official page opens. What you do there is between you and the biller.'),
      h('h2', {}, 'Backup'),
      h('p', {}, 'Removing the app or clearing its data deletes your saved numbers. A backup file also moves them between the website and the Chrome extension. It contains your numbers, so keep it private.'),
      h('div', { class: 'row' },
        h('button', {
          class: 'btn', type: 'button',
          onclick: () => {
            if (!store.list().length) return notify('Nothing is saved yet.');
            const url = URL.createObjectURL(new Blob([store.exportText()], { type: 'application/json' }));
            h('a', { href: url, download: `batwa-bills-${new Date().toISOString().slice(0, 10)}.json` }).click();
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
          },
        }, 'Save a backup file'),
        h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Restore from a file'), file),
      h('h2', {}, 'Delete everything'),
      h('button', {
        class: 'btn danger', type: 'button',
        onclick: async () => {
          if (!await ask('Delete every saved bill from this device?', 'Delete all')) return;
          const gone = attempt(() => store.clear());
          notify(gone?.error ?? 'Everything was deleted.');
        },
      }, 'Delete all saved bills'),
      h('h2', {}, 'About'),
      h('p', {}, 'Batwa Bills is unofficial. It is not affiliated with or endorsed by any biller, and it is for checking your own bills, for personal use. The official bill is always the one on the biller’s page.'),
      h('p', {}, 'The code is open source under the MIT licence. ', outside(REPO, {}, 'Read it on GitHub'), '.'),
    ];
  }

  const back = (href) => h('a', { class: 'back', href }, 'Back');
  const fact = (label, ...value) => h('div', {}, h('dt', {}, label), h('dd', {}, ...value));
  const missing = () => [back('#'), h('h1', {}, 'Not found'), h('p', {}, 'That bill is no longer saved on this device.')];

  function screen() {
    const [name, id] = location.hash.slice(1).split('/');
    if (name === 'add') return id ? (billerById(id) ? form(billerById(id)) : missing()) : [back('#'), picker()];
    if (name === 'about') return about();
    if (name === 'bill' || name === 'edit') {
      const entry = store.get(id);
      if (!entry || !billerById(entry.biller)) return missing();
      return name === 'bill' ? detail(entry) : form(billerById(entry.biller), entry);
    }
    return home();
  }

  function render() {
    running?.abort();
    view.replaceChildren(...[screen()].flat().filter(Boolean));
  }

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  });
  render();

  /** Shows changes made in another tab, unless that would interrupt a form or a check. */
  const refresh = () => { if (!running && /^#?$/.test(location.hash)) render(); };
  return { refresh, notify, count: BILLERS.length };
}
