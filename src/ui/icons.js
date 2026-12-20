const paths = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  motion: '<path d="M3 15c3-6 5-6 8 0s5 6 10-6"/>',
  zap: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  wave: '<path d="M2 12c4 0 3-7 7-7s3 14 7 14 3-7 6-7"/>',
  grid: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
  upload:
    '<path d="M12 16V3m-5 5 5-5 5 5M5 14v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  fullscreen: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  exitFullscreen: '<path d="M3 9h6V3m12 6h-6V3M9 21v-6H3m12 6v-6h6"/>',
  focus: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h8v8H8z"/>',
  transparency: '<path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18m6-18v18" stroke-width="1.5"/><path d="M6 6h.1m12 0h.1m-6 6h.1M6 18h.1m12 0h.1" stroke-width="4"/>',
  compare: '<path d="M12 3v18M8 5H3v14h5m8-14h5v14h-5"/>',
  mask: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  pan: '<path d="M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m4 4 3 3 3-3m4-4 3-3-3-3"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 13h.1m4 0h.1m4 0h.1m4 0h.1M8 16h8"/>',
  undo: '<path d="M3 9h11a7 7 0 0 1 0 14M3 9l5-5M3 9l5 5"/>',
  redo: '<path d="M21 9H10a7 7 0 0 0 0 14m11-14-5-5m5 5-5 5"/>',
  shuffle:
    '<path d="m18 3 3 3-3 3M3 18 16 6h5M3 6l5 5m5 2 5 5h3m-3-3 3 3-3 3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  spark:
    '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
};
export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name] || paths.spark}</svg>`;
