import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  formatISODate,
  getBangladeshBanglaDate,
  getGreeting,
  getHijriDate,
  getMonthPeriodKey,
  getWeekPeriodKey,
  getWeekStartSaturday,
  makeLogKey,
  toBanglaDigits,
} from '../js/dates.js';

import {
  computeHistoryStats,
  getTaskProgress,
  getUnfinishedOneTimeTasks,
  isTaskScheduledForDate,
  isTop3Today,
} from '../js/logic.js';

test('Greetings cover all times of day and Friday Jumuah override', () => {
  // 2026-12-31 is Thursday
  assert.equal(getGreeting(new Date(2026, 11, 31, 6, 0)), 'শুভ সকাল, নাসির');
  assert.equal(getGreeting(new Date(2026, 11, 31, 13, 0)), 'শুভ দুপুর, নাসির');
  assert.equal(getGreeting(new Date(2026, 11, 31, 16, 0)), 'শুভ অপরাহ্ন, নাসির');
  assert.equal(getGreeting(new Date(2026, 11, 31, 18, 30)), 'শুভ সন্ধ্যা, নাসির');
  assert.equal(getGreeting(new Date(2026, 11, 31, 22, 0)), 'শুভ রাত্রি, নাসির');
  assert.equal(getGreeting(new Date(2026, 11, 31, 2, 0)), 'শুভ রাত্রি, নাসির');
  // 2027-01-01 is Friday
  assert.equal(getGreeting(new Date(2027, 0, 1, 9, 0)), 'জুমা মোবারক, নাসির');
  assert.equal(getGreeting(new Date(2027, 0, 1, 21, 0)), 'জুমা মোবারক, নাসির');
});

test('Bangladesh Bangla calendar handles Pohela Boishakh and leap year Falgun', () => {
  // 14 April 2026 = 1 Boishakh 1433
  const boishakh1 = getBangladeshBanglaDate(new Date(2026, 3, 14));
  assert.equal(boishakh1.day, 1);
  assert.equal(boishakh1.monthName, 'বৈশাখ');
  assert.equal(boishakh1.year, 1433);

  // 13 April 2026 = 30 Chaitra 1432
  const chaitra30 = getBangladeshBanglaDate(new Date(2026, 3, 13));
  assert.equal(chaitra30.day, 30);
  assert.equal(chaitra30.monthName, 'চৈত্র');
  assert.equal(chaitra30.year, 1432);

  // Leap year 2024: 14 March 2024 should be 30 Falgun 1430; 15 March 2024 = 1 Chaitra 1430
  const leapFalgun30 = getBangladeshBanglaDate(new Date(2024, 2, 14));
  assert.equal(leapFalgun30.day, 30);
  assert.equal(leapFalgun30.monthName, 'ফাল্গুন');
  const leapChaitra1 = getBangladeshBanglaDate(new Date(2024, 2, 15));
  assert.equal(leapChaitra1.day, 1);
  assert.equal(leapChaitra1.monthName, 'চৈত্র');
});

test('Hijri date supports ±2 day offset cleanly', () => {
  const base = new Date(2026, 11, 31);
  const h0 = getHijriDate(base, 0);
  const hPlus2 = getHijriDate(base, 2);
  const hMinus2 = getHijriDate(base, -2);
  assert.ok(h0.year >= 1447 && h0.year <= 1449);
  assert.notEqual(h0.formatted, hPlus2.formatted);
  assert.notEqual(h0.formatted, hMinus2.formatted);
  assert.match(h0.formatted, /^[০-৯]+ /);
});

