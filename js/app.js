// Main application controller for Nasir's Day

import {
  addDays,
  formatGregorianBangla,
  formatISODate,
  formatMonthYearBangla,
  formatShortGregorianBangla,
  formatWeekRangeBangla,
  getBangladeshBanglaDate,
  getGreeting,
  getHijriDate,
  getPeriodKeyForTask,
  getPeriodTypeForRepeat,
  makeLogKey,
  parseBanglaNumber,
  startOfDay,
  toBanglaDigits,
  WEEKDAYS_SAT_FIRST,
} from './dates.js';
import {
  deleteTaskHard,
  exportAllData,
  getAllLogs,
  getAllTasks,
  getSettings,
  getStorageStatus,
  importAllData,
  putLog,
  putTask,
  requestPersistentStorage,
  saveSettings,
} from './db.js';
import {
  countTop3Today,
  formatSummaryText,
  getRepeatLabel,
  getTaskProgress,
  getUnfinishedOneTimeTasks,
  getValidParentOptions,
  isTaskScheduledForDate,
  isTop3Today,
} from './logic.js';
import { renderHistoryView, renderSettingsView } from './views.js';

const state = {
  view: 'home', // 'home' | 'history' | 'settings'
  activeTab: 'day', // 'day' | 'week' | 'month'
  now: new Date(),
  todayDate: startOfDay(new Date()),
  todayISO: formatISODate(new Date()),
  tasks: [],
  logsMap: new Map(),
  settings: { key: 'app', hijriOffset: 0, lastSeenDate: '' },
  storageStatus: { supported: false, persisted: false, usage: 0, quota: 0 },
  historyYear: new Date().getFullYear(),
  historyMonth: new Date().getMonth(),
  selectedHistoryISO: formatISODate(new Date()),
  modalRepeat: 'daily',
  modalType: 'checkbox',
  modalWeekdays: new Set(),
};

