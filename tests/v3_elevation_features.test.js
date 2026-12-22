/**
 * Poyori (ポヨリ) — V3 Productivity & Product Elevation Test Suite
 * Verifies 6-Branch Parity, Kizuna High-Bond Perks, Flow-State Focus Engine,
 * Focus Shield, Task Pinning, 4 Daily Quests, 7-Day Analytics, Achievement Medals,
 * and In-Page / Popup / Dashboard UI Seams.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_STATE, ACHIEVEMENTS, BRANCH_DOMAIN_PRESETS, CONSOLE_SKINS, HABITAT_THEMES, CREATURES } from '../shared/constants.js';
import { PoyoriEngine } from '../shared/game-engine.js';
import { PoyoriController } from '../content/pet-controller.js';
import { QuickBubble } from '../ui/quick-bubble.js';
import { HandheldModal } from '../ui/handheld-modal.js';
import { TutorialModal } from '../ui/tutorial-modal.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function cloneState() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

test('V3 ELEVATION: Full 6-Branch Domain Classification, Browsing XP & Dominant Branch Parity', () => {
  const state = cloneState();

  // Verify BRANCH_DOMAIN_PRESETS exist for creative, gaming, personal
  assert.ok(Array.isArray(BRANCH_DOMAIN_PRESETS.creative) && BRANCH_DOMAIN_PRESETS.creative.length >= 10);
  assert.ok(Array.isArray(BRANCH_DOMAIN_PRESETS.gaming) && BRANCH_DOMAIN_PRESETS.gaming.length >= 10);
  assert.ok(Array.isArray(BRANCH_DOMAIN_PRESETS.personal) && BRANCH_DOMAIN_PRESETS.personal.length >= 10);

  assert.equal(PoyoriEngine.classifyDomain('pixiv.net', state), 'creative');
  assert.equal(PoyoriEngine.classifyDomain('godotengine.org', state), 'gaming');
  assert.equal(PoyoriEngine.classifyDomain('obsidian.md', state), 'personal');

  // Record browsing on creative, gaming, and personal sites
  PoyoriEngine.recordBrowsing(state, 'pixiv.net', 300); // 5 mins creative
  assert.equal(state.stats.totalMinutesEdu.creative, 5);
  assert.equal(PoyoriEngine.determineDominantBranch(state), 'creative');

  PoyoriEngine.recordBrowsing(state, 'godotengine.org', 600); // 10 mins gaming
  assert.equal(state.stats.totalMinutesEdu.gaming, 10);
  assert.equal(PoyoriEngine.determineDominantBranch(state), 'gaming');

  PoyoriEngine.recordBrowsing(state, 'obsidian.md', 900); // 15 mins personal
  assert.equal(state.stats.totalMinutesEdu.personal, 15);
  assert.equal(PoyoriEngine.determineDominantBranch(state), 'personal');
});

test('V3 ELEVATION: Kizuna High-Bond Perk (1.2x Multiplier at Kizuna >= 80)', () => {
  const state = cloneState();
  assert.equal(PoyoriEngine.getBondMultiplier(state), 1.0, 'Default Kizuna (20) must have 1.0x multiplier');

  state.pet.kizuna = 85;
  assert.equal(PoyoriEngine.getBondMultiplier(state), 1.2, 'Kizuna >= 80 must activate 1.2x High-Bond multiplier');

  const initialKoban = state.koban;
  const taskRes = PoyoriEngine.completeTask(state, 'task-1');
  assert.equal(taskRes.success, true);
  assert.equal(taskRes.coins, 12, '10 Koban base task reward boosted by 1.2x must award 12 Koban');
  assert.equal(state.koban >= initialKoban + 12, true);
});

test('V3 ELEVATION: Flow-State Focus Engine (Duration Scaling, 1.5x Flow Bonus, Flow Streak & Focus Shield)', () => {
  const state = cloneState();
  state.pet.kizuna = 20; // 1.0x bond

  // Start a 45-minute Focus Session with Focus Shield enabled and pinned task
  const startRes = PoyoriEngine.startFocusSession(state, {
    discipline: 'creative',
    durationMinutes: 45,
    pinnedTaskId: 'task-1',
    focusShield: true
  });
  assert.equal(startRes.success, true);
  assert.equal(state.focusSession.durationMinutes, 45);
  assert.equal(state.focusSession.pinnedTaskId, 'task-1');
  assert.equal(state.focusSession.focusShield, true);

  // Focus Shield blocks distracting domains while session is active
  assert.equal(PoyoriEngine.isFocusShieldBlocked('youtube.com', state), true);
  assert.equal(PoyoriEngine.isFocusShieldBlocked('reddit.com', state), true);
  assert.equal(PoyoriEngine.isFocusShieldBlocked('github.com', state), false);

  // Zero distractions -> 1.5x Flow State Multiplier!
  // Base for 45m: 90 Koban, 270 XP -> 1.5x = 135 Koban, 405 XP
  const compRes = PoyoriEngine.completeFocusSession(state);
  assert.equal(compRes.success, true);
  assert.equal(compRes.isFlowState, true);
  assert.equal(compRes.flowMultiplier, 1.5);
  assert.equal(compRes.baseKoban, 90);
  assert.equal(compRes.kobanReward, 135);
  assert.equal(compRes.xpReward, 405);
  assert.equal(state.stats.flowStreak, 1);

  // Emergency Break Focus Shield deducts 15 Genki and resets Flow Streak
  PoyoriEngine.startFocusSession(state, { discipline: 'coding', durationMinutes: 25, focusShield: true });
  const initialGenki = state.pet.genki;
  const breakRes = PoyoriEngine.breakFocusShield(state);
  assert.equal(breakRes.success, true);
  assert.equal(state.pet.genki, initialGenki - 15);
  assert.equal(state.focusSession.focusShield, false);
  assert.equal(state.stats.flowStreak, 0);
});

test('V3 ELEVATION: Active Task Pinning & All 4 Daily Quests (Edu, Task, Focus, Care)', () => {
  const state = cloneState();
  assert.equal(state.dailyQuests.length, 4, 'DEFAULT_STATE must include all 4 daily quests');

  // Pin task-1
  const pinRes = PoyoriEngine.pinTask(state, 'task-1');
  assert.equal(pinRes.success, true);
  assert.equal(state.activeTaskId, 'task-1');

  // Completing pinned task auto-clears activeTaskId
  PoyoriEngine.completeTask(state, 'task-1');
  assert.equal(state.activeTaskId, null);

  // Care quest advances and completes after 2 care actions (feed or pet)
  const careQuest = state.dailyQuests.find(q => q.id === 'quest-care');
  assert.ok(careQuest, 'quest-care must exist');
  PoyoriEngine.pet(state);
  assert.equal(careQuest.currentCount, 1);
  assert.equal(careQuest.completed, false);
  PoyoriEngine.feed(state, 'ringo');
  assert.equal(careQuest.currentCount, 2);
  assert.equal(careQuest.completed, true);
});

test('V3 ELEVATION: 7-Day Productivity Analytics & Achievement Medals Unlocking', () => {
  const state = cloneState();

  // Record daily history and inspect 7-day analytics
  PoyoriEngine.recordDailyHistory(state, { eduMinutes: 35, focusMinutes: 25, tasksDone: 3, sessionsCompleted: 1 });
  const analytics = PoyoriEngine.getSevenDayAnalytics(state);
  assert.equal(analytics.days.length, 7, 'Must return 7 calendar days');
  const todayEntry = analytics.days[analytics.days.length - 1];
  assert.equal(todayEntry.eduMinutes, 35);
  assert.equal(todayEntry.focusMinutes, 25);
  assert.equal(todayEntry.tasksDone, 3);

  // Trigger multiple achievement conditions
  state.pet.stage = 2;
  state.pet.isHatched = true;
  state.pet.kizuna = 85;
  state.stats.bestFlowStreak = 3;
  state.stats.totalTasksDone = 10;

  const kobanBefore = state.koban;
  const achRes = PoyoriEngine.checkAchievements(state);
  assert.ok(achRes.newlyUnlocked.length >= 4, 'Should unlock first_hatch, flow_initiate, flow_master, task_centurion, soulmate_bond');
  assert.ok(state.stats.unlockedAchievements.includes('first_hatch'));
  assert.ok(state.stats.unlockedAchievements.includes('flow_master'));
  assert.ok(state.stats.unlockedAchievements.includes('task_centurion'));
  assert.ok(state.stats.unlockedAchievements.includes('soulmate_bond'));
  assert.ok(state.koban > kobanBefore, 'Unlocking achievements must award bonus Koban');
  assert.equal(Object.keys(ACHIEVEMENTS).length, 8);
});

test('V3 ELEVATION: In-Page Focus HUD, Quick Bubble & Popup/Dashboard Seams', () => {
  global.window = global.window || { innerWidth: 1280, innerHeight: 800, addEventListener: () => {} };
  global.document = {
    createElement: () => ({
      style: { setProperty: () => {} },
      classList: { add: () => {}, remove: () => {}, contains: () => false },
      appendChild: (c) => c,
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => ({
        addEventListener: () => {},
        style: {},
        textContent: ''
      }),
      querySelectorAll: () => []
    })
  };
  global.requestAnimationFrame = () => 1;
  global.cancelAnimationFrame = () => {};

  const state = cloneState();
  PoyoriEngine.startFocusSession(state, { discipline: 'coding', durationMinutes: 25, pinnedTaskId: 'task-1' });

  const mockShadow = { appendChild: () => {} };
  const controller = new PoyoriController(mockShadow, {
    petData: state.pet,
    settings: state.settings,
    fullState: state
  });

  assert.ok(controller.focusHudEl, 'PoyoriController must create in-page focusHudEl');
  assert.ok(controller.focusHudEl.textContent.includes('CODING'), 'Focus HUD must display active discipline');
  assert.ok(controller.focusHudEl.textContent.includes('[FLOW 1.5x]'), 'Focus HUD must display [FLOW 1.5x] badge when 0 distractions');

  // Verify QuickBubble renders productivity bar
  const bubble = new QuickBubble(mockShadow);
  bubble.open(300, 500, state);
  assert.ok(bubble.container.innerHTML.includes('bubble-productivity-box'), 'QuickBubble must render in-page productivity box');
  assert.ok(bubble.container.innerHTML.includes('q-task-done'), 'QuickBubble must render 1-click Done button for active task');

  // Verify Popup and Dashboard HTML contain V3 elevation elements
  const popupHtml = fs.readFileSync(path.join(rootDir, 'popup/popup.html'), 'utf8');
  assert.ok(popupHtml.includes('id="focus-launcher-card"'), 'Popup must contain Focus Session launcher');
  assert.ok(popupHtml.includes('id="popup-tasks-card"'), 'Popup must contain Quick Tasks card');
  assert.ok(popupHtml.includes('data-cat="creative"'), 'Popup must include all 6 discipline tag buttons');

  const dashHtml = fs.readFileSync(path.join(rootDir, 'dashboard/dashboard.html'), 'utf8');
  assert.ok(dashHtml.includes('id="dash-analytics-card"'), 'Dashboard must contain 7-Day Productivity Analytics card');
  assert.ok(dashHtml.includes('id="dash-achievements-grid"'), 'Dashboard must contain Achievement Medals showcase');
  assert.ok(dashHtml.includes('id="console-skins-grid"'), 'Dashboard must contain Console Hardware Shell Skins grid');
  assert.ok(dashHtml.includes('id="opt-habitat-theme"'), 'Dashboard must contain Living Habitat Diorama selector');
});

test('V3 IMMERSION: Swappable Console Shell Skins, Dynamic Living Habitat Diorama & Creature Micro-Behaviors', () => {
  const state = cloneState();

  // 1. Verify Console Shell Skins registry & unlocking via Koban or Achievements
  assert.equal(Object.keys(CONSOLE_SKINS).length, 4, 'Must define 4 console hardware shell skins');
  assert.deepEqual(state.pet.unlockedSkins, ['classic_wood']);

  // Cannot equip locked skin before unlocking
  const lockedTry = PoyoriEngine.setConsoleSkin(state, 'cyber_neon');
  assert.equal(lockedTry.success, false);
  assert.equal(lockedTry.reason, 'skin_locked');

  // Insufficient Koban check
  state.koban = 20;
  const poorBuy = PoyoriEngine.unlockConsoleSkin(state, 'atomic_purple');
  assert.equal(poorBuy.success, false);
  assert.equal(poorBuy.reason, 'insufficient_koban');

  // Unlock via Koban purchase
  state.koban = 200;
  const buyRes = PoyoriEngine.unlockConsoleSkin(state, 'atomic_purple');
  assert.equal(buyRes.success, true);
  assert.equal(state.koban, 80);
  assert.ok(state.pet.unlockedSkins.includes('atomic_purple'));

  // Equip unlocked skin
  const equipRes = PoyoriEngine.setConsoleSkin(state, 'atomic_purple');
  assert.equal(equipRes.success, true);
  assert.equal(state.pet.consoleSkin, 'atomic_purple');

  // Unlock via Achievement milestone (e.g. soulmate_bond unlocks matcha_jade)
  state.pet.kizuna = 85;
  PoyoriEngine.checkAchievements(state);
  assert.ok(state.pet.unlockedSkins.includes('matcha_jade'), 'Reaching Kizuna >= 80 must unlock matcha_jade shell via soulmate_bond medal');

  // 2. Verify Dynamic Living Habitat Diorama time-of-day phases & manual override
  assert.equal(Object.keys(HABITAT_THEMES).length, 5);
  assert.equal(PoyoriEngine.getHabitatPhase(state, new Date('2026-11-01T07:30:00')), 'morning');
  assert.equal(PoyoriEngine.getHabitatPhase(state, new Date('2026-11-01T13:00:00')), 'day');
  assert.equal(PoyoriEngine.getHabitatPhase(state, new Date('2026-11-01T18:30:00')), 'sunset');
  assert.equal(PoyoriEngine.getHabitatPhase(state, new Date('2026-11-01T23:15:00')), 'night');

  PoyoriEngine.setHabitatTheme(state, 'sunset');
  assert.equal(PoyoriEngine.getHabitatPhase(state, new Date('2026-11-01T09:00:00')), 'sunset', 'Manual habitat override must take precedence over clock');

  // 3. Verify Creature Micro-Behaviors & Aura FX on PoyoriController and HandheldModal
  const addedClasses = new Set();
  global.document = {
    createElement: () => ({
      style: { setProperty: () => {} },
      classList: {
        add: (c) => addedClasses.add(c),
        remove: (c) => addedClasses.delete(c),
        contains: (c) => addedClasses.has(c)
      },
      appendChild: (c) => c,
      addEventListener: () => {},
      removeEventListener: () => {},
      querySelector: () => ({ addEventListener: () => {}, style: {}, textContent: '' }),
      querySelectorAll: () => []
    })
  };

  PoyoriEngine.startFocusSession(state, { discipline: 'research', durationMinutes: 25 });
  const mockShadow = { appendChild: () => {} };
  const controller = new PoyoriController(mockShadow, {
    petData: state.pet,
    settings: state.settings,
    fullState: state
  });

  // Study prop rendered for active discipline
  assert.ok(controller.studyPropEl, 'Controller must create studyPropEl');
  assert.equal(controller.studyPropEl.style.display, 'block', 'Study prop must be visible during active Focus Session');
  assert.ok(controller.studyPropEl.innerHTML.includes('study-prop-icon'), 'Study prop must render discipline pixel icon');

  // High-Bond Aura FX class applied when Kizuna >= 80
  assert.ok(addedClasses.has('aura-bond'), 'Kizuna >= 80 must activate aura-bond sparkle class');

  // Corner sit/nap pose when reaching corner
  controller.reachCorner(1);
  assert.ok(addedClasses.has('corner-napping'), 'Reaching corner must activate corner-napping pose');

  // Cursor curiosity reaction when pointer approaches within 110px
  controller.x = 200;
  controller.y = 500;
  controller.handleCursorCuriosity(250, 520);
  assert.ok(addedClasses.has('cursor-curious'), 'Nearby cursor must trigger cursor-curious perk-up class');
  assert.equal(controller.direction, 1, 'Idle pet must turn toward nearby cursor');

  // Verify HandheldModal applies console skin class & habitat diorama class
  const handheld = new HandheldModal(mockShadow, { state });
  assert.ok(handheld.modalEl.innerHTML.includes('skin-atomic_purple'), 'HandheldModal must apply active console shell skin class');
  assert.ok(handheld.modalEl.innerHTML.includes('habitat-sunset'), 'HandheldModal must apply active habitat diorama backdrop class');
});

test('V3 DEV CONSOLE & TUTORIAL: Dev God Mode unlocks all V3 features and Tutorial introduces V3 & Immersion upgrades', () => {
  const state = cloneState();
  const res = PoyoriEngine.applyDevGodMode(state);
  assert.equal(res.success, true);

  // Verify God Mode unlocks all 4 console shell skins, all 8 achievements, flow streak, and 7-day analytics
  assert.deepEqual(state.pet.unlockedSkins, Object.keys(CONSOLE_SKINS), 'God Mode must unlock all 4 console shell skins');
  assert.deepEqual(state.stats.unlockedAchievements, Object.keys(ACHIEVEMENTS), 'God Mode must unlock all 8 achievement medals');
  assert.ok(state.stats.flowStreak >= 5, 'God Mode must advance flowStreak');
  assert.ok(Object.keys(state.stats.dailyHistory).length >= 7, 'God Mode must seed 7-day productivity analytics history');

  // Verify Standalone Dev Portal & Dashboard Dev Port contain V3 unlock controls
  const devPortalHtml = fs.readFileSync(path.join(rootDir, 'dashboard/dev-portal.html'), 'utf8');
  assert.ok(devPortalHtml.includes('id="btn-unlock-all-skins"'), 'dev-portal.html must include Unlock All 4 Console Shell Skins button');
  assert.ok(devPortalHtml.includes('id="btn-unlock-all-achievements"'), 'dev-portal.html must include Unlock All 8 Achievement Medals button');
  assert.ok(devPortalHtml.includes('id="dev-select-skin"'), 'dev-portal.html must include live Console Shell Skin selector');
  assert.ok(devPortalHtml.includes('id="dev-select-habitat"'), 'dev-portal.html must include live Habitat Diorama selector');
  assert.ok(devPortalHtml.includes('id="btn-dev-start-focus"'), 'dev-portal.html must include Start Test Focus Session button');
  assert.ok(devPortalHtml.includes('id="btn-dev-seed-analytics"'), 'dev-portal.html must include Populate 7-Day Analytics Sample button');

  const dashHtml = fs.readFileSync(path.join(rootDir, 'dashboard/dashboard.html'), 'utf8');
  assert.ok(dashHtml.includes('id="dash-btn-unlock-skins"'), 'dashboard.html Dev Port must include Unlock All 4 Console Shell Skins button');
  assert.ok(dashHtml.includes('id="dash-btn-unlock-achievements"'), 'dashboard.html Dev Port must include Unlock All 8 Achievement Medals button');
  assert.ok(dashHtml.includes('id="dash-dev-select-skin"'), 'dashboard.html Dev Port must include live Console Shell Skin selector');
  assert.ok(dashHtml.includes('id="dash-dev-select-habitat"'), 'dashboard.html Dev Port must include live Habitat Diorama selector');

  // Verify Onboarding Tutorial introduces the new V3 & Immersion features
  global.document = undefined;
  const tut = new TutorialModal(null, { state: cloneState() });

  tut.show({ step: 1 });
  assert.ok(tut.element.innerHTML.includes('Living Habitat Diorama'), 'Tutorial Step 1 must introduce Living Habitat Diorama');
  assert.ok(tut.element.innerHTML.includes('Reactive Micro-Behaviors'), 'Tutorial Step 1 must introduce Reactive Micro-Behaviors');

  tut.show({ step: 3 });
  assert.ok(tut.element.innerHTML.includes('1.2x High-Bond Perk'), 'Tutorial Step 3 must introduce 1.2x High-Bond Perk');
  assert.ok(tut.element.innerHTML.includes('Bag Inventory'), 'Tutorial Step 3 must introduce Bag Inventory');

  tut.show({ step: 4 });
  assert.ok(tut.element.innerHTML.includes('Flow-State Sprints (1.5x Bonus)'), 'Tutorial Step 4 must introduce Flow-State Sprints');
  assert.ok(tut.element.innerHTML.includes('Pinned Tasks &amp; Focus Shield'), 'Tutorial Step 4 must introduce Pinned Tasks & Focus Shield');
  assert.ok(tut.element.innerHTML.includes('7-Day Analytics &amp; 8 Medals'), 'Tutorial Step 4 must introduce 7-Day Analytics & 8 Medals');

  tut.show({ step: 5 });
  assert.ok(tut.element.innerHTML.includes('Shell Skins'), 'Tutorial Step 5 must introduce Swappable Console Hardware Shell Skins');
});

test('ZUKAN FIX: default alias egg and tutorial starter show as discovered; Firefox build is MV3-safe', () => {
  const state = cloneState();
  assert.equal(state.pet.creatureId, 'denki_tamago');
  assert.ok(PoyoriEngine.isCreatureDiscovered(state, 'coding_tamago'), 'Legacy denki_tamago pet must unlock canonical coding_tamago in Zukan');

  const s2 = cloneState();
  s2.pet.creatureId = 'creative_tamago';
  s2.roster[0].creatureId = 'creative_tamago';
  assert.ok(PoyoriEngine.isCreatureDiscovered(s2, 'creative_tamago'));
  assert.ok(!PoyoriEngine.isCreatureDiscovered(s2, 'coding_tamago'), 'Unchosen starter stays locked');

  const s3 = cloneState();
  PoyoriEngine.morphPet(s3, 'research_adult');
  for (let st = 1; st <= 5; st++) {
    const c = Object.values(CREATURES).find(x => !x.isAlias && x.branch === 'research' && x.stage === st);
    assert.ok(PoyoriEngine.isCreatureDiscovered(s3, c.id), `research stage ${st} unlocked`);
  }

  const ff = JSON.parse(fs.readFileSync(path.join(rootDir, 'firefox/manifest.json'), 'utf8'));
  assert.ok(Array.isArray(ff.background.scripts) && !ff.background.service_worker, 'Firefox uses background.scripts');
  assert.ok(parseFloat(ff.browser_specific_settings.gecko.strict_min_version) <= 128, 'Firefox min version must not exclude stable releases');
  assert.ok(ff.web_accessible_resources[0].resources.includes('dashboard/*'));
});