test('Midnight rollover: daily task resets while history stays intact; Top 3 clears; unfinished one-time task prompts', () => {
  const day1 = new Date(2026, 11, 31); // 2026-12-31
  const day2 = new Date(2027, 0, 1);   // 2027-01-01

  const dailyTask = {
    id: 'daily-1',
    title: 'ফজরের পর কুরআন',
    repeat: 'daily',
    type: 'checkbox',
    target: 1,
    unit: '',
    top3Date: '2026-12-31',
    createdDate: '2026-12-30',
  };

  const onceTask = {
    id: 'once-1',
    title: 'ডাক্তার দেখানো',
    repeat: 'once',
    date: '2026-12-31',
    type: 'checkbox',
    target: 1,
    unit: '',
    createdDate: '2026-12-31',
  };

  const tasks = [dailyTask, onceTask];
  const logsMap = new Map();
  // Mark daily task done on 2026-12-31
  logsMap.set(makeLogKey('daily-1', 'D:2026-12-31'), {
    key: makeLogKey('daily-1', 'D:2026-12-31'),
    taskId: 'daily-1',
    periodType: 'day',
    periodKey: 'D:2026-12-31',
    completed: true,
    value: 1,
  });

  // On day 1: daily is done, Top 3 is active, no unfinished past one-time tasks
  assert.equal(getTaskProgress(dailyTask, day1, tasks, logsMap).completed, true);
  assert.equal(isTop3Today(dailyTask, day1), true);
  assert.equal(getUnfinishedOneTimeTasks(tasks, logsMap, day1).length, 0);

  // On day 2 (after midnight): daily resets to incomplete, day 1 history still done, Top 3 cleared, onceTask shows as unfinished
  assert.equal(getTaskProgress(dailyTask, day2, tasks, logsMap).completed, false);
  assert.equal(getTaskProgress(dailyTask, day1, tasks, logsMap).completed, true);
  assert.equal(isTop3Today(dailyTask, day2), false);
  const unfinished = getUnfinishedOneTimeTasks(tasks, logsMap, day2);
  assert.equal(unfinished.length, 1);
  assert.equal(unfinished[0].id, 'once-1');
});

test('Week rollover starts on Saturday (Friday -> Saturday resets weekly task)', () => {
  const friday = new Date(2027, 0, 1);   // Friday 2027-01-01
  const saturday = new Date(2027, 0, 2); // Saturday 2027-01-02

  assert.equal(formatISODate(getWeekStartSaturday(friday)), '2026-12-26');
  assert.equal(formatISODate(getWeekStartSaturday(saturday)), '2027-01-02');
  assert.equal(getWeekPeriodKey(friday), 'W:2026-12-26');
  assert.equal(getWeekPeriodKey(saturday), 'W:2027-01-02');

  const weeklyTask = {
    id: 'week-1',
    title: 'সাপ্তাহিক রিভিউ',
    repeat: 'weekly',
    type: 'checkbox',
    target: 1,
    unit: '',
    createdDate: '2026-12-26',
  };
  const logsMap = new Map([
    [
      makeLogKey('week-1', 'W:2026-12-26'),
      { key: makeLogKey('week-1', 'W:2026-12-26'), taskId: 'week-1', completed: true, value: 1 },
    ],
  ]);

  assert.equal(getTaskProgress(weeklyTask, friday, [weeklyTask], logsMap).completed, true);
  assert.equal(getTaskProgress(weeklyTask, saturday, [weeklyTask], logsMap).completed, false);
  // Past week history preserved
  assert.equal(getTaskProgress(weeklyTask, friday, [weeklyTask], logsMap).completed, true);
});

test('Month rollover resets monthly task on 1st while keeping previous month history', () => {
  const dec31 = new Date(2026, 11, 31);
  const jan1 = new Date(2027, 0, 1);

  assert.equal(getMonthPeriodKey(dec31), 'M:2026-12');
  assert.equal(getMonthPeriodKey(jan1), 'M:2027-01');

  const monthlyTask = {
    id: 'month-1',
    title: 'মাসিক হিসাব',
    repeat: 'monthly',
    type: 'checkbox',
    target: 1,
    unit: '',
    createdDate: '2026-12-01',
  };
  const logsMap = new Map([
    [
      makeLogKey('month-1', 'M:2026-12'),
      { key: makeLogKey('month-1', 'M:2026-12'), taskId: 'month-1', completed: true, value: 1 },
    ],
  ]);

  assert.equal(getTaskProgress(monthlyTask, dec31, [monthlyTask], logsMap).completed, true);
  assert.equal(getTaskProgress(monthlyTask, jan1, [monthlyTask], logsMap).completed, false);
});