const els = {
  greeting: document.getElementById('greeting-text'),
  dateGregorian: document.getElementById('date-gregorian'),
  dateBangla: document.getElementById('date-bangla'),
  dateHijri: document.getElementById('date-hijri'),
  btnHistory: document.getElementById('btn-history'),
  btnSettings: document.getElementById('btn-settings'),
  viewHome: document.getElementById('view-home'),
  viewHistory: document.getElementById('view-history'),
  viewSettings: document.getElementById('view-settings'),
  historyContent: document.getElementById('history-content'),
  settingsContent: document.getElementById('settings-content'),
  bottomBar: document.getElementById('bottom-bar'),
  tabs: document.querySelectorAll('.seg-tab'),
  summaryText: document.getElementById('summary-text'),
  periodLabel: document.getElementById('period-label'),
  summaryProgressFill: document.getElementById('summary-progress-fill'),
  summaryProgressTrack: document.getElementById('summary-progress-track'),
  allDoneBanner: document.getElementById('all-done-banner'),
  unfinishedSection: document.getElementById('unfinished-section'),
  unfinishedList: document.getElementById('unfinished-list'),
  top3Section: document.getElementById('top3-section'),
  top3List: document.getElementById('top3-list'),
  tasksSectionTitle: document.getElementById('tasks-section-title'),
  taskList: document.getElementById('task-list'),
  emptyState: document.getElementById('empty-state'),
  btnAddTask: document.getElementById('btn-add-task'),
  // Task modal
  taskModal: document.getElementById('task-modal'),
  taskModalTitle: document.getElementById('task-modal-title'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  taskForm: document.getElementById('task-form'),
  fieldId: document.getElementById('field-id'),
  fieldTitle: document.getElementById('field-title'),
  repeatChips: document.querySelectorAll('#repeat-chips .chip'),
  groupOnceDate: document.getElementById('group-once-date'),
  fieldDate: document.getElementById('field-date'),
  groupWeekdays: document.getElementById('group-weekdays'),
  weekdayPicker: document.getElementById('weekday-picker'),
  typeButtons: document.querySelectorAll('#type-toggle .seg-small'),
  groupNumeric: document.getElementById('group-numeric'),
  fieldTarget: document.getElementById('field-target'),
  fieldUnit: document.getElementById('field-unit'),
  fieldCategory: document.getElementById('field-category'),
  groupParent: document.getElementById('group-parent'),
  fieldParent: document.getElementById('field-parent'),
  groupTop3: document.getElementById('group-top3'),
  fieldTop3: document.getElementById('field-top3'),
  btnDeleteTask: document.getElementById('btn-delete-task'),
  // Confirm modal
  confirmModal: document.getElementById('confirm-modal'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmMessage: document.getElementById('confirm-message'),
  confirmCancel: document.getElementById('confirm-cancel'),
  confirmOk: document.getElementById('confirm-ok'),
  // Reschedule modal
  rescheduleModal: document.getElementById('reschedule-modal'),
  rescheduleDate: document.getElementById('reschedule-date'),
  rescheduleCancel: document.getElementById('reschedule-cancel'),
  rescheduleOk: document.getElementById('reschedule-ok'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2600);
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateId() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return `t_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function showConfirm({ title, message, okLabel = 'নিশ্চিত' }) {
  return new Promise((resolve) => {
    els.confirmTitle.textContent = title;
    els.confirmMessage.textContent = message;
    els.confirmOk.textContent = okLabel;
    els.confirmModal.classList.remove('hidden');

    const cleanup = (result) => {
      els.confirmModal.classList.add('hidden');
      els.confirmCancel.removeEventListener('click', onCancel);
      els.confirmOk.removeEventListener('click', onOk);
      resolve(result);
    };
    const onCancel = () => cleanup(false);
    const onOk = () => cleanup(true);
    els.confirmCancel.addEventListener('click', onCancel);
    els.confirmOk.addEventListener('click', onOk);
  });
}

function showReschedulePicker(defaultISO) {
  return new Promise((resolve) => {
    els.rescheduleDate.value = defaultISO;
    els.rescheduleModal.classList.remove('hidden');

    const cleanup = (result) => {
      els.rescheduleModal.classList.add('hidden');
      els.rescheduleCancel.removeEventListener('click', onCancel);
      els.rescheduleOk.removeEventListener('click', onOk);
      resolve(result);
    };
    const onCancel = () => cleanup(null);
    const onOk = () => cleanup(els.rescheduleDate.value || null);
    els.rescheduleCancel.addEventListener('click', onCancel);
    els.rescheduleOk.addEventListener('click', onOk);
  });
}

async function loadStateFromDB() {
  const [tasks, logs, settings] = await Promise.all([
    getAllTasks(),
    getAllLogs(),
    getSettings(),
  ]);
  state.tasks = tasks;
  state.logsMap = new Map(logs.map((l) => [l.key, l]));
  state.settings = settings;
}

function refreshClock(force = false) {
  const now = new Date();
  const nextISO = formatISODate(now);
  const dateChanged = nextISO !== state.todayISO;
  state.now = now;
  state.todayDate = startOfDay(now);
  state.todayISO = nextISO;

  renderHeader();

  if (dateChanged || force) {
    if (dateChanged) {
      state.historyYear = now.getFullYear();
      state.historyMonth = now.getMonth();
      state.selectedHistoryISO = nextISO;
      saveSettings({ lastSeenDate: nextISO }).catch(() => {});
    }
    renderCurrentView();
  }
}

function renderHeader() {
  els.greeting.textContent = getGreeting(state.now);
  els.dateGregorian.textContent = formatGregorianBangla(state.now);
  els.dateBangla.textContent = getBangladeshBanglaDate(state.now).formatted;
  els.dateHijri.textContent = getHijriDate(state.now, state.settings.hijriOffset).formatted;
}

function setView(view) {
  state.view = view;
  els.viewHome.classList.toggle('hidden', view !== 'home');
  els.viewHistory.classList.toggle('hidden', view !== 'history');
  els.viewSettings.classList.toggle('hidden', view !== 'settings');
  els.bottomBar.classList.toggle('hidden', view !== 'home');
  els.btnHistory.classList.toggle('active', view === 'history');
  els.btnSettings.classList.toggle('active', view === 'settings');
  renderCurrentView();
}

function renderCurrentView() {
  if (state.view === 'home') {
    renderHome();
  } else if (state.view === 'history') {
    renderHistoryView(els.historyContent, state, {
      onChangeMonth(delta) {
        const d = new Date(state.historyYear, state.historyMonth + delta, 1);
        state.historyYear = d.getFullYear();
        state.historyMonth = d.getMonth();
        state.selectedHistoryISO = null;
        renderCurrentView();
      },
      onSelectDate(iso) {
        state.selectedHistoryISO = state.selectedHistoryISO === iso ? null : iso;
        renderCurrentView();
      },
    });
  } else if (state.view === 'settings') {
    renderSettingsView(els.settingsContent, state, {
      async onHijriOffset(offset) {
        state.settings = await saveSettings({ hijriOffset: offset });
        renderHeader();
        renderCurrentView();
        showToast('হিজরি তারিখ সমন্বয় করা হয়েছে');
      },
      async onExport() {
        const data = await exportAllData();
        const jsonText = JSON.stringify(data, null, 2);
        const filename = `nasirs-day-backup-${state.todayISO}.json`;
        if (window.AndroidBridge && typeof window.AndroidBridge.saveBackup === 'function') {
          window.AndroidBridge.saveBackup(filename, jsonText);
          showToast('ব্যাকআপ সংরক্ষণের জন্য ফোল্ডার বেছে নিন');
          return;
        }
        const blob = new Blob([jsonText], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('ব্যাকআপ ফাইল ডাউনলোড হয়েছে');
      },
      async onImport(file) {
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          const ok = await showConfirm({
            title: 'ব্যাকআপ পুনরুদ্ধার করবেন?',
            message: 'বর্তমান সব তথ্য এই ব্যাকআপ ফাইলের তথ্য দিয়ে প্রতিস্থাপিত হবে।',
            okLabel: 'পুনরুদ্ধার করুন',
          });
          if (!ok) return;
          await importAllData(parsed);
          await loadStateFromDB();
          renderHeader();
          renderCurrentView();
          showToast('ব্যাকআপ সফলভাবে পুনরুদ্ধার হয়েছে');
        } catch (err) {
          showToast(err?.message || 'ব্যাকআপ ফাইল পড়া যায়নি');
        }
      },
      async onRequestPersist() {
        await requestPersistentStorage();
        state.storageStatus = await getStorageStatus();
        renderCurrentView();
        showToast(
          state.storageStatus.persisted
            ? 'স্থায়ী স্টোরেজ সক্রিয় হয়েছে'
            : 'ব্রাউজার এখনো স্থায়ী স্টোরেজ অনুমোদন করেনি'
        );
      },
    });
  }
}

function getParentName(parentId) {
  if (!parentId) return '';
  const parent = state.tasks.find((t) => t.id === parentId && !t.deletedAt);
  return parent ? parent.title : '';
}

function buildTaskCardHTML(task, progress) {
  const isDayTab = state.activeTab === 'day';
  const pinned = isDayTab && isTop3Today(task, state.todayDate);
  const parentName = getParentName(task.parentId);

  const metaPills = [];
  if (pinned) metaPills.push(`<span class="meta-pill top3-pill">শীর্ষ ৩</span>`);
  if (task.category) metaPills.push(`<span class="meta-pill">${escapeHTML(task.category)}</span>`);
  metaPills.push(`<span>${escapeHTML(getRepeatLabel(task))}</span>`);
  if (parentName) metaPills.push(`<span>↳ ${escapeHTML(parentName)}</span>`);

  const checkSVG = progress.completed
    ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`
    : '';

  const pinButtonHTML = isDayTab
    ? `<button type="button" class="pin-btn ${pinned ? 'pinned' : ''}" data-pin-id="${task.id}" aria-label="${
        pinned ? 'শীর্ষ ৩ থেকে সরান' : 'শীর্ষ ৩-এ পিন করুন'
      }" title="${pinned ? 'শীর্ষ ৩ থেকে সরান' : 'শীর্ষ ৩-এ পিন করুন'}">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="${pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
        </svg>
      </button>`
    : '';

  let numericSectionHTML = '';
  if (task.type === 'numeric') {
    const unitText = task.unit ? ` ${escapeHTML(task.unit)}` : '';
    const rollupNote =
      progress.childContribution > 0
        ? `<div class="child-rollup-note">যুক্ত কাজ থেকে +${toBanglaDigits(progress.childContribution)}${unitText}</div>`
        : '';

    numericSectionHTML = `
      <div class="numeric-bar">
        <div class="numeric-controls">
          <button type="button" class="step-btn" data-step-id="${task.id}" data-delta="-1" aria-label="কমান">−</button>
          <div class="numeric-input-wrap">
            <input type="text" inputmode="numeric" class="numeric-direct-input" data-num-input="${task.id}" value="${toBanglaDigits(progress.value)}" aria-label="${escapeHTML(task.title)} অগ্রগতি">
            <span class="numeric-target-label">/ ${toBanglaDigits(progress.target)}${unitText}</span>
          </div>
          <button type="button" class="step-btn" data-step-id="${task.id}" data-delta="1" aria-label="বাড়ান">+</button>
        </div>
        <div class="mini-progress">
          <div class="mini-progress-fill" style="width: ${progress.percent}%"></div>
        </div>
        ${rollupNote}
      </div>
    `;
  }

  return `
    <article class="task-card ${progress.completed ? 'is-done' : ''} ${pinned ? 'is-top3' : ''}" data-task-id="${task.id}">
      <div class="task-row">
        <button type="button" class="task-check-btn" data-toggle-id="${task.id}" aria-label="${
          progress.completed ? 'অসম্পূর্ণ হিসেবে চিহ্নিত করুন' : 'সম্পন্ন হিসেবে চিহ্নিত করুন'
        }">
          <span class="check-circle">${checkSVG}</span>
        </button>
        <button type="button" class="task-body" data-edit-id="${task.id}">
          <span class="task-title">${escapeHTML(task.title)}</span>
          <span class="task-subtitle">${metaPills.join('')}</span>
        </button>
        ${pinButtonHTML}
      </div>
      ${numericSectionHTML}
    </article>
  `;
}

function renderHome() {
  // Update tab active styles
  els.tabs.forEach((btn) => {
    const active = btn.dataset.tab === state.activeTab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  // Period label
  if (state.activeTab === 'day') {
    els.periodLabel.textContent = 'আজ';
  } else if (state.activeTab === 'week') {
    els.periodLabel.textContent = formatWeekRangeBangla(state.todayDate);
  } else {
    els.periodLabel.textContent = formatMonthYearBangla(
      state.todayDate.getFullYear(),
      state.todayDate.getMonth()
    );
  }

  // Filter tasks for active tab
  const scheduled = state.tasks
    .filter((t) => isTaskScheduledForDate(t, state.todayDate, state.activeTab))
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

  const withProgress = scheduled.map((task) => ({
    task,
    progress: getTaskProgress(task, state.todayDate, state.tasks, state.logsMap),
  }));

  const totalCount = withProgress.length;
  const doneCount = withProgress.filter((x) => x.progress.completed).length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  els.summaryText.textContent = formatSummaryText(doneCount, totalCount);
  els.summaryProgressFill.style.width = `${pct}%`;
  els.summaryProgressTrack.setAttribute('aria-valuenow', String(pct));

  // Celebration banner: when all of today's tasks are done
  const showAllDone = state.activeTab === 'day' && totalCount > 0 && doneCount === totalCount;
  els.allDoneBanner.classList.toggle('hidden', !showAllDone);

  // Unfinished one-time tasks (shown on Day tab)
  const unfinished =
    state.activeTab === 'day'
      ? getUnfinishedOneTimeTasks(state.tasks, state.logsMap, state.todayDate)
      : [];
  els.unfinishedSection.classList.toggle('hidden', unfinished.length === 0);
  els.unfinishedList.innerHTML = unfinished
    .map(
      (task) => `
      <div class="unfinished-card">
        <div class="unfinished-head">
          <span class="unfinished-title">${escapeHTML(task.title)}</span>
          <span class="unfinished-date">${formatShortGregorianBangla(task.date)}</span>
        </div>
        <div class="unfinished-actions">
          <button type="button" class="action-chip primary-chip" data-uf-action="tomorrow" data-uf-id="${task.id}">কাল করব</button>
          <button type="button" class="action-chip" data-uf-action="other" data-uf-id="${task.id}">অন্য দিন</button>
          <button type="button" class="action-chip danger-chip" data-uf-action="drop" data-uf-id="${task.id}">বাদ</button>
        </div>
      </div>
    `
    )
    .join('');

  // Top 3 vs Regular tasks on Day tab
  if (state.activeTab === 'day') {
    const top3 = withProgress.filter((x) => isTop3Today(x.task, state.todayDate));
    const regular = withProgress.filter((x) => !isTop3Today(x.task, state.todayDate));

    els.top3Section.classList.toggle('hidden', top3.length === 0);
    els.top3List.innerHTML = top3.map((x) => buildTaskCardHTML(x.task, x.progress)).join('');
    els.tasksSectionTitle.classList.toggle('hidden', top3.length === 0 || regular.length === 0);
    els.taskList.innerHTML = regular.map((x) => buildTaskCardHTML(x.task, x.progress)).join('');
  } else {
    els.top3Section.classList.add('hidden');
    els.top3List.innerHTML = '';
    els.tasksSectionTitle.classList.add('hidden');
    els.taskList.innerHTML = withProgress.map((x) => buildTaskCardHTML(x.task, x.progress)).join('');
  }

  els.emptyState.classList.toggle('hidden', totalCount > 0);
  bindHomeTaskEvents();
}

function bindHomeTaskEvents() {
  // Checkbox toggle (or quick complete/uncomplete for numeric)
  document.querySelectorAll('[data-toggle-id]').forEach((btn) => {
    btn.addEventListener('click', () => handleToggleTask(btn.dataset.toggleId));
  });

  // Edit task
  document.querySelectorAll('[data-edit-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const task = state.tasks.find((t) => t.id === btn.dataset.editId);
      if (task) openTaskModal(task);
    });
  });

  // Pin Top 3
  document.querySelectorAll('[data-pin-id]').forEach((btn) => {
    btn.addEventListener('click', () => handleToggleTop3(btn.dataset.pinId));
  });

  // Numeric +/- buttons
  document.querySelectorAll('[data-step-id]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handleNumericDelta(btn.dataset.stepId, Number(btn.dataset.delta))
    );
  });

  // Numeric direct input
  document.querySelectorAll('[data-num-input]').forEach((input) => {
    input.addEventListener('change', () =>
      handleNumericDirect(input.dataset.numInput, input.value)
    );
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        input.blur();
      }
    });
  });

  // Unfinished one-time task actions
  document.querySelectorAll('[data-uf-action]').forEach((btn) => {
    btn.addEventListener('click', () =>
      handleUnfinishedAction(btn.dataset.ufId, btn.dataset.ufAction)
    );
  });
}

