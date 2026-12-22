/**
 * Poyori (ポヨリ) — Extension Toolbar Popup Logic
 */

import { getState, saveState, subscribeState } from '../shared/storage.js';
import { CREATURES, STAGES, getTerm } from '../shared/constants.js';
import { PoyoriEngine } from '../shared/game-engine.js';
import { getCreatureSprite } from '../content/sprites.js';
import { getPixelIconHtml } from '../shared/pixel-icons.js';
import { audioSynth } from '../ui/audio.js';

let state = null;
let currentDomain = null;
let isBlushing = false;

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

function applyFontSizeClass(fontSize) {
  document.documentElement.classList.remove('font-size-normal', 'font-size-large', 'font-size-huge');
  document.documentElement.classList.add(`font-size-${fontSize || 'normal'}`);
}

async function initPopup() {
  state = await getState();

  // If focus session is active, reconcile elapsed seconds since lastTickAt
  if (state.focusSession && state.focusSession.isActive) {
    const now = Date.now();
    const lastTick = state.focusSession.lastTickAt || state.focusSession.startTime || now;
    const elapsedSecs = Math.floor((now - lastTick) / 1000);
    if (elapsedSecs > 0) {
      state.focusSession.remainingSeconds = Math.max(0, state.focusSession.remainingSeconds - elapsedSecs);
      state.focusSession.lastTickAt = now;
      if (state.focusSession.remainingSeconds <= 0) {
        PoyoriEngine.completeFocusSession(state);
      }
      await saveState(state);
    }
  }

  // Populate UI icons with authentic 9-bit pixel art
  const streakIcon = document.getElementById('streak-icon');
  if (streakIcon) streakIcon.innerHTML = getPixelIconHtml('flame', 12);
  const iconOnaka = document.getElementById('icon-onaka');
  if (iconOnaka) iconOnaka.innerHTML = getPixelIconHtml('heart_full', 12);
  const iconGenki = document.getElementById('icon-genki');
  if (iconGenki) iconGenki.innerHTML = getPixelIconHtml('spark', 12);
  const iconKizuna = document.getElementById('icon-kizuna');
  if (iconKizuna) iconKizuna.innerHTML = getPixelIconHtml('sakura', 12);
  const tagDenki = document.getElementById('tag-icon-denki');
  if (tagDenki) tagDenki.innerHTML = getPixelIconHtml('spark', 12);
  const tagCreative = document.getElementById('tag-icon-creative');
  if (tagCreative) tagCreative.innerHTML = getPixelIconHtml('crown', 12);
  const tagMonogatari = document.getElementById('tag-icon-monogatari');
  if (tagMonogatari) tagMonogatari.innerHTML = getPixelIconHtml('tasks_scroll', 12);
  const tagChishiki = document.getElementById('tag-icon-chishiki');
  if (tagChishiki) tagChishiki.innerHTML = getPixelIconHtml('book_zukan', 12);
  const tagGaming = document.getElementById('tag-icon-gaming');
  if (tagGaming) tagGaming.innerHTML = getPixelIconHtml('star', 12);
  const tagPersonal = document.getElementById('tag-icon-personal');
  if (tagPersonal) tagPersonal.innerHTML = getPixelIconHtml('heart_full', 12);
  const tagDistract = document.getElementById('tag-icon-distract');
  if (tagDistract) tagDistract.innerHTML = getPixelIconHtml('sleep_zzz', 12);
  const iconFocusLaunch = document.getElementById('icon-focus-launch');
  if (iconFocusLaunch) iconFocusLaunch.innerHTML = getPixelIconHtml('spark', 10);
  const iconShieldPopup = document.getElementById('icon-shield-popup');
  if (iconShieldPopup) iconShieldPopup.innerHTML = getPixelIconHtml('shield', 10);
  const iconTasksPopup = document.getElementById('icon-tasks-popup');
  if (iconTasksPopup) iconTasksPopup.innerHTML = getPixelIconHtml('tasks_scroll', 10);
  const btnDev = document.getElementById('btn-icon-device');
  if (btnDev) btnDev.innerHTML = getPixelIconHtml('handheld_device', 14);
  const btnDash = document.getElementById('btn-icon-dash');
  if (btnDash) btnDash.innerHTML = getPixelIconHtml('gear', 14);
  const btnFeed = document.getElementById('btn-icon-feed');
  if (btnFeed) btnFeed.innerHTML = getPixelIconHtml('apple', 14);
  const btnPet = document.getElementById('btn-icon-pet');
  if (btnPet) btnPet.innerHTML = getPixelIconHtml('hand_pet', 14);
  const btnCure = document.getElementById('btn-icon-cure');
  if (btnCure) btnCure.innerHTML = getPixelIconHtml('cross', 14);
  const iconSize = document.getElementById('icon-size');
  if (iconSize) iconSize.innerHTML = getPixelIconHtml('spark', 10);

  renderPet();

  // Get active tab domain (compatible with Chrome & Firefox internal URLs)
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const rawUrl = tabs && tabs[0] && tabs[0].url ? tabs[0].url : '';
    const isInternal = !rawUrl ||
      rawUrl.startsWith('chrome:') ||
      rawUrl.startsWith('chrome-extension:') ||
      rawUrl.startsWith('about:') ||
      rawUrl.startsWith('moz-extension:') ||
      rawUrl.startsWith('edge:');
    if (!isInternal) {
      try {
        const urlObj = new URL(rawUrl);
        if (urlObj.hostname) {
          currentDomain = urlObj.hostname;
          renderDomainClassification();
        } else {
          document.getElementById('site-domain').textContent = 'System Page';
        }
      } catch (e) {
        document.getElementById('site-domain').textContent = 'System Page';
      }
    } else {
      document.getElementById('site-domain').textContent = 'Special Page';
    }
  });

  bindEvents();
}

