// Gives store.js the localStorage-style interface it expects, kept in chrome.storage.local.
// That storage is on this device only: it is not synced, and clearing browsing history leaves it alone.

export async function openStorage(onOutsideChange, onError) {
  const data = await chrome.storage.local.get(null);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    let outside = false;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (data[key] === newValue) continue; // Our own write coming back.
      outside = true;
      if (newValue === undefined) delete data[key];
      else data[key] = newValue;
    }
    if (outside) onOutsideChange();
  });
  return {
    getItem: (key) => data[key] ?? null,
    setItem(key, value) {
      data[key] = value;
      chrome.storage.local.set({ [key]: value }).catch(onError);
    },
    removeItem(key) {
      delete data[key];
      chrome.storage.local.remove(key).catch(onError);
    },
  };
}
