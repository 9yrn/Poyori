/**
 * Poyori (ポヨリ) — Mochimori Dashboard & Preferences Controller
 * Manages all dashboard tabs, interactive settings, bestiary matrix,
 * task management, and domain tracking.
 */

import { getState, saveState, subscribeState } from '../shared/storage.js';
import { CREATURES, STAGES, FOOD_ITEMS, ACCESSORIES, PALETTES, DOMAIN_PRESETS, BRANCHES, ACHIEVEMENTS, CONSOLE_SKINS, HABITAT_THEMES, getTerm, DEFAULT_STATE, getCreatureSound } from '../shared/constants.js';
import { PoyoriEngine } from '../shared/game-engine.js';
import { getCreatureSprite } from '../content/sprites.js';
import { audioSynth } from '../ui/audio.js';
import { getPixelIconHtml } from '../shared/pixel-icons.js';
import { CelebrationModal } from '../ui/celebration-modal.js';
import { TutorialModal } from '../ui/tutorial-modal.js';

let state = null;
let activeBranchFilter = 'all';
let celebrationModal = null;
let tutorialModal = null;
let dashFocusInterval = null;

/**
 * Initialize dashboard upon DOM ready
 */
async function initDashboard() {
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

  // Initialize celebration & tutorial modals
  celebrationModal = new CelebrationModal(document.body);
  tutorialModal = new TutorialModal(document.body, {
    state,
    onFinish: async () => {
      await saveState(state);
      renderAll();
    }
  });

  // Check if initial onboarding tutorial needs to be shown
  if (state.settings && state.settings.tutorialCompleted === false) {
    tutorialModal.show({ state });
  }

  // Initialize audio volume and mute settings
  if (state.settings) {
    audioSynth.setVolume(state.settings.soundVolume);
    audioSynth.setMuted(state.settings.soundMuted);
  }

  // Bind sidebar navigation tabs
  setupNavigation();

  // Initial render of all views
  renderAll();

  // Bind actions across tabs
  setupOverviewActions();
  setupTaskActions();
  setupWebsiteActions();
  setupSettingsActions();
  setupDevAccess();
}

/**
 * Set up sidebar tab switching
 */
function setupNavigation() {
  // Populate navigation icons with 9-bit pixel art
  document.getElementById('nav-icon-overview').innerHTML = getPixelIconHtml('stats_bars', 16);
  document.getElementById('nav-icon-bestiary').innerHTML = getPixelIconHtml('book_zukan', 16);
  document.getElementById('nav-icon-tasks').innerHTML = getPixelIconHtml('tasks_scroll', 16);
  document.getElementById('nav-icon-wardrobe').innerHTML = getPixelIconHtml('wardrobe_robe', 16);
  document.getElementById('nav-icon-websites').innerHTML = getPixelIconHtml('globe', 16);
  document.getElementById('nav-icon-settings').innerHTML = getPixelIconHtml('gear', 16);

  const devIconEl = document.getElementById('nav-icon-devport');
  if (devIconEl) devIconEl.innerHTML = getPixelIconHtml('gear', 16);

  const navBtns = document.querySelectorAll('.nav-btn');
  const panes = document.querySelectorAll('.tab-pane');
  const heading = document.getElementById('page-heading');
  const subheading = document.getElementById('page-subheading');

  const titles = {
    overview: { h: 'Pet Overview', sub: 'Monitor your virtual companion\'s vitals, stage, and happiness.' },
    bestiary: { h: 'Mochimori Zukan (図鑑)', sub: 'Explore discovered creatures, evolution paths, and Kōmyō forms.' },
    tasks: { h: 'Tasks & Trials (Shiren)', sub: 'Complete your own daily to-dos to earn food items and pixel coins.' },
    wardrobe: { h: 'Wardrobe & Shop (Kisekae)', sub: 'Customize Poyori with pixel accessories and retro LCD palettes.' },
    websites: { h: 'Website Tracking & Rules', sub: 'Classify educational study domains and distracting time sinks.' },
    settings: { h: 'Preferences & Game Rules', sub: 'Customize language, consequence modes, sound, and sleep schedules.' },
    devport: { h: 'Dev Access Port // 神獣デバッグ', sub: 'God Mode, 24-Creature Morpher, Unlimited Koban & Sandbox Controls.' }
  };

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.dataset.tab;
      navBtns.forEach(b => b.classList.remove('active'));
      panes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPane = document.getElementById(`tab-${tabId}`);
      if (targetPane) targetPane.classList.add('active');

      if (titles[tabId]) {
        heading.textContent = titles[tabId].h;
        subheading.textContent = titles[tabId].sub;
      }

      audioSynth.boop();
    });
  });
}

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

function applyFontSizeClass(fontSize) {
  document.documentElement.classList.remove('font-size-normal', 'font-size-large', 'font-size-huge');
  document.documentElement.classList.add(`font-size-${fontSize || 'normal'}`);
}

/**
 * Master render function that refreshes all dashboard sections
 */
function renderAll() {
  applyFontSizeClass(state.settings?.fontSize || 'normal');
  renderSidebar();
  renderOverview();
  renderBestiary();
  renderTasks();
  renderWardrobe();
  renderMarket();
  renderWebsites();
  renderSettings();
}

/**
 * Renders sidebar metadata
 */
function renderSidebar() {
  const pet = state.pet;
  const brandImg = document.getElementById('brand-sprite');
  const isPetted = Date.now() - (pet.lastPettedAt || 0) < 2500;
  brandImg.src = getCreatureSprite(pet.creatureId, isPetted ? 'petted' : 'idle1', pet.accessory, pet.theme || 'classic_default');

  document.getElementById('sidebar-coin-label').innerHTML = `${getPixelIconHtml('coin', 14)} Koban:`;
  document.getElementById('sidebar-streak-label').innerHTML = `${getPixelIconHtml('flame', 14)} Streak:`;

  document.getElementById('sidebar-coins').textContent = state.koban || 0;
  document.getElementById('sidebar-streak').textContent = `${state.stats.currentStreak} Days`;

  const isHardcore = state.settings?.consequenceMode === 'hardcore';
  const modeLabel = document.getElementById('sidebar-mode-label');
  if (modeLabel) {
    modeLabel.textContent = isHardcore ? '[HARDCORE MODE]' : '[COZY MODE]';
    modeLabel.style.color = isHardcore ? '#ff7675' : 'var(--accent-cyan)';
  }
}

let selectedOverviewRosterIndex = 0;

/**
 * Renders Pet Overview tab with Companion Carousel & 3D Flippable Card
 */
