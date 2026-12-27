'use strict';
/* Imposter Party: setup → deal → discuss → vote → reveal → guess → result */
const AVATARS = ['🦊', '🐼', '🦁', '🐸', '🐵', '🐯', '🐨', '🐙', '🦉', '🐺', '🐰', '🐲'];
const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const shuffle = (list) => {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
};
const store = {
  get: (k, fallback) => { try { return JSON.parse(localStorage.getItem(`imposter.${k}`)) ?? fallback; } catch { return fallback; } },
  set: (k, v) => { try { localStorage.setItem(`imposter.${k}`, JSON.stringify(v)); } catch { /* blocked */ } }
};
let text, categories = [], words = [], lang = store.get('lang', 'en'), game, timer;
const used = new Set(); // no repeated words in this session
const t = (key) => text[lang][key];
const say = (w) => esc(w[lang] || w.en);

/* Every screen is a title, some HTML and buttons with handlers. */
function screen(html, handlers = {}) {
  clearInterval(timer);
  app.innerHTML = `<div class="stack">${html}</div>`;
  app.querySelectorAll('[data-do]').forEach((el) => {
    el.onclick = () => { Sound.unlock(); handlers[el.dataset.do](el.dataset.value); };
  });
  window.scrollTo(0, 0);
}
const btn = (action, label, value = '', cls = 'big') => `<button class="${cls}" data-do="${action}" data-value="${value}">${label}</button>`;
const passTo = (i, then) => screen(`<p>${t('pass')}</p><div class="card">${AVATARS[i]}<br>${esc(game.names[i])}</div>${btn('go', t('next'))}`, { go: then });

