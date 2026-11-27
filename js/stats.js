/* 주간 통계 계산 (브라우저와 주간 메일 스크립트가 함께 씀) */
(function (root) {
  "use strict";

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parse = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  // 주는 월요일에 시작한다. 주 이름은 그 주 월요일 날짜 (예: 2026-11-23)
  function weekOf(dateStr) {
    const d = parse(dateStr);
    const dow = (d.getDay() + 6) % 7; // 월=0 … 일=6
    d.setDate(d.getDate() - dow);
    return ymd(d);
  }
  function weekDays(week) {
    const out = [];
    const d = parse(week);
    for (let i = 0; i < 7; i++) {
      out.push(ymd(d));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }
  function shiftWeek(week, n) {
    const d = parse(week);
    d.setDate(d.getDate() + 7 * n);
    return ymd(d);
  }
  function weekLabel(week) {
    const days = weekDays(week);
    const f = (s) => Number(s.slice(5, 7)) + "/" + Number(s.slice(8, 10));
    return f(days[0]) + "~" + f(days[6]);
  }

  // state: 앱 학습 기록 (Store.state)
  function weekStats(state, week) {
    const days = weekDays(week);
    const inWeek = (s) => s && days.includes(s);
    const log = state.log || {};
    let answered = 0;
    let correct = 0;
    const studyDays = [];
    days.forEach((d) => {
      const l = log[d];
      const h = (state.history || {})[d];
      if (l) {
        answered += l.answered || 0;
        correct += l.correct || 0;
      }
      if ((l && l.answered) || h) studyDays.push(d);
    });
    const learned = Object.values(state.learned || {}).filter((x) => inWeek(x.date)).length;
    const tests = (state.tests || []).filter((t) => t.week === week);
    const best = tests.reduce((b, t) => (!b || t.score / t.total > b.score / b.total ? t : b), null);
    return {
      week,
      label: weekLabel(week),
      learned,
      answered,
      correct,
      accuracy: answered ? Math.round((correct / answered) * 100) : null,
      studyDays,
      tests,
      best,
      wrongNow: Object.keys(state.wrong || {}).length,
      totalLearned: Object.keys(state.learned || {}).length,
    };
  }

  const api = { weekOf, weekDays, shiftWeek, weekLabel, weekStats, ymd };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Stats = api;
})(typeof window !== "undefined" ? window : globalThis);
