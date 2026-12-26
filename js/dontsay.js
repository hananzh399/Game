'use strict';

/* ===== Don't Say It =====
   One route (#dontsay). Each turn: pass → card → play → (who | timeup) → board.
   One round means every player explains once. */
const DontSay = (() => {
  
  let match = null;
  let timer = null;
  let deck = [];

  const body = () => document.getElementById('dontsay-body');
  const explainer = () => esc(match.players[match.turn]);
  const taboo = () => `<p class="note">Don’t say these</p>
    <ul class="words taboo">${match.card.forbidden.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`;

  function start({ players, rounds, talkSeconds }) {
    match = { players: [...players], rounds, talkSeconds, round: 1, turn: 0, totals: players.map(() => 0) };
    deck = [];
    newTurn();
  }

  function newTurn() {
    if (!deck.length) deck = shuffle([...CONTENT.dontSay]);
    Object.assign(match, { card: deck.pop(), left: match.talkSeconds, message: '', phase: 'pass' });
  }

  const views = {
    pass: () => passView(match.players[match.turn],
      `Round ${match.round} of ${match.rounds}. Only you may see the next screen.`, 'card'),

    card: () => `
      <h2 tabindex="-1">Your secret word</h2>
      <p class="secret">${esc(match.card.word)}</p>
      ${taboo()}
      ${actionButton('play', `Start ${match.left}-second timer`)}`,

    play: () => `
      <div class="big-timer" id="talk-time" role="timer">${match.left}</div>
      <h2 tabindex="-1" class="target">${esc(match.card.word)}</h2>
      ${taboo()}
      ${actionButton('guessed', '✓ Guessed')}
      <div class="tools">
        <button class="chip" type="button" data-action="skip">Skip word</button>
        <button class="chip" type="button" data-action="foul">🚫 Forbidden word said</button>
      </div>`,

    timeup: () => `
      <div class="pass"><span aria-hidden="true">⏰</span><h2 tabindex="-1">Time’s up!</h2>
        <p>Was “${esc(match.card.word)}” guessed before the buzzer?</p></div>
      ${actionButton('guessed', '✓ Guessed')}
      ${actionButton('skip', 'Not guessed')}`,

    who: () => `
      <h2 tabindex="-1">Who guessed it?</h2>
      <p>The guesser gets 1 point and ${explainer()} gets 2.</p>
      ${match.players.map((name, i) => (i === match.turn ? ''
        : `<button class="btn" type="button" data-action="point" data-index="${i}">${esc(name)}</button>`)).join('')}`,

    board: () => `<p class="note">${match.message}</p>${boardView(match)}`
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

  function startTimer() {
    setPhase('play');
    const end = Date.now() + match.left * 1000;
    timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (left === match.left) return;
      match.left = left;
      if (!left) {
        playSound(220, 0.7);
        setPhase('timeup');
        return;
      }
      const display = document.getElementById('talk-time');
      display.textContent = left;
      display.classList.toggle('urgent', left <= 10);
      if (left <= 5) playSound(880);
    }, 200);
  }

  function endTurn(message) {
    match.message = message;
    match.turn = (match.turn + 1) % match.players.length;
    if (match.turn === 0) match.round += 1;
    if (match.round > match.rounds) recordResult('Don’t Say It', match.players, match.totals);
    setPhase('board');
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'card': setPhase('card'); break;
      case 'play': startTimer(); break;
      case 'guessed': setPhase('who'); break;
      case 'skip': endTurn(`“${esc(match.card.word)}” wasn’t guessed. No points.`); break;
      case 'foul': if (confirmed(el, 'Tap again: no points')) endTurn('A forbidden word was said. No points.'); break;
      case 'point': {
        const guesser = Number(el.dataset.index);
        match.totals[guesser] += 1;
        match.totals[match.turn] += 2;
        endTurn(`“${esc(match.card.word)}” was guessed by ${esc(match.players[guesser])}!`);
        break;
      }
      case 'continue': newTurn(); setPhase('pass'); break;
      case 'again': start(match); setPhase('pass'); break;
      case 'quit': if (confirmed(el, 'Tap again to quit')) { match = null; location.hash = 'home'; } break;
    }
  }

  /** Leaving mid-turn hides the card; the same card and remaining time are kept. */
  function leave() {
    clearInterval(timer);
    if (!match) return;
    if (match.phase === 'card' || match.phase === 'play') match.phase = 'pass';
    body().innerHTML = '';
  }

  return { start, leave, render, handleClick, hasMatch: () => match !== null };
})();