function renderPet() {
  const pet = state.pet;
  const creature = CREATURES[pet.creatureId] || CREATURES.denki_tamago;
  const mode = state.settings.languageMode || 'bilingual';
  const stageMeta = STAGES[pet.stage - 1] || STAGES[0];

  const spriteEl = document.getElementById('pet-sprite');
  const isPocket = state.settings?.petVisible === false || state.settings?.pocketMode === true;
  const isPetted = isBlushing || (Date.now() - (pet.lastPettedAt || 0) < 2500);

  if (isPocket) {
    spriteEl.src = getCreatureSprite(pet.creatureId, 'sleep', pet.accessory, pet.theme);
    spriteEl.style.opacity = '0.7';
    spriteEl.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,0.4))';
    spriteEl.title = 'Pocket Mode: Poyori is resting safely in your pocket. Click to wake and summon!';
  } else {
    let action = 'idle1';
    if (isPetted) action = 'petted';
    else if (pet.isSleeping) action = 'sleep';
    else if (pet.isSick) action = 'idle1';

    spriteEl.src = getCreatureSprite(pet.creatureId, action, pet.accessory, pet.theme);
    spriteEl.style.opacity = '1';
    const isKomyo = Boolean(pet.isKomyo);
    const isHighBond = Boolean((pet.kizuna || 0) >= 80);
    spriteEl.style.filter = isKomyo
      ? 'drop-shadow(0 0 6px #fedb72)'
      : isHighBond
        ? 'drop-shadow(0 0 5px #fd79a8)'
        : 'none';
    spriteEl.title = 'Click Poyori to tuck into Pocket Mode (resting)!';
  }

  const petCardEl = document.querySelector('.pet-card');
  if (petCardEl) {
    const phase = PoyoriEngine.getHabitatPhase(state);
    petCardEl.classList.remove('habitat-morning', 'habitat-day', 'habitat-sunset', 'habitat-night');
    petCardEl.classList.add(`habitat-${phase}`);
  }

  applyFontSizeClass(state.settings?.fontSize || 'normal');

  const isHardcore = state.settings?.consequenceMode === 'hardcore';
  const modeBadgeEl = document.getElementById('popup-pet-mode');
  if (modeBadgeEl) {
    modeBadgeEl.textContent = isHardcore ? 'HARDCORE' : 'COZY';
    modeBadgeEl.style.color = isHardcore ? '#e74c3c' : '#2980b9';
    modeBadgeEl.style.borderColor = isHardcore ? '#e74c3c' : '#2980b9';
  }

  const bondBadgeEl = document.getElementById('popup-bond-badge');
  if (bondBadgeEl) {
    bondBadgeEl.style.display = (pet.kizuna || 0) >= 80 ? 'inline-block' : 'none';
  }

  const genderIcon = getPixelIconHtml(pet.gender === 'male' ? 'gender_male' : 'gender_female', 11);
  document.getElementById('pet-name').innerHTML = `${escapeHtml(pet.name)} ${genderIcon} ${pet.isKomyo ? getPixelIconHtml('star', 12) : ''}`;
  const lvlEl = document.getElementById('pet-level');
  if (lvlEl) lvlEl.textContent = `Lv. ${pet.level || 1}`;

  const stageEl = document.getElementById('pet-stage');
  if (stageEl) {
    if (isPocket) {
      stageEl.innerHTML = `<span style="color: #fedb72; font-weight: bold;">[POCKET MODE]</span> Resting in Pocket ${getPixelIconHtml('sleep_zzz', 10)}`;
    } else {
      stageEl.textContent = `${creature.name} (${getTerm(stageMeta.termKey, mode)})`;
    }
  }
  document.getElementById('val-onaka').textContent = Math.round(pet.onaka);
  document.getElementById('val-genki').textContent = Math.round(pet.genki);
  document.getElementById('val-kizuna').textContent = Math.round(pet.kizuna);
  document.getElementById('streak-val').textContent = state.stats.currentStreak;

  // Cure illness button display
  const cureBtn = document.getElementById('quick-cure-btn');
  if (cureBtn) {
    cureBtn.style.display = pet.isSick ? 'flex' : 'none';
  }

  // Pet Size Selector UI
  const currentSize = state.settings?.petSize || 'normal';
  const sizeLabels = { small: 'Small (48px)', normal: 'Normal (64px)', large: 'Large (80px)', giant: 'Giant (96px)' };
  const sizeLabelEl = document.getElementById('pet-size-label');
  if (sizeLabelEl) sizeLabelEl.textContent = sizeLabels[currentSize] || 'Normal (64px)';
  document.querySelectorAll('.popup-size-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.size === currentSize);
  });

  // UI Font Size Selector
  const currentFontSize = state.settings?.fontSize || 'normal';
  const fontLabels = { normal: 'Normal (1.0x)', large: 'Large (1.2x)', huge: 'Huge (1.35x)' };
  const fontLabelEl = document.getElementById('font-size-label');
  if (fontLabelEl) fontLabelEl.textContent = fontLabels[currentFontSize] || 'Normal (1.0x)';
  document.querySelectorAll('.popup-font-size-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.fontSize === currentFontSize);
  });

  // Active Focus Session & Quick Tasks display
  renderFocusCard();
  renderPopupTasks();
}

