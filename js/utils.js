'use strict';

/* ===== Helpers shared by the games ===== */
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const esc = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const actionButton = (action, label) => `<button class="btn" type="button" data-action="${action}">${label}</button>`;

/** For buttons that need a second tap, to prevent accidents. */
function confirmed(el, question) {
  if (el.dataset.armed) return true;
  const label = el.textContent;
  el.dataset.armed = 'yes';
  el.textContent = question;
  setTimeout(() => { delete el.dataset.armed; el.textContent = label; }, 3000);
  return false;
}

const passView = (name, hint, action) => `
  <div class="pass"><span aria-hidden="true">📱</span><p>Pass the phone to</p>
    <h2 tabindex="-1">${esc(name)}</h2><p>${hint}</p></div>
  ${actionButton(action, `I’m ${esc(name)}`)}`;

/** Leaderboard between turns, or the final winner screen once all rounds are done. */
function boardView({ players, totals, round, rounds }) {
  const over = round > rounds;
  const best = Math.max(...totals);
  const winners = players.filter((_, i) => totals[i] === best).map(esc);
  const title = !over ? 'Leaderboard' : winners.length > 1 ? `It’s a tie: ${winners.join(' & ')}` : `🏆 ${winners[0]} wins!`;
  return `
    <h2 tabindex="-1">${title}</h2>
    <ol class="scores">${players.map((name, i) => [name, totals[i]]).sort((a, b) => b[1] - a[1])
      .map(([name, total]) => `<li>${esc(name)}<strong>${total}</strong></li>`).join('')}</ol>
    ${over ? `${actionButton('again', 'Play again')}<button class="btn" type="button" data-go="home">Back to home</button>`
      : actionButton('continue', 'Next turn')}`;
}

/* ===== Game records (localStorage) ===== */
const RECORDS_KEY = 'partyplay.records';

function loadRecords() {
  try {
    const list = JSON.parse(localStorage.getItem(RECORDS_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Call once when a game finishes. Keeps the latest 20 results. */
function recordResult(game, players, totals) {
  const score = Math.max(...totals);
  const winners = players.filter((_, i) => totals[i] === score).join(' & ');
  const list = [{ game, winners, score, date: new Date().toLocaleDateString() }, ...loadRecords()].slice(0, 20);
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(list)); } catch { /* storage blocked */ }
}