function renderOverview() {
  const roster = (Array.isArray(state.roster) && state.roster.length > 0)
    ? state.roster
    : [{
        creatureId: state.pet.creatureId,
        name: state.pet.name,
        stage: state.pet.stage || 1,
        level: state.pet.level || 1,
        xp: state.pet.xp || 0,
        theme: state.pet.theme || 'classic_default'
      }];

  if (selectedOverviewRosterIndex >= roster.length) {
    selectedOverviewRosterIndex = 0;
  }

  const activeRosterIdx = state.activeRosterIndex || 0;
  const isSelectedActive = selectedOverviewRosterIndex === activeRosterIdx;
  const currentCompanion = roster[selectedOverviewRosterIndex] || roster[0];
  const pet = isSelectedActive ? state.pet : currentCompanion;

  const creature = CREATURES[pet.creatureId] || CREATURES.coding_tamago || CREATURES.denki_tamago;
  const stageMeta = STAGES[(pet.stage || 1) - 1] || STAGES[0];
  const mode = state.settings.languageMode || 'bilingual';

  // Render Companion Carousel Shelf
  const shelfCount = document.getElementById('dash-roster-count');
  if (shelfCount) {
    shelfCount.textContent = `${roster.length} Companion${roster.length > 1 ? 's' : ''}`;
  }

  const carouselTabs = document.getElementById('companion-tabs-row');
  if (carouselTabs) {
    carouselTabs.innerHTML = roster.map((comp, idx) => {
      const isSel = idx === selectedOverviewRosterIndex;
      const isAct = idx === activeRosterIdx;
      return `
        <button class="companion-tab-btn ${isSel ? 'active' : ''}" data-index="${idx}">
          ${isAct ? '<span class="tab-dot" title="Active Roaming Companion"></span>' : ''}
          <span>${escapeHtml(comp.name) || 'Companion'}</span>
          <span style="opacity: 0.7; font-size: 7px;">Lv. ${comp.level || 1}</span>
          ${isAct ? '<span style="color: var(--c-emerald); font-size: 7px;">[Active]</span>' : ''}
        </button>
      `;
    }).join('');

    carouselTabs.querySelectorAll('.companion-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.index);
        selectedOverviewRosterIndex = idx;
        audioSynth.chirp();
        renderOverview();
      };
    });
  }

  // Populate action button icons
  const careFeedIcon = document.getElementById('care-icon-feed');
  if (careFeedIcon) careFeedIcon.innerHTML = getPixelIconHtml('apple', 14);
  const carePetIcon = document.getElementById('care-icon-pet');
  if (carePetIcon) carePetIcon.innerHTML = getPixelIconHtml('hand_pet', 14);
  const careSleepIcon = document.getElementById('care-icon-sleep');
  if (careSleepIcon) careSleepIcon.innerHTML = getPixelIconHtml('sleep_zzz', 14);

  // Populate vital icons
  const vitalOnaka = document.getElementById('vital-icon-onaka');
  if (vitalOnaka) vitalOnaka.innerHTML = getPixelIconHtml('heart_full', 14);
  const vitalGenki = document.getElementById('vital-icon-genki');
  if (vitalGenki) vitalGenki.innerHTML = getPixelIconHtml('spark', 14);
  const vitalKizuna = document.getElementById('vital-icon-kizuna');
  if (vitalKizuna) vitalKizuna.innerHTML = getPixelIconHtml('sakura', 14);
  const vitalXp = document.getElementById('vital-icon-xp');
  if (vitalXp) vitalXp.innerHTML = getPixelIconHtml('star', 14);

  // Screen header & body
  const nameEl = document.getElementById('pet-display-name');
  if (nameEl) {
    const genderIcon = getPixelIconHtml(pet.gender === 'male' ? 'gender_male' : 'gender_female', 12);
    nameEl.innerHTML = `${escapeHtml(pet.name)} ${genderIcon} ${pet.isKomyo ? getPixelIconHtml('star', 12) : ''}`;
  }


  const dashRenameBtn = document.getElementById('dash-rename-btn');
  if (dashRenameBtn) {
    dashRenameBtn.onclick = async () => {
      const curName = pet.name || 'Poyori';
      const newName = window.prompt('Enter a custom name for your companion (1-20 characters):', curName);
      if (newName && newName.trim()) {
        const trimmed = newName.trim();
        if (isSelectedActive) {
          PoyoriEngine.setPetCustomName(state, trimmed);
        } else {
          currentCompanion.name = trimmed;
        }
        await saveState(state);
        renderAll();
      }
    };
  }

  const branchEl = document.getElementById('pet-display-branch');
  if (branchEl) {
    branchEl.textContent = (creature.branch || state.pet.chosenBranch || 'coding').toUpperCase();
  }

  const lvlEl = document.getElementById('pet-display-level');
  if (lvlEl) lvlEl.textContent = `Lv. ${pet.level || 1}`;

  const isHardcore = state.settings?.consequenceMode === 'hardcore';
  const petModeEl = document.getElementById('pet-display-mode');
  if (petModeEl) {
    petModeEl.textContent = isHardcore ? '[HARDCORE]' : '[COZY]';
    petModeEl.style.color = isHardcore ? '#ff7675' : '#45b7b8';
    petModeEl.style.borderColor = isHardcore ? '#ff7675' : '#45b7b8';
  }

  const currentMood = isSelectedActive ? PoyoriEngine.getPetMood(state) : 'cheerful';
  const isPetted = isSelectedActive && (Date.now() - (state.pet.lastPettedAt || 0) < 2500);
  let action = 'idle1';
  if (isPetted) action = 'petted';
  else if (isSelectedActive && state.pet.isSleeping) action = 'sleep';
  else if (currentMood === 'grumpy') action = 'grumpy';

  const spriteImg = document.getElementById('overview-pet-img');
  if (spriteImg) {
    spriteImg.src = getCreatureSprite(pet.creatureId, action, isSelectedActive ? state.pet.accessory : 'none', pet.theme || 'classic_default');
    const px = state.settings?.petSizePx || 64;
    spriteImg.style.width = `${px}px`;
    spriteImg.style.height = `${px}px`;
    const isKomyo = Boolean(pet.isKomyo);
    const isHighBond = Boolean((pet.kizuna || 0) >= 80);
    spriteImg.style.filter = isKomyo
      ? 'drop-shadow(0 0 8px #fedb72) drop-shadow(0 2px 4px rgba(0,0,0,0.3))'
      : isHighBond
        ? 'drop-shadow(0 0 6px #fd79a8) drop-shadow(0 2px 4px rgba(0,0,0,0.3))'
        : '';
  }

  // Update Living Habitat Diorama & Focus Study Prop on Dashboard Stage
  const dioramaEl = document.getElementById('dash-screen-diorama');
  if (dioramaEl) {
    const phase = PoyoriEngine.getHabitatPhase(state);
    dioramaEl.classList.remove('habitat-morning', 'habitat-day', 'habitat-sunset', 'habitat-night');
    dioramaEl.classList.add(`habitat-${phase}`);
    dioramaEl.dataset.habitat = phase;
  }
  const studyPropEl = document.getElementById('dash-focus-study-prop');
  if (studyPropEl) {
    if (state.focusSession && state.focusSession.isActive) {
      const propMap = {
        coding: 'prop_coding', denki: 'prop_coding',
        creative: 'prop_creative',
        literature: 'prop_literature', monogatari: 'prop_literature',
        research: 'prop_research', chishiki: 'prop_research',
        gaming: 'prop_gaming',
        personal: 'prop_personal'
      };
      const disc = state.focusSession.discipline || 'coding';
      studyPropEl.innerHTML = getPixelIconHtml(propMap[disc] || 'prop_coding', 16);
      studyPropEl.style.display = 'inline-block';
    } else {
      studyPropEl.style.display = 'none';
    }
  }

  const stageTitleEl = document.getElementById('overview-stage-title');
  if (stageTitleEl) {
    stageTitleEl.textContent = `${getTerm(stageMeta.termKey, mode)} — ${creature.name}`;
  }

  const soundBubble = document.getElementById('dash-sound-bubble');
  if (soundBubble) {
    soundBubble.textContent = getCreatureSound(pet.creatureId);
    soundBubble.style.display = 'inline-block';
  }

  let moodDesc = getTerm('moodCheerful', mode) || 'Cheerful & Healthy';
  if (isSelectedActive && state.pet.isSleeping) moodDesc = `${getTerm('moodSleepy', mode)} (Recovering Energy)`;
  else if (isSelectedActive && state.pet.isSick) moodDesc = `${getTerm('moodSick', mode)} (Needs Care / Medicine)`;
  else if (currentMood === 'grumpy') moodDesc = `${getTerm('moodGrumpy', mode)} (Neglected / Pouting)`;
  else if (!isSelectedActive) moodDesc = `Resting in Roster (Lv. ${pet.level || 1})`;
  const moodEl = document.getElementById('overview-mood-txt');
  if (moodEl) moodEl.textContent = moodDesc;

  // Active roaming status & switcher button
  const activeBadge = document.getElementById('companion-active-badge');
  const setActiveBtn = document.getElementById('btn-set-active-companion');
  if (activeBadge && setActiveBtn) {
    if (isSelectedActive) {
      activeBadge.style.display = 'inline-block';
      setActiveBtn.style.display = 'none';
    } else {
      activeBadge.style.display = 'none';
      setActiveBtn.style.display = 'inline-block';
      setActiveBtn.onclick = async () => {
        PoyoriEngine.switchActivePet(state, selectedOverviewRosterIndex);
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderAll();
      };
    }
  }

  // 3D Flippable Card Information (i) and Flip-Back Button Setup
  const infoBtn = document.getElementById('btn-pet-info');
  const flipBackBtn = document.getElementById('btn-pet-flip-back');
  const flipperInner = document.getElementById('pet-card-3d-inner');

  if (infoBtn && flipperInner) {
    infoBtn.onclick = (e) => {
      e.stopPropagation();
      flipperInner.classList.toggle('is-flipped');
      audioSynth.chirp();
    };
  }

  if (flipBackBtn && flipperInner) {
    flipBackBtn.onclick = (e) => {
      e.stopPropagation();
      flipperInner.classList.remove('is-flipped');
      audioSynth.boop();
    };
  }

  // Back Face Header
  const backTitle = document.getElementById('back-vitals-title');
  if (backTitle) backTitle.textContent = `${pet.name}'s Vitals`;
  const backSubtitle = document.getElementById('back-companion-subtitle');
  if (backSubtitle) backSubtitle.textContent = `${creature.name} • Stage ${pet.stage || 1} • Lv. ${pet.level || 1}`;

  // Vitals meters
  const onakaVal = isSelectedActive ? state.pet.onaka : (pet.onaka ?? 80);
  const genkiVal = isSelectedActive ? state.pet.genki : (pet.genki ?? 100);
  const kizunaVal = isSelectedActive ? state.pet.kizuna : (pet.kizuna ?? 20);
  const xpVal = isSelectedActive ? state.pet.xp : (pet.xp ?? 0);
  const maxXp = stageMeta.minXp || 100;

  const roundedOnaka = Math.round(onakaVal);
  const roundedGenki = Math.round(genkiVal);
  const roundedKizuna = Math.round(kizunaVal);
  const roundedXp = Math.round(xpVal);

  const txtOnaka = document.getElementById('txt-onaka');
  if (txtOnaka) txtOnaka.textContent = `${roundedOnaka}%`;
  const meterOnaka = document.getElementById('meter-onaka');
  if (meterOnaka) meterOnaka.style.width = `${Math.min(100, Math.max(0, roundedOnaka))}%`;

  const txtGenki = document.getElementById('txt-genki');
  if (txtGenki) txtGenki.textContent = `${roundedGenki}%`;
  const meterGenki = document.getElementById('meter-genki');
  if (meterGenki) meterGenki.style.width = `${Math.min(100, Math.max(0, roundedGenki))}%`;

  const txtKizuna = document.getElementById('txt-kizuna');
  if (txtKizuna) txtKizuna.textContent = `${roundedKizuna}%`;
  const meterKizuna = document.getElementById('meter-kizuna');
  if (meterKizuna) meterKizuna.style.width = `${Math.min(100, Math.max(0, roundedKizuna))}%`;

  const txtXp = document.getElementById('txt-xp');
  if (txtXp) txtXp.textContent = `${roundedXp} / ${maxXp} XP`;
  const meterXp = document.getElementById('meter-xp');
  if (meterXp) meterXp.style.width = `${Math.min(100, Math.round((roundedXp / maxXp) * 100))}%`;

  // Meta statistics
  const statTasksDone = document.getElementById('stat-tasks-done');
  if (statTasksDone) statTasksDone.textContent = state.stats?.totalTasksDone || 0;

  const eduMap = state.stats?.totalMinutesEdu || {};
  const totalStudyMinutes = Math.round(
    Math.max(eduMap.coding || 0, eduMap.denki || 0) +
    (eduMap.creative || 0) +
    Math.max(eduMap.literature || 0, eduMap.monogatari || 0) +
    Math.max(eduMap.research || 0, eduMap.chishiki || 0) +
    (eduMap.gaming || 0) +
    (eduMap.personal || 0)
  );
  const statStudy = document.getElementById('stat-study-time');
  if (statStudy) statStudy.textContent = `${totalStudyMinutes}m`;
  const statDistract = document.getElementById('stat-distract-time');
  if (statDistract) statDistract.textContent = `${Math.round(state.stats?.totalMinutesDistraction || 0)}m`;

  // Sickness cure action
  const cureBtn = document.getElementById('btn-care-cure');
  if (cureBtn) {
    cureBtn.style.display = (isSelectedActive && state.pet.isSick) ? 'inline-block' : 'none';
    const cureIcon = document.getElementById('care-icon-cure');
    if (cureIcon) cureIcon.innerHTML = getPixelIconHtml('cross', 14);
    cureBtn.onclick = async () => {
      const inv = state.inventory || {};
      if (!inv.yakuso || inv.yakuso <= 0) {
        if (state.koban >= 15) {
          PoyoriEngine.buyFoodItem(state, 'yakuso');
        } else {
          audioSynth.boop();
          if (celebrationModal) {
            celebrationModal.show({
              type: 'alert',
              title: 'NOT ENOUGH KOBAN!',
              subtitle: 'Medicine Shortage',
              badgeText: 'NEED KOBAN',
              desc: 'Need 15 Koban for Yakusō Medicine to cure sickness!\nComplete trials or study sessions to earn coins.',
              iconKey: 'herb_leaf',
              cost: 15,
              actionLabel: 'Got it!'
            });
          } else {
            alert('Need 15 Koban for Yakusō Medicine!');
          }
          return;
        }
      }
      const res = PoyoriEngine.curePet(state);
      if (res.success) {
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderAll();
      }
    };
  }

  // Focus Session Controls in Overview
  const focusCountdown = document.getElementById('dash-focus-countdown');
  const startFocusBtn = document.getElementById('dash-start-focus-btn');
  const completeFocusBtn = document.getElementById('dash-complete-focus-btn');
  const stopFocusBtn = document.getElementById('dash-stop-focus-btn');
  const discSelect = document.getElementById('dash-focus-discipline');
  const durSelect = document.getElementById('dash-focus-duration');
  const taskSelect = document.getElementById('dash-focus-task-select');
  const shieldChk = document.getElementById('dash-focus-shield-chk');
  const focusMetaRow = document.getElementById('dash-focus-meta-row');

  if (focusMetaRow) {
    const flowStreak = state.stats?.flowStreak || 0;
    const bondActive = (state.pet?.kizuna || 0) >= 80;
    focusMetaRow.textContent = `Flow Streak: ${flowStreak} | Zero-Distraction = 1.5x Flow Bonus` + (bondActive ? ' | [BOND BOOST +20% ACTIVE]' : '');
  }

  if (shieldChk && state.settings) {
    shieldChk.checked = !!state.settings.focusShieldEnabled;
    shieldChk.onchange = async () => {
      state.settings.focusShieldEnabled = !!shieldChk.checked;
      if (state.focusSession && state.focusSession.isActive) {
        state.focusSession.focusShield = !!shieldChk.checked;
      }
      await saveState(state);
    };
  }

  if (taskSelect) {
    const incompleteTasks = (state.tasks || []).filter(t => !t.completed);
    const currentPinned = (state.focusSession && state.focusSession.pinnedTaskId) || state.activeTaskId || '';
    taskSelect.innerHTML = `<option value="">-- Optional: Pin Active Task --</option>` +
      incompleteTasks.map(t => `<option value="${escapeHtml(t.id)}" ${t.id === currentPinned ? 'selected' : ''}>${escapeHtml(t.title)}</option>`).join('');
    taskSelect.onchange = async () => {
      PoyoriEngine.pinTask(state, taskSelect.value || null);
      await saveState(state);
    };
  }

  if (state.focusSession && state.focusSession.isActive) {
    if (focusCountdown) {
      focusCountdown.style.display = 'inline-block';
      const mins = Math.floor((state.focusSession.remainingSeconds || 0) / 60);
      const secs = (state.focusSession.remainingSeconds || 0) % 60;
      focusCountdown.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    if (startFocusBtn) startFocusBtn.style.display = 'none';
    if (completeFocusBtn) {
      completeFocusBtn.style.display = 'inline-block';
      completeFocusBtn.onclick = async () => {
        if (dashFocusInterval) {
          clearInterval(dashFocusInterval);
          dashFocusInterval = null;
        }
        PoyoriEngine.completeFocusSession(state);
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderAll();
      };
    }
    if (stopFocusBtn) {
      stopFocusBtn.style.display = 'inline-block';
      stopFocusBtn.onclick = async () => {
        if (dashFocusInterval) {
          clearInterval(dashFocusInterval);
          dashFocusInterval = null;
        }
        PoyoriEngine.cancelFocusSession(state);
        audioSynth.boop();
        await saveState(state);
        renderAll();
      };
    }

    if (!dashFocusInterval && typeof window !== 'undefined') {
      dashFocusInterval = setInterval(async () => {
        if (!state.focusSession || !state.focusSession.isActive) {
          clearInterval(dashFocusInterval);
          dashFocusInterval = null;
          return;
        }

        const rem = state.focusSession.endsAt
          ? Math.max(0, Math.ceil((state.focusSession.endsAt - Date.now()) / 1000))
          : Math.max(0, (state.focusSession.remainingSeconds || 0) - 1);
        state.focusSession.remainingSeconds = rem;

        if (rem > 0) {
          const mins = Math.floor(rem / 60);
          const secs = rem % 60;
          const countdownEl = document.getElementById('dash-focus-countdown');
          if (countdownEl) {
            countdownEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
          }
        } else {
          clearInterval(dashFocusInterval);
          dashFocusInterval = null;
          PoyoriEngine.completeFocusSession(state);
          audioSynth.shinkaFanfare();
          await saveState(state);
          renderAll();
        }
      }, 1000);
    }
  } else {
    if (dashFocusInterval) {
      clearInterval(dashFocusInterval);
      dashFocusInterval = null;
    }
    if (focusCountdown) focusCountdown.style.display = 'none';
    if (completeFocusBtn) completeFocusBtn.style.display = 'none';
    if (stopFocusBtn) stopFocusBtn.style.display = 'none';
    if (startFocusBtn) {
      startFocusBtn.style.display = 'inline-block';
      startFocusBtn.onclick = async () => {
        const disc = discSelect?.value || 'coding';
        const dur = parseInt(durSelect?.value, 10) || 25;
        const pinnedTaskId = taskSelect?.value || state.activeTaskId || null;
        const focusShield = shieldChk ? !!shieldChk.checked : false;
        if (state.settings) state.settings.focusShieldEnabled = focusShield;
        PoyoriEngine.startFocusSession(state, { discipline: disc, durationMinutes: dur, pinnedTaskId, focusShield });
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderAll();
      };
    }
  }

  renderAnalytics();

  // Apply active LCD palette to the preview frame
  const palette = PALETTES[state.pet.palette] || PALETTES.classic_lcd;
  const frame = document.getElementById('lcd-screen-preview');
  if (frame) {
    frame.style.background = palette.screenBg;
    frame.style.color = palette.dark;
  }
}

