/**
 * Poyori (ポヨリ) — Silly Blocked Page Logic
 * Renders dynamic guardian sprite and distinct randomized silly decree on every access.
 */

import { getState, saveState } from '../shared/storage.js';
import { PoyoriEngine } from '../shared/game-engine.js';
import { getCreatureSprite } from '../content/sprites.js';

document.addEventListener('DOMContentLoaded', async () => {
  const state = await getState();

  // 1. Parse blocked target domain and reason from URL params
  const urlParams = new URLSearchParams(window.location.search);
  const domain = urlParams.get('domain') || 'restricted-domain.com';
  const reason = urlParams.get('reason') || 'blocked';
  const domainEl = document.getElementById('blocked-domain');
  if (domainEl) {
    domainEl.textContent = domain;
  }

  // 2. Select a randomized, silly decree befitting Poyori
  const quoteEl = document.getElementById('silly-quote');
  if (quoteEl) {
    quoteEl.textContent = PoyoriEngine.getRandomBlockedQuote();
  }

  // 2b. If triggered by Focus Shield, show active session details & emergency break button
  const shieldBanner = document.getElementById('focus-shield-banner');
  const shieldDetails = document.getElementById('focus-shield-details');
  const breakShieldBtn = document.getElementById('btn-break-shield');
  if (reason === 'focus_shield' || (state.focusSession && state.focusSession.isActive && state.focusSession.focusShield)) {
    if (shieldBanner) shieldBanner.style.display = 'block';
    if (shieldDetails && state.focusSession) {
      const remMins = Math.ceil((state.focusSession.remainingSeconds || 0) / 60);
      const disc = (state.focusSession.discipline || 'coding').toUpperCase();
      const pinnedTask = Array.isArray(state.tasks)
        ? state.tasks.find(t => t.id === (state.focusSession.pinnedTaskId || state.activeTaskId))
        : null;
      shieldDetails.textContent = `Active Track: ${disc} | Remaining: ~${remMins}m` +
        (pinnedTask ? ` | Pinned Task: "${pinnedTask.title}"` : '') +
        ` | Keep 0 distractions for 1.5x Flow Bonus!`;
    }
    if (breakShieldBtn) {
      breakShieldBtn.style.display = 'inline-block';
      breakShieldBtn.addEventListener('click', async () => {
        PoyoriEngine.breakFocusShield(state);
        await saveState(state);
        const isSafeHost = /^[a-z0-9.-]+$/i.test(domain) && domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.');
        if (isSafeHost && domain !== 'restricted-domain.com') {
          window.location.replace('https://' + domain);
        } else {
          window.history.back();
        }
      });
    }
  }

  // 3. Render Guardian Poyori sprite (grumpy guardian pose)
  const spriteEl = document.getElementById('guardian-sprite');
  if (spriteEl) {
    const petId = (state.pet && state.pet.creatureId) || 'denki_tamago';
    spriteEl.src = getCreatureSprite(petId, 'grumpy', state.pet?.accessory, state.pet?.theme || 'classic_default');
  }

  // 4. Return to productivity button
  const returnBtn = document.getElementById('btn-return');
  if (returnBtn) {
    returnBtn.addEventListener('click', () => {
      // Safe navigation away from blocked target to avoid history back-redirect loops
      window.location.replace('https://developer.mozilla.org');
    });
  }

  // 5. Open Dashboard portal button
  const dashBtn = document.getElementById('btn-dashboard');
  if (dashBtn) {
    dashBtn.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        window.location.href = chrome.runtime.getURL('dashboard/dashboard.html');
      } else {
        window.location.href = '../dashboard/dashboard.html';
      }
    });
  }
});
