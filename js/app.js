'use strict';

/* ===== Game data ===== */
const GAMES = [
  { id: 'draw', name: 'Draw & Guess', emoji: '🎨', color: '#ffd23f', players: '2–10 players',
    rules: 'One player secretly draws a word, then everyone else takes a private guess. A round ends when every player has drawn.' },
  { id: 'memory', name: 'Memory Master', emoji: '🧠', color: '#5ee6c5', players: '2–10 players',
    rules: 'Memorize a list of words together, then take turns typing the ones you remember. One point per correct word.' },
  { id: 'dontsay', name: "Don't Say It", emoji: '🤐', color: '#ff9f6b', players: '2–10 players',
    rules: 'Explain your secret word without saying the forbidden words. A round ends when every player has explained.' },
  { id: 'rather', name: 'Who Would Rather?', emoji: '🤔', color: '#8ecbff', players: '3–10 players',
    rules: 'Everyone secretly picks a player for each question. Vote with the crowd to score a point.' },
  { id: 'roulette', name: 'Challenge Roulette', emoji: '🎡', color: '#ff9ad5', players: '2–10 players',
    rules: 'Spin to pick a player, who gets a secret challenge. The group decides if it was completed.' }
];

/* ===== Current game setup (memory only) ===== */
const MAX_PLAYERS = 10;
const MAX_ROUNDS = 10;
const state = { gameId: null, players: [], rounds: 3, level: 'medium', seconds: 20, drawSeconds: 90, talkSeconds: 60 };

const currentGame = () => GAMES.find((g) => g.id === state.gameId);
const minPlayers = () => (state.gameId === 'rather' ? 3 : 2);
const clean = (name) => name.trim().replace(/\s+/g, ' ');

/** Returns an error message, or '' if the name is valid. */
function nameError(name, ignoreIndex = -1) {
  const value = clean(name).toLowerCase();
  if (!value) return 'Enter a name.';
  const taken = state.players.some((p, i) => i !== ignoreIndex && clean(p).toLowerCase() === value);
  return taken ? 'That name is already taken.' : '';
}

const ENGINES = { memory: Memory, draw: Draw, dontsay: DontSay, rather: Rather, roulette: Roulette }; // playable games

/* ===== Settings (saved in localStorage) ===== */
const STORAGE_KEY = 'partyplay.settings';

function loadSettings() {
  const defaults = {
    muted: false,
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  };
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return defaults;
  }
}

function saveSettings() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage blocked */ }
}

const settings = loadSettings();

/* ===== Sound (Web Audio, no audio files) ===== */
let audioCtx;

function playSound(freq = 520, duration = 0.12) {
  if (settings.muted) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audioCtx ??= new Ctx();
  audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const now = audioCtx.currentTime;
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + duration);
  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

/* ===== UI ===== */
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  $('#set-sound').checked = !settings.muted;
  $('#set-dark').checked = settings.theme === 'dark';
}

function updateSetting(key, value) {
  settings[key] = value;
  saveSettings();
  applySettings();
  playSound();
}

function renderGames(list) {
  GAMES.forEach((game) => {
    const item = document.createElement('li');
    item.innerHTML = `<button type="button" class="game" data-go="game-${game.id}" style="--color:${game.color}">
      <span class="emoji" aria-hidden="true">${game.emoji}</span><strong>${game.name}</strong></button>`;
    list.append(item);
  });
}

/* ===== Player setup ===== */
function avatar(index) {
  const el = document.createElement('span');
  el.className = 'avatar';
  el.style.setProperty('--color', GAMES[index % GAMES.length].color);
  el.textContent = index + 1;
  return el;
}

/** Marks invalid names without rebuilding the list, so typing keeps focus. */
function validatePlayers() {
  let message = '';
  $$('#player-list input').forEach((input, i) => {
    const error = nameError(state.players[i], i);
    input.setAttribute('aria-invalid', Boolean(error));
    if (error) message ||= `Player ${i + 1}: ${error}`;
  });
  $('#start-error').textContent = message;
  return !message;
}

function renderSetup() {
  const count = state.players.length;
  const full = count >= MAX_PLAYERS;

  $('#player-list').replaceChildren(...state.players.map((name, i) => {
    const item = document.createElement('li');
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', value: name, maxLength: 16, ariaLabel: `Name of player ${i + 1}` });
    input.addEventListener('input', () => { state.players[i] = input.value; validatePlayers(); });
    input.addEventListener('change', () => { state.players[i] = input.value = clean(input.value); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });

    const remove = document.createElement('button');
    Object.assign(remove, { type: 'button', className: 'icon-btn', textContent: '✕', ariaLabel: `Remove ${name || 'player'}` });
    remove.addEventListener('click', () => {
      state.players.splice(i, 1);
      $('#add-error').textContent = '';
      renderSetup();
    });

    item.append(avatar(i), input, remove);
    return item;
  }));

  $('#setup-info').textContent = `${currentGame().name}: ${count} of ${MAX_PLAYERS} players (minimum ${minPlayers()})`;
  $('#new-name').disabled = $('#btn-add').disabled = full;
  $('#new-name').placeholder = full ? 'The party is full' : 'Player name';
  $('#memory-options').hidden = state.gameId !== 'memory';
  $('#draw-options').hidden = state.gameId !== 'draw';
  $('#talk-options').hidden = state.gameId !== 'dontsay';
  $('#rounds').textContent = state.rounds;
  $('#rounds-down').disabled = state.rounds <= 1;
  $('#rounds-up').disabled = state.rounds >= MAX_ROUNDS;
  validatePlayers();
}

