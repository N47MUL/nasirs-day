// History and Settings views rendering

import {
  formatMonthYearBangla,
  formatShortGregorianBangla,
  formatWeekRangeBangla,
  getHijriDate,
  toBanglaDigits,
  WEEKDAYS_SAT_FIRST,
} from './dates.js';
import { computeHistoryStats, getDayBreakdown } from './logic.js';

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function percentLevel(pct) {
  if (pct === null || pct === undefined || pct === 0) return '';
  if (pct < 40) return 'lvl-1';
  if (pct < 75) return 'lvl-2';
  if (pct < 100) return 'lvl-3';
  return 'lvl-4';
}

export function renderHistoryView(container, state, handlers) {
  const { tasks, logsMap, todayDate, historyYear, historyMonth, selectedHistoryISO } = state;
  const stats = computeHistoryStats(tasks, logsMap, historyYear, historyMonth, todayDate);

  const firstDay = new Date(historyYear, historyMonth, 1);
  // Saturday-first leading empty cells: Sat=0, Sun=1, ..., Fri=6
  const leadingEmpty = (firstDay.getDay() + 1) % 7;

  const dowHeaders = WEEKDAYS_SAT_FIRST.map(
    (d) => `<div class="cal-dow">${d.short}</div>`
  ).join('');

  const emptyCells = Array.from({ length: leadingEmpty })
    .map(() => `<div class="cal-cell empty" aria-hidden="true"></div>`)
    .join('');

  const dayCells = stats.calendarDays
    .map((cell) => {
      const classes = ['cal-cell'];
      if (cell.isFuture) classes.push('future');
      else classes.push(percentLevel(cell.percent));
      if (selectedHistoryISO === cell.iso) classes.push('selected');

      const pctText =
        cell.isFuture || cell.percent === null
          ? ''
          : `<span class="cal-pct">${toBanglaDigits(cell.percent)}%</span>`;

      return `<button type="button" class="${classes.join(' ')}" data-cal-iso="${cell.iso}" ${
        cell.isFuture ? 'disabled' : ''
      }>
        <span class="cal-day-num">${toBanglaDigits(cell.day)}</span>
        ${pctText}
      </button>`;
    })
    .join('');

  let dayDetailHTML = '';
  if (selectedHistoryISO) {
    const items = getDayBreakdown(tasks, logsMap, selectedHistoryISO);
    const listHTML =
      items.length === 0
        ? `<p class="muted-text">এই দিনে কোনো নির্ধারিত কাজ ছিল না।</p>`
        : items
            .map(({ task, progress }) => {
              const statusText =
                task.type === 'numeric'
                  ? `${toBanglaDigits(progress.value)}/${toBanglaDigits(progress.target)} ${escapeHTML(task.unit || '')}`
                  : progress.completed
                  ? 'সম্পন্ন'
                  : 'অসম্পূর্ণ';
              return `<div class="day-detail-item">
                <span>${progress.completed ? '✓' : '○'} ${escapeHTML(task.title)}</span>
                <span class="muted-text">${statusText}</span>
              </div>`;
            })
            .join('');

    dayDetailHTML = `<div class="day-detail-list">
      <strong>${formatShortGregorianBangla(selectedHistoryISO)}-এর কাজের বিবরণ</strong>
      ${listHTML}
    </div>`;
  }

  const mostMissedHTML =
    stats.mostMissed.length === 0
      ? `<p class="muted-text">গত ৩০ দিনে নিয়মিত কাজে কোনো বড় ঘাটতি নেই।</p>`
      : stats.mostMissed
          .map(
            (item) => `<div class="missed-item">
              <div>
                <strong>${escapeHTML(item.task.title)}</strong>
                <div class="muted-text">${toBanglaDigits(item.scheduledCount)} দিনের মধ্যে ${toBanglaDigits(item.missedCount)} দিন বাদ</div>
              </div>
              <span class="status-badge warn">${toBanglaDigits(item.missRate)}%</span>
            </div>`
          )
          .join('');

  const weekGoalsNote =
    stats.weekSummary.weeklyGoalsTotal > 0
      ? `সাপ্তাহিক লক্ষ্য: ${toBanglaDigits(stats.weekSummary.weeklyGoalsDone)}/${toBanglaDigits(stats.weekSummary.weeklyGoalsTotal)}`
      : `${toBanglaDigits(stats.weekSummary.completed)}/${toBanglaDigits(stats.weekSummary.scheduled)} দৈনিক কাজ`;

  const monthGoalsNote =
    stats.monthSummary.monthlyGoalsTotal > 0
      ? `মাসিক লক্ষ্য: ${toBanglaDigits(stats.monthSummary.monthlyGoalsDone)}/${toBanglaDigits(stats.monthSummary.monthlyGoalsTotal)}`
      : `${toBanglaDigits(stats.monthSummary.fullDays)} দিন শতভাগ শেষ`;

  container.innerHTML = `
    <div class="info-card">
      <h3>সাপ্তাহিক ও মাসিক সারসংক্ষেপ</h3>
      <div class="stat-grid">
        <div class="stat-box">
          <div class="stat-val">${toBanglaDigits(stats.weekSummary.percent)}%</div>
          <div class="stat-label">এই সপ্তাহ (${formatWeekRangeBangla(todayDate)})</div>
          <div class="muted-text">${weekGoalsNote}</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${toBanglaDigits(stats.monthSummary.percent)}%</div>
          <div class="stat-label">${formatMonthYearBangla(historyYear, historyMonth)}</div>
          <div class="muted-text">${monthGoalsNote}</div>
        </div>
      </div>
    </div>

    <div class="info-card">
      <div class="cal-header">
        <button type="button" class="icon-btn" id="cal-prev" aria-label="আগের মাস">‹</button>
        <div class="cal-month-title">${formatMonthYearBangla(historyYear, historyMonth)}</div>
        <button type="button" class="icon-btn" id="cal-next" aria-label="পরের মাস">›</button>
      </div>
      <div class="cal-grid">
        ${dowHeaders}
        ${emptyCells}
        ${dayCells}
      </div>
      ${dayDetailHTML}
    </div>

    <div class="info-card">
      <h3>সবচেয়ে বেশি বাদ পড়া কাজ (গত ৩০ দিন)</h3>
      ${mostMissedHTML}
    </div>
  `;

  container.querySelector('#cal-prev')?.addEventListener('click', () => handlers.onChangeMonth(-1));
  container.querySelector('#cal-next')?.addEventListener('click', () => handlers.onChangeMonth(1));
  container.querySelectorAll('[data-cal-iso]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSelectDate(btn.dataset.calIso));
  });
}

