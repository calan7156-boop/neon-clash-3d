(() => {
  'use strict';

  const meters = new WeakMap();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function span(className) {
    const el = document.createElement('span');
    el.className = className;
    return el;
  }

  function attach(root, index) {
    const bar = root.querySelector('.health');
    const track = bar.firstElementChild;
    const label = root.querySelector('small');
    const trail = span('hp-trail');
    const live = span('hp-live');
    const marks = span('hp-marks');
    const readout = document.createElement('div');
    const loss = span('hp-loss');

    track.className = 'hp-track';
    track.append(trail, live, marks);
    bar.setAttribute('role', 'meter');
    bar.setAttribute('aria-label', '玩家 ' + (index + 1) + ' 生命值');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    track.setAttribute('aria-hidden', 'true');
    label.setAttribute('aria-hidden', 'true');
    loss.setAttribute('aria-hidden', 'true');
    readout.className = 'hp-readout';
    bar.after(readout);
    readout.append(label, loss);

    const meter = {
      root, bar, label, live, trail, loss, hp: null, visibleTrail: 100,
      phase: null, round: null, running: false, matchId: null,
      tween: null, frame: null, lossTimer: null, lastHit: -Infinity, totalLoss: 0
    };
    meters.set(root, meter);
    return meter;
  }

  function setTrail(meter, hp) {
    meter.visibleTrail = hp;
    meter.trail.style.transform = 'scaleX(' + hp / 100 + ')';
  }

  function animateTrail(meter, now) {
    const tween = meter.tween;
    const t = Math.min(1, Math.max(0, (now - tween.start) / tween.duration));
    const remaining = reducedMotion.matches ? 0 : (1 - t) ** 2;
    setTrail(meter, tween.to + (tween.from - tween.to) * remaining);
    if (remaining > 0) {
      meter.frame = requestAnimationFrame(next => animateTrail(meter, next));
    } else {
      meter.frame = null;
      meter.tween = null;
    }
  }

  function clearFeedback(meter, hp) {
    if (meter.frame !== null) cancelAnimationFrame(meter.frame);
    clearTimeout(meter.lossTimer);
    meter.frame = null;
    meter.tween = null;
    meter.lastHit = -Infinity;
    meter.totalLoss = 0;
    meter.loss.textContent = '';
    meter.root.removeAttribute('data-hp-hit');
    setTrail(meter, hp);
  }

  function damageFeedback(meter, hp, now, blocked) {
    const hitClass = blocked ? 'block' : 'hit';
    const consecutive = now - meter.lastHit < 210 && meter.root.dataset.hpHit === hitClass;
    meter.totalLoss = (consecutive ? meter.totalLoss : 0) + meter.hp - hp;
    meter.lastHit = now;
    meter.loss.textContent = '−' + Math.round(meter.totalLoss*meter.maxHp/100) + ' HP';
    meter.root.dataset.hpHit = hitClass;
    clearTimeout(meter.lossTimer);
    meter.lossTimer = setTimeout(() => {
      meter.root.removeAttribute('data-hp-hit');
      meter.loss.textContent = '';
    }, blocked ? 540 : 730);

    if (reducedMotion.matches) {
      if (meter.frame !== null) cancelAnimationFrame(meter.frame);
      meter.frame = null;
      meter.tween = null;
      setTrail(meter, hp);
      return;
    }

    // A second hit holds the chip at the last painted width, even mid-retraction.
    meter.tween = {
      from: Math.max(meter.visibleTrail, meter.hp), to: hp,
      start: now + (blocked ? 100 : 210), duration: blocked ? 190 : 370
    };
    if (meter.frame === null) animateTrail(meter, now);
  }

  function wasBlocked(state, index) {
    const effects = state.effects || [];
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      if (effect.player === 1 - index && ['block','hit','slam'].includes(effect.type)) {
        return effect.type === 'block';
      }
    }
    return state.players[index].guard === true;
  }

  function update(hud, state, { running, matchId }) {
    const now = performance.now();
    hud.forEach((root, i) => {
      const meter = meters.get(root) || attach(root, i);
      const actual=Math.ceil(state.players[i].hp),max=state.rules?.hp||100;
      const hp=Math.min(100,Math.max(0,actual*100/max));
      meter.maxHp=max;
      const reset = meter.hp === null || meter.running !== running || meter.matchId !== matchId ||
        meter.round !== state.round || (state.phase === 'countdown' && meter.phase !== 'countdown');
      if (reset || hp !== meter.hp) {
        meter.live.style.transform = 'scaleX(' + hp / 100 + ')';
        meter.label.textContent = actual + ' HP';
        meter.bar.setAttribute('aria-valuemax',String(max));meter.bar.setAttribute('aria-valuenow', String(actual));
        if (reset || !running || hp >= meter.hp) clearFeedback(meter, hp);
        else damageFeedback(meter, hp, now, wasBlocked(state, i));
        meter.hp = hp;
      }
      meter.running = running;
      meter.matchId = matchId;
      meter.round = state.round;
      meter.phase = state.phase;
    });
  }

  window.ArenaHealth = { update };
})();
