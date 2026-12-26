'use strict';

/* ===== Who Would Rather? =====
   One route (#rather). Each round: intro → (pass → vote) per player → ready → results.
   Votes stay in memory and are only shown once everyone has voted. */
const Rather = (() => {
  
  let match = null;
  let deck = [];
  let choice = null;

  const body = () => document.getElementById('rather-body');
  const name = (i) => esc(match.players[i]);
  const winnersOf = (counts) => {
    const top = Math.max(...counts);
    return counts.flatMap((n, i) => (n === top ? [i] : []));
  };
  const names = (indexes) => indexes.map(name).join(' & ');

  function start({ players, rounds }) {
    const zeros = () => players.map(() => 0);
    match = { players: [...players], rounds, round: 1, totals: zeros(), received: zeros() };
    deck = [];
    newRound();
  }

  function newRound() {
    if (!deck.length) deck = shuffle([...CONTENT.rather]);
    Object.assign(match, { question: deck.pop(), turn: 0, votes: [], phase: 'intro' });
  }

  const question = () => `<p class="question">Who would rather ${esc(match.question)}?</p>`;

  function stats(counts) {
    const top = winnersOf(counts);
    const list = [];
    list.push(counts[top[0]] === match.players.length - 1 && top.length === 1
      ? `Everyone else picked ${name(top[0])}!`
      : `Most picked: ${names(top)} (${counts[top[0]]} ${counts[top[0]] === 1 ? 'vote' : 'votes'}).`);
    match.votes.forEach((target, voter) => {
      if (voter < target && match.votes[target] === voter) list.push(`${name(voter)} and ${name(target)} picked each other.`);
    });
    const unpicked = counts.flatMap((n, i) => (n ? [] : [i]));
    if (unpicked.length) list.push(`No votes for ${names(unpicked)}.`);
    list.push(`The votes were spread over ${counts.filter(Boolean).length} of ${match.players.length} players.`);
    return list;
  }

  const views = {
    intro: () => `
      <h2 tabindex="-1">Question ${match.round} of ${match.rounds}</h2>
      ${question()}
      <p>Read it aloud, then vote in secret one at a time.</p>
      ${actionButton('begin', 'Start voting')}`,

    pass: () => passView(match.players[match.turn], 'Your vote is secret. Everyone else, look away.', 'vote'),

    vote: () => `
      <h2 tabindex="-1">${name(match.turn)}, pick someone</h2>
      ${question()}
      <div class="choices">${match.players.map((_, i) => (i === match.turn ? ''
        : `<button class="choice" type="button" data-action="pick" data-index="${i}" aria-pressed="false">${name(i)}</button>`)).join('')}</div>
      <button class="btn" type="button" data-action="lock" disabled>Lock my vote</button>`,

    ready: () => `
      <div class="pass"><span aria-hidden="true">🥁</span><h2 tabindex="-1">All votes are in!</h2>
        <p>Gather round the phone.</p></div>
      ${actionButton('reveal', 'Reveal the votes')}`,

    results: () => `
      <h2 tabindex="-1">The results</h2>
      ${question()}
      <ul class="bars">${match.counts.map((n, i) => ({ n, i })).sort((a, b) => b.n - a.n).map(({ n, i }) => `
        <li><span>${name(i)}</span><strong>${n}</strong><div style="width:${(n / (match.players.length - 1)) * 100}%"></div></li>`).join('')}</ul>
      <h3>Who picked whom</h3>
      <ul class="facts">${match.votes.map((target, voter) => `<li>${name(voter)} picked ${name(target)}</li>`).join('')}</ul>
      <h3>Group stats</h3>
      <ul class="facts">${stats(match.counts).map((s) => `<li>${s}</li>`).join('')}</ul>
      <p class="note">${match.scorers.length ? `+1 point for voting with the crowd: ${names(match.scorers)}.` : 'No crowd favourite, so no points this time.'}</p>
      ${actionButton('next', match.round < match.rounds ? 'Next question' : 'See final results')}`,

    final: () => `
      ${boardView({ ...match, round: match.rounds + 1 })}
      <p class="note">Points are for voting with the crowd. Most nominated overall: ${names(winnersOf(match.received))} (${Math.max(...match.received)} votes).</p>`
  };

  function render() {
    body().innerHTML = views[match.phase]() +
      (match.phase === 'final' ? '' : '<button class="link" type="button" data-action="quit">Quit game</button>');
  }

  function setPhase(phase) {
    match.phase = phase;
    choice = null;
    render();
    window.scrollTo(0, 0);
    body().querySelector('h2').focus({ preventScroll: true });
  }

  function tally() {
    match.counts = match.players.map((_, i) => match.votes.filter((v) => v === i).length);
    const favourites = Math.max(...match.counts) > 1 ? winnersOf(match.counts) : [];
    match.scorers = match.votes.flatMap((target, voter) => (favourites.includes(target) ? [voter] : []));
    match.scorers.forEach((i) => { match.totals[i] += 1; });
    match.counts.forEach((n, i) => { match.received[i] += n; });
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
      case 'begin': setPhase('pass'); break;
      case 'vote': setPhase('vote'); break;
      case 'pick':
        choice = Number(el.dataset.index);
        body().querySelectorAll('.choice').forEach((c) => c.setAttribute('aria-pressed', c === el));
        body().querySelector('[data-action="lock"]').disabled = false;
        break;
      case 'lock':
        if (choice === null) return;
        match.votes[match.turn] = choice;
        match.turn += 1;
        setPhase(match.turn < match.players.length ? 'pass' : 'ready');
        break;
      case 'reveal': tally(); setPhase('results'); break;
      case 'next':
        if (match.round < match.rounds) { match.round += 1; newRound(); setPhase('intro'); }
        else { recordResult('Who Would Rather?', match.players, match.totals); setPhase('final'); }
        break;
      case 'again': start(match); setPhase('intro'); break;
      case 'quit': if (confirmed(el, 'Tap again to quit')) { match = null; location.hash = 'home'; } break;
    }
  }

  /** Leaving mid-vote hides the selection. */
  function leave() {
    if (!match) return;
    if (match.phase === 'vote') { match.phase = 'pass'; choice = null; }
    body().innerHTML = '';
  }

  return { start, leave, render, handleClick, hasMatch: () => match !== null };
})();
