/* 주간 통계와 출석 계산 (기기 날짜 기준) */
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
    return f(days[0]) + "~" + f(days[5]);
  }
  // 월~금 학습일, 토요일 주간 점검, 일요일 쉬는 날
  function dayType(dateStr) {
    const dow = parse(dateStr).getDay();
    return dow === 6 ? "review" : dow === 0 ? "rest" : "study";
  }
  function prevStudyDay(dateStr) {
    const d = parse(dateStr);
    do d.setDate(d.getDate() - 1);
    while (d.getDay() === 0 || d.getDay() === 6);
    return ymd(d);
  }

  // 출석 상태 (월~금만). done: 일별 시험 통과, part: 문제는 풀었지만 시험 미통과,
  // miss: 지난 학습일인데 기록 없음, today: 오늘(아직), future: 아직 안 온 날, before: 앱을 쓰기 전
  function dayStatus(state, d, todayStr) {
    if ((state.history || {})[d]) return "done";
    const l = (state.log || {})[d];
    if (l && l.answered) return d === todayStr ? "today-part" : "part";
    if (d > todayStr) return "future";
    if (d === todayStr) return "today";
    if (state.startDate && d < state.startDate) return "before";
    return "miss";
  }

  // 시험 통과: 90점 초과 (90점 이하는 재시험)
  const PASS = 0.9;
  const isPass = (t) => t.total > 0 && t.score / t.total > PASS;

  // state: 앱 학습 기록 (Store.state)
  function weekStats(state, week, todayStr) {
    const days = weekDays(week);
    todayStr = todayStr || ymd(new Date());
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
    const attendance = days.slice(0, 5).map((d) => ({ date: d, status: dayStatus(state, d, todayStr) }));
    const studyDone = attendance.filter((a) => a.status === "done").length;
    const missed = attendance.filter((a) => a.status === "miss" || a.status === "part").map((a) => a.date);
    const learned = Object.values(state.learned || {}).filter((x) => inWeek(x.date)).length;
    const tests = (state.tests || []).filter((t) => t.week === week && (t.kind || "weekly") === "weekly");
    const best = tests.reduce((b, t) => (!b || t.score / t.total > b.score / b.total ? t : b), null);
    const passed = tests.some(isPass);
    return {
      week,
      label: weekLabel(week),
      learned,
      answered,
      correct,
      accuracy: answered ? Math.round((correct / answered) * 100) : null,
      studyDays,
      studyDone,
      attendance,
      missed,
      tests,
      best,
      passed,
      wrongNow: Object.keys(state.wrong || {}).length,
      totalLearned: Object.keys(state.learned || {}).length,
    };
  }

  const api = { weekOf, weekDays, shiftWeek, weekLabel, weekStats, ymd, dayType, prevStudyDay, dayStatus, isPass, PASS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Stats = api;
})(typeof window !== "undefined" ? window : globalThis);
