'use strict';
/* Cinematic reveal: 3-2-1, the question, then each Imposter in turn. About 5–8 seconds. */
async function cinematicReveal(imposters, t) {
  const stage = document.getElementById('stage');
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const sparks = Array.from({ length: 24 }, (_, i) =>
    `<i style="left:${(i * 41) % 100}%;animation-delay:${(i % 8) / 2}s"></i>`).join('');
  stage.hidden = false;
  stage.className = '';
  document.body.style.overflow = 'hidden';
  stage.innerHTML = `${sparks}<div class="beam"></div><h2 id="title">${t('moment')}</h2><div id="focus"></div><div id="lineup"></div>`;
  const title = stage.querySelector('#title');
  const focus = stage.querySelector('#focus');
  Sound.suspense(4.5);
  await wait(600);
  for (const count of [3, 2, 1]) {
    focus.innerHTML = `<div class="count">${count}</div>`;
    Sound.tick();
    await wait(900);
  }
  title.textContent = t('who');
  focus.innerHTML = '<div class="avatar mystery">?</div>';
  await wait(1200);
  focus.innerHTML = '';
  const gap = Math.min(1500, 3000 / Math.max(1, imposters.length - 1)); // keeps the total short
  for (const [n, who] of imposters.entries()) {
    if (n) await wait(gap);
    stage.className = '';
    void stage.offsetWidth; // restart the flash
    stage.className = imposters.length > 3 && n ? '' : 'flash shake'; // limit flashing
    Sound.boom();
    navigator.vibrate?.(200);
    stage.querySelector('#lineup').insertAdjacentHTML('beforeend', `<div class="suspect${imposters.length > 1 ? ' small' : ''}">
      <div class="avatar">${who.avatar}</div><div class="name" dir="auto">${who.name}</div>
      <b>${who.caught ? t('caught') : t('escaped')}</b></div>`);
  }
  title.textContent = t('revealed');
  stage.insertAdjacentHTML('beforeend', `<button class="big" id="reveal-next">${t('next')}</button>`);
  await new Promise((done) => { document.getElementById('reveal-next').onclick = done; });
  stage.hidden = true;
  document.body.style.overflow = '';
}