async function saveTaskLog(task, { completed, value }) {
  const periodType = getPeriodTypeForRepeat(task.repeat);
  const periodKey = getPeriodKeyForTask(task, state.todayDate);
  const key = makeLogKey(task.id, periodKey);
  const log = {
    key,
    taskId: task.id,
    periodType,
    periodKey,
    completed: Boolean(completed),
    value: Number(value) || 0,
    updatedAt: new Date().toISOString(),
  };
  await putLog(log);
  state.logsMap.set(key, log);
}

async function handleToggleTask(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const progress = getTaskProgress(task, state.todayDate, state.tasks, state.logsMap);

  if (task.type === 'numeric') {
    const nextOwn = progress.completed
      ? 0
      : Math.max(0, progress.target - progress.childContribution);
    await saveTaskLog(task, {
      completed: nextOwn + progress.childContribution >= progress.target,
      value: nextOwn,
    });
  } else {
    const nextDone = !progress.completed;
    await saveTaskLog(task, { completed: nextDone, value: nextDone ? 1 : 0 });
  }
  renderHome();
}

async function handleNumericDelta(taskId, delta) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const progress = getTaskProgress(task, state.todayDate, state.tasks, state.logsMap);
  const nextOwn = Math.max(0, progress.ownValue + delta);
  const nextTotal = nextOwn + progress.childContribution;
  await saveTaskLog(task, {
    completed: nextTotal >= progress.target,
    value: nextOwn,
  });
  renderHome();
}

