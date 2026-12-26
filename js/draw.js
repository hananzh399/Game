'use strict';

/* ===== Draw & Guess =====
   One route (#draw). Each turn: pass → word → draw → guesspass → guess (per guesser) → reveal.
   One round means every player draws once. */
const Draw = (() => {
  const COLORS = { Black: '#1c1330', Red: '#e5484d', Orange: '#ff8b3d', Yellow: '#ffd23f',
    Green: '#2fb344', Blue: '#2f80ed', Purple: '#8e4ec6', Brown: '#8d5a3b' };
  const SIZE = 600; // internal canvas resolution

  let match = null;
  let timer = null;
  let deck = [];
  let canvas = null;
  let pointer = null; // id of the finger or mouse currently drawing

  const body = () => document.getElementById('draw-body');
  const artist = () => match.players[match.artist];
  const guessers = () => match.players.map((_, i) => (match.artist + 1 + i) % match.players.length).slice(0, -1);
  const guesser = () => match.players[guessers()[match.turn]];
  const simplify = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').replace(/s$/, '');
  const picture = () => `<img class="board" src="${match.image}" alt="The drawing">`;

  function start({ players, rounds, drawSeconds }) {
    match = { players: [...players], rounds, drawSeconds, round: 1, artist: 0, totals: players.map(() => 0) };
    deck = [];
    newTurn();
  }

  function newTurn() {
    if (!deck.length) deck = shuffle([...CONTENT.draw]);
    Object.assign(match, { word: deck.pop(), image: '', left: match.drawSeconds, turn: 0, guesses: [], phase: 'pass' });
  }

  const views = {
    pass: () => passView(artist(), `Round ${match.round} of ${match.rounds}. You’re drawing, so keep the screen to yourself.`, 'word'),

    word: () => `
      <h2 tabindex="-1">Your secret word</h2>
      <p class="secret">${esc(match.word)}</p>
      <p class="note">You have ${match.left} seconds. No letters or numbers in your drawing.</p>
      ${actionButton('draw', 'Start drawing')}`,

    draw: () => `
      <div class="draw-head">
        <h2 tabindex="-1">⏱ <span id="draw-time">${match.left}</span></h2>
        <button class="chip" type="button" data-action="peek">Show word</button>
      </div>
      <canvas class="board" width="${SIZE}" height="${SIZE}" aria-label="Drawing canvas"></canvas>
      <div class="tools">
        <button class="chip" type="button" data-action="pencil" aria-pressed="true">✏️ Pencil</button>
        <button class="chip" type="button" data-action="eraser" aria-pressed="false">🧽 Eraser</button>
        <button class="chip" type="button" data-action="clear">🗑 Clear</button>
      </div>
      <div class="tools">${Object.entries(COLORS).map(([name, value]) => `<button class="swatch" type="button" data-action="color"
        data-color="${value}" style="background:${value}" aria-label="${name}" aria-pressed="${value === match.color}"></button>`).join('')}</div>
      ${actionButton('done', 'I’m done drawing')}`,

    guesspass: () => passView(guesser(), `Time to guess what ${esc(artist())} drew. ${esc(artist())}, don’t give hints!`, 'guess'),

    guess: () => `
      <h2 tabindex="-1">${esc(guesser())}, what is it?</h2>
      ${picture()}
      <input type="text" id="guess" maxlength="30" placeholder="Your guess" aria-label="Your guess"
        autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false">
      ${actionButton('submit', 'Lock my guess')}`,

    reveal: () => `
      <h2 tabindex="-1">It was “${esc(match.word)}”</h2>
      ${picture()}
      <ul class="scores">${match.guesses.map((g, i) => `<li>${esc(match.players[g.who])}: ${esc(g.text || 'no guess')}
        <button class="chip" type="button" data-action="judge" data-index="${i}" aria-pressed="${g.correct}">${g.correct ? '✓ Correct' : 'Count it'}</button></li>`).join('')}</ul>
      <p class="note">Close enough? Tap to count or uncount a guess. A correct guess gives the guesser 2 points and ${esc(artist())} 1.</p>
      ${actionButton('next', 'Save scores')}`,

    board: () => boardView(match)
  };

  function render() {
    const over = match.phase === 'board' && match.round > match.rounds;
    body().innerHTML = views[match.phase]() + (over ? '' : '<button class="link" type="button" data-action="quit">Quit game</button>');
  }

  function setPhase(phase) {
    clearInterval(timer);
    match.phase = phase;
    render();
    window.scrollTo(0, 0);
    body().querySelector('h2').focus({ preventScroll: true });
  }

  /* ----- Canvas (Pointer Events cover mouse, touch and stylus) ----- */
  function setupCanvas() {
    canvas = body().querySelector('canvas');
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineCap = ctx.lineJoin = 'round';
    if (match.image) { // restore after leaving mid-drawing
      const saved = new Image();
      saved.onload = () => ctx.drawImage(saved, 0, 0);
      saved.src = match.image;
    }

    let last;
    const point = (e) => {
      const box = canvas.getBoundingClientRect();
      return [(e.clientX - box.left) * SIZE / box.width, (e.clientY - box.top) * SIZE / box.height];
    };
    const stroke = (to) => {
      ctx.strokeStyle = match.erasing ? '#fff' : match.color;
      ctx.lineWidth = match.erasing ? 40 : 8;
      ctx.beginPath();
      ctx.moveTo(...last);
      ctx.lineTo(...to);
      ctx.stroke();
      last = to;
    };
    const lift = (e) => { if (e.pointerId === pointer) pointer = null; };

    pointer = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (pointer !== null || e.button !== 0) return;
      e.preventDefault();
      pointer = e.pointerId;
      canvas.setPointerCapture(pointer);
      last = point(e);
      stroke(last); // a single tap leaves a dot
    });
    canvas.addEventListener('pointermove', (e) => { if (e.pointerId === pointer) stroke(point(e)); });
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
  }

  function startDrawing() {
    Object.assign(match, { color: COLORS.Black, erasing: false });
    setPhase('draw');
    setupCanvas();
    const end = Date.now() + match.left * 1000;
    timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (left === match.left) return;
      match.left = left;
      document.getElementById('draw-time').textContent = left;
      if (left && left <= 5) playSound(880);
      if (!left) finishDrawing();
    }, 200);
  }

  function finishDrawing() {
    match.image = canvas.toDataURL();
    setPhase('guesspass');
  }

  function selectTool(el) {
    match.erasing = el.dataset.action === 'eraser';
    if (el.dataset.color) match.color = el.dataset.color;
    body().querySelector('[data-action="pencil"]').setAttribute('aria-pressed', !match.erasing);
    body().querySelector('[data-action="eraser"]').setAttribute('aria-pressed', match.erasing);
    body().querySelectorAll('.swatch').forEach((s) => s.setAttribute('aria-pressed', !match.erasing && s.dataset.color === match.color));
  }

  function submitGuess() {
    const text = document.getElementById('guess').value.trim();
    match.guesses.push({ who: guessers()[match.turn], text, correct: simplify(text) === simplify(match.word) });
    match.turn += 1;
    setPhase(match.turn < guessers().length ? 'guesspass' : 'reveal');
  }

  function saveScores() {
    match.guesses.filter((g) => g.correct).forEach((g) => {
      match.totals[g.who] += 2;
      match.totals[match.artist] += 1;
    });
    match.artist = (match.artist + 1) % match.players.length;
    if (match.artist === 0) match.round += 1;
    if (match.round > match.rounds) recordResult('Draw & Guess', match.players, match.totals);
    setPhase('board');
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'word': setPhase('word'); break;
      case 'draw': startDrawing(); break;
      case 'peek': el.textContent = el.textContent === 'Show word' ? match.word : 'Show word'; break;
      case 'pencil': case 'eraser': case 'color': selectTool(el); break;
      case 'clear':
        if (confirmed(el, 'Tap to clear')) {
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, SIZE, SIZE);
        }
        break;
      case 'done': if (confirmed(el, 'Tap again to finish')) finishDrawing(); break;
      case 'guess': setPhase('guess'); break;
      case 'submit': if (confirmed(el, 'Tap again to lock')) submitGuess(); break;
      case 'judge': {
        const guess = match.guesses[el.dataset.index];
        guess.correct = !guess.correct;
        render();
        break;
      }
      case 'next': saveScores(); break;
      case 'continue': newTurn(); setPhase('pass'); break;
      case 'again': start(match); setPhase('pass'); break;
      case 'quit': if (confirmed(el, 'Tap again to quit')) { match = null; location.hash = 'home'; } break;
    }
  }

  /** Leaving mid-turn hides private content; the drawing and remaining time are kept. */
  function leave() {
    clearInterval(timer);
    if (!match) return;
    if (match.phase === 'draw') { match.image = canvas.toDataURL(); match.phase = 'pass'; }
    if (match.phase === 'word') match.phase = 'pass';
    if (match.phase === 'guess') match.phase = 'guesspass';
    body().innerHTML = '';
  }

  return { start, leave, render, handleClick, hasMatch: () => match !== null };
})();