/**
 * Renders 7-Day Productivity Chart & 6-Discipline Mastery Breakdown
 */
function renderAnalytics() {
  const chartEl = document.getElementById('dash-7day-chart');
  const barsEl = document.getElementById('dash-discipline-bars');
  const badgesEl = document.getElementById('dash-analytics-summary-badges');
  if (!chartEl || !barsEl) return;

  const analytics = PoyoriEngine.getSevenDayAnalytics(state);
  if (badgesEl) {
    badgesEl.innerHTML = `
      <span>${getPixelIconHtml('spark', 12)} Sessions: ${analytics.totalFocusSessions}</span>
      <span>${getPixelIconHtml('flame', 12)} Focus Mins: ${analytics.totalFocusMinutes}m</span>
      <span>${getPixelIconHtml('trophy', 12)} Best Flow: ${analytics.bestFlowStreak}</span>
    `;
  }

  const maxDayMins = Math.max(30, ...analytics.days.map(d => (d.eduMinutes || 0) + (d.focusMinutes || 0)));
  chartEl.innerHTML = analytics.days.map(day => {
    const totalMins = Math.round(Math.max(day.eduMinutes || 0, day.focusMinutes || 0));
    const heightPct = Math.max(8, Math.min(100, Math.round((totalMins / maxDayMins) * 100)));
    return `
      <div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 4px;" title="${day.date}: ${totalMins}m study/focus, ${day.tasksDone} tasks">
        <span style="font-size: 9px; color: var(--accent-gold);">${totalMins}m</span>
        <div style="width: 100%; max-width: 24px; height: ${heightPct}%; background: linear-gradient(180deg, #00e5ff, #0984e3); border: 1px solid #24140e; border-radius: 3px 3px 0 0;"></div>
        <span style="font-size: 10px; color: #cbd5e1;">${escapeHtml(day.label)}</span>
      </div>
    `;
  }).join('');

  const branchColors = {
    coding: '#00e5ff',
    creative: '#ff007f',
    literature: '#ff9f43',
    research: '#9b59b6',
    gaming: '#e74c3c',
    personal: '#2ecc71'
  };
  const totalBranch = Math.max(1, analytics.totalBranchMinutes || 1);

  barsEl.innerHTML = Object.entries(analytics.branchMinutes).map(([branchId, mins]) => {
    const pct = analytics.totalBranchMinutes > 0 ? Math.round((mins / totalBranch) * 100) : 0;
    const bMeta = (BRANCHES && BRANCHES[branchId]) || { name: branchId };
    return `
      <div style="display: flex; flex-direction: column; gap: 2px;">
        <div style="display: flex; justify-content: space-between; font-size: 11px;">
          <span>${escapeHtml(bMeta.name || branchId)}</span>
          <span style="color: var(--accent-gold);">${mins}m (${pct}%)</span>
        </div>
        <div style="height: 7px; background: rgba(0,0,0,0.35); border-radius: 4px; overflow: hidden; border: 1px solid rgba(255,255,255,0.08);">
          <div style="width: ${pct}%; height: 100%; background: ${branchColors[branchId] || '#00e5ff'};"></div>
        </div>
      </div>
    `;
  }).join('');
}


/**
 * Overview care button handlers
 */
function setupOverviewActions() {
  document.getElementById('btn-care-feed').addEventListener('click', async () => {
    const inv = state.inventory;
    const itemToFeed = Object.keys(inv).find(k => inv[k] > 0) || 'ringo';
    const res = PoyoriEngine.feed(state, itemToFeed);
    if (res.success) {
      audioSynth.munch();
      await saveState(state);
      renderAll();

      if (res.evolution && res.evolution.evolved && celebrationModal) {
        const evo = res.evolution;
        const isHatch = evo.stage === 2;
        celebrationModal.show({
          type: isHatch ? 'hatch' : 'evolution',
          title: isHatch ? 'EGG HATCHED!' : (evo.isKomyo ? 'MYTHIC ASCENSION!' : 'EVOLUTION UNLOCKED!'),
          subtitle: isHatch ? '生まれ (Umare) - A New Life Begins!' : '神獣進化 (Shinju Shinka) - Divine Evolution!',
          name: `${evo.creature.name} (${evo.creature.jaName})`,
          badgeText: `STAGE ${evo.stage || 2} ・ ${evo.creature.branch.toUpperCase()}`,
          spriteUrl: getCreatureSprite(evo.newId, 'idle1', state.pet.accessory),
          description: evo.creature.desc || 'Your dedication and focused habits have guided Poyori to evolve!',
          actionLabel: 'Name & Continue!',
          enableNaming: true,
          currentName: state.pet.name,
          onAction: async (newName) => {
            if (newName && newName.trim()) {
              PoyoriEngine.setPetCustomName(state, newName.trim());
              await saveState(state);
              renderAll();
            }
          }
        });
      }
    } else {
      audioSynth.boop();
      alert('No food in stock! Complete tasks to earn snacks.');
    }
  });

  const handlePetInteraction = async () => {
    const res = PoyoriEngine.pet(state);
    audioSynth.purr();
    audioSynth.playAnimalSound(state.pet?.creatureId);
    await saveState(state);
    renderSidebar();
    renderOverview();

    const petImg = document.getElementById('overview-pet-img');
    if (petImg) petImg.classList.add('petting-reaction');
    const brandImg = document.getElementById('brand-sprite');
    if (brandImg) brandImg.classList.add('petting-reaction');

    setTimeout(() => {
      if (petImg) petImg.classList.remove('petting-reaction');
      if (brandImg) brandImg.classList.remove('petting-reaction');
      renderSidebar();
      renderOverview();
    }, 2500);

    if (res.evolution && res.evolution.evolved && celebrationModal) {
      const evo = res.evolution;
      const isHatch = evo.stage === 2;
      celebrationModal.show({
        type: isHatch ? 'hatch' : 'evolution',
        title: isHatch ? 'EGG HATCHED!' : (evo.isKomyo ? 'MYTHIC ASCENSION!' : 'EVOLUTION UNLOCKED!'),
        subtitle: isHatch ? '生まれ (Umare) - A New Life Begins!' : '神獣進化 (Shinju Shinka) - Divine Evolution!',
        name: `${evo.creature.name} (${evo.creature.jaName})`,
        badgeText: `STAGE ${evo.stage || 2} ・ ${evo.creature.branch.toUpperCase()}`,
        spriteUrl: getCreatureSprite(evo.newId, 'idle1', state.pet.accessory),
        description: evo.creature.desc || 'Your dedication and focused habits have guided Poyori to evolve!',
        actionLabel: 'Name & Continue!',
        enableNaming: true,
        currentName: state.pet.name,
        onAction: async (newName) => {
          if (newName && newName.trim()) {
            PoyoriEngine.setPetCustomName(state, newName.trim());
            await saveState(state);
            renderAll();
          }
        }
      });
    }
  };

  const carePetBtn = document.getElementById('btn-care-pet');
  if (carePetBtn) carePetBtn.onclick = handlePetInteraction;
  const overviewPetSprite = document.getElementById('overview-pet-img');
  if (overviewPetSprite) overviewPetSprite.onclick = handlePetInteraction;
  const brandPetSprite = document.getElementById('brand-sprite');
  if (brandPetSprite) brandPetSprite.onclick = handlePetInteraction;

  const dashSoundBubble = document.getElementById('dash-sound-bubble');
  if (dashSoundBubble) {
    dashSoundBubble.onclick = () => {
      dashSoundBubble.textContent = getCreatureSound(state.pet?.creatureId);
      audioSynth.playAnimalSound(state.pet?.creatureId);
    };
  }

  document.getElementById('btn-care-sleep').addEventListener('click', async () => {
    state.pet.isSleeping = !state.pet.isSleeping;
    if (state.pet.isSleeping) audioSynth.snore();
    else audioSynth.chirp();
    await saveState(state);
    renderAll();
  });
}

/**
 * Renders Bestiary tab with all 24 creatures
 */
