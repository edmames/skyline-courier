// Campaign progression state and thumbnail-legible 3-sortie dispatch/debrief board.

import { MISSIONS } from './missions.js';

const SORTIE_META = [
  { id: 0, tod: 'MORNING', title: 'Ring Run', tag: '8 Island Rings • Split Time Bonus' },
  { id: 1, tod: 'AFTERNOON', title: 'Mail Drop', tag: '5 Island Drops • Fragile Parcels' },
  { id: 2, tod: 'DUSK', title: 'Precision Landing', tag: '4-Gate Circuit • 13 KT Crosswind' },
];

export function createCampaignProgress() {
  return {
    entries: SORTIE_META.map((m, idx) => ({
      id: m.id,
      tod: m.tod,
      title: m.title,
      tag: m.tag,
      unlocked: idx === 0,
      completed: false,
      bestStars: 0,
      bestScore: 0,
      bestGrade: null,
    })),
    lastDebrief: null,
  };
}

export function isSortieUnlocked(progress, index) {
  const entry = progress && progress.entries && progress.entries[index];
  return Boolean(entry && entry.unlocked);
}

export function recordSortieCompletion(progress, mission, stats = {}) {
  if (!progress || !mission) return 0;
  const idx = mission.id;
  const entry = progress.entries[idx];
  const success = Boolean(mission.completed && !mission.failed);
  const grade = mission.landingGrade || (success ? 'FIRM' : 'CRASH');
  const stars = success ? Math.max(1, mission.stars || 1) : 0;
  const score = Math.max(0, Math.round(mission.score || 0));

  if (entry && success) {
    entry.completed = true;
    if (stars > entry.bestStars) entry.bestStars = stars;
    if (score > entry.bestScore) entry.bestScore = score;
    if (!entry.bestGrade || stars >= entry.bestStars) entry.bestGrade = grade;
    if (idx + 1 < progress.entries.length) {
      progress.entries[idx + 1].unlocked = true;
    }
  }

  progress.lastDebrief = {
    missionId: idx,
    title: mission.title || MISSIONS[idx]?.title || `Sortie ${idx + 1}`,
    tod: mission.palette ? mission.palette.name : SORTIE_META[idx]?.tod || '',
    success,
    grade,
    stars,
    score,
    sinkRate: stats.sinkRate ?? 0,
    speedKts: stats.speedKts ?? 0,
    centerlineOffset: stats.centerlineOffset ?? null,
    crosswindKts: mission.wind ? mission.wind.crosswindKts || 0 : 0,
  };

  if (success && idx + 1 < progress.entries.length) return idx + 1;
  return idx;
}

export function setCampaignSnapshot(progress, snapshot = {}) {
  if (!progress) return;
  if (Array.isArray(snapshot.entries)) {
    for (let i = 0; i < progress.entries.length; i++) {
      if (snapshot.entries[i]) Object.assign(progress.entries[i], snapshot.entries[i]);
    }
  }
  if (snapshot.lastDebrief !== undefined) {
    progress.lastDebrief = snapshot.lastDebrief ? { ...snapshot.lastDebrief } : null;
  }
}

function buildStarsMarkup(stars, sizeClass = 'prog-star', locked = false) {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const lit = !locked && i < stars;
    const fill = lit ? '#ffcf54' : locked ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.10)';
    const stroke = lit ? '#fff8dc' : locked ? 'rgba(248,240,220,0.22)' : 'rgba(248,240,220,0.38)';
    parts.push(
      `<svg class="${sizeClass} ${lit ? 'lit' : ''}" viewBox="0 0 24 24" aria-hidden="true">` +
        `<polygon points="12,1.8 15.2,8.3 22.4,9.3 17.2,14.3 18.5,21.5 12,18.1 5.5,21.5 6.8,14.3 1.6,9.3 8.8,8.3" ` +
        `fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/></svg>`
    );
  }
  return parts.join('');
}

const LOCK_ICON_SVG =
  `<svg class="lock-ico" viewBox="0 0 16 16" aria-hidden="true">` +
  `<rect x="2.5" y="7" width="11" height="7.5" rx="2" fill="currentColor"/>` +
  `<path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`;

export function renderDispatchCards(progress, selectedIndex, containerEl) {
  if (!progress || !containerEl) return;
  const buttons = containerEl.querySelectorAll('.mission-btn');
  buttons.forEach((btn) => {
    const idx = Number(btn.dataset.mission);
    const entry = progress.entries[idx];
    if (!entry) return;
    btn.classList.toggle('selected', idx === selectedIndex);
    btn.classList.toggle('is-locked', !entry.unlocked);

    let metaRow = btn.querySelector('.m-prog-row');
    if (!metaRow) {
      metaRow = document.createElement('span');
      metaRow.className = 'm-prog-row';
      btn.appendChild(metaRow);
    }

    const starsTxt = entry.unlocked ? '★'.repeat(entry.bestStars) + '☆'.repeat(3 - entry.bestStars) : '🔒 LOCKED';
    const statusTxt = entry.completed
      ? `BEST ${entry.bestScore.toLocaleString('en-US')}`
      : entry.unlocked
        ? 'READY'
        : `CLEAR S${idx}`;
    metaRow.innerHTML = `<span class="m-stars ${entry.bestStars > 0 ? 'lit' : ''}">${starsTxt}</span><span class="m-best">${statusTxt}</span>`;
  });
}