async function handleNumericDirect(taskId, rawValue) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const progress = getTaskProgress(task, state.todayDate, state.tasks, state.logsMap);
  const typed = Math.max(0, Math.round(parseBanglaNumber(rawValue, progress.value)));
  const nextOwn = Math.max(0, typed - progress.childContribution);
  const nextTotal = nextOwn + progress.childContribution;
  await saveTaskLog(task, {
    completed: nextTotal >= progress.target,
    value: nextOwn,
  });
  renderHome();
}

async function handleToggleTop3(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;

  if (isTop3Today(task, state.todayDate)) {
    task.top3Date = null;
  } else {
    if (countTop3Today(state.tasks, state.todayDate) >= 3) {
      showToast('আজকের জন্য সর্বোচ্চ ৩টি কাজ পিন করা যাবে');
      return;
    }
    task.top3Date = state.todayISO;
  }
  task.updatedAt = new Date().toISOString();
  await putTask(task);
  renderHome();
}

async function handleUnfinishedAction(taskId, action) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;

  if (action === 'tomorrow') {
    task.date = formatISODate(addDays(state.todayDate, 1));
    task.updatedAt = new Date().toISOString();
    await putTask(task);
    showToast('আগামীকালের তালিকায় সরানো হয়েছে');
    renderHome();
  } else if (action === 'other') {
    const picked = await showReschedulePicker(state.todayISO);
    if (!picked) return;
    task.date = picked;
    task.updatedAt = new Date().toISOString();
    await putTask(task);
    showToast(`${formatShortGregorianBangla(picked)}-এ সরানো হয়েছে`);
    renderHome();
  } else if (action === 'drop') {
    task.dismissed = true;
    task.updatedAt = new Date().toISOString();
    await putTask(task);
    showToast('কাজটি বাদ দেওয়া হয়েছে');
    renderHome();
  }
}

