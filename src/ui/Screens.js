/**
 * Stage 3 race flow screens: Start/Help screen with 200m/500m mode toggle,
 * Countdown/GO banner, Capsize/Finish results screen, and per-distance Personal Best.
 */

import { loadPersonalBest } from './storage.js';

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

export class Screens {
  constructor({ onStart, onRestart, onOpenHelp, onCloseHelp, onSelectDistance }) {
    this.onStart = onStart;
    this.onRestart = onRestart;
    this.onOpenHelp = onOpenHelp;
    this.onCloseHelp = onCloseHelp;
    this.onSelectDistance = onSelectDistance;
    this.selectedDistance = 200;

    this.startScreenEl = document.getElementById('start-screen');
    this.startPbEl = document.getElementById('start-pb');
    this.startBtn = document.getElementById('start-btn');
    this.closeHelpBtn = document.getElementById('close-help-btn');
    this.helpBtn = document.getElementById('help-btn');

    this.mode200Btn = document.getElementById('mode-200-btn');
    this.mode500Btn = document.getElementById('mode-500-btn');

    this.countdownEl = document.getElementById('countdown-banner');
    this.countdownTextEl = document.getElementById('countdown-text');
    this.countdownSubEl = document.getElementById('countdown-sub');

    this.resultsScreenEl = document.getElementById('results-screen');
    this.resultsTitleEl = document.getElementById('results-title');
    this.resultsBodyEl = document.getElementById('results-body');
    this.resultsPbEl = document.getElementById('results-pb');
    this.restartBtn = document.getElementById('restart-btn');
    this.resultsHelpBtn = document.getElementById('results-help-btn');

    this.mode200Btn.addEventListener('click', () => {
      this.mode200Btn.blur();
      this.setDistance(200);
    });
    this.mode500Btn.addEventListener('click', () => {
      this.mode500Btn.blur();
      this.setDistance(500);
    });

    this.startBtn.addEventListener('click', () => {
      this.startBtn.blur();
      if (this.onStart) this.onStart(this.selectedDistance);
    });

    this.closeHelpBtn.addEventListener('click', () => {
      this.closeHelpBtn.blur();
      if (this.onCloseHelp) this.onCloseHelp();
    });

    this.helpBtn.addEventListener('click', () => {
      this.helpBtn.blur();
      if (this.onOpenHelp) this.onOpenHelp();
    });

    this.restartBtn.addEventListener('click', () => {
      this.restartBtn.blur();
      if (this.onRestart) this.onRestart();
    });

    this.resultsHelpBtn.addEventListener('click', () => {
      this.resultsHelpBtn.blur();
      if (this.onOpenHelp) this.onOpenHelp();
    });

    this.setDistance(200);
  }

  setDistance(distanceM) {
    this.selectedDistance = distanceM;
    this.mode200Btn.classList.toggle('active', distanceM === 200);
    this.mode500Btn.classList.toggle('active', distanceM === 500);
    this.refreshStartPb();
    const canResume = !this.closeHelpBtn.classList.contains('hidden');
    this.startBtn.textContent = canResume
      ? `START NEW ${this.selectedDistance}m RACE`
      : `START ${this.selectedDistance}m RACE (Space)`;
    if (this.onSelectDistance) this.onSelectDistance(distanceM);
  }

  refreshStartPb() {
    const pb = loadPersonalBest(this.selectedDistance);
    if (pb) {
      this.startPbEl.textContent = `${this.selectedDistance}m Personal Best: ${formatTime(pb.penalisedTime)} (raw ${formatTime(pb.rawTime)})`;
      this.startPbEl.classList.remove('hidden');
    } else {
      this.startPbEl.textContent = `No ${this.selectedDistance}m Personal Best yet`;
      this.startPbEl.classList.remove('hidden');
    }
  }