function renderBestiary() {
  const container = document.getElementById('bestiary-grid');
  if (!container) return;
  PoyoriEngine.syncDiscoveredCreatures(state);

  const filterBtns = document.querySelectorAll('.filter-chip');
  filterBtns.forEach(btn => {
    btn.onclick = () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeBranchFilter = btn.dataset.branch;
      renderBestiary();
    };
  });

  const allCreatures = Object.values(CREATURES).filter(c => {
    if (c.isAlias) return false;
    if (activeBranchFilter === 'all') return true;
    return c.branch === activeBranchFilter;
  });

  container.innerHTML = allCreatures.map(c => {
    const isKnown = PoyoriEngine.isCreatureDiscovered(state, c.id);
    const sprite = isKnown ? getCreatureSprite(c.id, 'idle1') : '';
    return `
      <div class="creature-card ${isKnown ? 'discovered' : 'undiscovered'}">
        <div class="creature-card-img">
          ${isKnown ? `<img src="${sprite}" alt="${c.name}" class="pixel-sprite" style="width: 48px; height: 48px;">` : getPixelIconHtml('mystery', 36)}
        </div>
        <div class="creature-card-title">${isKnown ? `${c.name} (${c.jaName})` : '??? (Undiscovered)'}</div>
        <div class="creature-card-sub">${c.branch.toUpperCase()}・Stage ${c.stage} ${c.isKomyo ? `${getPixelIconHtml('star', 12)} Kōmyō` : ''}</div>
        <p class="creature-card-desc">${isKnown ? c.desc : 'Study and raise your companion to unlock this evolutionary form.'}</p>
      </div>
    `;
  }).join('');

  renderAchievements();
  renderCompanionRoster();
}

/**
 * Renders Unlockable Productivity & Care Achievement Medals in Zukan tab
 */
function renderAchievements() {
  const grid = document.getElementById('dash-achievements-grid');
  if (!grid || !ACHIEVEMENTS) return;
  PoyoriEngine.checkAchievements(state);
  const unlocked = (state.stats && state.stats.unlockedAchievements) || [];

  grid.innerHTML = Object.values(ACHIEVEMENTS).map(medal => {
    const isUnlocked = unlocked.includes(medal.id);
    return `
      <div class="wardrobe-card" style="opacity: ${isUnlocked ? '1' : '0.6'}; border-color: ${isUnlocked ? 'var(--accent-gold)' : 'inherit'};">
        <div class="wardrobe-card-icon">${getPixelIconHtml(isUnlocked ? (medal.iconKey || 'trophy') : 'mystery', 24)}</div>
        <strong>${escapeHtml(medal.name)} (${escapeHtml(medal.jaName)})</strong>
        <small style="display: block; margin: 4px 0;">${escapeHtml(medal.desc)}</small>
        <span style="font-size: 11px; font-weight: bold; color: ${isUnlocked ? 'var(--accent-green)' : 'var(--accent-gold)'};">
          ${isUnlocked ? `${getPixelIconHtml('check', 10)} Unlocked (+${medal.rewardKoban} Koban)` : `Reward: +${medal.rewardKoban} Koban`}
        </span>
      </div>
    `;
  }).join('');
}

/**
 * Renders Companion Roster & Swapping in the Zukan / Evolution tab
 */
function renderCompanionRoster() {
  const rosterGrid = document.getElementById('dash-roster-grid');
  if (!rosterGrid) return;
  const roster = state.roster || [];
  rosterGrid.innerHTML = roster.map((comp, idx) => {
    const isAct = idx === (state.activeRosterIndex || 0);
    const cMeta = CREATURES[comp.creatureId] || CREATURES.denki_tamago;
    const compSprite = getCreatureSprite(comp.creatureId, 'idle1', isAct ? state.pet.accessory : (comp.accessory || 'none'), comp.theme || 'classic_default');
    return `
      <div class="wardrobe-card" style="position: relative; border-color: ${isAct ? 'var(--accent-cyan)' : 'inherit'};">
        <img src="${compSprite}" alt="${escapeHtml(comp.name)}" style="width: 48px; height: 48px; image-rendering: pixelated; margin: 0 auto 6px auto; display: block;" />
        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
          <strong style="font-size: 13px;">${escapeHtml(comp.name)}</strong>
          <button class="dash-roster-rename-btn" data-index="${idx}" title="Rename Companion" style="background:none; border:none; cursor:pointer; font-size:10px; color:inherit; opacity:0.8;">[edit]</button>
        </div>
        <small>${cMeta.name} • Lv. ${comp.level || 1}</small>
        <div style="margin-top: 8px;">
          ${isAct 
            ? '<span style="color: var(--accent-green); font-size: 11px; font-weight: bold;">Active Companion</span>'
            : `<button class="btn-primary dash-switch-roster-btn" data-index="${idx}" style="padding: 4px 10px; font-size: 11px;">Switch</button>`
          }
        </div>
      </div>
    `;
  }).join('');

  rosterGrid.querySelectorAll('.dash-switch-roster-btn').forEach(b => {
    b.onclick = async () => {
      const idx = Number(b.dataset.index);
      PoyoriEngine.switchActivePet(state, idx);
      audioSynth.shinkaFanfare();
      await saveState(state);
      renderAll();
    };
  });

  rosterGrid.querySelectorAll('.dash-roster-rename-btn').forEach(b => {
    b.onclick = async () => {
      const idx = Number(b.dataset.index);
      const comp = state.roster && state.roster[idx];
      if (!comp) return;
      const newName = window.prompt(`Enter a custom name for ${comp.name} (1-20 characters):`, comp.name);
      if (newName && newName.trim()) {
        comp.name = newName.trim();
        if (idx === (state.activeRosterIndex || 0)) {
          state.pet.name = newName.trim();
        }
        audioSynth.chirp();
        await saveState(state);
        renderAll();
      }
    };
  });
}

/**
 * Renders Tasks & Quests tab
 */
function renderTasks() {
  const taskListEl = document.getElementById('dash-task-list');
  const tasks = state.tasks || [];
  const pinnedId = (state.focusSession && state.focusSession.pinnedTaskId) || state.activeTaskId;

  taskListEl.innerHTML = tasks.length ? tasks.map(t => {
    const isPinned = !t.completed && t.id === pinnedId;
    return `
    <div class="task-item-dash ${t.completed ? 'done' : ''}" data-id="${t.id}" style="${isPinned ? 'border-color: var(--accent-cyan); background: rgba(0,229,255,0.08);' : ''}">
      <input type="checkbox" class="task-chk-dash" ${t.completed ? 'checked' : ''} ${t.completed ? 'disabled' : ''}>
      <span style="flex: 1;">${isPinned ? getPixelIconHtml('pin', 12) + ' ' : ''}${escapeHtml(t.title)}</span>
      <strong style="color: var(--accent-gold);">+${getPixelIconHtml('coin', 12)} ${t.coins}</strong>
      ${!t.completed ? `<button class="task-pin-dash btn-secondary" data-id="${t.id}" style="padding: 2px 8px; font-size: 10px;">${isPinned ? 'Pinned' : 'Pin to HUD'}</button>` : ''}
      <button class="task-del-dash" style="background: none; border: none; color: #ff7675; cursor: pointer;">${getPixelIconHtml('cross', 10)}</button>
    </div>
  `;
  }).join('') : '<p class="section-desc">No tasks active. Add one above!</p>';

  // Bind checkbox and delete
  taskListEl.querySelectorAll('.task-chk-dash').forEach(chk => {
    chk.onchange = async (e) => {
      const id = e.target.closest('.task-item-dash').dataset.id;
      const res = PoyoriEngine.completeTask(state, id);
      if (res.success) {
        audioSynth.taskDone();
        await saveState(state);
        renderAll();

        const evoRes = PoyoriEngine.checkEvolution(state);
        if (evoRes && evoRes.evolved && celebrationModal) {
          const isHatch = evoRes.stage === 2;
          celebrationModal.show({
            type: isHatch ? 'hatch' : 'evolution',
            title: isHatch ? 'EGG HATCHED!' : (evoRes.isKomyo ? 'MYTHIC ASCENSION!' : 'EVOLUTION UNLOCKED!'),
            subtitle: isHatch ? '生まれ (Umare) - A New Life Begins!' : '神獣進化 (Shinju Shinka) - Divine Evolution!',
            name: `${evoRes.creature.name} (${evoRes.creature.jaName})`,
            badgeText: `STAGE ${evoRes.stage || 2} ・ ${evoRes.creature.branch.toUpperCase()}`,
            spriteUrl: getCreatureSprite(evoRes.newId, 'idle1', state.pet.accessory),
            description: evoRes.creature.desc || 'Your dedication and focused habits have guided Poyori to evolve!',
            actionLabel: 'Name & Continue!',
            enableNaming: true,
            currentName: state.pet.name,
            onAction: async (newName) => {
              if (newName && newName.trim()) {
                PoyoriEngine.setPetCustomName(state, newName.trim());
                await saveState(state);
                renderAll();
              }
            }
          });
          await saveState(state);
          renderAll();
        }
      }
    };
  });

  taskListEl.querySelectorAll('.task-del-dash').forEach(btn => {
    btn.onclick = async (e) => {
      const id = e.target.closest('.task-item-dash').dataset.id;
      state.tasks = state.tasks.filter(t => t.id !== id);
      if (state.activeTaskId === id) state.activeTaskId = null;
      audioSynth.boop();
      await saveState(state);
      renderAll();
    };
  });

  taskListEl.querySelectorAll('.task-pin-dash').forEach(btn => {
    btn.onclick = async (e) => {
      const id = e.currentTarget.dataset.id;
      const curPinned = (state.focusSession && state.focusSession.pinnedTaskId) || state.activeTaskId;
      PoyoriEngine.pinTask(state, curPinned === id ? null : id);
      audioSynth.chirp();
      await saveState(state);
      renderAll();
    };
  });

  // Daily quests
  const questsEl = document.getElementById('dash-daily-quests-list');
  const quests = state.dailyQuests || [];
  questsEl.innerHTML = quests.map(q => {
    const cur = q.currentMinutes !== undefined ? Math.round(q.currentMinutes) : q.currentCount;
    const tgt = q.targetMinutes !== undefined ? q.targetMinutes : q.targetCount;
    const pct = Math.min(100, Math.round((cur / tgt) * 100));
    return `
      <div class="task-item-dash ${q.completed ? 'done' : ''}">
        <span>${q.title} (+${getPixelIconHtml('coin', 12)} ${q.coins})</span>
        <span>${cur} / ${tgt}</span>
        <strong>${q.completed ? `${getPixelIconHtml('check', 12)} Complete` : `${pct}%`}</strong>
      </div>
    `;
  }).join('');
}

function setupTaskActions() {
  const addBtn = document.getElementById('dash-add-task-btn');
  const input = document.getElementById('dash-new-task-text');

  const handleAdd = async () => {
    const title = input.value.trim();
    if (!title) return;
    const res = PoyoriEngine.addTask(state, title);
    if (res.success) {
      input.value = '';
      audioSynth.chirp();
      await saveState(state);
      renderTasks();
    }
  };

  if (addBtn) addBtn.onclick = handleAdd;
  if (input) input.onkeydown = (e) => { if (e.key === 'Enter') handleAdd(); };
}

/**
 * Renders Wardrobe & Shop
 */
