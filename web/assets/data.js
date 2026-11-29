// Everything this site keeps in the browser, for download and deletion.
const OWN_KEY = /^(code:|solved:|challenge-1-code$|layout-mode$|language$|tv-mode$|accounts$|session$|matrix$|settings$|activity$)/;

export function ownKeys() {
  try {
    return Object.keys(localStorage).filter((key) => OWN_KEY.test(key));
  } catch {
    return [];
  }
}

// A copy for the visitor to keep. Password hashes and salts are left out.
export function exportData() {
  const data = Object.fromEntries(ownKeys().map((key) => [key, localStorage.getItem(key)]));
  if (data.accounts) {
    try {
      const accounts = JSON.parse(data.accounts);
      for (const account of Object.values(accounts)) {
        delete account.hash;
        delete account.salt;
      }
      data.accounts = accounts;
    } catch {
      delete data.accounts;
    }
  }
  return data;
}

export function download(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function downloadData() {
  const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: "application/json" });
  download(blob, "space-stress-test-data.json");
}

// Returns true if the data was removed.
export function eraseData() {
  try {
    for (const key of ownKeys()) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