export function renderSettingsView(container, state, handlers) {
  const { settings, todayDate, storageStatus } = state;
  const offset = Number(settings.hijriOffset) || 0;
  const previewHijri = getHijriDate(todayDate, offset).formatted;

  const offsets = [-2, -1, 0, 1, 2];
  const offsetButtons = offsets
    .map((val) => {
      const label = val > 0 ? `+${toBanglaDigits(val)}` : toBanglaDigits(val);
      return `<button type="button" class="offset-btn ${val === offset ? 'active' : ''}" data-hijri-offset="${val}">${label}</button>`;
    })
    .join('');

  const persistBadge = storageStatus?.persisted
    ? `<span class="status-badge">সক্রিয় (স্থায়ী স্টোরেজ)</span>`
    : `<span class="status-badge warn">নিশ্চিত নয়</span>`;

  const usageKB = storageStatus?.usage ? Math.max(1, Math.round(storageStatus.usage / 1024)) : 0;

  container.innerHTML = `
    <div class="info-card">
      <h3>হিজরি তারিখ সমন্বয় (±২ দিন)</h3>
      <p class="muted-text">বর্তমান হিজরি তারিখ: <strong>${previewHijri}</strong></p>
      <div class="offset-row">${offsetButtons}</div>
    </div>

    <div class="info-card">
      <h3>ব্যাকআপ ও পুনরুদ্ধার (JSON)</h3>
      <p class="muted-text">সব কাজ, অগ্রগতির ইতিহাস ও সেটিংস একটি JSON ফাইল হিসেবে সংরক্ষণ বা পুনরুদ্ধার করুন।</p>
      <div class="settings-btn-row">
        <button type="button" id="btn-export-json" class="primary-btn-sm">ব্যাকআপ ডাউনলোড করুন (JSON)</button>
        <button type="button" id="btn-import-json" class="secondary-btn">ব্যাকআপ ফাইল থেকে পুনরুদ্ধার করুন</button>
        <input type="file" id="input-import-file" accept="application/json,.json" class="hidden">
      </div>
    </div>

    <div class="info-card">
      <h3>অফলাইন ডেটা সুরক্ষা</h3>
      <p class="muted-text">সব তথ্য শুধুমাত্র আপনার ফোনের IndexedDB-তে সংরক্ষিত থাকে।</p>
      <div style="margin-top: 10px; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
        ${persistBadge}
        ${usageKB > 0 ? `<span class="muted-text">ব্যবহৃত: ${toBanglaDigits(usageKB)} কিলোবাইট</span>` : ''}
      </div>
      ${
        !storageStatus?.persisted && storageStatus?.supported
          ? `<div class="settings-btn-row"><button type="button" id="btn-request-persist" class="secondary-btn">স্থায়ী স্টোরেজ অনুরোধ করুন</button></div>`
          : ''
      }
    </div>
  `;

  container.querySelectorAll('[data-hijri-offset]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onHijriOffset(Number(btn.dataset.hijriOffset)));
  });
  container.querySelector('#btn-export-json')?.addEventListener('click', handlers.onExport);
  const fileInput = container.querySelector('#input-import-file');
  container.querySelector('#btn-import-json')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handlers.onImport(file);
    e.target.value = '';
  });
  container.querySelector('#btn-request-persist')?.addEventListener('click', handlers.onRequestPersist);
}