function addPlayer(event) {
  event.preventDefault();
  if (state.players.length >= MAX_PLAYERS) return;
  const input = $('#new-name');
  const error = nameError(input.value);
  $('#add-error').textContent = error;
  if (!error) {
    state.players.push(clean(input.value));
    input.value = '';
    renderSetup();
    playSound(660);
  }
  input.focus();
}

function changeRounds(step) {
  state.rounds = Math.min(MAX_ROUNDS, Math.max(1, state.rounds + step));
  renderSetup();
}

function startGame() {
  if (!contentReady) {
    $('#start-error').textContent = 'Game content isn’t loaded. See the message on the home screen.';
    return;
  }
  if (!validatePlayers()) return;
  if (state.players.length < minPlayers()) {
    $('#start-error').textContent = `Add at least ${minPlayers()} players to start.`;
    return;
  }
  state.players = state.players.map(clean);
  ENGINES[state.gameId].start(state);
  goTo(state.gameId);
}

function renderRecords() {
  const records = loadRecords();
  $('#records').replaceChildren(...(records.length ? records : [null]).map((r) => {
    const item = document.createElement('li');
    item.textContent = r ? `${r.date}, ${r.game}: ${r.winners} (${r.score} pts)` : 'Finish a game to see its winner here.';
    return item;
  }));
  $('#btn-clear').hidden = !records.length;
}

/* ===== Navigation (URL hash, so the phone's Back button works) ===== */
let depth = history.state?.depth ?? 0; // screens opened inside the app
let lastGame = null;

function showScreen() {
  const route = location.hash.slice(1);
  const [page, id] = route.split('-');
  const game = GAMES.find((g) => g.id === id);
  let name = ['games', 'settings'].includes(route) ? route : 'home';
  if (game && (page === 'game' || page === 'setup')) name = page;

  if (game) {
    state.gameId = game.id;
  }
  if (ENGINES[route]) {
    if (!ENGINES[route].hasMatch()) {
      history.replaceState(history.state, '', '#home');
      showScreen();
      return;
    }
    name = route;
    lastGame = route;
  }
  Object.entries(ENGINES).forEach(([id, engine]) => (id === route ? engine.render() : engine.leave()));
  if (name === 'setup') {
    $('#add-error').textContent = '';
    renderSetup();
  }

  if (game) {
    $('#game-banner').style.setProperty('--color', game.color);
    $('#game-emoji').textContent = game.emoji;
    $('#game-name').textContent = game.name;
    $('#game-players').textContent = game.players;
    $('#game-rules').textContent = game.rules;
  }

  const canResume = Boolean(lastGame && ENGINES[lastGame].hasMatch());
  $('#btn-resume').hidden = !canResume;
  if (canResume) {
    $('#btn-resume').dataset.go = lastGame;
    $('#btn-resume').textContent = `↩ Return to ${GAMES.find((g) => g.id === lastGame).name}`;
  }
  if (name === 'settings') renderRecords();

  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  window.scrollTo(0, 0);
  $(`#screen-${name}`).querySelector('h1, h2').focus({ preventScroll: true });
}

function goTo(route) {
  location.hash = route;
}

function goBack() {
  if (depth > 0) {
    history.back();
  } else {
    location.hash = 'home'; // opened directly on an inner screen
  }
}

/* ===== Events ===== */
document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  playSound();
  if (button.classList.contains('back')) goBack();
  else if (button.dataset.go) goTo(button.dataset.go);
});

$('#btn-setup').addEventListener('click', () => goTo(`setup-${state.gameId}`));
$('#add-form').addEventListener('submit', addPlayer);
$('#rounds-down').addEventListener('click', () => changeRounds(-1));
$('#rounds-up').addEventListener('click', () => changeRounds(1));
$('#btn-start').addEventListener('click', startGame);
$('#level').addEventListener('change', (e) => { state.level = e.target.value; });
$('#seconds').addEventListener('change', (e) => { state.seconds = Number(e.target.value); });
$('#screen-memory').addEventListener('click', Memory.handleClick);
$('#screen-memory').addEventListener('keydown', Memory.handleKey);
$('#draw-seconds').addEventListener('change', (e) => { state.drawSeconds = Number(e.target.value); });
$('#screen-draw').addEventListener('click', Draw.handleClick);
$('#talk-seconds').addEventListener('change', (e) => { state.talkSeconds = Number(e.target.value); });
$('#screen-dontsay').addEventListener('click', DontSay.handleClick);
$('#screen-rather').addEventListener('click', Rather.handleClick);
$('#screen-roulette').addEventListener('click', Roulette.handleClick);
$('#set-sound').addEventListener('change', (e) => updateSetting('muted', !e.target.checked));
$('#set-dark').addEventListener('change', (e) => updateSetting('theme', e.target.checked ? 'dark' : 'light'));
window.addEventListener('hashchange', () => {
  // Remember how deep each history entry is, so both Back buttons stay in step
  if (history.state?.depth === undefined) history.replaceState({ depth: depth + 1 }, '');
  depth = history.state.depth;
  showScreen();
});
$('#btn-clear').addEventListener('click', (e) => {
  if (!confirmed(e.target, 'Tap again to clear')) return;
  try { localStorage.removeItem(RECORDS_KEY); } catch { /* storage blocked */ }
  renderRecords();
});

/* ===== Init ===== */
history.replaceState({ depth }, '');
$$('.games').forEach(renderGames);
applySettings();
showScreen();
loadContent().catch((error) => { $('#load-error').textContent = error.message; });