// --- Task Add / Edit Modal ---
function renderWeekdayPicker() {
  els.weekdayPicker.innerHTML = WEEKDAYS_SAT_FIRST.map(
    (d) => `<button type="button" class="weekday-chip ${
      state.modalWeekdays.has(d.day) ? 'active' : ''
    }" data-weekday="${d.day}">${d.short}</button>`
  ).join('');

  els.weekdayPicker.querySelectorAll('[data-weekday]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const day = Number(btn.dataset.weekday);
      if (state.modalWeekdays.has(day)) state.modalWeekdays.delete(day);
      else state.modalWeekdays.add(day);
      renderWeekdayPicker();
    });
  });
}

function updateModalVisibility(selectedParentId = '') {
  els.repeatChips.forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.repeat === state.modalRepeat);
  });
  els.groupOnceDate.classList.toggle('hidden', state.modalRepeat !== 'once');
  els.groupWeekdays.classList.toggle('hidden', state.modalRepeat !== 'weekdays');

  els.typeButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.type === state.modalType);
  });
  els.groupNumeric.classList.toggle('hidden', state.modalType !== 'numeric');

  // Parent goal dropdown
  const currentId = els.fieldId.value || null;
  const options = getValidParentOptions(state.modalRepeat, currentId, state.tasks);
  els.groupParent.classList.toggle('hidden', options.length === 0);
  const currentVal = selectedParentId || els.fieldParent.value || '';
  els.fieldParent.innerHTML =
    `<option value="">কোনোটি নয়</option>` +
    options
      .map((p) => {
        const suffix = p.type === 'numeric' && p.unit ? ` (${toBanglaDigits(p.target)} ${p.unit})` : '';
        return `<option value="${p.id}">${escapeHTML(p.title)}${escapeHTML(suffix)}</option>`;
      })
      .join('');
  if (options.some((p) => p.id === currentVal)) {
    els.fieldParent.value = currentVal;
  }

  // Top 3 only for day-level tasks
  const isDayLevel = getPeriodTypeForRepeat(state.modalRepeat) === 'day';
  els.groupTop3.classList.toggle('hidden', !isDayLevel);
}

