// English is written in the pages. Malay covers the navigation, home page and privacy notice.
const KEY = "language";
const MALAY = {
  "nav.home": "Utama",
  "nav.challenges": "Cabaran",
  "nav.product": "Produk",
  "nav.products": "Senarai produk",
  "nav.pricing": "Harga",
  "nav.roadmap": "Pelan masa depan",
  "nav.help": "Bantuan",
  "nav.resources": "Sumber",
  "nav.faq": "Soalan lazim",
  "nav.support": "Sokongan",
  "nav.status": "Status",
  "nav.about": "Perihal",
  "nav.privacy": "Privasi",
  "nav.terms": "Terma",
  "nav.profile": "Profil",
  demo: "Demo sahaja. Bukan untuk reka bentuk sebenar.",
  "home.title": "Bolehkah reka bentuk anda bertahan?",
  "home.lead": "Ubah pendakap atau rover dengan kod atau peluncur, jalankannya dalam pelayar, dan lihat sama ada ia lulus serta sebabnya.",
  "home.cta": "Lihat cabaran",
  "home.change": "1. Ubah",
  "home.run": "2. Jalankan",
  "home.check": "3. Semak",
  "home.change.text": "Pilih bahan dan ukuran, menggunakan Python atau peluncur.",
  "home.run.text": "Python berjalan pada peranti anda sendiri. Kod anda tidak dimuat naik.",
  "home.check.text": "Bandingkan keputusan dengan sasaran, lihat dalam 3D, dan tanya pembantu mengapa ia gagal.",
  "home.today": "Setakat ini: cabaran menggunakan formula buku teks. Analisis unsur terhingga untuk reka bentuk yang dimuat naik masih dirancang.",
};
const TRANSLATED_PAGES = ["/", "/index.html", "/privacy.html"];

function stored() {
  try {
    return localStorage.getItem(KEY) === "ms" ? "ms" : "en";
  } catch {
    return "en";
  }
}

export const language = stored();
export const otherLanguageName = language === "ms" ? "English" : "Bahasa Melayu";
export const t = (key, english) => (language === "ms" ? (MALAY[key] ?? english) : english);

export function translatePage() {
  document.documentElement.lang = language;
  if (language !== "ms") return;
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = MALAY[node.dataset.i18n] ?? node.textContent;
  }
  if (!TRANSLATED_PAGES.includes(location.pathname)) {
    const notice = document.createElement("p");
    notice.className = "muted untranslated";
    notice.textContent = "Halaman ini belum diterjemahkan ke dalam Bahasa Melayu.";
    document.querySelector("main")?.prepend(notice);
  }
}

export function switchLanguage() {
  try {
    localStorage.setItem(KEY, language === "ms" ? "en" : "ms");
  } catch {
    return; // without storage the choice cannot be kept
  }
  location.reload();
}
