'use strict';

/* ─── Constants ──────────────────────────────────────────── */
const CYCLE_MINS      = 90;
const SLEEP_ONSET_MIN = 15; // average time to fall asleep (Athena NB-1)

const RATINGS = {
  2: { emoji: '😵', label: 'Emergency only', cls: 'card--danger' },
  3: { emoji: '😓', label: 'Not enough',     cls: 'card--warn'   },
  4: { emoji: '😐', label: 'Bare minimum',   cls: 'card--ok'     },
  5: { emoji: '😊', label: 'Recommended',    cls: 'card--good'   },
  6: { emoji: '🌟', label: 'Optimal',        cls: 'card--best'   },
};

/* ─── State ──────────────────────────────────────────────── */
const state = {
  mode:      'wake',
  inputTime: '07:00',
};

/* ─── Time helpers ───────────────────────────────────────── */
function timeToMins(str) {
  const [h, m] = str.split(':').map(Number);
  return h * 60 + m;
}

function minsToTime(mins) {
  // Handles midnight crossover in both directions
  const wrapped = ((mins % 1440) + 1440) % 1440;
  const h       = Math.floor(wrapped / 60);
  const m       = wrapped % 60;
  const period  = h >= 12 ? 'PM' : 'AM';
  const h12     = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/* ─── Core math ──────────────────────────────────────────── */
// Wake mode: user sets wake time → show bedtimes (6→2 cycles, earliest first)
// Done when: 07:00 → [9:45 PM, 11:15 PM, 12:45 AM, 2:15 AM, 3:45 AM]
function calcBedtimes(wakeTimeMins) {
  return [6, 5, 4, 3, 2].map(cycles => ({
    cycles,
    time:  minsToTime(wakeTimeMins - SLEEP_ONSET_MIN - cycles * CYCLE_MINS),
    hours: (cycles * CYCLE_MINS) / 60,
  }));
}

// Sleep mode: user sets sleep time → show wake times (2→6 cycles, earliest first)
// Done when: 10:30 PM (22:30) → [1:45 AM, 3:15 AM, 4:45 AM, 6:15 AM, 7:45 AM]
function calcWakeTimes(sleepTimeMins) {
  return [2, 3, 4, 5, 6].map(cycles => ({
    cycles,
    time:  minsToTime(sleepTimeMins + SLEEP_ONSET_MIN + cycles * CYCLE_MINS),
    hours: (cycles * CYCLE_MINS) / 60,
  }));
}

/* ─── Card builder ───────────────────────────────────────── */
function buildCard({ cycles, time, hours }) {
  const rating = RATINGS[cycles];
  const isBest = cycles === 5;
  const bestAttr = isBest ? ' data-best="true"' : '';
  return `
    <div class="result-card ${rating.cls}${isBest ? ' best' : ''}"
         data-cycles="${cycles}"${bestAttr}
         role="listitem">
      <div class="card-emoji">${rating.emoji}</div>
      <div class="card-time">${time}</div>
      <div class="card-body">
        <div class="card-label">${rating.label}</div>
        <div class="card-meta">${cycles} cycles · ${hours}h sleep</div>
      </div>
      <button class="copy-btn" data-time="${time}" aria-label="Copy ${time}" type="button">Copy</button>
    </div>`;
}

/* ─── Share text ─────────────────────────────────────────── */
let shareText = '';

function updateShareText(results) {
  const best = results.find(r => r.cycles === 5);
  if (!best) return;
  const userTime = minsToTime(timeToMins(state.inputTime));
  if (state.mode === 'wake') {
    shareText = `Sleep at ${best.time} to wake at ${userTime} fully rested (5 cycles, 7.5h) 🌙\nhttps://jpgbmr.github.io/sleep-calculator/`;
  } else {
    shareText = `Sleep at ${userTime} to wake at ${best.time} fully rested (5 cycles, 7.5h) 🌙\nhttps://jpgbmr.github.io/sleep-calculator/`;
  }
}

/* ─── Render ─────────────────────────────────────────────── */
function render() {
  const mins    = timeToMins(state.inputTime);
  const results = state.mode === 'wake' ? calcBedtimes(mins) : calcWakeTimes(mins);

  document.getElementById('results').innerHTML = results.map(buildCard).join('');

  // Attach copy buttons (new elements created by innerHTML replacement)
  document.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(btn.dataset.time).catch(() => {});
      btn.textContent = '✓';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
    });
  });

  updateShareText(results);
}

/* ─── Init ───────────────────────────────────────────────── */
function init() {
  // Mode tabs
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.mode = tab.dataset.mode;
      document.querySelectorAll('.tab').forEach(t => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      render();
    });
  });

  // Time input
  document.getElementById('time-input').addEventListener('input', e => {
    if (!e.target.value) return; // guard against empty (browser clear)
    state.inputTime = e.target.value;
    render();
  });

  // Now button — set current local time as 24h HH:MM
  document.getElementById('now-btn').addEventListener('click', () => {
    const now = new Date();
    const hh  = String(now.getHours()).padStart(2, '0');
    const mm  = String(now.getMinutes()).padStart(2, '0');
    state.inputTime = `${hh}:${mm}`;
    document.getElementById('time-input').value = state.inputTime;
    render();
  });

  // Share button — show only if Web Share API available
  const shareBtn = document.getElementById('share-btn');
  if ('share' in navigator) {
    shareBtn.removeAttribute('hidden');
  }
  shareBtn.addEventListener('click', async () => {
    try {
      await navigator.share({ text: shareText });
    } catch {
      // Fallback: copy to clipboard, show inline confirmation
      try {
        await navigator.clipboard.writeText(shareText);
        const confirm = document.getElementById('share-confirm');
        confirm.textContent = 'Link copied!';
        setTimeout(() => { confirm.textContent = ''; }, 2000);
      } catch {}
    }
  });

  render();
}

init();
