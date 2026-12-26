'use strict';

/* ===== Game content, loaded from the data folder ===== */
const CONTENT = {};
let contentReady = false;

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isTextList = (v, min = 1) => Array.isArray(v) && v.length >= min && v.every(isText);

// key: [file, validity check, what the file must contain]
const SOURCES = {
  memory: ['memory-words', (d) => isTextList(d, 15) && new Set(d.map((w) => w.trim().toLowerCase())).size >= 15,
    'a list of at least 15 different words'],
  draw: ['draw-words', (d) => isTextList(d), 'a list of words'],
  dontSay: ['dont-say-cards', (d) => Array.isArray(d) && d.length > 0 && d.every((c) => c && isText(c.word) && isTextList(c.forbidden)),
    'a list of cards, each with "word" and a "forbidden" list'],
  rather: ['would-rather-questions', (d) => isTextList(d), 'a list of questions'],
  challenges: ['challenges', (d) => d && !Array.isArray(d) && Object.keys(d).length > 0 && Object.values(d).every((list) => isTextList(list)),
    'categories, each with a list of challenges']
};

async function loadContent() {
  if (location.protocol === 'file:') {
    throw new Error('Games can’t load from a double-clicked file. Run a local server or host the folder (see README.md).');
  }
  await Promise.all(Object.entries(SOURCES).map(async ([key, [file, isValid, expected]]) => {
    const path = `data/${file}.json`;
    let data;
    try {
      const response = await fetch(path, { cache: 'no-cache' }); // show edits straight away
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = await response.json();
    } catch (error) {
      throw new Error(`Couldn’t load ${path}: ${error.message}`);
    }
    if (!isValid(data)) throw new Error(`${path} must contain ${expected}.`);
    CONTENT[key] = data;
  }));
  // Memory answers are compared in lower case, without repeats
  CONTENT.memory = [...new Set(CONTENT.memory.map((w) => w.trim().toLowerCase()))];
  contentReady = true;
}