function renderWardrobe() {
  const pet = state.pet;
  const grid = document.getElementById('wardrobe-items-grid');
  const unlocked = pet.unlockedAccessories || ['none'];

  grid.innerHTML = Object.values(ACCESSORIES).map(acc => {
    const isOwned = unlocked.includes(acc.id);
    const isEquipped = pet.accessory === acc.id;
    return `
      <div class="wardrobe-card">
        <div class="wardrobe-card-icon">${getPixelIconHtml(acc.iconKey || 'crown', 24)}</div>
        <strong>${acc.name} (${acc.jaName})</strong>
        <small>${isOwned ? 'Owned' : `${getPixelIconHtml('coin', 12)} ${acc.cost}`}</small>
        ${isEquipped 
          ? '<span style="color: var(--accent-green); font-size: 11px;">Active</span>'
          : isOwned 
            ? `<button class="btn-primary acc-equip-btn" data-id="${acc.id}">Equip</button>`
            : `<button class="btn-secondary acc-buy-btn ${state.koban < acc.cost ? 'insufficient-funds' : ''}" data-id="${acc.id}" data-cost="${acc.cost}">Buy</button>`
        }
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.acc-equip-btn').forEach(b => {
    b.onclick = async () => {
      pet.accessory = b.dataset.id;
      if (Array.isArray(state.roster) && state.roster[state.activeRosterIndex || 0]) {
        state.roster[state.activeRosterIndex || 0].accessory = pet.accessory;
      }
      audioSynth.chirp();
      await saveState(state);
      renderAll();
    };
  });

  grid.querySelectorAll('.acc-buy-btn').forEach(b => {
    b.onclick = async () => {
      const cost = Number(b.dataset.cost);
      const id = b.dataset.id;
      const acc = ACCESSORIES[id];

      if (state.koban < cost) {
        audioSynth.boop();
        if (celebrationModal) {
          celebrationModal.show({
            type: 'alert',
            title: 'NOT ENOUGH KOBAN!',
            subtitle: 'Shopkeeper: "Save up more coins!"',
            badgeText: 'NEED KOBAN',
            desc: `${acc?.name || 'This accessory'} costs ${cost} Koban, but you only have ${state.koban} Koban.\nComplete tasks or study sessions to earn coins!`,
            iconKey: 'coin',
            cost: cost,
            actionLabel: 'Got it!'
          });
        } else {
          alert(`Not enough Koban! Need ${cost} Koban, you have ${state.koban}.`);
        }
        return;
      }

      state.koban -= cost;
      if (!pet.unlockedAccessories.includes(id)) {
        pet.unlockedAccessories.push(id);
      }
      await saveState(state);
      renderAll();

      // Celebratory cosmetic unlock modal!
      if (acc && celebrationModal) {
        celebrationModal.show({
          type: 'cosmetic',
          title: 'NEW COSMETIC UNLOCKED!',
          subtitle: 'Omedetou! Rare Wardrobe Unlocked!',
          name: `${acc.name} (${acc.jaName})`,
          badgeText: 'SHOP TREASURE',
          spriteUrl: getPixelIconHtml(acc.iconKey || 'crown', 64),
          description: `You saved ${cost} Koban to acquire this exquisite accessory! Dress Poyori to stand out on your productivity journeys.`,
          cost: cost,
          actionLabel: 'Equip Now!',
          onAction: async () => {
            pet.accessory = id;
            if (Array.isArray(state.roster) && state.roster[state.activeRosterIndex || 0]) {
              state.roster[state.activeRosterIndex || 0].accessory = pet.accessory;
            }
            await saveState(state);
            renderAll();
          }
        });
      }
    };
  });

  // Console Hardware Shell Skins
  const skinsGrid = document.getElementById('console-skins-grid');
  if (skinsGrid && CONSOLE_SKINS) {
    PoyoriEngine.checkAchievements(state);
    const unlockedSkins = pet.unlockedSkins || ['classic_wood'];
    const activeSkin = pet.consoleSkin || 'classic_wood';
    skinsGrid.innerHTML = Object.values(CONSOLE_SKINS).map(sk => {
      const isOwned = unlockedSkins.includes(sk.id) || sk.cost === 0;
      const isEquipped = activeSkin === sk.id;
      return `
        <div class="wardrobe-card" style="border-top: 4px solid ${sk.shellBg};">
          <div class="wardrobe-card-icon">${getPixelIconHtml('handheld_device', 24)}</div>
          <strong>${escapeHtml(sk.name)} (${escapeHtml(sk.jaName)})</strong>
          <small style="display: block; margin: 4px 0;">${escapeHtml(sk.desc)}</small>
          <small>${isOwned ? 'Owned' : `${getPixelIconHtml('coin', 12)} ${sk.cost}`}</small>
          ${isEquipped
            ? '<span style="color: var(--accent-green); font-size: 11px; font-weight: bold;">Active Shell</span>'
            : isOwned
              ? `<button class="btn-primary skin-equip-btn" data-skin="${sk.id}">Equip Shell</button>`
              : `<button class="btn-secondary skin-buy-btn ${state.koban < sk.cost ? 'insufficient-funds' : ''}" data-skin="${sk.id}" data-cost="${sk.cost}">Unlock (${sk.cost})</button>`
          }
        </div>
      `;
    }).join('');

    skinsGrid.querySelectorAll('.skin-equip-btn').forEach(b => {
      b.onclick = async () => {
        PoyoriEngine.setConsoleSkin(state, b.dataset.skin);
        audioSynth.chirp();
        await saveState(state);
        renderAll();
      };
    });

    skinsGrid.querySelectorAll('.skin-buy-btn').forEach(b => {
      b.onclick = async () => {
        const skinId = b.dataset.skin;
        const sk = CONSOLE_SKINS[skinId];
        const res = PoyoriEngine.unlockConsoleSkin(state, skinId);
        if (!res.success) {
          audioSynth.boop();
          if (celebrationModal) {
            celebrationModal.show({
              type: 'alert',
              title: 'NOT ENOUGH KOBAN!',
              subtitle: 'Shopkeeper: "Save up more coins!"',
              badgeText: 'NEED KOBAN',
              desc: `${sk?.name || 'This console shell'} costs ${res.cost || sk?.cost} Koban, but you only have ${state.koban} Koban.\nComplete tasks or unlock its Achievement Medal to claim it!`,
              iconKey: 'coin',
              cost: res.cost || sk?.cost,
              actionLabel: 'Got it!'
            });
          }
          return;
        }
        PoyoriEngine.setConsoleSkin(state, skinId);
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderAll();
      };
    });
  }

  // Palettes
  const paletteRow = document.getElementById('palette-choices-row');
  paletteRow.innerHTML = Object.values(PALETTES).map(pal => `
    <button class="filter-chip pal-btn ${pet.palette === pal.id ? 'active' : ''}" data-id="${pal.id}" style="background: ${pal.screenBg}; color: ${pal.dark}; font-weight: bold;">
      ${pal.name}
    </button>
  `).join('');

  paletteRow.onclick = async (e) => {
    const b = e.target.closest('.pal-btn');
    if (!b) return;
    pet.palette = b.dataset.id;
    audioSynth.chirp();
    await saveState(state);
    renderAll();
  };
}

/**
 * Renders Mochimori Market (Provisions & Medicine) & In-Bag Inventory
 */
function renderMarket() {
  const grid = document.getElementById('market-items-grid');
  const bagShelf = document.getElementById('bag-items-shelf');
  const bagCountEl = document.getElementById('dash-bag-count');
  const bagIcon = document.getElementById('dash-bag-icon');
  if (bagIcon) bagIcon.innerHTML = getPixelIconHtml('bag', 14);

  const inv = state.inventory || {};
  const totalInBag = Object.values(inv).reduce((sum, q) => sum + q, 0);
  if (bagCountEl) bagCountEl.textContent = `${totalInBag} in Bag`;

  // 1. Render items currently in user's bag
  if (bagShelf) {
    const bagItems = Object.values(FOOD_ITEMS).filter(food => (inv[food.id] || 0) > 0);
    if (bagItems.length > 0) {
      bagShelf.innerHTML = bagItems.map(food => {
        const qty = inv[food.id] || 0;
        return `
          <div class="wardrobe-card in-bag-card">
            <div class="wardrobe-card-icon">${getPixelIconHtml(food.iconKey || 'apple', 24)}</div>
            <strong>${food.name} (${food.jaName})</strong>
            <p style="font-size: 8px; color: var(--c-parchment-dark); margin: 2px 0;">${food.desc}</p>
            <small style="color: var(--accent-gold); font-weight: bold;">In Bag: x${qty}</small>
            <button class="btn-primary bag-feed-btn" data-id="${food.id}" style="margin-top: 6px; width: 100%;">
              Feed Poyori
            </button>
          </div>
        `;
      }).join('');

      bagShelf.querySelectorAll('.bag-feed-btn').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.id;
          const res = PoyoriEngine.feed(state, id);
          if (res.success) {
            audioSynth.munch();
            await saveState(state);
            renderSidebar();
            renderMarket();
            renderOverview();
          } else {
            audioSynth.boop();
          }
        };
      });
    } else {
      bagShelf.innerHTML = `
        <div style="grid-column: 1 / -1; padding: 16px; text-align: center; background: rgba(0,0,0,0.2); border: 1px dashed var(--c-border); border-radius: 6px;">
          <p style="font-family: var(--font-head); font-size: 10px; color: var(--c-parchment-light); margin-bottom: 4px;">Your Bag is empty (0 snacks).</p>
          <p style="font-size: 9px; color: var(--c-parchment-dark);">Purchase snacks from the Provisions Market below or complete tasks to fill your pantry!</p>
        </div>
      `;
    }
  }

  // 2. Render market shelves
  if (grid) {
    grid.innerHTML = Object.values(FOOD_ITEMS).map(food => {
      const qty = inv[food.id] || 0;
      const canAfford = state.koban >= food.cost;
      const effectDesc = food.curesIllness 
        ? 'Cures sickness & restores health' 
        : `+${food.hungerRestore} Hunger, +${food.energyRestore} Energy`;

      return `
        <div class="wardrobe-card">
          <div class="wardrobe-card-icon">${getPixelIconHtml(food.iconKey || 'apple', 24)}</div>
          <strong>${food.name} (${food.jaName})</strong>
          <p style="font-size: 8px; color: var(--c-parchment-dark); margin: 2px 0;">${food.desc || effectDesc}</p>
          <small style="color: var(--accent-cyan); font-weight: bold;">In Bag: x${qty}</small>
          <button class="btn-primary market-buy-btn ${!canAfford ? 'insufficient-funds' : ''}" data-id="${food.id}" data-cost="${food.cost}">
            ${getPixelIconHtml('coin', 11)} ${food.cost} Buy
          </button>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.market-buy-btn').forEach(b => {
      b.onclick = async () => {
        const id = b.dataset.id;
        const food = FOOD_ITEMS[id];
        const cost = Number(b.dataset.cost) || food?.cost || 10;

        if (state.koban < cost) {
          audioSynth.boop();
          if (celebrationModal) {
            celebrationModal.show({
              type: 'alert',
              title: 'NOT ENOUGH KOBAN!',
              subtitle: 'Shopkeeper: "Come back with more coins!"',
              badgeText: 'NEED KOBAN',
              desc: `${food?.name || 'This snack'} costs ${cost} Koban, but you only have ${state.koban} Koban.\nComplete trials or focus sessions to earn Koban!`,
              iconKey: 'coin',
              cost: cost,
              actionLabel: 'Got it!'
            });
          } else {
            alert(`Not enough Koban! ${food?.name} costs ${cost} Koban, but you only have ${state.koban} Koban.`);
          }
          return;
        }

        const res = PoyoriEngine.buyFoodItem(state, id);
        if (res.success) {
          audioSynth.coin();
          await saveState(state);
          renderSidebar();
          renderMarket();
          renderOverview();

          if (celebrationModal) {
            celebrationModal.show({
              type: 'purchase',
              title: 'PURCHASE SUCCESSFUL!',
              subtitle: 'Added to your Bag (持ち物)',
              badgeText: 'BAG UPDATED',
              desc: `Bought 1x ${food.name} (${food.jaName}) for ${cost} Koban!\nRemaining: ${state.koban} Koban.\nYou now have x${res.count} in your Bag!`,
              iconKey: food.iconKey || 'apple',
              actionLabel: 'Put in Bag'
            });
          }
        } else {
          audioSynth.error();
        }
      };
    });
  }
}

