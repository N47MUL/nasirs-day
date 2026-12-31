// Pure task scheduling, recurring reset, parent-child numeric rollup, and history stats logic

import {
  addDays,
  formatISODate,
  getDayPeriodKey,
  getMonthPeriodKey,
  getPeriodDateRange,
  getPeriodKeyForTask,
  getPeriodTypeForRepeat,
  getWeekPeriodKey,
  getWeekStartSaturday,
  listDatesInRange,
  makeLogKey,
  parseISODate,
  startOfDay,
  toBanglaDigits,
  WEEKDAYS_SHORT_BN,
} from './dates.js';

export function normalizeUnit(unit) {
  return String(unit || '').trim().toLowerCase();
}

export function isTaskActive(task) {
  return Boolean(task && !task.deletedAt && !task.dismissed);
}

/**
 * Checks whether a task belongs to a given tab ('day' | 'week' | 'month') on a given date.
 * When `respectCreationDate` is true (used in history), recurring tasks don't count on dates
 * before they were created.
 */
export function isTaskScheduledForDate(task, date, tab = 'day', { respectCreationDate = false } = {}) {
  if (!isTaskActive(task)) return false;
  const dateISO = formatISODate(date);

  if (respectCreationDate && task.createdDate && dateISO < task.createdDate) {
    return false;
  }

  if (tab === 'day') {
    if (task.repeat === 'daily') return true;
    if (task.repeat === 'weekdays') {
      return Array.isArray(task.weekdays) && task.weekdays.includes(date.getDay());
    }
    if (task.repeat === 'once') {
      return task.date === dateISO;
    }
    return false;
  }

  if (tab === 'week') {
    return task.repeat === 'weekly';
  }

  if (tab === 'month') {
    return task.repeat === 'monthly';
  }

  return false;
}

/**
 * Unfinished one-time tasks from past dates (date < todayISO) that were neither completed nor dismissed.
 */