function openTaskModal(task = null) {
  const isEdit = Boolean(task);
  els.taskModalTitle.textContent = isEdit ? 'কাজ সম্পাদনা' : 'নতুন কাজ';
  els.fieldId.value = isEdit ? task.id : '';
  els.fieldTitle.value = isEdit ? task.title : '';

  if (isEdit) {
    state.modalRepeat = task.repeat || 'daily';
  } else if (state.activeTab === 'week') {
    state.modalRepeat = 'weekly';
  } else if (state.activeTab === 'month') {
    state.modalRepeat = 'monthly';
  } else {
    state.modalRepeat = 'daily';
  }

  state.modalType = isEdit ? task.type || 'checkbox' : 'checkbox';
  state.modalWeekdays = new Set(isEdit && Array.isArray(task.weekdays) ? task.weekdays : [state.todayDate.getDay()]);

  els.fieldDate.value = isEdit && task.date ? task.date : state.todayISO;
  els.fieldTarget.value = isEdit && task.target ? toBanglaDigits(task.target) : toBanglaDigits(10);
  els.fieldUnit.value = isEdit && task.unit ? task.unit : '';
  els.fieldCategory.value = isEdit && task.category ? task.category : '';
  els.fieldTop3.checked = isEdit ? isTop3Today(task, state.todayDate) : false;

  els.btnDeleteTask.classList.toggle('hidden', !isEdit);

  renderWeekdayPicker();
  updateModalVisibility(isEdit ? task.parentId || '' : '');
  els.taskModal.classList.remove('hidden');
  setTimeout(() => els.fieldTitle.focus(), 50);
}

