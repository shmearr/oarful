/**
 * Stage 3 race flow screens: Start/Help screen with 200m/500m mode toggle,
 * Countdown/GO banner, Capsize/Finish results screen, and per-distance Personal Best.
 */

import { loadPersonalBest } from './storage.js';
import { startStrokeGuidePreviews, stopStrokeGuidePreviews } from '../rendering/StrokeGuidePreview.js';
import { getOnboardingVariant, ONBOARDING_VARIANTS } from './onboardingExperiment.js';
import {
  initOnboardingAnalytics,
  markTutorialViewed,
  trackCaseStudyClick,
  trackEvent,
  trackSelectDistanceMode,
  trackShareResult
} from '../analytics.js';

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

export function buildShareMessage(courseLength, penalisedTime, penaltyCount, url) {
  const timeStr = formatTime(penalisedTime);
  const penNote = penaltyCount > 0 ? ` (incl. +${penaltyCount * 3}s penalty)` : '';
  return `🚣 Survived ${courseLength}m in ${timeStr}${penNote} on Oarful without going in circles!\nThink you can beat me? 🏅 Try it here: ${url}`;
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
    this.guideBtn = document.getElementById('guide-btn');
    this.guideScreenEl = document.getElementById('guide-screen');
    this.guideCardEl = document.getElementById('guide-card');
    this.guideStepsEl = document.getElementById('guide-variant-steps');
    this.guideHolisticEl = document.getElementById('guide-variant-holistic');
    this.guideCloseBtn = document.getElementById('guide-close-btn');
    this.guideXBtn = document.getElementById('guide-x-btn');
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
    this.shareBtn = document.getElementById('share-btn');
    this.restartBtn = document.getElementById('restart-btn');
    this.resultsHelpBtn = document.getElementById('results-help-btn');
    this.portfolioFooterEl = document.getElementById('portfolio-footer');
    this.portfolioFooterLink = document.getElementById('portfolio-footer-link');
    this.footerScreenState = 'start_menu';
    this.lastShareMessage = '';
    this.lastFinishMeta = null;
    this.shareResetTimer = null;
    this.guideOpenedAtMs = null;

    initOnboardingAnalytics(getOnboardingVariant());

    this.mode200Btn.addEventListener('click', () => {
      this.mode200Btn.blur();
      if (this.selectedDistance !== 200) {
        trackSelectDistanceMode(200);
      }
      this.setDistance(200);
    });
    this.mode500Btn.addEventListener('click', () => {
      this.mode500Btn.blur();
      if (this.selectedDistance !== 500) {
        trackSelectDistanceMode(500);
      }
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

    if (this.guideBtn) {
      this.guideBtn.addEventListener('click', () => {
        this.guideBtn.blur();
        this.openGuide();
      });
    }

    if (this.guideCloseBtn) {
      this.guideCloseBtn.addEventListener('click', () => {
        this.guideCloseBtn.blur();
        this.closeGuide();
      });
    }

    if (this.guideXBtn) {
      this.guideXBtn.addEventListener('click', () => {
        this.guideXBtn.blur();
        this.closeGuide();
      });
    }

    if (this.shareBtn) {
      this.shareBtn.addEventListener('click', () => {
        this.shareBtn.blur();
        this._copyShareMessage();
      });
    }

    if (this.portfolioFooterLink) {
      this.portfolioFooterLink.addEventListener('click', () => {
        this.portfolioFooterLink.blur();
        trackCaseStudyClick({
          screenState: this.footerScreenState || 'start_menu',
          onboardingVariant: getOnboardingVariant()
        });
      });
    }

    this.setDistance(200);
  }

  async _copyShareMessage() {
    if (!this.lastShareMessage || !this.shareBtn) return;
    if (this.lastFinishMeta) {
      trackShareResult(this.lastFinishMeta);
    }
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(this.lastShareMessage);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = this.lastShareMessage;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    this.shareBtn.textContent = copied ? 'COPIED!' : 'COPY FAILED';
    this.shareBtn.classList.toggle('copied', copied);
    if (this.shareResetTimer) clearTimeout(this.shareResetTimer);
    this.shareResetTimer = setTimeout(() => {
      if (this.guideBtn) {
      this.guideBtn.addEventListener('click', () => {
        this.guideBtn.blur();
        this.openGuide();
      });
    }

    if (this.guideCloseBtn) {
      this.guideCloseBtn.addEventListener('click', () => {
        this.guideCloseBtn.blur();
        this.closeGuide();
      });
    }

    if (this.guideXBtn) {
      this.guideXBtn.addEventListener('click', () => {
        this.guideXBtn.blur();
        this.closeGuide();
      });
    }

    if (this.shareBtn) {
        this.shareBtn.textContent = 'SHARE RESULT';
        this.shareBtn.classList.remove('copied');
      }
    }, 1800);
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

  _setFooterState(screenState) {
    this.footerScreenState = screenState;
    if (!this.portfolioFooterEl) return;
    this.portfolioFooterEl.classList.toggle('portfolio-footer--hidden', !screenState);
  }

  showStart({ canResume = false } = {}) {
    this.refreshStartPb();
    this._setFooterState('start_menu');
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
    this._setFooterState(null);
  }

  isGuideOpen() {
    return Boolean(this.guideScreenEl && !this.guideScreenEl.classList.contains('hidden'));
  }

  openGuide() {
    if (!this.guideScreenEl) return;
    const variant = getOnboardingVariant();
    const isHolistic = variant === ONBOARDING_VARIANTS.HOLISTIC_LOOP;
    markTutorialViewed();
    this.guideOpenedAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    trackEvent('tutorial_open', { onboarding_variant: variant });
    if (this.guideCardEl) {
      this.guideCardEl.classList.toggle('guide-card--holistic', isHolistic);
    }
    if (this.guideStepsEl) {
      this.guideStepsEl.classList.toggle('hidden', isHolistic);
    }
    if (this.guideHolisticEl) {
      this.guideHolisticEl.classList.toggle('hidden', !isHolistic);
    }
    this.startScreenEl.classList.add('hidden');
    this.guideScreenEl.classList.remove('hidden');
    startStrokeGuidePreviews(variant);
  }

  closeGuide() {
    if (!this.guideScreenEl) return;
    const wasOpen = this.isGuideOpen();
    stopStrokeGuidePreviews();
    this.guideScreenEl.classList.add('hidden');
    this.startScreenEl.classList.remove('hidden');
    if (wasOpen) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const timeSpentMs = this.guideOpenedAtMs !== null
        ? Math.max(0, Math.round(now - this.guideOpenedAtMs))
        : 0;
      this.guideOpenedAtMs = null;
      trackEvent('tutorial_close', { time_spent_ms: timeSpentMs });
    }
  }

  showCountdown(secondsLeft) {
    this._setFooterState(null);
    this.startScreenEl.classList.add('hidden');
    this.resultsScreenEl.classList.add('hidden');
    this.countdownEl.classList.remove('hidden');

    const count = Math.ceil(secondsLeft);
    this.countdownTextEl.textContent = String(Math.max(1, count));
    this.countdownTextEl.className = 'countdown-num';
    this.countdownSubEl.textContent = 'Set up at the catch (Q / W / O / P) — wait for GO!';
  }

  showGo(waitingForInput) {
    this._setFooterState(null);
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
    this._setFooterState('post_race');
    this.startScreenEl.classList.add('hidden');
    this.countdownEl.classList.add('hidden');
    this.resultsScreenEl.classList.remove('hidden');
    if (this.shareBtn) this.shareBtn.classList.add('hidden');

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
    this._setFooterState('post_race');
    this.startScreenEl.classList.add('hidden');
    this.countdownEl.classList.add('hidden');
    this.resultsScreenEl.classList.remove('hidden');
    if (this.shareBtn) {
      const url = typeof window !== 'undefined' ? window.location.origin : 'https://oarful.vercel.app';
      this.lastShareMessage = buildShareMessage(courseLength, state.penalisedTime, state.penaltyCount, url);
      this.lastFinishMeta = {
        distanceMode: `${courseLength}m`,
        finishTimeSec: Number(state.penalisedTime.toFixed(2)),
        isPersonalBest: Boolean(isNewBest)
      };
      this.shareBtn.textContent = 'SHARE RESULT';
      this.shareBtn.classList.remove('copied', 'hidden');
    }

    this.resultsTitleEl.textContent = `${courseLength}m FINISHED!`;
    this.resultsTitleEl.className = 'results-title finish';

    const penSec = state.penaltyCount * 3;
    const totalCrabs = state.oars.near.crabCount + state.oars.far.crabCount;
    const penClass = state.penaltyCount === 0 ? 'res-row muted' : 'res-row';
    this.resultsBodyEl.innerHTML = `
      <div class="res-row"><span>Raw Time</span><strong>${formatTime(state.raceTime)}</strong></div>
      <div class="${penClass}"><span>Course Penalties</span><strong>${state.penaltyCount} (+${penSec}s)</strong></div>
      <div class="res-row highlight"><span>Penalised Time</span><strong>${formatTime(state.penalisedTime)}</strong></div>
      <div class="res-row"><span>Crabs Caught</span><strong>${totalCrabs}</strong></div>
    `;

    if (isNewBest) {
      this.resultsPbEl.textContent = `🏆 NEW ${courseLength}m PERSONAL BEST!`;
      this.resultsPbEl.className = 'results-pb new-best';
    } else if (best) {
      this.resultsPbEl.textContent = `${courseLength}m Personal Best: ${formatTime(best.penalisedTime)}`;
      this.resultsPbEl.className = 'results-pb';
    }
  }
}