let currentWebsiteCategory = 'all';
let currentWebsiteSearch = '';

const CATEGORY_META = {
  all: {
    title: 'All Disciplines & Presets (111 Verified Domains)',
    desc: 'Showing all curated websites. Click any website chip to prefill custom rules below.',
    color: '#fedb72'
  },
  denki: {
    title: 'Denki Discipline (Coding & Tech)',
    desc: 'Grants Denki discipline XP (+15 XP) to guide evolution toward Cyber Wyvern & Tech Cat lineages.',
    color: '#45b7b8',
    label: 'DENKI'
  },
  chishiki: {
    title: 'Chishiki Discipline (Scholar & Science)',
    desc: 'Grants Chishiki discipline XP (+15 XP) to guide evolution toward Sage Owl & Academic Fox lineages.',
    color: '#2ecc71',
    label: 'CHISHIKI'
  },
  monogatari: {
    title: 'Monogatari Discipline (Story & Reading)',
    desc: 'Grants Monogatari discipline XP (+15 XP) to guide evolution toward Mythic Kitsune & Storyteller lineages.',
    color: '#a29bfe',
    label: 'MONOGATARI'
  },
  distracting: {
    title: 'Distracting Websites (Focus Drain)',
    desc: 'Drains 10 Energy during active Focus Sessions and prompts Poyori to nudge you back on track.',
    color: '#ff7675',
    label: 'DISTRACT'
  }
};

/**
 * Renders Website Tracking Manager
 */
function renderWebsites() {
  const rulesList = document.getElementById('custom-rules-list');
  const customEdu = state.settings.customEducational || [];
  const customDis = state.settings.customDistracting || [];

  let rows = [];
  customEdu.forEach((e, idx) => {
    const cat = e.category || 'denki';
    const tagClass = `tag-${cat}`;
    const label = (cat === 'chishiki' ? 'CHISHIKI' : cat === 'monogatari' ? 'MONOGATARI' : 'DENKI');
    rows.push(`
      <div class="task-item-dash">
        <span class="chip-dot dot-${escapeHtml(cat)}" style="margin-right: 6px;"></span>
        <span>${escapeHtml(e.domain)}</span>
        <span class="chip-tag ${tagClass}">${escapeHtml(label)}</span>
        <button class="del-rule-btn" data-type="edu" data-idx="${idx}" title="Remove rule" style="background:none; border:none; cursor:pointer; margin-left: 8px;">${getPixelIconHtml('cross', 10)}</button>
      </div>
    `);
  });

  customDis.forEach((domain, idx) => {
    rows.push(`
      <div class="task-item-dash">
        <span class="chip-dot dot-distracting" style="margin-right: 6px;"></span>
        <span>${escapeHtml(domain)}</span>
        <span class="chip-tag tag-distracting">DISTRACTING</span>
        <button class="del-rule-btn" data-type="dis" data-idx="${idx}" title="Remove rule" style="background:none; border:none; cursor:pointer; margin-left: 8px;">${getPixelIconHtml('cross', 10)}</button>
      </div>
    `);
  });

  if (rulesList) {
    rulesList.innerHTML = rows.length ? rows.join('') : '<p class="section-desc">No custom domain overrides active. Default presets are in effect.</p>';

    rulesList.querySelectorAll('.del-rule-btn').forEach(btn => {
      btn.onclick = async () => {
        const type = btn.dataset.type;
        const idx = Number(btn.dataset.idx);
        if (type === 'edu') state.settings.customEducational.splice(idx, 1);
        else state.settings.customDistracting.splice(idx, 1);
        audioSynth.boop();
        await saveState(state);
        renderWebsites();
      };
    });
  }

  renderPresetDomains();
}

/**
 * Renders verified built-in domain preset chips with category filter and live search
 */
function renderPresetDomains() {
  const presetWrap = document.getElementById('preset-badges-wrap');
  if (!presetWrap || typeof DOMAIN_PRESETS === 'undefined') return;

  const denkiList = DOMAIN_PRESETS.educational?.denki || [];
  const chishikiList = DOMAIN_PRESETS.educational?.chishiki || [];
  const monogatariList = DOMAIN_PRESETS.educational?.monogatari || [];
  const distractingList = DOMAIN_PRESETS.distracting || [];

  // Update badge counts
  const badgeAll = document.getElementById('badge-count-all');
  const badgeDenki = document.getElementById('badge-count-denki');
  const badgeChishiki = document.getElementById('badge-count-chishiki');
  const badgeMonogatari = document.getElementById('badge-count-monogatari');
  const badgeDistracting = document.getElementById('badge-count-distracting');

  const total = denkiList.length + chishikiList.length + monogatariList.length + distractingList.length;
  if (badgeAll) badgeAll.textContent = total;
  if (badgeDenki) badgeDenki.textContent = denkiList.length;
  if (badgeChishiki) badgeChishiki.textContent = chishikiList.length;
  if (badgeMonogatari) badgeMonogatari.textContent = monogatariList.length;
  if (badgeDistracting) badgeDistracting.textContent = distractingList.length;

  // Build combined list based on active category
  let list = [];
  if (currentWebsiteCategory === 'all' || currentWebsiteCategory === 'denki') {
    denkiList.forEach(d => list.push({ domain: d, category: 'denki', label: 'DENKI' }));
  }
  if (currentWebsiteCategory === 'all' || currentWebsiteCategory === 'chishiki') {
    chishikiList.forEach(d => list.push({ domain: d, category: 'chishiki', label: 'CHISHIKI' }));
  }
  if (currentWebsiteCategory === 'all' || currentWebsiteCategory === 'monogatari') {
    monogatariList.forEach(d => list.push({ domain: d, category: 'monogatari', label: 'MONOGATARI' }));
  }
  if (currentWebsiteCategory === 'all' || currentWebsiteCategory === 'distracting') {
    distractingList.forEach(d => list.push({ domain: d, category: 'distracting', label: 'DISTRACT' }));
  }

  // Filter by search query
  const query = currentWebsiteSearch.trim().toLowerCase();
  if (query) {
    list = list.filter(item => item.domain.toLowerCase().includes(query));
  }

  // Update count indicator
  const countEl = document.getElementById('domain-search-count');
  if (countEl) {
    countEl.textContent = query ? `${list.length} of ${total} sites` : `${list.length} sites`;
  }

  // Update category banner
  const banner = document.getElementById('domain-category-banner');
  const bannerTitle = document.getElementById('domain-banner-title');
  const bannerDesc = document.getElementById('domain-banner-desc');
  const meta = CATEGORY_META[currentWebsiteCategory] || CATEGORY_META.all;
  if (banner && meta) {
    banner.style.borderLeftColor = meta.color;
  }
  if (bannerTitle && meta) {
    bannerTitle.textContent = meta.title;
    bannerTitle.style.color = meta.color;
  }
  if (bannerDesc && meta) {
    bannerDesc.textContent = meta.desc;
  }

  // Render empty state or domain chips
  if (list.length === 0) {
    presetWrap.innerHTML = `
      <div class="preset-empty-msg">
        <span>No verified websites match "<strong>${escapeHtml(query)}</strong>"</span>
        <button type="button" class="btn-prefill-custom" id="btn-prefill-search">Add "${escapeHtml(query)}" as custom rule</button>
      </div>
    `;
    const prefillBtn = document.getElementById('btn-prefill-search');
    if (prefillBtn) {
      prefillBtn.onclick = () => {
        const input = document.getElementById('custom-domain-input');
        if (input) {
          input.value = query;
          input.focus();
          audioSynth.chirp();
        }
      };
    }
    return;
  }

  const chipsHtml = list.map(item => `
    <div class="preset-domain-chip cat-${item.category}" data-domain="${escapeHtml(item.domain)}" data-category="${item.category}" title="Click to prefill custom override for ${escapeHtml(item.domain)}">
      <span class="chip-dot dot-${item.category}"></span>
      <span class="chip-name">${escapeHtml(item.domain)}</span>
      <span class="chip-tag tag-${item.category}">${item.label}</span>
    </div>
  `).join('');

  presetWrap.innerHTML = chipsHtml;

  // Bind click-to-prefill on chips
  presetWrap.querySelectorAll('.preset-domain-chip').forEach(chip => {
    chip.onclick = () => {
      const domain = chip.dataset.domain;
      const cat = chip.dataset.category;
      const input = document.getElementById('custom-domain-input');
      const select = document.getElementById('custom-domain-category');
      if (input) {
        input.value = domain;
        input.focus();
      }
      if (select) {
        select.value = cat;
      }
      audioSynth.chirp();
    };
  });
}

function setupWebsiteActions() {
  const addBtn = document.getElementById('add-domain-btn');
  const domainInput = document.getElementById('custom-domain-input');
  const catSelect = document.getElementById('custom-domain-category');

  if (addBtn) {
    addBtn.onclick = async () => {
      const rawDomain = (domainInput?.value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!rawDomain) return;
      const cat = catSelect?.value || 'denki';

      // Remove existing rule
      state.settings.customEducational = (state.settings.customEducational || []).filter(e => e.domain !== rawDomain);
      state.settings.customDistracting = (state.settings.customDistracting || []).filter(d => d !== rawDomain);

      if (cat === 'distracting') {
        state.settings.customDistracting.push(rawDomain);
      } else {
        state.settings.customEducational.push({ domain: rawDomain, category: cat });
      }

      if (domainInput) domainInput.value = '';
      audioSynth.chirp();
      await saveState(state);
      renderWebsites();
    };
  }

  if (domainInput) {
    domainInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addBtn?.click();
      }
    };
  }

  // Bind category filter tabs
  const filterTabs = document.getElementById('domain-filter-tabs');
  if (filterTabs) {
    filterTabs.querySelectorAll('.domain-tab-btn').forEach(btn => {
      btn.onclick = () => {
        filterTabs.querySelectorAll('.domain-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentWebsiteCategory = btn.dataset.category || 'all';
        audioSynth.boop();
        renderPresetDomains();
      };
    });
  }

  // Bind live search input
  const searchInput = document.getElementById('domain-search-input');
  if (searchInput) {
    searchInput.oninput = (e) => {
      currentWebsiteSearch = e.target.value;
      renderPresetDomains();
    };
  }
}

/**
 * Renders Preferences & Settings tab
 */