function closeTaskModal() {
  els.taskModal.classList.add('hidden');
}

async function handleSaveTask(e) {
  e.preventDefault();
  const title = els.fieldTitle.value.trim();
  if (!title) {
    showToast('কাজের নাম লিখুন');
    els.fieldTitle.focus();
    return;
  }

  if (state.modalRepeat === 'weekdays' && state.modalWeekdays.size === 0) {
    showToast('অন্তত একটি দিন বেছে নিন');
    return;
  }

  const target =
    state.modalType === 'numeric'
      ? Math.max(1, Math.round(parseBanglaNumber(els.fieldTarget.value, 1)))
      : 1;
  const unit = state.modalType === 'numeric' ? els.fieldUnit.value.trim() : '';

  const id = els.fieldId.value || generateId();
  const existing = state.tasks.find((t) => t.id === id);

  let top3Date = existing?.top3Date || null;
  if (getPeriodTypeForRepeat(state.modalRepeat) === 'day') {
    if (els.fieldTop3.checked) {
      const alreadyPinned = existing && isTop3Today(existing, state.todayDate);
      if (!alreadyPinned && countTop3Today(state.tasks, state.todayDate) >= 3) {
        showToast('আজকের জন্য সর্বোচ্চ ৩টি কাজ পিন করা যাবে');
        return;
      }
      top3Date = state.todayISO;
    } else if (top3Date === state.todayISO) {
      top3Date = null;
    }
  } else {
    top3Date = null;
  }

  const nowISO = new Date().toISOString();
  const task = {
    id,
    title,
    repeat: state.modalRepeat,
    date: state.modalRepeat === 'once' ? els.fieldDate.value || state.todayISO : null,
    weekdays: state.modalRepeat === 'weekdays' ? Array.from(state.modalWeekdays) : [],
    type: state.modalType,
    target,
    unit,
    category: els.fieldCategory.value.trim(),
    parentId: els.fieldParent.value || null,
    top3Date,
    dismissed: false,
    createdDate: existing?.createdDate || state.todayISO,
    createdAt: existing?.createdAt || nowISO,
    updatedAt: nowISO,
  };

  await putTask(task);
  if (existing) {
    const idx = state.tasks.findIndex((t) => t.id === id);
    state.tasks[idx] = task;
  } else {
    state.tasks.push(task);
  }

  closeTaskModal();
  // Switch tab to match newly added task if needed
  const taskTab = getPeriodTypeForRepeat(task.repeat);
  if (!existing && state.activeTab !== taskTab) {
    state.activeTab = taskTab;
  }
  renderHome();
  showToast(existing ? 'কাজ আপডেট হয়েছে' : 'নতুন কাজ যোগ হয়েছে');
}

