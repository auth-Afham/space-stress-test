// Line icons drawn for this site. In HTML give an <i> a data-icon attribute; in scripts call icon().
const PATHS = {
  rocket: '<path d="M12 3c3 2 5 5.5 5 9v4H7v-4c0-3.500 2-7 5-9Z"/><circle cx="12" cy="10" r="1.700"/><path d="m7 13-3 3v3l3-2M17 13l3 3v3l-3-2M10 19v2M14 19v2"/>',
  home: '<path d="M4 11.500 12 5l8 6.500M6 10.500V20h12v-9.500M10 20v-5h4v5"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  box: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9L12 3Zm-8 4.500 8 4.500 8-4.500M12 12v9"/>',
  tag: '<path d="M4 12V4h8l8 8-8 8-8-8Z"/><circle cx="8.500" cy="8.500" r="1.300"/>',
  map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Zm6-2v14M15 6v14"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.010"/>',
  book: '<path d="M4 5c3-1.500 5.500-1 8 1 2.500-2 5-2.500 8-1v13c-3-1.500-5.500-1-8 1-2.500-2-5-2.500-8-1V5Zm8 1v13"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.010"/>',
  shield: '<path d="M12 3 5 6v5c0 4.500 3 8 7 10 4-2 7-5.500 7-10V6l-7-3Z"/>',
  file: '<path d="M6 3h8l4 4v14H6V3Zm8 0v4h4M9 12h6M9 16h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.500 4-6.500 8-6.500s7 2 8 6.500"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  play: '<path d="M7 5v14l12-7L7 5Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.500"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v5h5"/>',
  split: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/>',
  single: '<rect x="3" y="5" width="18" height="14" rx="2"/>',
  code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 5l-4 14"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  cube: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9L12 3Zm-8 4.500 8 4.500 8-4.500M12 12v9"/>',
  chart: '<path d="M4 20h16M7 16v-5M12 16V5M17 16v-8"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4V5Z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.800c.400.400.500.900.500 1.700h6c0-.800.100-1.300.500-1.700A6 6 0 0 0 12 3Z"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  star: '<path d="m12 4 2.400 5 5.600.700-4.100 3.800 1.100 5.500L12 16.300 7 19l1.100-5.500L4 9.700 9.600 9 12 4Z"/>',
  download: '<path d="M12 4v11m-4.500-4L12 15.500 16.500 11M5 20h14"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  warning: '<path d="M12 4 2.500 20h19L12 4Zm0 6v4M12 17h.010"/>',
  pin: '<path d="M9 4h6l-1 6 3 4H7l3-4-1-6ZM12 14v6"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.500"/><path d="m5 18 5-5 3 3 3-4 5 6"/>',
  server: '<rect x="4" y="4" width="16" height="7" rx="1.500"/><rect x="4" y="13" width="16" height="7" rx="1.500"/><path d="M8 7.500h.010M8 16.500h.010"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  logout: '<path d="M14 4H5v16h9M10 12h10m-3.500-4 4 4-4 4"/>',
  satellite: '<path d="m9 9 6 6M7 3l4 4-4 4-4-4 4-4Zm10 10 4 4-4 4-4-4 4-4ZM12 12l4-4M5 15a4 4 0 0 0 4 4"/>',
  telescope: '<path d="m3 12 13-6 3 6-13 5-3-5Zm8 3-3 6m3-6 4 6"/>',
  rover: '<path d="M5 14V9h10l4 5H5Z"/><circle cx="8" cy="17" r="2.500"/><circle cx="16" cy="17" r="2.500"/><path d="M8 9V5h3"/>',
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PATHS[name] ?? ""}</svg>`;
}

export function drawIcons(root = document) {
  for (const slot of root.querySelectorAll("[data-icon]")) slot.innerHTML = icon(slot.dataset.icon);
}