let focusInterval = null;

function renderPopupTasks() {
  const listEl = document.getElementById('popup-tasks-list');
  const countEl = document.getElementById('popup-tasks-count');
  if (!listEl) return;

  const tasks = Array.isArray(state.tasks) ? state.tasks : [];
  const activeTasks = tasks.filter(t => !t.completed);
  if (countEl) countEl.textContent = `${activeTasks.length} active`;

  const pinnedId = (state.focusSession && state.focusSession.pinnedTaskId) || state.activeTaskId;

  if (activeTasks.length === 0) {
    listEl.innerHTML = `<div style="font-size: 11px; color: #a1b0d0; text-align: center; padding: 2px 0;">All tasks done! Add one below.</div>`;
    return;
  }

  const topTasks = activeTasks.slice(0, 3);
  listEl.innerHTML = topTasks.map(t => {
    const isPinned = t.id === pinnedId;
    return `
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px; background: ${isPinned ? 'rgba(0, 229, 255, 0.12)' : 'rgba(0,0,0,0.2)'}; border: 1px solid ${isPinned ? '#00e5ff' : '#24140e'}; border-radius: 3px; padding: 3px 5px;">
        <span style="font-size: 11px; color: ${isPinned ? '#fedb72' : '#f5e4c8'}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1;" title="${escapeHtml(t.title)}">
          ${isPinned ? getPixelIconHtml('pin', 10) + ' ' : ''}${escapeHtml(t.title)}
        </span>
        <div style="display: flex; gap: 3px;">
          <button class="popup-pin-task-btn" data-task-id="${escapeHtml(t.id)}" style="background: #262e49; color: #00e5ff; border: 1px solid #24140e; border-radius: 2px; font-size: 8px; padding: 2px 4px; cursor: pointer;">${isPinned ? 'Pinned' : 'Pin'}</button>
          <button class="popup-done-task-btn" data-task-id="${escapeHtml(t.id)}" style="background: #27ae60; color: #fff; border: 1px solid #24140e; border-radius: 2px; font-size: 8px; padding: 2px 5px; cursor: pointer;">Done</button>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.popup-pin-task-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tid = btn.dataset.taskId;
      const curPinned = (state.focusSession && state.focusSession.pinnedTaskId) || state.activeTaskId;
      PoyoriEngine.pinTask(state, curPinned === tid ? null : tid);
      audioSynth.chirp();
      await saveState(state);
      renderPet();
      showFeedback(curPinned === tid ? 'Task unpinned.' : 'Task pinned to Focus HUD!');
    });
  });

  listEl.querySelectorAll('.popup-done-task-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tid = btn.dataset.taskId;
      const res = PoyoriEngine.completeTask(state, tid);
      if (res.success) {
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderPet();
        showFeedback(`Task complete! (+${res.coins} Koban)`);
      }
    });
  });
}

function renderFocusCard() {
  const focusCard = document.getElementById('focus-mini-card');
  const launcherCard = document.getElementById('focus-launcher-card');
  const flowStreakBadge = document.getElementById('popup-flow-streak-badge');
  const shieldToggle = document.getElementById('popup-focus-shield-toggle');

  if (flowStreakBadge) {
    flowStreakBadge.textContent = `Flow Streak: ${(state.stats && state.stats.flowStreak) || 0}`;
  }
  if (shieldToggle && state.settings) {
    shieldToggle.checked = !!state.settings.focusShieldEnabled;
  }

  if (!focusCard) return;

  if (state.focusSession && state.focusSession.isActive) {
    focusCard.style.display = 'block';
    if (launcherCard) launcherCard.style.display = 'none';
    updateFocusDisplay();

    if (!focusInterval) {
      focusInterval = setInterval(() => {
        if (!state.focusSession || !state.focusSession.isActive) {
          clearInterval(focusInterval);
          focusInterval = null;
          renderFocusCard();
          return;
        }

        const rem = state.focusSession.endsAt
          ? Math.max(0, Math.ceil((state.focusSession.endsAt - Date.now()) / 1000))
          : Math.max(0, (state.focusSession.remainingSeconds || 0) - 1);
        state.focusSession.remainingSeconds = rem;

        if (rem > 0) {
          updateFocusDisplay();
        } else {
          clearInterval(focusInterval);
          focusInterval = null;
          const comp = PoyoriEngine.completeFocusSession(state);
          audioSynth.shinkaFanfare();
          saveState(state);
          renderPet();
          showFeedback(`Focus Complete! (+${comp.kobanReward || 50} Koban, +${comp.xpReward || 150} XP)`);
        }
      }, 1000);
    }
  } else {
    focusCard.style.display = 'none';
    if (launcherCard) launcherCard.style.display = 'flex';
    if (focusInterval) {
      clearInterval(focusInterval);
      focusInterval = null;
    }
  }
}

function updateFocusDisplay() {
  const timerVal = document.getElementById('focus-timer-val');
  const discName = document.getElementById('focus-discipline-name');
  const flowTag = document.getElementById('focus-flow-tag');
  const pinnedLabel = document.getElementById('focus-pinned-task-label');
  if (!timerVal || !state.focusSession) return;

  const mins = Math.floor((state.focusSession.remainingSeconds || 0) / 60);
  const secs = (state.focusSession.remainingSeconds || 0) % 60;
  timerVal.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (discName) {
    discName.textContent = (state.focusSession.discipline || 'coding').toUpperCase();
  }
  if (flowTag) {
    flowTag.style.display = (state.focusSession.distractionsCount || 0) === 0 ? 'inline' : 'none';
  }
  if (pinnedLabel) {
    const pinnedId = state.focusSession.pinnedTaskId || state.activeTaskId;
    const pinnedTask = Array.isArray(state.tasks) ? state.tasks.find(t => t.id === pinnedId && !t.completed) : null;
    pinnedLabel.textContent = pinnedTask ? `Target: ${pinnedTask.title}` : 'Keep 0 distractions for 1.5x Flow Bonus!';
  }
}

let feedbackTimer = null;
function showFeedback(msg) {
  const el = document.getElementById('site-feedback');
  if (!el) return;
  el.innerHTML = `${getPixelIconHtml('check', 10)} ${msg}`;
  el.classList.add('show');
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 2200);
}

function renderDomainClassification() {
  if (!currentDomain) return;
  document.getElementById('site-domain').textContent = currentDomain;
  const cat = PoyoriEngine.classifyDomain(currentDomain, state);

  const tagEl = document.getElementById('site-tag');
  tagEl.className = `site-tag ${cat}`;

  // Trigger pop bounce animation
  tagEl.classList.remove('pop');
  void tagEl.offsetWidth; // force DOM reflow
  tagEl.classList.add('pop');

  let icon = 'neutral_dot';
  let label = 'Neutral';
  if (cat === 'denki' || cat === 'coding') { icon = 'spark'; label = 'Coding (+XP)'; }
  else if (cat === 'creative') { icon = 'crown'; label = 'Creative (+XP)'; }
  else if (cat === 'monogatari' || cat === 'literature') { icon = 'tasks_scroll'; label = 'Literature (+XP)'; }
  else if (cat === 'chishiki' || cat === 'research') { icon = 'book_zukan'; label = 'Study (+XP)'; }
  else if (cat === 'gaming') { icon = 'star'; label = 'Gaming/Dev (+XP)'; }
  else if (cat === 'personal') { icon = 'heart_full'; label = 'Personal (+XP)'; }
  else if (cat === 'distracting') { icon = 'sleep_zzz'; label = 'Distracting'; }
  tagEl.innerHTML = `${getPixelIconHtml(icon, 12)} ${label}`;

  // Update visual active state on the classification buttons
  const catAlias = { coding: 'denki', research: 'chishiki', literature: 'monogatari' };
  const resolvedBtnCat = catAlias[cat] || cat;
  document.querySelectorAll('.tag-btn').forEach(btn => {
    if (btn.dataset.cat === resolvedBtnCat || btn.dataset.cat === cat) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

function bindEvents() {
  // Classification buttons
  document.querySelectorAll('.tag-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!currentDomain) return;
      const cleanDomain = currentDomain.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split(':')[0];
      const targetCat = btn.dataset.cat;
      const currentCat = PoyoriEngine.classifyDomain(currentDomain, state);

      // Remove existing overrides for this domain
      state.settings.customEducational = (state.settings.customEducational || []).filter(e => {
        if (!e || !e.domain) return false;
        const cleanE = e.domain.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split(':')[0];
        return cleanE !== cleanDomain;
      });
      state.settings.customDistracting = (state.settings.customDistracting || []).filter(d => {
        if (!d) return false;
        const cleanD = (typeof d === 'string' ? d : d.domain || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split(':')[0];
        return cleanD !== cleanDomain;
      });

      let feedbackMsg = '';
      if (currentCat === targetCat) {
        // Toggle OFF back to neutral
        audioSynth.boop();
        feedbackMsg = `${cleanDomain} reset to Neutral`;
      } else {
        // Apply newly selected category
        if (targetCat === 'distracting') {
          state.settings.customDistracting.push(cleanDomain);
        } else {
          state.settings.customEducational.push({ domain: cleanDomain, category: targetCat });
        }
        audioSynth.chirp();
        const catLabels = {
          denki: 'Coding (+XP)',
          creative: 'Creative (+XP)',
          monogatari: 'Literature (+XP)',
          chishiki: 'Study (+XP)',
          gaming: 'Gaming/Dev (+XP)',
          personal: 'Personal (+XP)',
          distracting: 'Distracting'
        };
        feedbackMsg = `${cleanDomain} set to ${catLabels[targetCat] || targetCat}!`;
      }

      await saveState(state);
      renderDomainClassification();
      showFeedback(feedbackMsg);

      // Notify content script in current tab so pet immediately reacts
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, {
            action: 'classification_updated',
            domain: cleanDomain,
            category: currentCat === targetCat ? 'neutral' : targetCat
          }).catch(() => {});
        }
      });
    });
  });

  // Open Handheld Device In-Page
  document.getElementById('open-device-btn').addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'open_device' }).catch(() => {});
        window.close();
      }
    });
  });

  // Open Full Mochimori Dashboard Page
  document.getElementById('open-dashboard-btn').addEventListener('click', () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL('dashboard/dashboard.html'));
    }
  });

  // Quick Feed
  document.getElementById('quick-feed-btn').addEventListener('click', async () => {
    const inv = state.inventory;
    const itemToFeed = Object.keys(inv).find(k => inv[k] > 0) || 'ringo';
    const res = PoyoriEngine.feed(state, itemToFeed);
    if (res.success) {
      audioSynth.munch();
      await saveState(state);
      renderPet();
      showFeedback('Fed Poyori delicious food!');
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, { action: 'feed' }).catch(() => {});
        }
      });
    } else {
      audioSynth.boop();
      showFeedback('No snacks left! Buy food in shop.');
    }
  });

  // Quick Pet
  document.getElementById('quick-pet-btn').addEventListener('click', async () => {
    PoyoriEngine.pet(state);
    audioSynth.purr();
    await saveState(state);
    isBlushing = true;
    renderPet();
    setTimeout(() => {
      isBlushing = false;
      renderPet();
    }, 2500);
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'pet' }).catch(() => {});
      }
    });
  });

  // Rename Companion
  const renameBtn = document.getElementById('popup-rename-btn');
  if (renameBtn) {
    renameBtn.addEventListener('click', async () => {
      const curName = state.pet.name || 'Poyori';
      const newName = window.prompt('Enter a custom name for your companion (1-20 characters):', curName);
      if (newName && newName.trim()) {
        PoyoriEngine.setPetCustomName(state, newName.trim());
        await saveState(state);
        renderPet();
        showFeedback(`Renamed to "${newName.trim()}"!`);
      }
    });
  }

  // Adjust Tamagotchi Display Size
  document.querySelectorAll('.popup-size-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const size = e.currentTarget.dataset.size;
      const res = PoyoriEngine.setPetSize(state, size);
      await saveState(state);
      renderPet();
      showFeedback(`Size set to ${size.toUpperCase()} (${res.px}px)!`);
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach(tab => {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, {
                action: 'set_pet_size',
                size: size,
                sizePx: res.px
              }).catch(() => {});
            }
          });
        });
      }
    });
  });

  // Adjust UI Font Size
  document.querySelectorAll('.popup-font-size-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const fSize = e.currentTarget.dataset.fontSize;
      PoyoriEngine.setFontSize(state, fSize);
      await saveState(state);
      applyFontSizeClass(fSize);
      renderPet();
      showFeedback(`Font scaled to ${fSize.toUpperCase()}!`);
    });
  });

  // Quick Cure Medicine
  const quickCureBtn = document.getElementById('quick-cure-btn');
  if (quickCureBtn) {
    quickCureBtn.addEventListener('click', async () => {
      const inv = state.inventory || {};
      if (!inv.yakuso || inv.yakuso <= 0) {
        if (state.koban >= 15) {
          PoyoriEngine.buyFoodItem(state, 'yakuso');
        } else {
          showFeedback('Need 15 Koban for Yakusō Medicine!');
          return;
        }
      }
      const res = PoyoriEngine.curePet(state);
      if (res.success) {
        await saveState(state);
        audioSynth.shinkaFanfare();
        renderPet();
        showFeedback('Poyori was cured with Yakusō!');
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]?.id) {
            chrome.tabs.sendMessage(tabs[0].id, { action: 'cheer' }).catch(() => {});
          }
        });
      }
    });
  }

  // Secret 7-tap gesture on popup logo to launch Dev Access Port
  let popupLogoClicks = 0;
  let lastLogoClickTime = 0;
  const brandEl = document.querySelector('.brand');
  const petSpriteEl = document.getElementById('pet-sprite');

  const onLogoTap = () => {
    const now = Date.now();
    if (now - lastLogoClickTime < 1500) {
      popupLogoClicks++;
    } else {
      popupLogoClicks = 1;
    }
    lastLogoClickTime = now;

    if (popupLogoClicks >= 4 && popupLogoClicks < 7) {
      audioSynth.boop();
      showFeedback(`${7 - popupLogoClicks} more taps for Dev Mode...`);
    } else if (popupLogoClicks >= 7) {
      popupLogoClicks = 0;
      const enteredKey = prompt('POYORI DEV ACCESS // ENTER SECRET KEY:');
      if (enteredKey && PoyoriEngine.verifyDevKey(enteredKey)) {
        audioSynth.shinkaFanfare();
        showFeedback('DEV MODE ACTIVATED!');
        const devUrl = chrome.runtime.getURL('dashboard/dev-portal.html?auth=gesture');
        if (chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url: devUrl });
        } else if (chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage({ action: 'open_dev_portal', auth: 'gesture' });
        }
        setTimeout(() => window.close(), 600);
      } else if (enteredKey !== null) {
        audioSynth.boop();
        showFeedback('Access Denied: Invalid Key');
      }
    }
  };

  if (brandEl) {
    brandEl.style.cursor = 'pointer';
    brandEl.title = 'Poyori';
    brandEl.addEventListener('click', onLogoTap);
  }

  // Clicking on the Tamagotchi sprite toggles Pocket Mode (rests / summons companion)
  if (petSpriteEl) {
    petSpriteEl.style.cursor = 'pointer';
    petSpriteEl.addEventListener('click', async () => {
      const willBePocket = !(state.settings?.pocketMode || state.settings?.petVisible === false);
      state.settings = state.settings || {};
      state.settings.pocketMode = willBePocket;
      state.settings.petVisible = !willBePocket;
      state.pet.isSleeping = willBePocket;
      state.pet.mood = willBePocket ? 'sleepy' : PoyoriEngine.getPetMood(state);

      if (willBePocket) {
        audioSynth.boop();
        showFeedback(`Pocket Mode Activated: Poyori is resting in your pocket ${getPixelIconHtml('sleep_zzz', 10)}`);
      } else {
        audioSynth.chirp();
        showFeedback(`Poyori woke up and is roaming web pages! ${getPixelIconHtml('spark', 10)}`);
      }
      await saveState(state);
      renderPet();

      // Broadcast visibility toggle to all open tabs
      if (chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({}, (tabs) => {
          tabs.forEach(tab => {
            if (tab.id) {
              chrome.tabs.sendMessage(tab.id, {
                action: 'toggle_pet_visibility',
                visible: !willBePocket,
                pocketMode: willBePocket
              }).catch(() => {});
            }
          });
        });
      }
    });
  }

  // Start Focus Session Button in Popup
  const startFocusBtn = document.getElementById('popup-start-focus-btn');
  if (startFocusBtn) {
    startFocusBtn.addEventListener('click', async () => {
      const discSelect = document.getElementById('popup-focus-discipline');
      const durSelect = document.getElementById('popup-focus-duration');
      const shieldChk = document.getElementById('popup-focus-shield-toggle');
      const discipline = discSelect ? discSelect.value : 'coding';
      const durationMinutes = durSelect ? parseInt(durSelect.value, 10) || 25 : 25;
      const focusShield = shieldChk ? !!shieldChk.checked : false;
      if (state.settings) state.settings.focusShieldEnabled = focusShield;

      PoyoriEngine.startFocusSession(state, {
        discipline,
        durationMinutes,
        pinnedTaskId: state.activeTaskId || null,
        focusShield
      });
      audioSynth.chirp();
      await saveState(state);
      renderPet();
      showFeedback(`Started ${durationMinutes}m ${discipline.toUpperCase()} Focus!`);
    });
  }

  // Complete Focus Session Button in Popup
  const completeFocusBtn = document.getElementById('popup-complete-focus-btn');
  if (completeFocusBtn) {
    completeFocusBtn.addEventListener('click', async () => {
      if (state && state.focusSession && state.focusSession.isActive) {
        const res = PoyoriEngine.completeFocusSession(state);
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderPet();
        showFeedback(`Focus Complete! (+${res.kobanReward} Koban, +${res.xpReward} XP)`);
      }
    });
  }

  // Stop Focus Session Button
  const stopFocusBtn = document.getElementById('popup-stop-focus-btn');
  if (stopFocusBtn) {
    stopFocusBtn.addEventListener('click', async () => {
      if (state && state.focusSession && state.focusSession.isActive) {
        PoyoriEngine.cancelFocusSession(state);
        audioSynth.boop();
        await saveState(state);
        renderPet();
        showFeedback('Focus session stopped.');
      }
    });
  }

  // Add Task Button in Popup
  const addTaskBtn = document.getElementById('popup-add-task-btn');
  const newTaskInput = document.getElementById('popup-new-task-input');
  if (addTaskBtn && newTaskInput) {
    const submitPopupTask = async () => {
      const title = newTaskInput.value ? newTaskInput.value.trim() : '';
      if (!title) return;
      const res = PoyoriEngine.addTask(state, title);
      if (res.success) {
        if (!state.activeTaskId) {
          PoyoriEngine.pinTask(state, res.task.id);
        }
        newTaskInput.value = '';
        audioSynth.chirp();
        await saveState(state);
        renderPet();
        showFeedback('Focus task added!');
      }
    };
    addTaskBtn.addEventListener('click', submitPopupTask);
    newTaskInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitPopupTask();
    });
  }
}

// Synchronize state across tabs and background service worker
subscribeState((newState) => {
  if (!newState) return;
  state = newState;
  renderPet();
});

window.addEventListener('beforeunload', () => {
  if (state && state.focusSession && state.focusSession.isActive) {
    state.focusSession.lastTickAt = Date.now();
    saveState(state);
  }
});

initPopup();