export function renderProgressionScreen(progress, selectedIndex, els) {
  if (!progress || !els || !els.grid) return;

  const totalStars = progress.entries.reduce((sum, e) => sum + e.bestStars, 0);
  const totalScore = progress.entries.reduce((sum, e) => sum + e.bestScore, 0);

  if (els.totals) {
    els.totals.innerHTML =
      `<span class="camp-tot-stars">★ ${totalStars} / 9</span>` +
      `<span class="camp-tot-score">TOTAL ${totalScore.toLocaleString('en-US')}</span>`;
  }

  if (els.debriefStrip) {
    const d = progress.lastDebrief;
    if (d) {
      const gradeMod =
        d.grade === 'SMOOTH'
          ? 'g-smooth'
          : d.grade === 'FIRM'
            ? 'g-firm'
            : d.grade === 'ROUGH'
              ? 'g-rough'
              : 'g-crash';
      const xwPart = d.crosswindKts >= 8 ? ` • ${d.crosswindKts} KT XWND` : '';
      const tdPart = d.success
        ? `${d.sinkRate.toFixed(1)} m/s • ${Math.round(d.speedKts)} KT${xwPart}`
        : 'AIRCRAFT DOWN';
      els.debriefStrip.classList.remove('hidden');
      els.debriefStrip.innerHTML =
        `<div class="p-debrief-left">` +
        `<span class="p-grade-pill ${gradeMod}">${d.grade}</span>` +
        `<div class="p-debrief-stars">${buildStarsMarkup(d.stars, 'deb-mini-star', false)}</div>` +
        `<div class="p-debrief-copy">` +
        `<span class="p-debrief-kicker">SORTIE ${d.missionId + 1} ${d.success ? 'COMPLETE' : 'ENDED'} • ${d.title.toUpperCase()}</span>` +
        `<span class="p-debrief-stats">${tdPart}</span>` +
        `</div>` +
        `</div>` +
        `<div class="p-debrief-score">+${d.score.toLocaleString('en-US')} <span>PTS</span></div>`;
    } else {
      els.debriefStrip.classList.add('hidden');
      els.debriefStrip.innerHTML = '';
    }
  }

  els.grid.innerHTML = progress.entries
    .map((entry, idx) => {
      const isSelected = idx === selectedIndex && entry.unlocked;
      const stateClass = entry.completed ? 'card-complete' : entry.unlocked ? 'card-ready' : 'card-locked';
      const badgeHtml = entry.completed
        ? `<span class="s-status status-complete">✓ COMPLETE</span>`
        : entry.unlocked
          ? `<span class="s-status status-ready">▶ UNLOCKED</span>`
          : `<span class="s-status status-locked">${LOCK_ICON_SVG} LOCKED</span>`;

      const scoreLabel = entry.completed ? 'BEST SCORE' : entry.unlocked ? 'BEST SCORE' : 'REQUIREMENT';
      const scoreVal = entry.completed
        ? entry.bestScore.toLocaleString('en-US')
        : entry.unlocked
          ? 'READY'
          : `CLEAR S${idx}`;

      return (
        `<button type="button" class="prog-card ${stateClass} ${isSelected ? 'selected' : ''}" data-sortie="${idx}">` +
        `<div class="prog-card-top">` +
        `<span class="prog-num">SORTIE ${idx + 1} • ${entry.tod}</span>` +
        badgeHtml +
        `</div>` +
        `<div class="prog-title">${entry.title}</div>` +
        `<div class="prog-tag">${entry.tag}</div>` +
        `<div class="prog-stars-box">${buildStarsMarkup(entry.bestStars, 'prog-star', !entry.unlocked)}</div>` +
        `<div class="prog-best-row">` +
        `<span class="prog-best-lbl">${scoreLabel}</span>` +
        `<span class="prog-best-val">${scoreVal}</span>` +
        `</div>` +
        `</button>`
      );
    })
    .join('');

  if (els.launchBtn) {
    const active = progress.entries[selectedIndex] || progress.entries[0];
    els.launchBtn.textContent = active.unlocked
      ? `Fly Sortie ${selectedIndex + 1}: ${active.title} (Enter)`
      : `Sortie ${selectedIndex + 1} Locked`;
  }
}