async function handleDeleteTask() {
  const id = els.fieldId.value;
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;

  const ok = await showConfirm({
    title: 'কাজটি মুছে ফেলবেন?',
    message: `“${task.title}” মুছে ফেলা হবে।`,
    okLabel: 'মুছে ফেলুন',
  });
  if (!ok) return;

  await deleteTaskHard(id);
  state.tasks = state.tasks.filter((t) => t.id !== id);
  closeTaskModal();
  renderHome();
  showToast('কাজটি মুছে ফেলা হয়েছে');
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showToast('নতুন সংস্করণ প্রস্তুত — রিলোড হলেই আপডেট হবে');
          }
        });
      });
    } catch {
      // Ignore SW registration error in unsupported contexts
    }
  });
}

function bindStaticEvents() {
  els.btnHistory.addEventListener('click', () =>
    setView(state.view === 'history' ? 'home' : 'history')
  );
  els.btnSettings.addEventListener('click', async () => {
    state.storageStatus = await getStorageStatus();
    setView(state.view === 'settings' ? 'home' : 'settings');
  });
  document.querySelectorAll('[data-back-home]').forEach((btn) => {
    btn.addEventListener('click', () => setView('home'));
  });

  els.tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderHome();
    });
  });

  els.btnAddTask.addEventListener('click', () => openTaskModal(null));
  els.btnCloseModal.addEventListener('click', closeTaskModal);
  els.taskModal.addEventListener('click', (e) => {
    if (e.target === els.taskModal) closeTaskModal();
  });

  els.repeatChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.modalRepeat = chip.dataset.repeat;
      updateModalVisibility();
    });
  });

  els.typeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modalType = btn.dataset.type;
      updateModalVisibility();
    });
  });

  els.taskForm.addEventListener('submit', handleSaveTask);
  els.btnDeleteTask.addEventListener('click', handleDeleteTask);

  // Automatic date/time rollover watcher (midnight, week, month)
  setInterval(() => refreshClock(false), 30000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshClock(false);
  });
  window.addEventListener('focus', () => refreshClock(false));
}

async function init() {
  bindStaticEvents();
  await loadStateFromDB();
  await requestPersistentStorage();
  state.storageStatus = await getStorageStatus();
  refreshClock(true);
  registerServiceWorker();
}

init();
