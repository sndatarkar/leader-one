// Creater's plain rules. The screen and the server both use these, so this file loads nothing.
export const LIMITS = { title: 300, text: 5000, pages: 200 }; // letters of new words, and pages read in one shift
export const RANKS = { 1: 'Now', 2: 'Soon', 3: 'Some' };
// Each state with its word on the screen and its icon. onway comes with pull requests, in phase 2
export const STATES = {
  found: { word: 'Found', icon: 'Search' }, ready: { word: 'Waits for you', icon: 'Time' }, approved: { word: 'Approved', icon: 'Done' }, onway: { word: 'On its way', icon: 'Link' },
  looking: { word: 'Being looked at', icon: 'Show' }, fixed: { word: 'Fixed', icon: 'Done' }, failed: { word: "Didn't work", icon: 'Warning' }, no: { word: 'No', icon: 'Close' }, later: { word: 'Later', icon: 'Date' },
};
// The form two texts are compared in: small letters, single spaces, straight marks
export const plainWords = (v) => String(v ?? '').normalize('NFC').replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
export const sameWords = (a, b) => plainWords(a) === plainWords(b);
