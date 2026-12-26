'use strict';

/* ===== Memory Master =====
   One route (#memory) with internal phases: intro → show → pass → answer → results → final.
   Answers live only in this module and are never written back to the page. */
const Memory = (() => {
  const LEVELS = { easy: 6, medium: 10, hard: 15 };

  let match = null;
  let timer = null;
  let deck = [];

  const body = () => document.getElementById('memory-body');
  const playerIndex = () => (match.round - 1 + match.turn) % match.players.length; // rotate who starts
  const normalize = (word) => word.trim().toLowerCase();

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  function start({ players, rounds, level, seconds }) {
    match = { players: [...players], rounds, level, seconds, round: 1, totals: players.map(() => 0) };
    deck = [];
    newRound();
  }

  function newRound() {
    const count = LEVELS[match.level];
    if (deck.length < count) deck = shuffle([...CONTENT.memory]);
    Object.assign(match, { words: deck.splice(0, count), turn: 0, answers: [], scores: [], phase: 'intro' });
  }

  function setPhase(phase) {
    stopTimer();
    match.phase = phase;
    render();
    window.scrollTo(0, 0);
    body().querySelector('h2').focus({ preventScroll: true });
  }

  function ranking(scores) {
    return `<ol class="scores">${match.players
      .map((name, i) => ({ name, score: scores[i], total: match.totals[i] }))
      .sort((a, b) => b.score - a.score)
      .map((p) => `<li><span>${esc(p.name)}</span><strong>${p.score}</strong></li>`)
      .join('')}</ol>`;
  }

  const views = {
    intro: () => `
      <h2 tabindex="-1">Round ${match.round} of ${match.rounds}</h2>
      <p>Everyone look at the screen. You have ${match.seconds} seconds to memorize ${match.words.length} words.</p>
      ${actionButton('show', 'Show the words')}`,

    show: () => `
      <h2 tabindex="-1">Memorize!</h2>
      <div class="countdown" id="countdown" role="timer">${match.seconds}</div>
      <ul class="words">${match.words.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      ${actionButton('hide', 'Hide words now')}`,

    pass: () => `
      <div class="pass">
        <span aria-hidden="true">🤫</span>
        <p>Pass the phone to${match.turn ? ' the next player' : ''}</p>
        <h2 tabindex="-1">${esc(match.players[playerIndex()])}</h2>
        <p>Everyone else, look away.</p>
      </div>
      ${actionButton('answer', `I’m ${esc(match.players[playerIndex()])}`)}`,

    answer: () => `
      <h2 tabindex="-1">${esc(match.players[playerIndex()])}, what do you remember?</h2>
      <p class="note">One word per box, in any order.</p>
      <div class="answers">${match.words.map((_, i) => `<input type="text" aria-label="Word ${i + 1}" placeholder="${i + 1}"
        maxlength="20" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next">`).join('')}</div>
      ${actionButton('lock', 'Lock my answers')}`,

    results: () => `
      <h2 tabindex="-1">Round ${match.round} results</h2>
      ${ranking(match.scores)}
      <p>The words were:</p>
      <ul class="words">${match.words.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      ${actionButton('next', match.round < match.rounds ? 'Next round' : 'See the winner')}`,

    final: () => {
      const best = Math.max(...match.totals);
      const winners = match.players.filter((_, i) => match.totals[i] === best);
      return `
        <div class="pass"><span aria-hidden="true">🏆</span>
          <h2 tabindex="-1">${winners.length > 1 ? 'It’s a tie!' : `${esc(winners[0])} wins!`}</h2>
          ${winners.length > 1 ? `<p>${winners.map(esc).join(' & ')}</p>` : ''}
        </div>
        ${ranking(match.totals)}
        ${actionButton('again', 'Play again')}
        <button class="btn" type="button" data-go="home">Back to home</button>`;
    }
  };

  function render() {
    const quit = match.phase === 'final' ? '' : '<button class="link" type="button" data-action="quit">Quit game</button>';
    body().innerHTML = views[match.phase]() + quit;
  }

  function runCountdown() {
    const end = Date.now() + match.seconds * 1000;
    let last = match.seconds;
    timer = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (left <= 0) return setPhase('pass');
      if (left !== last) {
        last = left;
        document.getElementById('countdown').textContent = left;
        if (left <= 3) playSound(880);
      }
    }, 200);
  }

  function lockAnswers() {
    const typed = [...body().querySelectorAll('.answers input')].map((input) => normalize(input.value));
    const who = playerIndex();
    match.answers[who] = [...new Set(typed.filter(Boolean))]; // repeats count once
    match.turn += 1;
    if (match.turn < match.players.length) return setPhase('pass');

    // Everyone has answered: compare and score
    match.scores = match.answers.map((list) => list.filter((word) => match.words.includes(word)).length);
    match.scores.forEach((score, i) => { match.totals[i] += score; });
    setPhase('results');
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'show': setPhase('show'); runCountdown(); break;
      case 'hide': if (confirmed(el, 'Tap again to hide for everyone')) setPhase('pass'); break;
      case 'answer': setPhase('answer'); break;
      case 'lock': if (confirmed(el, 'Tap again to lock')) lockAnswers(); break;
      case 'next':
        if (match.round < match.rounds) { match.round += 1; newRound(); setPhase('intro'); }
        else { recordResult('Memory Master', match.players, match.totals); setPhase('final'); }
        break;
      case 'again': start(match); setPhase('intro'); break;
      case 'quit':
        if (confirmed(el, 'Tap again to quit')) { match = null; location.hash = 'home'; }
        break;
    }
  }

  function handleKey(event) {
    if (event.key !== 'Enter' || !event.target.matches('.answers input')) return;
    event.preventDefault();
    const next = event.target.nextElementSibling;
    if (next) next.focus(); else event.target.blur();
  }

  /** Leaving mid-turn discards unfinished input and requires a fresh start of that step. */
  function leave() {
    stopTimer();
    if (!match) return;
    if (match.phase === 'show') match.phase = 'intro';
    if (match.phase === 'answer') match.phase = 'pass';
    body().innerHTML = '';
  }

  return { start, leave, render, handleClick, handleKey, hasMatch: () => match !== null };
})();