  showStart({ canResume = false } = {}) {
    this.refreshStartPb();
    this.startScreenEl.classList.remove('hidden');
    this.countdownEl.classList.add('hidden');
    this.resultsScreenEl.classList.add('hidden');
    this.closeHelpBtn.classList.toggle('hidden', !canResume);
    this.startBtn.textContent = canResume
      ? `START NEW ${this.selectedDistance}m RACE`
      : `START ${this.selectedDistance}m RACE (Space)`;
  }

  hideStart() {
    this.startScreenEl.classList.add('hidden');
  }

  showCountdown(secondsLeft) {
    this.startScreenEl.classList.add('hidden');
    this.resultsScreenEl.classList.add('hidden');
    this.countdownEl.classList.remove('hidden');

    const count = Math.ceil(secondsLeft);
    this.countdownTextEl.textContent = String(Math.max(1, count));
    this.countdownTextEl.className = 'countdown-num';
    this.countdownSubEl.textContent = 'Set up at the catch (Q / W / O / P) — wait for GO!';
  }

  showGo(waitingForInput) {
    this.startScreenEl.classList.add('hidden');
    this.resultsScreenEl.classList.add('hidden');
    this.countdownEl.classList.remove('hidden');
    this.countdownTextEl.textContent = 'GO!';
    this.countdownTextEl.className = 'countdown-go';
    this.countdownSubEl.textContent = waitingForInput ? 'Timer starts on your first stroke!' : '';
  }

  hideCountdown() {
    this.countdownEl.classList.add('hidden');
  }

  showCapsize(state, courseLength) {
    this.startScreenEl.classList.add('hidden');
    this.countdownEl.classList.add('hidden');
    this.resultsScreenEl.classList.remove('hidden');

    this.resultsTitleEl.textContent = 'CAPSIZED!';
    this.resultsTitleEl.className = 'results-title capsize';
    const dist = Math.max(0, state.boat.distance).toFixed(1);
    const totalCrabs = state.oars.near.crabCount + state.oars.far.crabCount;
    this.resultsBodyEl.innerHTML = `
      <div class="res-row"><span>Distance</span><strong>${dist} / ${courseLength} m</strong></div>
      <div class="res-row"><span>Elapsed Time</span><strong>${formatTime(state.raceTime)}</strong></div>
      <div class="res-row"><span>Crabs Caught</span><strong>${totalCrabs}</strong></div>
    `;

    const pb = loadPersonalBest(courseLength);
    this.resultsPbEl.textContent = pb
      ? `${courseLength}m Personal Best: ${formatTime(pb.penalisedTime)}`
      : `No finished ${courseLength}m run yet`;
    this.resultsPbEl.className = 'results-pb';
  }

  showFinish(state, courseLength, { isNewBest, best }) {
    this.startScreenEl.classList.add('hidden');
    this.countdownEl.classList.add('hidden');
    this.resultsScreenEl.classList.remove('hidden');

    this.resultsTitleEl.textContent = `${courseLength}m FINISHED!`;
    this.resultsTitleEl.className = 'results-title finish';

    const penSec = state.penaltyCount * 3;
    const totalCrabs = state.oars.near.crabCount + state.oars.far.crabCount;
    this.resultsBodyEl.innerHTML = `
      <div class="res-row"><span>Raw Time</span><strong>${formatTime(state.raceTime)}</strong></div>
      <div class="res-row"><span>Course Penalties</span><strong>${state.penaltyCount} (+${penSec}s)</strong></div>
      <div class="res-row highlight"><span>Penalised Time</span><strong>${formatTime(state.penalisedTime)}</strong></div>
      <div class="res-row"><span>Crabs Caught</span><strong>${totalCrabs}</strong></div>
    `;

    if (isNewBest) {
      this.resultsPbEl.textContent = `NEW ${courseLength}m PERSONAL BEST! (${formatTime(best.penalisedTime)})`;
      this.resultsPbEl.className = 'results-pb new-best';
    } else if (best) {
      this.resultsPbEl.textContent = `${courseLength}m Personal Best: ${formatTime(best.penalisedTime)}`;
      this.resultsPbEl.className = 'results-pb';
    }
  }
}