export function getUnfinishedOneTimeTasks(tasks, logsMap, todayDate) {
  const todayISO = formatISODate(todayDate);
  return tasks
    .filter((task) => {
      if (!isTaskActive(task)) return false;
      if (task.repeat !== 'once') return false;
      if (!task.date || task.date >= todayISO) return false;
      const logKey = makeLogKey(task.id, `D:${task.date}`);
      const log = logsMap.get(logKey);
      if (task.type === 'numeric') {
        const target = Number(task.target) || 1;
        return (Number(log?.value) || 0) < target;
      }
      return !log?.completed;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Computes progress for a task in its current period (day / week / month) for `date`.
 * Numeric child tasks linked to a numeric parent with the same unit automatically add their
 * progress over the parent's period (day -> week -> month cascades cleanly).
 */
export function getTaskProgress(task, date, tasks, logsMap, _visited = new Set()) {
  const periodType = getPeriodTypeForRepeat(task.repeat);
  const periodKey = getPeriodKeyForTask(task, date);
  const log = logsMap.get(makeLogKey(task.id, periodKey));

  if (task.type !== 'numeric') {
    const completed = Boolean(log?.completed);
    return {
      periodType,
      periodKey,
      ownValue: completed ? 1 : 0,
      childContribution: 0,
      value: completed ? 1 : 0,
      target: 1,
      completed,
      percent: completed ? 100 : 0,
    };
  }

  const target = Math.max(1, Number(task.target) || 1);
  const ownValue = Math.max(0, Number(log?.value) || 0);
  let childContribution = 0;

  if (!_visited.has(task.id)) {
    const nextVisited = new Set(_visited);
    nextVisited.add(task.id);

    const parentUnit = normalizeUnit(task.unit);
    const matchingChildren = tasks.filter(
      (c) =>
        isTaskActive(c) &&
        c.parentId === task.id &&
        c.type === 'numeric' &&
        normalizeUnit(c.unit) === parentUnit
    );

    if (matchingChildren.length > 0) {
      const range = getPeriodDateRange(periodType, date);
      const datesInPeriod = listDatesInRange(range.start, range.end);

      for (const child of matchingChildren) {
        const childPeriodType = getPeriodTypeForRepeat(child.repeat);
        const seenChildPeriods = new Set();

        for (const d of datesInPeriod) {
          const childPeriodKey = getPeriodKeyForTask(child, d);
          if (seenChildPeriods.has(childPeriodKey)) continue;
          seenChildPeriods.add(childPeriodKey);

          // For weekly children inside a month, only count if the week belongs to this range
          if (childPeriodType === 'day' || childPeriodType === 'week' || childPeriodType === 'month') {
            const childProg = getTaskProgress(child, d, tasks, logsMap, nextVisited);
            childContribution += childProg.value;
          }
        }
      }
    }
  }

  const value = ownValue + childContribution;
  const completed = value >= target;
  const percent = Math.min(100, Math.round((value / target) * 100));

  return {
    periodType,
    periodKey,
    ownValue,
    childContribution,
    value,
    target,
    completed,
    percent,
  };
}

/**
 * Valid parent goal candidates: day tasks -> weekly or monthly; weekly tasks -> monthly.
 */
export function getValidParentOptions(repeat, currentTaskId, allTasks) {
  const periodType = getPeriodTypeForRepeat(repeat);
  if (periodType === 'month') return [];

  const allowedParentTypes = periodType === 'day' ? ['week', 'month'] : ['month'];
  return allTasks.filter((t) => {
    if (!isTaskActive(t)) return false;
    if (t.id === currentTaskId) return false;
    return allowedParentTypes.includes(getPeriodTypeForRepeat(t.repeat));
  });
}

export function isTop3Today(task, todayDate) {
  return Boolean(task.top3Date && task.top3Date === formatISODate(todayDate));
}

export function countTop3Today(tasks, todayDate) {
  return tasks.filter((t) => isTaskActive(t) && isTop3Today(t, todayDate)).length;
}

export function getRepeatLabel(task) {
  switch (task.repeat) {
    case 'once':
      return 'এককালীন';
    case 'daily':
      return 'প্রতিদিন';
    case 'weekdays': {
      const days = Array.isArray(task.weekdays) ? task.weekdays : [];
      if (days.length === 0) return 'নির্দিষ্ট দিন';
      return days.map((d) => WEEKDAYS_SHORT_BN[d]).join(', ');
    }
    case 'weekly':
      return 'সাপ্তাহিক';
    case 'monthly':
      return 'মাসিক';
    default:
      return '';
  }
}

export function formatSummaryText(doneCount, totalCount) {
  return `${toBanglaDigits(totalCount)}টির মধ্যে ${toBanglaDigits(doneCount)}টি শেষ`;
}

/**
 * Computes History screen data:
 * - Calendar cells for (year, monthIndex) with daily completion %
 * - Weekly summary (current Saturday-Friday week around `todayDate`)
 * - Monthly summary (for `year`, `monthIndex`)
 * - Most-missed recurring tasks over the last 30 completed days (ending yesterday)
 */
export function computeHistoryStats(tasks, logsMap, year, monthIndex, todayDate) {
  const today = startOfDay(todayDate);
  const todayISO = formatISODate(today);

  // 1. Month calendar days
  const monthStart = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const monthEnd = new Date(year, monthIndex + 1, 0, 0, 0, 0, 0);
  const daysInMonth = listDatesInRange(monthStart, monthEnd);

  let monthTotalScheduled = 0;
  let monthTotalCompleted = 0;
  let monthActiveDays = 0;
  let monthFullDays = 0;

  const calendarDays = daysInMonth.map((d) => {
    const iso = formatISODate(d);
    const isFuture = iso > todayISO;
    if (isFuture) {
      return { date: d, iso, day: d.getDate(), isFuture: true, scheduled: 0, completed: 0, percent: null };
    }

    const scheduledTasks = tasks.filter((t) =>
      isTaskScheduledForDate(t, d, 'day', { respectCreationDate: true })
    );
    let completed = 0;
    for (const t of scheduledTasks) {
      if (getTaskProgress(t, d, tasks, logsMap).completed) {
        completed += 1;
      }
    }
    const scheduled = scheduledTasks.length;
    const percent = scheduled > 0 ? Math.round((completed / scheduled) * 100) : null;

    if (scheduled > 0) {
      monthTotalScheduled += scheduled;
      monthTotalCompleted += completed;
      monthActiveDays += 1;
      if (completed === scheduled) monthFullDays += 1;
    }

    return { date: d, iso, day: d.getDate(), isFuture: false, scheduled, completed, percent };
  });

  // Also include monthly tasks in monthly summary if viewing current/past month
  const monthlyTasks = tasks.filter((t) => isTaskScheduledForDate(t, monthStart, 'month'));
  let monthlyGoalsDone = 0;
  for (const t of monthlyTasks) {
    if (getTaskProgress(t, monthStart, tasks, logsMap).completed) monthlyGoalsDone += 1;
  }

  // 2. Current week (Sat..Fri) summary
  const weekStart = getWeekStartSaturday(today);
  const weekDates = listDatesInRange(weekStart, addDays(weekStart, 6));
  let weekScheduled = 0;
  let weekCompleted = 0;
  for (const d of weekDates) {
    const iso = formatISODate(d);
    if (iso > todayISO) continue;
    const dayTasks = tasks.filter((t) =>
      isTaskScheduledForDate(t, d, 'day', { respectCreationDate: true })
    );
    for (const t of dayTasks) {
      weekScheduled += 1;
      if (getTaskProgress(t, d, tasks, logsMap).completed) weekCompleted += 1;
    }
  }
  const weeklyTasks = tasks.filter((t) => isTaskScheduledForDate(t, today, 'week'));
  let weeklyGoalsDone = 0;
  for (const t of weeklyTasks) {
    if (getTaskProgress(t, today, tasks, logsMap).completed) weeklyGoalsDone += 1;
  }

  const weekPercent = weekScheduled > 0 ? Math.round((weekCompleted / weekScheduled) * 100) : 0;
  const monthPercent =
    monthTotalScheduled > 0 ? Math.round((monthTotalCompleted / monthTotalScheduled) * 100) : 0;

  // 3. Most-missed tasks over the past 30 days (ending yesterday so today isn't penalized prematurely)
  const missedMap = new Map();
  const yesterday = addDays(today, -1);
  const windowStart = addDays(today, -30);
  const pastDates = listDatesInRange(windowStart, yesterday);

  for (const task of tasks) {
    if (!isTaskActive(task)) continue;
    if (task.repeat !== 'daily' && task.repeat !== 'weekdays') continue;

    let scheduledCount = 0;
    let missedCount = 0;
    for (const d of pastDates) {
      if (!isTaskScheduledForDate(task, d, 'day', { respectCreationDate: true })) continue;
      scheduledCount += 1;
      if (!getTaskProgress(task, d, tasks, logsMap).completed) {
        missedCount += 1;
      }
    }
    if (missedCount > 0) {
      missedMap.set(task.id, {
        task,
        missedCount,
        scheduledCount,
        missRate: Math.round((missedCount / scheduledCount) * 100),
      });
    }
  }

  const mostMissed = Array.from(missedMap.values())
    .sort((a, b) => b.missedCount - a.missedCount || b.missRate - a.missRate)
    .slice(0, 5);

  return {
    calendarDays,
    weekSummary: {
      weekKey: getWeekPeriodKey(today),
      scheduled: weekScheduled,
      completed: weekCompleted,
      percent: weekPercent,
      weeklyGoalsTotal: weeklyTasks.length,
      weeklyGoalsDone,
    },
    monthSummary: {
      monthKey: getMonthPeriodKey(monthStart),
      scheduled: monthTotalScheduled,
      completed: monthTotalCompleted,
      percent: monthPercent,
      activeDays: monthActiveDays,
      fullDays: monthFullDays,
      monthlyGoalsTotal: monthlyTasks.length,
      monthlyGoalsDone,
    },
    mostMissed,
  };
}

export function getDayBreakdown(tasks, logsMap, isoDate) {
  const date = parseISODate(isoDate);
  const dayTasks = tasks.filter((t) =>
    isTaskScheduledForDate(t, date, 'day', { respectCreationDate: true })
  );
  return dayTasks.map((task) => ({
    task,
    progress: getTaskProgress(task, date, tasks, logsMap),
  }));
}
