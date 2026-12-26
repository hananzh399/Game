'use strict';

/* ===== Challenge Roulette =====
   One route (#roulette). Each turn: spin → pass → category → card → judge → board.
   One round means every player gets one turn, in random order. */
const Roulette = (() => {
  const COLORS = ['#ffd23f', '#5ee6c5', '#ff9f6b', '#8ecbff', '#ff9ad5'];

  let match = null;
  let spinTimeout = null;
  let decks = {};

  const body = () => document.getElementById('roulette-body');
  const player = () => esc(match.players[match.current]);
  const points = () => (match.swapped ? 1 : 2);

  function start({ players, rounds }) {
    match = { players: [...players], rounds, round: 1, totals: players.map(() => 0), waiting: players.map((_, i) => i) };
    decks = {};
    newTurn();
  }

  function newTurn() {
    if (!match.waiting.length) match.waiting = match.players.map((_, i) => i);
    Object.assign(match, { current: null, category: '', challenge: '', swapped: false, phase: 'spin' });
  }

  function drawChallenge(category) {
    if (!decks[category]?.length) decks[category] = shuffle([...CONTENT.challenges[category]]);
    match.category = category;
    match.challenge = decks[category].pop();
  }

  function wheel() {
    const slice = 360 / match.players.length;
    const color = (i) => (i === match.players.length - 1 && i % COLORS.length === 0 ? COLORS[2] : COLORS[i % COLORS.length]);
    const fill = match.players.map((_, i) => `${color(i)} ${i * slice}deg ${(i + 1) * slice}deg`).join(', ');
    return `<div class="wheel-wrap"><div class="wheel" style="background:conic-gradient(${fill})">${match.players
      .map((name, i) => `<div class="label" style="rotate:${(i + 0.5) * slice}deg"><span>${esc(name)}</span></div>`).join('')}</div></div>`;
  }

  const views = {
    spin: () => `
      <h2 tabindex="-1">Round ${match.round} of ${match.rounds}</h2>
      ${wheel()}
      ${actionButton('spin', 'Spin the wheel')}`,

    pass: () => passView(match.players[match.current], 'The wheel chose you! Everyone else, look away.', 'choose'),

    category: () => `
      <h2 tabindex="-1">${player()}, pick a category</h2>
      ${[...Object.keys(CONTENT.challenges), '🎲 Surprise me'].map((c) =>
        `<button class="btn" type="button" data-action="category" data-category="${esc(c)}">${esc(c)}</button>`).join('')}`,

    card: () => `
      <h2 tabindex="-1">Your secret challenge</h2>
      <p class="note">${esc(match.category)}, worth ${points()} ${points() === 1 ? 'point' : 'points'}</p>
      <p class="question">${esc(match.challenge)}</p>
      ${actionButton('show', 'Ready: show the group')}
      ${match.swapped ? '' : actionButton('swap', 'Swap challenge (worth 1 point)')}
      <button class="chip" type="button" data-action="skip">Skip turn (0 points)</button>`,

    judge: () => `
      <h2 tabindex="-1">${player()}’s challenge</h2>
      <p class="question">${esc(match.challenge)}</p>
      <p>Group, was it completed?</p>
      ${actionButton('done', `✓ Completed (+${points()})`)}
      ${actionButton('failed', '✗ Not completed')}
      <button class="chip" type="button" data-action="skip">Skip challenge</button>`,

    board: () => boardView(match)
  };

  function render() {
    const over = match.phase === 'board' && match.round > match.rounds;
    body().innerHTML = views[match.phase]() + (over ? '' : '<button class="link" type="button" data-action="quit">Quit game</button>');
  }

  function setPhase(phase) {
    match.phase = phase;
    render();
    window.scrollTo(0, 0);
    body().querySelector('h2').focus({ preventScroll: true });
  }

  function spin(button) {
    button.disabled = true;
    match.current = match.waiting[Math.floor(Math.random() * match.waiting.length)];
    const slice = 360 / match.players.length;
    const jitter = (Math.random() - 0.5) * slice * 0.7;
    const disc = body().querySelector('.wheel');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    disc.offsetWidth; // force a reflow so the transition runs
    disc.style.transform = `rotate(${5 * 360 - (match.current + 0.5) * slice + jitter}deg)`;
    spinTimeout = setTimeout(() => {
      playSound(660, 0.4);
      body().querySelector('h2').textContent = `It’s ${match.players[match.current]}!`;
      spinTimeout = setTimeout(() => setPhase('pass'), 1200);
    }, reduced ? 100 : 4100);
  }

  function endTurn(score) {
    match.totals[match.current] += score;
    match.waiting = match.waiting.filter((i) => i !== match.current);
    if (!match.waiting.length) match.round += 1;
    if (match.round > match.rounds) recordResult('Challenge Roulette', match.players, match.totals);
    setPhase('board');
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'spin': spin(el); break;
      case 'choose': setPhase('category'); break;
      case 'category': {
        const all = Object.keys(CONTENT.challenges);
        const picked = el.dataset.category;
        drawChallenge(CONTENT.challenges[picked] ? picked : all[Math.floor(Math.random() * all.length)]);
        setPhase('card');
        break;
      }
      case 'swap': match.swapped = true; drawChallenge(match.category); setPhase('card'); break;
      case 'show': setPhase('judge'); break;
      case 'done': endTurn(points()); break;
      case 'failed': endTurn(0); break;
      case 'skip': if (confirmed(el, 'Tap again to skip')) endTurn(0); break;
      case 'continue': newTurn(); setPhase('spin'); break;
      case 'again': start(match); setPhase('spin'); break;
      case 'quit': if (confirmed(el, 'Tap again to quit')) { match = null; location.hash = 'home'; } break;
    }
  }

  /** Leaving cancels a spin and hides a private challenge. */
  function leave() {
    clearTimeout(spinTimeout);
    if (!match) return;
    if (match.phase === 'category' || match.phase === 'card') match.phase = 'pass';
    body().innerHTML = '';
  }

  return { start, leave, render, handleClick, hasMatch: () => match !== null };
})();