function renderSettings() {
  const s = state.settings;
  document.getElementById('opt-language').value = s.languageMode || 'bilingual';
  document.getElementById('opt-consequence').value = s.consequenceMode || 'cozy';
  const habitatOpt = document.getElementById('opt-habitat-theme');
  if (habitatOpt) habitatOpt.value = s.habitatTheme || 'auto';
  document.getElementById('opt-volume').value = s.soundVolume !== undefined ? s.soundVolume : 0.4;
  document.getElementById('opt-volume-val').textContent = `${Math.round((s.soundVolume || 0.4) * 100)}% Volume`;
  document.getElementById('opt-mute').checked = !!s.soundMuted;
  document.getElementById('opt-silence-audible').checked = s.silenceOnAudioTabs !== false;
  document.getElementById('opt-bedtime-start').value = s.bedtimeStart || '22:30';
  document.getElementById('opt-bedtime-end').value = s.bedtimeEnd || '07:30';
  document.getElementById('opt-distract-tolerance').value = String(s.distractionFatigueMinutes || 15);

  // NSFW Content Protection Toggle
  const nsfwEl = document.getElementById('opt-nsfw-filter');
  if (nsfwEl) nsfwEl.checked = !!s.nsfwFilterEnabled;

  // Custom Blocked Sites List
  const blockedListEl = document.getElementById('dash-blocked-list');
  if (blockedListEl) {
    const list = s.customBlockedSites || [];
    blockedListEl.innerHTML = list.length ? list.map((domain, idx) => `
      <span class="blocked-tag" style="display:inline-flex; align-items:center; gap:6px; background:#ffeaa7; color:#2d3436; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:bold;">
        ${escapeHtml(domain)}
        <button class="dash-del-blocked-btn" data-idx="${idx}" style="background:none; border:none; cursor:pointer; font-weight:bold; color:#d63031; font-size:14px; line-height:1;">×</button>
      </span>
    `).join('') : '<small style="color:var(--text-muted, #888);">No custom blocked sites added yet.</small>';

    blockedListEl.querySelectorAll('.dash-del-blocked-btn').forEach(btn => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.idx);
        state.settings.customBlockedSites.splice(idx, 1);
        audioSynth.boop();
        await saveState(state);
        renderSettings();
      };
    });
  }

  // Render Display and Theme customization cards (moved from Wardrobe)
  renderDisplayAndThemes();
}

/**
 * Renders Display & Theme settings (Creature themes, Pet size, Font size)
 */
function renderDisplayAndThemes() {
  const pet = state.pet;

  // Creature Theme Palettes
  const themesRow = document.getElementById('dash-creature-themes-row');
  if (themesRow) {
    const unlockedThemes = PoyoriEngine.getUnlockedCreatureThemes(pet);
    themesRow.innerHTML = unlockedThemes.map(th => `
      <button class="palette-card theme-btn ${pet.theme === th.id ? 'active' : ''}" data-id="${th.id}">
        <strong>${th.name} (${th.jaName})</strong>
        <div class="theme-desc">${th.desc}</div>
      </button>
    `).join('');

    themesRow.querySelectorAll('.theme-btn').forEach(b => {
      b.onclick = async () => {
        PoyoriEngine.setCreatureTheme(state, b.dataset.id);
        audioSynth.chirp();
        await saveState(state);
        renderAll();
      };
    });
  }

  // Tamagotchi Display Size Row
  const sizeRow = document.getElementById('dash-pet-size-row');
  if (sizeRow) {
    const currentSize = state.settings?.petSize || 'normal';
    sizeRow.querySelectorAll('.dash-size-btn').forEach(btn => {
      const isAct = btn.dataset.size === currentSize;
      btn.classList.toggle('active', isAct);
      btn.onclick = async () => {
        PoyoriEngine.setPetSize(state, btn.dataset.size);
        audioSynth.boop();
        await saveState(state);
        if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
          chrome.tabs.query({}, (tabs) => {
            tabs.forEach(t => {
              chrome.tabs.sendMessage(t.id, { action: 'set_pet_size', size: btn.dataset.size }).catch(() => {});
            });
          });
        }
        renderAll();
      };
    });
  }

  // UI Font Size Row
  const fontRow = document.getElementById('dash-font-size-row');
  if (fontRow) {
    const currentFontSize = state.settings?.fontSize || 'normal';
    fontRow.querySelectorAll('.dash-font-size-btn').forEach(btn => {
      const isAct = btn.dataset.fontSize === currentFontSize;
      btn.classList.toggle('active', isAct);
      btn.onclick = async () => {
        PoyoriEngine.setFontSize(state, btn.dataset.fontSize);
        audioSynth.boop();
        await saveState(state);
        applyFontSizeClass(state.settings?.fontSize || 'normal');
        renderAll();
      };
    });
  }
}