test('Numeric child progress rolls up to parent with same unit (day -> week -> month)', () => {
  const monthGoal = {
    id: 'm-book',
    title: 'মাসে ৪০০ পৃষ্ঠা বই',
    repeat: 'monthly',
    type: 'numeric',
    target: 400,
    unit: 'পৃষ্ঠা',
    createdDate: '2026-12-01',
  };
  const weekGoal = {
    id: 'w-book',
    title: 'সপ্তাহে ১০০ পৃষ্ঠা বই',
    repeat: 'weekly',
    type: 'numeric',
    target: 100,
    unit: 'পৃষ্ঠা',
    parentId: 'm-book',
    createdDate: '2026-12-26',
  };
  const dayTask = {
    id: 'd-book',
    title: 'বই পড়া',
    repeat: 'daily',
    type: 'numeric',
    target: 20,
    unit: 'পৃষ্ঠা',
    parentId: 'w-book',
    createdDate: '2026-12-26',
  };
  const diffUnitChild = {
    id: 'd-dorood',
    title: 'দরুদ শরিফ',
    repeat: 'daily',
    type: 'numeric',
    target: 100,
    unit: 'বার',
    parentId: 'w-book',
    createdDate: '2026-12-26',
  };

  const tasks = [monthGoal, weekGoal, dayTask, diffUnitChild];
  const logsMap = new Map([
    [makeLogKey('d-book', 'D:2026-12-26'), { key: makeLogKey('d-book', 'D:2026-12-26'), taskId: 'd-book', value: 25, completed: true }],
    [makeLogKey('d-book', 'D:2026-12-27'), { key: makeLogKey('d-book', 'D:2026-12-27'), taskId: 'd-book', value: 30, completed: true }],
    [makeLogKey('d-dorood', 'D:2026-12-26'), { key: makeLogKey('d-dorood', 'D:2026-12-26'), taskId: 'd-dorood', value: 100, completed: true }],
  ]);

  const dec27 = new Date(2026, 11, 27);
  const weekProg = getTaskProgress(weekGoal, dec27, tasks, logsMap);
  assert.equal(weekProg.childContribution, 55);
  assert.equal(weekProg.value, 55);
  assert.equal(weekProg.completed, false);

  const monthProg = getTaskProgress(monthGoal, dec27, tasks, logsMap);
  assert.equal(monthProg.childContribution, 55);
  assert.equal(monthProg.value, 55);
});

test('History computes daily percentages and most-missed tasks', () => {
  const t1 = { id: 't1', title: 'কাজ ১', repeat: 'daily', type: 'checkbox', target: 1, unit: '', createdDate: '2026-12-28' };
  const t2 = { id: 't2', title: 'কাজ ২', repeat: 'daily', type: 'checkbox', target: 1, unit: '', createdDate: '2026-12-28' };
  const logsMap = new Map([
    [makeLogKey('t1', 'D:2026-12-28'), { key: makeLogKey('t1', 'D:2026-12-28'), taskId: 't1', completed: true, value: 1 }],
    [makeLogKey('t1', 'D:2026-12-29'), { key: makeLogKey('t1', 'D:2026-12-29'), taskId: 't1', completed: true, value: 1 }],
    [makeLogKey('t1', 'D:2026-12-30'), { key: makeLogKey('t1', 'D:2026-12-30'), taskId: 't1', completed: true, value: 1 }],
  ]);

  const stats = computeHistoryStats([t1, t2], logsMap, 2026, 11, new Date(2026, 11, 31));
  const dec28 = stats.calendarDays.find((d) => d.iso === '2026-12-28');
  assert.equal(dec28.percent, 50);
  assert.equal(stats.mostMissed.length, 1);
  assert.equal(stats.mostMissed[0].task.id, 't2');
  assert.equal(stats.mostMissed[0].missedCount, 3);
});

test('All Service Worker PRECACHE_ASSETS exist on disk', () => {
  const swText = fs.readFileSync(path.resolve('sw.js'), 'utf8');
  const match = swText.match(/const PRECACHE_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, 'PRECACHE_ASSETS array found');
  const assets = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(assets.length >= 20);
  for (const rel of assets) {
    if (rel === './') continue;
    const full = path.resolve(rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(full), `Missing precache asset: ${rel}`);
  }
});

test('Bangla digit conversion works for all digits', () => {
  assert.equal(toBanglaDigits('0123456789'), '০১২৩৪৫৬৭৮৯');
});