/* ----- Setup ----- */
function setup() {
  const saved = store.get('setup', { names: 'Ali\nSara\nBilal', imposters: 1, mode: 'random', category: 'random', difficulty: 0, seconds: 120, rounds: 3, custom: '' });
  const select = (id, options) => `<label>${t(id)}<select id="${id}">${options.map(([v, l]) =>
    `<option value="${v}"${String(saved[id]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const number = (id, min, max) => `<label>${t(id === 'seconds' ? 'timer' : id)}<input id="${id}" type="number" min="${min}" max="${max}" value="${saved[id]}"></label>`;
  screen(`<h1>🕵️ ${t('title')}</h1>
    <label>${t('players')}<textarea id="names" rows="5" dir="auto">${esc(saved.names)}</textarea></label>
    ${number('imposters', 1, 5)}
    ${select('mode', ['random', 'none', 'similar', 'different'].map((m) => [m, t(m)]))}
    ${select('category', [['random', t('random')], ...categories.map((c) => [c.key, say(c)]), ['custom', t('custom')]])}
    ${select('difficulty', ['any', 'easy', 'medium', 'hard'].map((d, i) => [i, t(d)]))}
    ${number('seconds', 30, 300)}${number('rounds', 1, 20)}
    <label>${t('customHelp')}<textarea id="custom" rows="3" dir="auto">${esc(saved.custom)}</textarea></label>
    <p class="error" id="error" role="alert"></p>${btn('start', t('start'))}`, { start });
}

function readSetup() {
  const value = (id) => document.getElementById(id).value;
  const clamp = (id, min, max) => Math.min(max, Math.max(min, Math.round(Number(value(id))) || min));
  return { names: value('names'), mode: value('mode'), category: value('category'), difficulty: Number(value('difficulty')),
    imposters: clamp('imposters', 1, 5), seconds: clamp('seconds', 30, 300), rounds: clamp('rounds', 1, 20), custom: value('custom') };
}

function start() {
  const options = readSetup();
  store.set('setup', options);
  const names = options.names.split('\n').map((n) => n.trim()).filter(Boolean);
  if (names.length < 3 || names.length > 12 || new Set(names.map((n) => n.toLowerCase())).size !== names.length) {
    document.getElementById('error').textContent = t('badPlayers');
    return;
  }
  // Imposters must stay a minority
  const count = Math.min(options.imposters, Math.floor((names.length - 1) / 2));
  game = { ...options, names, count, round: 1, scores: names.map(() => 0) };
  newRound();
}

/* ----- Words ----- */
function customWords() {
  return game.custom.split('\n').map((line) => line.split(/[,،]/).map((s) => s.trim())).filter((p) => p[0])
    .map(([word, similar]) => ({ id: `custom-${word.toLowerCase()}`, category: 'custom', en: word, similar: similar ? { en: similar } : null }));
}

function pickWord(mode) {
  const all = game.category === 'custom' ? customWords() : words;
  const pool = all.filter((w) => !used.has(w.id) &&
    (game.category === 'random' || w.category === game.category) &&
    (!game.difficulty || game.category === 'custom' || w.difficulty === game.difficulty) &&
    (mode !== 'similar' || w.similar));
  const word = shuffle(pool)[0];
  if (!word) return null;
  let other = null;
  if (mode === 'similar') other = word.similar;
  if (mode === 'different') other = shuffle(words.filter((w) => w.category !== word.category && !used.has(w.id)))[0];
  if (mode === 'different' && !other) return null;
  used.add(word.id);
  if (other?.id) used.add(other.id);
  return { word, other };
}

function newRound() {
  const mode = game.mode === 'random' ? shuffle(['none', 'similar', 'different'])[0] : game.mode;
  const picked = pickWord(mode);
  if (!picked) {
    setup();
    document.getElementById('error').textContent = t('noWords');
    return;
  }
  const imposters = shuffle(game.names.map((_, i) => i)).slice(0, game.count);
  Object.assign(game, picked, { activeMode: mode, imposterIds: imposters });
  deal(0);
}

/* ----- Secret cards ----- */
function deal(i) {
  const total = game.names.length;
  const last = i === total - 1;
  screen(`<p class="progress">${t('progress').replace('{n}', i + 1).replace('{m}', total)}</p>
    <div class="bar"><b style="width:${(i + 1) / total * 100}%"></b></div>
    <h1>${AVATARS[i]} ${esc(game.names[i])}</h1>
    <div class="deck"><button class="flip" id="card" aria-label="${t('swipe')}">
      <span class="face back">🕵️<small>${t('title')}</small></span><span class="face front" id="secret"></span></button></div>
    <p class="hint" id="hint">${t('swipe')}</p>
    <div id="after" hidden>${btn('next', t(last ? 'ready' : 'nextPlayer'))}</div>`,
  { next: () => { Sound.swoosh(); if (last) discuss(); else deal(i + 1); } }); // a new screen destroys the old card

  const card = document.getElementById('card');
  let from = null;
  const open = () => {
    if (card.classList.contains('open')) return;
    const imposter = game.imposterIds.includes(i);
    // The word only enters the page once this player opens the card
    document.getElementById('secret').innerHTML = imposter && game.activeMode === 'none'
      ? t('youImposter') : `<small>${t('word')}</small><strong>${say(imposter ? game.other : game.word)}</strong>`;
    card.style.translate = '';
    card.classList.add('open');
    Sound.flip();
    document.getElementById('hint').hidden = true;
    document.getElementById('after').hidden = false;
  };
  card.onpointerdown = (e) => { Sound.unlock(); from = e.clientY; card.setPointerCapture(e.pointerId); };
  card.onpointermove = (e) => {
    if (from === null || card.classList.contains('open')) return;
    const dy = Math.min(0, e.clientY - from);
    card.style.translate = `0 ${Math.max(dy, -120)}px`;
    if (dy < -70) open();
  };
  card.onpointerup = card.onpointercancel = () => { from = null; card.style.translate = ''; };
  card.onclick = (e) => { if (e.detail === 0) { Sound.unlock(); open(); } }; // keyboard and screen readers
}

/* ----- Discussion and voting ----- */
function discuss() {
  const end = Date.now() + game.seconds * 1000;
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const vote = () => startVote(game.names.map((_, i) => i), game.count, []);
  screen(`<h2>${t('discuss')}</h2><div class="clock" id="clock">${clock(game.seconds)}</div>${btn('vote', t('vote'))}`, { vote });
  let shown = game.seconds;
  timer = setInterval(() => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (left === shown) return;
    shown = left;
    document.getElementById('clock').textContent = clock(left);
    if (left <= 5) Sound.tick();
    if (!left) vote();
  }, 200);
}

/* candidates: who can receive votes; places: how many to accuse; accused: already decided */
function startVote(candidates, places, accused, revoted = false) {
  const votes = [];
  const ask = (voter) => {
    if (voter === game.names.length) return tally(candidates, places, accused, votes, revoted);
    passTo(voter, () => screen(`<h2>${esc(game.names[voter])}, ${t('whom')}</h2>` +
      candidates.filter((c) => c !== voter).map((c) => btn('pick', esc(game.names[c]), c, '')).join(''),
    { pick: (c) => { votes[voter] = Number(c); ask(voter + 1); } }));
  };
  ask(0);
}

function tally(candidates, places, accused, votes, revoted) {
  const count = (c) => votes.filter((v) => v === c).length;
  const ranked = [...candidates].sort((a, b) => count(b) - count(a));
  const cutoff = count(ranked[places - 1]);
  const sure = ranked.filter((c) => count(c) > cutoff);
  const tied = ranked.filter((c) => count(c) === cutoff);
  if (!revoted) {
    game.votes = votes; // first-round votes decide the voters' points
    if (sure.length + tied.length > places) {
      const again = () => startVote(tied, places - sure.length, [...accused, ...sure], true);
      return screen(`<h2>${t('revote')}</h2>${btn('go', t('next'))}`, { go: again });
    }
  }
  // A second tie is not broken: the tied players go free
  const final = [...accused, ...sure, ...(sure.length + tied.length <= places ? tied : [])];
  reveal(final);
}

/* ----- Reveal, final guess, scoring ----- */
async function reveal(accused) {
  screen('');
  game.caught = game.imposterIds.filter((i) => accused.includes(i));
  await cinematicReveal(game.imposterIds.map((i) => ({ name: esc(game.names[i]), avatar: AVATARS[i], caught: accused.includes(i) })), t);
  guess(0, []);
}

function guess(n, right) {
  if (n === game.caught.length) return result(right);
  const i = game.caught[n];
  passTo(i, () => screen(`<h2>${t('guess')}</h2><input id="guess" dir="auto" autocomplete="off">${btn('send', t('submit'))}`, {
    send: () => {
      const typed = document.getElementById('guess').value.trim().toLowerCase();
      const ok = [game.word.en, game.word.ur].some((w) => w && w.toLowerCase() === typed);
      guess(n + 1, [...right, { i, typed, ok }]);
    }
  }));
}

function result(guesses) {
  const escaped = game.imposterIds.filter((i) => !game.caught.includes(i));
  const impostersWin = escaped.length > 0 || guesses.some((g) => g.ok);
  screen(`<h1>${t(impostersWin ? 'impWin' : 'crewWin')}</h1>
    <p>${t('secret')}</p><div class="card">${say(game.word)}</div>
    ${guesses.map((g, n) => `<p>${esc(game.names[g.i])}: “${esc(g.typed)}” ${g.ok ? '✅' : '❌'}</p>
      ${g.ok ? '' : btn('accept', t('overturn'), n, '')}`).join('')}
    ${btn('save', t('next'))}`, {
    accept: (n) => { guesses[n].ok = true; result(guesses); },
    save: () => {
      escaped.forEach((i) => { game.scores[i] += 3; });
      guesses.forEach((g) => { if (g.ok) game.scores[g.i] += 2; });
      game.votes.forEach((target, voter) => {
        if (!game.imposterIds.includes(voter) && game.imposterIds.includes(target)) game.scores[voter] += 1;
      });
      board();
    }
  });
}

function board() {
  const over = game.round >= game.rounds;
  const best = Math.max(...game.scores);
  const winners = game.names.filter((_, i) => game.scores[i] === best).map(esc).join(' & ');
  screen(`<h1>${over ? `🏆 ${t('winner')}: ${winners}` : `${t('rounds')} ${game.round}/${game.rounds}`}</h1>
    ${game.names.map((n, i) => [n, i]).sort((a, b) => game.scores[b[1]] - game.scores[a[1]])
      .map(([n, i]) => `<p>${AVATARS[i]} ${esc(n)}: ${game.scores[i]}</p>`).join('')}
    ${btn('go', t(over ? 'again' : 'nextRound'))}`,
  { go: () => { if (over) return setup(); game.round += 1; newRound(); } });
}

/* ----- Header controls and loading ----- */
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
}
document.getElementById('lang').value = lang;
document.getElementById('lang').onchange = (e) => {
  lang = e.target.value;
  store.set('lang', lang);
  applyLang();
  if (document.getElementById('names')) { store.set('setup', readSetup()); setup(); } // mid-game: applies from the next screen
};
document.getElementById('theme').onclick = () => store.set('light', document.documentElement.classList.toggle('light'));
document.getElementById('mute').onclick = (e) => { e.target.textContent = Sound.toggle() ? '🔇' : '🔊'; };
document.getElementById('music').onclick = (e) => { e.target.classList.toggle('off', Sound.toggleMusic()); };
document.getElementById('volume').oninput = (e) => Sound.setVolume(Number(e.target.value));
document.documentElement.classList.toggle('light', store.get('light', false));

(async function load() {
  const json = async (path) => {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(path);
    return res.json().catch(() => { throw new Error(path); });
  };
  try {
    text = await json('data/i18n.json');
    const keys = await json('data/index.json');
    const files = await Promise.all(keys.map((k) => json(`data/words/${k}.json`)));
    files.forEach((file, n) => {
      categories.push({ key: keys[n], ...file.category });
      words.push(...file.words.map((w) => ({ ...w, category: keys[n] })));
    });
    applyLang();
    setup();
  } catch (error) {
    app.textContent = `Couldn’t load ${error.message}. Run a local server (see README.md), then check that file.`;
  }
})();
