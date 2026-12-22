/**
 * Poyori (ポヨリ) — Quick Action Speech Bubble
 * In-page floating retro speech bubble for quick feeding, petting, and device launching.
 */

import { audioSynth } from './audio.js';
import { PoyoriEngine } from '../shared/game-engine.js';
import { getTerm } from '../shared/constants.js';
import { getPixelIconHtml } from '../shared/pixel-icons.js';

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

export class QuickBubble {
  constructor(shadowRoot, options = {}) {
    this.shadowRoot = shadowRoot;
    this.onOpenDevice = options.onOpenDevice || (() => {});
    this.onPetAction = options.onPetAction || (() => {});
    this.onStateChange = options.onStateChange || (() => {});

    this.container = null;
    this.isOpen = false;
    this._nudgeTimer = null;
    this.initDOM();
  }

  initDOM() {
    this.container = document.createElement('div');
    this.container.className = 'poyori-quick-bubble';
    this.container.style.display = 'none';
    this.shadowRoot.appendChild(this.container);

    // Close when clicking outside bubble and pet
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', (e) => {
        if (this.isOpen && !e.composedPath().some(el => el.classList && (el.classList.contains('poyori-quick-bubble') || el.classList.contains('poyori-pet-container')))) {
          this.close();
        }
      });
    }
  }

  toggle(petX, petY, state) {
    if (this.isOpen) {
      this.close();
    } else {
      this.open(petX, petY, state);
    }
  }

  static getMoodMessage(state) {
    const pet = state.pet;
    const mode = state.settings?.languageMode || 'bilingual';
    const mood = PoyoriEngine.getPetMood(state);
    const safeName = escapeHtml(pet.name);
    let moodMsg = `${safeName} is cheerful and exploring happily!`;
    if (mode === 'japanese') moodMsg = `${safeName}はご機嫌に探索しています！`;
    else if (mode === 'bilingual') moodMsg = `${safeName} is cheerful and exploring happily! (ご機嫌)`;

    if (pet.isSleeping) {
      moodMsg = mode === 'japanese' ? `${safeName}はぐっすり眠っています… zzz` : `${safeName} is sound asleep... resting will restore energy.`;
    } else if (pet.isSick) {
      moodMsg = mode === 'japanese' ? `${safeName}は体調が悪そうです… 薬草で治してあげましょう。` : `${safeName} is feeling unwell. Some medicinal Yakusō would help them recover.`;
    } else if (mood === 'grumpy') {
      moodMsg = mode === 'japanese' 
        ? `${safeName}は不機嫌そうです。おやつをあげたり撫でてあげると落ち着くかもしれません。` 
        : `${safeName} is grumpy. Maybe a snack or some gentle pats would calm them down.`;
    } else if (pet.onaka < 30) {
      moodMsg = mode === 'japanese' ? `${safeName}のお腹が鳴っています。おやつをあげると喜びそうです！` : `${safeName}'s tummy is rumbling. Maybe a snack would cheer them up!`;
    }
    return moodMsg;
  }

  open(petX, petY, state) {
    this.isOpen = true;
    const pet = state.pet;
    const mode = (state.settings && state.settings.languageMode) || 'bilingual';

    // Position bubble just above pet
    const winW = (typeof window !== 'undefined' && window.innerWidth) || 1024;
    const bubbleX = Math.max(10, Math.min(winW - 260, petX - 90));
    const bubbleY = Math.max(10, petY - 190);

    this.container.style.left = `${bubbleX}px`;
    this.container.style.top = `${bubbleY}px`;
    this.container.style.display = 'flex';
    this.container.style.width = '255px';

    // Third-person observational caretaker narrative
    const safeName = escapeHtml(pet.name);
    const moodMsg = QuickBubble.getMoodMessage(state);
    const bondBoost = (pet.kizuna || 0) >= 80;

    // Resolve pinned or top incomplete task
    const tasks = Array.isArray(state.tasks) ? state.tasks : [];
    const pinnedId = (state.focusSession && state.focusSession.pinnedTaskId) || state.activeTaskId;
    const activeTask = tasks.find(t => t.id === pinnedId && !t.completed) || tasks.find(t => !t.completed) || null;

    // Resolve Focus Session status
    const session = state.focusSession || { isActive: false };
    const remMins = Math.ceil((session.remainingSeconds || 1500) / 60);

    this.container.innerHTML = `
      <div class="bubble-header">
        <span class="bubble-title">${getPixelIconHtml('star', 12)} ${safeName}${bondBoost ? ' [BOND +20%]' : ''}</span>
        <button class="bubble-close">${getPixelIconHtml('cross', 10)}</button>
      </div>
      <div class="bubble-msg">${moodMsg}</div>
      <div class="bubble-productivity-box">
        ${activeTask ? `
          <div class="bubble-prod-row">
            <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 165px;" title="${escapeHtml(activeTask.title)}">${getPixelIconHtml('pin', 10)} ${escapeHtml(activeTask.title)}</span>
            <button class="bubble-mini-btn" id="q-task-done" title="Complete Task">${getPixelIconHtml('check', 9)} Done</button>
          </div>
        ` : `
          <div class="bubble-prod-row">
            <input type="text" id="q-new-task-input" class="bubble-prod-input" placeholder="Quick focus task..." maxlength="60">
            <button class="bubble-mini-btn" id="q-add-task-btn">+ Pin</button>
          </div>
        `}
        <div class="bubble-prod-row" style="border-top: 1px dashed rgba(90,46,23,0.3); padding-top: 4px;">
          ${session.isActive ? `
            <span style="font-size: 9px; font-weight: bold; color: #8c3d12;">${getPixelIconHtml('spark', 10)} ${(session.discipline || 'coding').toUpperCase()} (~${remMins}m)</span>
            <div style="display: flex; gap: 3px;">
              <button class="bubble-mini-btn" id="q-focus-finish" style="background: #5cb85c; color: #fff;">Finish</button>
              <button class="bubble-mini-btn" id="q-focus-stop" style="background: #d63d2f; color: #fff;">Stop</button>
            </div>
          ` : `
            <label style="font-size: 10px; display: flex; align-items: center; gap: 3px; cursor: pointer;">
              <input type="checkbox" id="q-focus-shield" ${state.settings && state.settings.focusShieldEnabled ? 'checked' : ''}>
              ${getPixelIconHtml('shield', 10)} Shield
            </label>
            <button class="bubble-mini-btn" id="q-focus-start">${getPixelIconHtml('spark', 10)} Start 25m Focus</button>
          `}
        </div>
      </div>
      <div class="bubble-actions">
        <button class="bubble-btn" id="q-feed" title="Quick Feed">${getPixelIconHtml('apple', 14)} ${getTerm('feed', mode)}</button>
        <button class="bubble-btn" id="q-pet" title="Pet Poyori">${getPixelIconHtml('hand_pet', 14)} ${getTerm('pet', mode)}</button>
        <button class="bubble-btn" id="q-device" title="Open Handheld Device">${getPixelIconHtml('handheld_device', 14)} Device</button>
      </div>
    `;

    // Bindings
    const closeBtn = this.container.querySelector('.bubble-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.close());

    const doneTaskBtn = this.container.querySelector('#q-task-done');
    if (doneTaskBtn && activeTask) {
      doneTaskBtn.addEventListener('click', () => {
        const res = PoyoriEngine.completeTask(state, activeTask.id);
        if (res.success) {
          audioSynth.shinkaFanfare();
          this.onPetAction('cheer');
          this.onStateChange(state);
          this.open(petX, petY, state);
        }
      });
    }

    const addTaskBtn = this.container.querySelector('#q-add-task-btn');
    const newTaskInput = this.container.querySelector('#q-new-task-input');
    if (addTaskBtn && newTaskInput) {
      addTaskBtn.addEventListener('click', () => {
        const title = newTaskInput.value ? newTaskInput.value.trim() : '';
        if (!title) return;
        const added = PoyoriEngine.addTask(state, title);
        if (added.success) {
          PoyoriEngine.pinTask(state, added.task.id);
          audioSynth.chirp();
          this.onStateChange(state);
          this.open(petX, petY, state);
        }
      });
    }

    const startFocusBtn = this.container.querySelector('#q-focus-start');
    if (startFocusBtn) {
      startFocusBtn.addEventListener('click', () => {
        const shieldChk = this.container.querySelector('#q-focus-shield');
        const shieldOn = shieldChk ? !!shieldChk.checked : false;
        if (state.settings) state.settings.focusShieldEnabled = shieldOn;
        const disc = (state.pet && state.pet.activeDisciplines && state.pet.activeDisciplines[0]) || state.pet?.chosenBranch || 'coding';
        PoyoriEngine.startFocusSession(state, {
          discipline: disc === 'denki' ? 'coding' : disc,
          durationMinutes: 25,
          pinnedTaskId: activeTask ? activeTask.id : null,
          focusShield: shieldOn
        });
        audioSynth.chirp();
        this.onPetAction('cheer');
        this.onStateChange(state);
        this.close();
      });
    }

    const finishFocusBtn = this.container.querySelector('#q-focus-finish');
    if (finishFocusBtn) {
      finishFocusBtn.addEventListener('click', () => {
        const res = PoyoriEngine.completeFocusSession(state);
        if (res.success) {
          audioSynth.shinkaFanfare();
          this.onPetAction('cheer');
          this.onStateChange(state);
          this.close();
        }
      });
    }

    const stopFocusBtn = this.container.querySelector('#q-focus-stop');
    if (stopFocusBtn) {
      stopFocusBtn.addEventListener('click', () => {
        PoyoriEngine.cancelFocusSession(state);
        audioSynth.boop();
        this.onStateChange(state);
        this.open(petX, petY, state);
      });
    }

    this.container.querySelector('#q-feed').addEventListener('click', () => {
      // Feed first available item
      const inv = state.inventory;
      const itemToFeed = Object.keys(inv).find(k => inv[k] > 0) || 'ringo';
      const res = PoyoriEngine.feed(state, itemToFeed);
      if (res.success) {
        audioSynth.munch();
        this.onPetAction('feed');
        this.onStateChange(state);
        this.close();
      } else {
        audioSynth.boop();
        this.container.querySelector('.bubble-msg').textContent = 'No food items! Complete tasks to earn food.';
      }
    });

    this.container.querySelector('#q-pet').addEventListener('click', () => {
      audioSynth.purr();
      PoyoriEngine.pet(state);
      this.onPetAction('pet');
      this.onStateChange(state);
      this.close();
    });

    this.container.querySelector('#q-device').addEventListener('click', () => {
      this.close();
      this.onOpenDevice();
    });
  }

  showNudge(message, petX, petY) {
    this.isOpen = true;
    const bubbleX = Math.max(10, Math.min(window.innerWidth - 240, petX - 80));
    const bubbleY = Math.max(10, petY - 110);
    this.container.style.left = `${bubbleX}px`;
    this.container.style.top = `${bubbleY}px`;
    this.container.style.display = 'flex';
    this.container.innerHTML = `
      <div class="bubble-header">
        <span class="bubble-title" style="color: #fedb72;">${getPixelIconHtml('spark', 12)} Focus Nudge</span>
        <button class="bubble-close">${getPixelIconHtml('cross', 10)}</button>
      </div>
      <div class="bubble-msg" style="font-size: 8px; font-weight: bold; line-height: 1.4;">${escapeHtml(message)}</div>
    `;
    this.container.querySelector('.bubble-close').addEventListener('click', () => this.close());
    clearTimeout(this._nudgeTimer);
    this._nudgeTimer = setTimeout(() => this.close(), 4000);
  }

  close() {
    this.isOpen = false;
    this.container.style.display = 'none';
  }
}