function setupSettingsActions() {
  document.getElementById('opt-language').onchange = async (e) => {
    state.settings.languageMode = e.target.value;
    await saveState(state);
    renderAll();
  };

  document.getElementById('opt-consequence').onchange = async (e) => {
    state.settings.consequenceMode = e.target.value;
    await saveState(state);
  };

  const habitatOptEl = document.getElementById('opt-habitat-theme');
  if (habitatOptEl) {
    habitatOptEl.onchange = async (e) => {
      PoyoriEngine.setHabitatTheme(state, e.target.value);
      audioSynth.chirp();
      await saveState(state);
      renderOverview();
    };
  }

  document.getElementById('opt-volume').oninput = async (e) => {
    const val = Number(e.target.value);
    state.settings.soundVolume = val;
    document.getElementById('opt-volume-val').textContent = `${Math.round(val * 100)}% Volume`;
    audioSynth.setVolume(val);
    await saveState(state);
  };

  document.getElementById('opt-mute').onchange = async (e) => {
    state.settings.soundMuted = e.target.checked;
    audioSynth.setMuted(state.settings.soundMuted);
    await saveState(state);
  };

  document.getElementById('opt-silence-audible').onchange = async (e) => {
    state.settings.silenceOnAudioTabs = e.target.checked;
    await saveState(state);
  };

  document.getElementById('opt-bedtime-start').onchange = async (e) => {
    state.settings.bedtimeStart = e.target.value;
    await saveState(state);
  };

  document.getElementById('opt-bedtime-end').onchange = async (e) => {
    state.settings.bedtimeEnd = e.target.value;
    await saveState(state);
  };

  document.getElementById('opt-distract-tolerance').onchange = async (e) => {
    state.settings.distractionFatigueMinutes = Number(e.target.value);
    await saveState(state);
  };

  const nsfwToggle = document.getElementById('opt-nsfw-filter');
  if (nsfwToggle) {
    nsfwToggle.onchange = async (e) => {
      state.settings.nsfwFilterEnabled = e.target.checked;
      await saveState(state);
    };
  }

  const addBlockedBtn = document.getElementById('dash-add-blocked-btn');
  const blockedInput = document.getElementById('dash-blocked-input');
  if (addBlockedBtn && blockedInput) {
    const handleAddBlocked = async () => {
      const raw = blockedInput.value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!raw) return;
      if (!state.settings.customBlockedSites) state.settings.customBlockedSites = [];
      if (!state.settings.customBlockedSites.includes(raw)) {
        state.settings.customBlockedSites.push(raw);
        audioSynth.chirp();
        await saveState(state);
        renderSettings();
      }
      blockedInput.value = '';
    };
    addBlockedBtn.onclick = handleAddBlocked;
    blockedInput.onkeydown = (e) => { if (e.key === 'Enter') handleAddBlocked(); };
  }

  // Replay Onboarding Tutorial
  const replayTutorialBtn = document.getElementById('btn-replay-tutorial');
  if (replayTutorialBtn) {
    replayTutorialBtn.onclick = () => {
      if (tutorialModal) {
        tutorialModal.show({ state, step: 1 });
      }
    };
  }

  // Export Save
  document.getElementById('btn-export-data').onclick = () => {
    const jsonStr = JSON.stringify(state, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `poyori-save-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Reset Data
  document.getElementById('btn-reset-data').onclick = async () => {
    if (confirm('Are you sure you want to reset Poyori back to a mysterious egg? This cannot be undone.')) {
      state = JSON.parse(JSON.stringify(DEFAULT_STATE));
      await saveState(state);
      audioSynth.shinkaFanfare();
      renderAll();
    }
  };
}

/**
 * Developer Access Port Security & Controller
 * Gated behind secret key, 7-tap gesture on brand logo, hotkey (Ctrl+Shift+D),
 * or URL query parameter (?dev=true).
 */
function setupDevAccess() {
  const devNavBtn = document.getElementById('nav-btn-devport');

  const unlockDevPort = async () => {
    devPortUnlocked = true;
    sessionStorage.setItem('poyori_dev_unlocked', 'true');
    if (devNavBtn) devNavBtn.style.display = 'flex';
    PoyoriEngine.enterDevSandbox(state);
    await saveState(state);
    audioSynth.shinkaFanfare();
  };

  const lockDevPort = async () => {
    sessionStorage.removeItem('poyori_dev_unlocked');
    devPortUnlocked = false;
    if (devNavBtn) devNavBtn.style.display = 'none';
    const res = PoyoriEngine.exitDevSandbox(state);
    if (res.restored) {
      await saveState(state);
      updateOverviewTab();
    }
    const overviewBtn = document.querySelector('.nav-btn[data-tab="overview"]');
    if (overviewBtn) overviewBtn.click();
    audioSynth.boop();
    alert('Dev Port locked: companion, levels, and Koban reverted to your original save progress.');
  };

  // 1. Check URL parameters or active session
  const params = new URLSearchParams(window.location.search);
  if (params.get('dev') === 'true' || window.location.hash === '#dev' || sessionStorage.getItem('poyori_dev_unlocked') === 'true') {
    unlockDevPort();
    if (params.get('dev') === 'true' || window.location.hash === '#dev') {
      setTimeout(() => { if (devNavBtn) devNavBtn.click(); }, 150);
    }
  } else if (state.devOriginalStateBackup) {
    // If not in dev session but previous dev session left backup, restore original player progress
    const res = PoyoriEngine.exitDevSandbox(state);
    if (res.restored) {
      saveState(state).then(() => updateOverviewTab());
    }
  }

  // 2. Secret 7-Tap Gesture on Brand Header
  const brandHeader = document.querySelector('.dash-brand');
  let brandClicks = 0;
  let lastClickTime = 0;

  if (brandHeader) {
    brandHeader.style.cursor = 'pointer';
    brandHeader.title = 'Poyori Portal';

    const activateDevPortFromGesture = () => {
      const enteredKey = prompt('POYORI DEV ACCESS // ENTER SECRET KEY:');
      if (enteredKey && PoyoriEngine.verifyDevKey(enteredKey)) {
        unlockDevPort();
        audioSynth.shinkaFanfare();
        if (devNavBtn) devNavBtn.click();
        if (celebrationModal) {
          celebrationModal.show({
            type: 'evolution',
            title: 'DEV MODE UNLOCKED!',
            subtitle: 'Developer Access Port Activated',
            name: 'Secret Discovered',
            badgeText: 'DEV PORT',
            spriteUrl: getCreatureSprite(state.pet.creatureId, 'cheer', state.pet.accessory),
            description: 'Dev God Mode, 24-Creature Morpher, and sandbox tools are now unlocked!',
            actionLabel: 'Enter Dev Port'
          });
        } else {
          alert('DEV ACCESS PORT UNLOCKED! Welcome to God Mode.');
        }
      } else if (enteredKey !== null) {
        audioSynth.boop();
        alert('Access Denied: Invalid Developer Key.');
      }
    };

    const onBrandClick = () => {
      const now = Date.now();
      if (now - lastClickTime < 1500) {
        brandClicks++;
      } else {
        brandClicks = 1;
      }
      lastClickTime = now;

      if (brandClicks >= 4 && brandClicks < 7) {
        audioSynth.boop();
        const subheading = document.getElementById('page-subheading');
        if (subheading) {
          subheading.textContent = `[Dev Access] ${7 - brandClicks} more taps to unlock God Mode Port...`;
        }
      } else if (brandClicks >= 7) {
        brandClicks = 0;
        activateDevPortFromGesture();
      }
    };

    brandHeader.addEventListener('click', onBrandClick);
  }

  // 3. Hotkey Shortcut: Ctrl + Shift + D or Cmd + Shift + D
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
      e.preventDefault();
      if (devPortUnlocked) {
        if (devNavBtn) devNavBtn.click();
      } else {
        const enteredKey = prompt('POYORI DEV ACCESS // ENTER SECRET KEY:');
        if (enteredKey && PoyoriEngine.verifyDevKey(enteredKey)) {
          unlockDevPort();
          if (devNavBtn) devNavBtn.click();
          alert('DEV ACCESS PORT UNLOCKED! Welcome to God Mode.');
        } else if (enteredKey !== null) {
          audioSynth.boop();
          alert('Access Denied: Invalid Developer Key.');
        }
      }
    }
  });

  // Lock button
  const lockBtn = document.getElementById('dash-lock-dev-btn');
  if (lockBtn) lockBtn.addEventListener('click', lockDevPort);

  // Setup Dev Actions
  setupDevPortActions();
}

/**
 * Binds all interactive controls in the integrated Dev Port pane
 */
function setupDevPortActions() {
  // Populate icons
  const iconGod = document.getElementById('dash-icon-god');
  if (iconGod) iconGod.innerHTML = getPixelIconHtml('star', 16);
  const iconImmersion = document.getElementById('dash-icon-immersion');
  if (iconImmersion) iconImmersion.innerHTML = getPixelIconHtml('handheld_device', 16);
  const iconMorph = document.getElementById('dash-icon-morph');
  if (iconMorph) iconMorph.innerHTML = getPixelIconHtml('book_zukan', 16);
  const iconCoins = document.getElementById('dash-icon-coins');
  if (iconCoins) iconCoins.innerHTML = getPixelIconHtml('coin', 16);
  const iconApple = document.getElementById('dash-icon-apple');
  if (iconApple) iconApple.innerHTML = getPixelIconHtml('apple', 16);
  const iconHeart = document.getElementById('dash-icon-heart');
  if (iconHeart) iconHeart.innerHTML = getPixelIconHtml('heart_full', 16);
  const iconStreak = document.getElementById('dash-icon-streak');
  if (iconStreak) iconStreak.innerHTML = getPixelIconHtml('spark', 16);

  // Populate Morpher Dropdown with all 24 creatures
  const morphSelect = document.getElementById('dash-select-morph');
  if (morphSelect) {
    morphSelect.innerHTML = Object.values(CREATURES).map(c => `
      <option value="${c.id}" ${state.pet && state.pet.creatureId === c.id ? 'selected' : ''}>
        ${c.branch.toUpperCase()} | Stage ${c.stage}: ${c.name} (${c.jaName}) ${c.isKomyo ? '[KOMYO]' : ''}
      </option>
    `).join('');
  }

  // God Mode Button
  const godBtn = document.getElementById('dash-btn-godmode');
  if (godBtn) {
    godBtn.addEventListener('click', async () => {
      PoyoriEngine.applyDevGodMode(state);
      audioSynth.shinkaFanfare();
      await saveState(state);
      renderAll();

      if (celebrationModal) {
        celebrationModal.show({
          type: 'evolution',
          title: 'GOD MODE UNLOCKED!',
          subtitle: 'All Features & Unlimited Koban Ready',
          name: '99,999 Koban + 36 Creatures + All Skins & Medals',
          badgeText: 'GOD MODE',
          spriteUrl: getCreatureSprite(state.pet.creatureId, 'idle1', state.pet.accessory),
          description: 'All 36 creatures, 10 accessories, 4 console shell skins, 8 achievement medals, foods, and vitals are maxed.',
          actionLabel: 'Awesome!'
        });
      }
    });
  }

  // V3 Immersion & Productivity Dev Unlocks
  const btnUnlockSkins = document.getElementById('dash-btn-unlock-skins');
  if (btnUnlockSkins) {
    btnUnlockSkins.addEventListener('click', async () => {
      state.pet = state.pet || {};
      state.pet.unlockedSkins = Object.keys(CONSOLE_SKINS);
      audioSynth.shinkaFanfare();
      await saveState(state);
      renderAll();
    });
  }

  const btnUnlockAch = document.getElementById('dash-btn-unlock-achievements');
  if (btnUnlockAch) {
    btnUnlockAch.addEventListener('click', async () => {
      state.stats = state.stats || {};
      state.stats.unlockedAchievements = Object.keys(ACHIEVEMENTS);
      state.pet = state.pet || {};
      state.pet.unlockedSkins = Object.keys(CONSOLE_SKINS);
      state.pet.unlockedAccessories = Object.keys(ACCESSORIES);
      audioSynth.shinkaFanfare();
      await saveState(state);
      renderAll();
    });
  }

  const devSkinSelect = document.getElementById('dash-dev-select-skin');
  if (devSkinSelect) {
    devSkinSelect.value = state.pet?.consoleSkin || 'classic_wood';
    devSkinSelect.addEventListener('change', async () => {
      state.pet = state.pet || {};
      state.pet.unlockedSkins = Object.keys(CONSOLE_SKINS);
      PoyoriEngine.setConsoleSkin(state, devSkinSelect.value);
      audioSynth.chirp();
      await saveState(state);
      renderAll();
    });
  }

  const devHabitatSelect = document.getElementById('dash-dev-select-habitat');
  if (devHabitatSelect) {
    devHabitatSelect.value = state.settings?.habitatTheme || 'auto';
    devHabitatSelect.addEventListener('change', async () => {
      PoyoriEngine.setHabitatTheme(state, devHabitatSelect.value);
      audioSynth.chirp();
      await saveState(state);
      renderAll();
    });
  }

  const btnDevFocus = document.getElementById('dash-btn-dev-focus');
  if (btnDevFocus) {
    btnDevFocus.addEventListener('click', async () => {
      const branch = state.pet?.chosenBranch || 'coding';
      PoyoriEngine.startFocusSession(state, { discipline: branch, durationMinutes: 25 });
      audioSynth.chirp();
      await saveState(state);
      renderAll();
    });
  }

  const btnDevAnalytics = document.getElementById('dash-btn-dev-analytics');
  if (btnDevAnalytics) {
    btnDevAnalytics.addEventListener('click', async () => {
      state.stats = state.stats || {};
      state.stats.dailyHistory = state.stats.dailyHistory || {};
      const sampleMins = [35, 50, 40, 65, 45, 75, 60];
      const sampleTasks = [2, 4, 3, 5, 3, 6, 4];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        state.stats.dailyHistory[key] = {
          studyMinutes: sampleMins[6 - i],
          focusMinutes: Math.round(sampleMins[6 - i] * 0.7),
          tasksDone: sampleTasks[6 - i],
          xpEarned: sampleMins[6 - i] * 3
        };
      }
      audioSynth.chirp();
      await saveState(state);
      renderAll();
    });
  }

  // Morpher Button
  const morphBtn = document.getElementById('dash-btn-morph');
  if (morphBtn && morphSelect) {
    morphBtn.addEventListener('click', async () => {
      const selectedId = morphSelect.value;
      const res = PoyoriEngine.morphPet(state, selectedId);
      if (res.success) {
        audioSynth.shinkaFanfare();
        await saveState(state);
        renderAll();
      }
    });
  }

  // Economy Buttons
  const btn1k = document.getElementById('dash-btn-coin-1k');
  if (btn1k) btn1k.addEventListener('click', async () => {
    state.koban += 1000;
    audioSynth.chirp();
    await saveState(state);
    renderAll();
  });

  const btn10k = document.getElementById('dash-btn-coin-10k');
  if (btn10k) btn10k.addEventListener('click', async () => {
    state.koban += 10000;
    audioSynth.chirp();
    await saveState(state);
    renderAll();
  });

  const btn99k = document.getElementById('dash-btn-coin-99k');
  if (btn99k) btn99k.addEventListener('click', async () => {
    state.koban = 99999;
    audioSynth.chirp();
    await saveState(state);
    renderAll();
  });

  const btn0k = document.getElementById('dash-btn-coin-0');
  if (btn0k) btn0k.addEventListener('click', async () => {
    state.koban = 0;
    audioSynth.boop();
    await saveState(state);
    renderAll();
  });

  // Food Buttons
  const btnFoodAll = document.getElementById('dash-btn-food-all');
  if (btnFoodAll) btnFoodAll.addEventListener('click', async () => {
    Object.keys(FOOD_ITEMS).forEach(k => {
      state.inventory[k] = (state.inventory[k] || 0) + 50;
    });
    audioSynth.munch();
    await saveState(state);
    renderAll();
  });

  const btnFoodClear = document.getElementById('dash-btn-food-clear');
  if (btnFoodClear) btnFoodClear.addEventListener('click', async () => {
    Object.keys(FOOD_ITEMS).forEach(k => { state.inventory[k] = 0; });
    audioSynth.boop();
    await saveState(state);
    renderAll();
  });

  // Vitals Buttons
  const btnVitalMax = document.getElementById('dash-btn-vital-max');
  if (btnVitalMax) btnVitalMax.addEventListener('click', async () => {
    PoyoriEngine.setDevVitals(state, { onaka: 100, genki: 100, kizuna: 100, isSick: false, isSleeping: false });
    audioSynth.chirp();
    await saveState(state);
    renderAll();
  });

  const btnVitalStarve = document.getElementById('dash-btn-vital-starve');
  if (btnVitalStarve) btnVitalStarve.addEventListener('click', async () => {
    PoyoriEngine.setDevVitals(state, { onaka: 0, isSick: true });
    audioSynth.boop();
    await saveState(state);
    renderAll();
  });

  const btnVitalExhaust = document.getElementById('dash-btn-vital-exhaust');
  if (btnVitalExhaust) btnVitalExhaust.addEventListener('click', async () => {
    PoyoriEngine.setDevVitals(state, { genki: 0, isSleeping: true });
    audioSynth.snore();
    await saveState(state);
    renderAll();
  });

  const btnVitalSick = document.getElementById('dash-btn-vital-sick');
  if (btnVitalSick) btnVitalSick.addEventListener('click', async () => {
    state.pet.isSick = !state.pet.isSick;
    state.pet.mood = PoyoriEngine.getPetMood(state);
    audioSynth.boop();
    await saveState(state);
    renderAll();
  });

  // Time Machine Buttons
  const btnTime1d = document.getElementById('dash-btn-time-1day');
  if (btnTime1d) btnTime1d.addEventListener('click', async () => {
    state.stats.currentStreak = (state.stats.currentStreak || 1) + 1;
    state.stats.bestStreak = Math.max(state.stats.bestStreak || 1, state.stats.currentStreak);
    audioSynth.chirp();
    await saveState(state);
    renderAll();
  });

  const btnTime7d = document.getElementById('dash-btn-time-7days');
  if (btnTime7d) btnTime7d.addEventListener('click', async () => {
    state.stats.currentStreak = Math.max((state.stats.currentStreak || 1) + 7, 7);
    state.stats.bestStreak = Math.max(state.stats.bestStreak || 1, state.stats.currentStreak);
    audioSynth.shinkaFanfare();
    await saveState(state);
    renderAll();
  });

  const btnTimeNeglect = document.getElementById('dash-btn-time-neglect');
  if (btnTimeNeglect) btnTimeNeglect.addEventListener('click', async () => {
    PoyoriEngine.simulateDevTimeDelta(state, 12);
    audioSynth.boop();
    await saveState(state);
    renderAll();
  });
}

// Synchronize state across tabs and background service worker
subscribeState((newState) => {
  if (!newState) return;
  state = newState;
  renderAll();
});

initDashboard();
