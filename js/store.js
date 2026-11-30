/* 단어 데이터 파싱과 학습 기록 저장 (브라우저 localStorage) */
(function () {
  "use strict";

  const DAILY_COUNT = 30;
  const KEY = "vocab-app-v1";

  // ---- 단어 데이터 ----
  const sets = window.WORD_SETS.filter((s) => s.words.length).map((s) => ({
    id: s.id,
    name: s.name,
    desc: s.desc,
    words: s.words.map((line) => {
      const [word, pos, meaning, example, exampleKo, syn, ant] = line.split("|");
      const list = (v) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
      return { word, pos, meaning, example, exampleKo, synonyms: list(syn), antonyms: list(ant), setId: s.id };
    }),
  }));
  const setById = Object.fromEntries(sets.map((s) => [s.id, s]));
  const keyOf = (w) => w.setId + "::" + w.word;
  const wordByKey = {};
  sets.forEach((s) => s.words.forEach((w) => (wordByKey[keyOf(w)] = w)));

  // ---- 날짜 (기기 현지 시간 기준) ----
  function today(d = new Date()) {
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  // ---- 상태 ----
  const defaults = () => ({
    setId: "middle",
    xp: 0,
    streak: 0,
    lastDoneDate: null,
    learned: {}, // key -> { date, correct, wrong }
    wrong: {}, // key -> { count, streak, last }
    starred: {}, // key -> true
    daily: null, // { date, setId, keys:[], step, done }
    best: {}, // 게임 최고 기록
    history: {}, // date -> 일별 시험 통과한 날의 단어 수 (출석)
    days: {}, // date -> { setId, keys } 그날 받은 단어 (주간 시험 범위)
    log: {}, // date -> { answered, correct }
    startDate: null, // 앱을 처음 쓴 날 (이전 날은 결석으로 치지 않음)
    tests: [], // 주간 시험 기록 { week, date, setId, score, total, wrong:[key] }
    updatedAt: 0,
  });

  let state;
  try {
    state = Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || "{}"));
  } catch (e) {
    state = defaults();
  }
  if (!setById[state.setId]) state.setId = "middle";
  delete state.studentName;
  delete state.reportsSent;
  delete state.firstUse;
  if (!state.startDate) {
    const seen = Object.keys(state.history).concat(Object.keys(state.log)).sort();
    state.startDate = seen[0] || today();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  const listeners = [];
  function save() {
    state.updatedAt = Date.now();
    listeners.forEach((fn) => {
      try {
        fn(state);
      } catch (e) {
        /* 동기화 오류가 학습을 막지 않게 */
      }
    });
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      /* 저장 불가 환경(시크릿 모드 등)에서도 앱은 동작 */
    }
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---- 오늘의 30단어 ----
  function getDaily() {
    // 주말(토·일)에는 새 단어를 주지 않는다
    if (window.Stats.dayType(today()) !== "study") return { date: today(), setId: state.setId, keys: [], done: true, weekend: true };
    const d = state.daily;
    if (d && d.date === today() && d.setId === state.setId) return d;
    const set = setById[state.setId];
    const fresh = set.words.filter((w) => !state.learned[keyOf(w)]);
    let pick = shuffle(fresh).slice(0, DAILY_COUNT);
    if (pick.length < DAILY_COUNT) {
      // 세트를 다 익혔으면 복습용으로 이미 배운 단어를 채운다
      const rest = shuffle(set.words.filter((w) => !pick.includes(w)));
      pick = pick.concat(rest.slice(0, DAILY_COUNT - pick.length));
    }
    state.daily = { date: today(), setId: state.setId, keys: pick.map(keyOf), step: "cards", done: false };
    state.days[today()] = { setId: state.setId, keys: state.daily.keys.slice() };
    save();
    return state.daily;
  }

  function completeDaily() {
    const d = getDaily();
    if (d.done || d.weekend) return;
    d.done = true;
    d.step = "done";
    d.keys.forEach((k) => {
      if (!state.learned[k]) state.learned[k] = { date: today(), correct: 0, wrong: 0 };
    });
    if (state.lastDoneDate !== today()) {
      // 연속 학습일은 월~금만 센다 (금요일 다음은 월요일)
      state.streak = state.lastDoneDate === window.Stats.prevStudyDay(today()) ? state.streak + 1 : 1;
      state.lastDoneDate = today();
    }
    state.history[today()] = (state.history[today()] || 0) + d.keys.length;
    addXp(50);
    save();
  }

  // ---- 정답/오답 기록 ----
  function recordAnswer(w, correct) {
    const k = keyOf(w);
    const lg = (state.log[today()] = state.log[today()] || { answered: 0, correct: 0 });
    lg.answered++;
    if (correct) lg.correct++;
    const l = state.learned[k];
    if (l) correct ? l.correct++ : l.wrong++;
    if (correct) {
      addXp(5);
      const e = state.wrong[k];
      if (e) {
        e.streak = (e.streak || 0) + 1;
        // 오답 노트 단어는 연속 2번 맞히면 졸업
        if (e.streak >= 2) delete state.wrong[k];
      }
    } else {
      const e = state.wrong[k] || { count: 0, streak: 0 };
      e.count++;
      e.streak = 0;
      e.last = today();
      state.wrong[k] = e;
    }
    save();
  }

  function addXp(n) {
    state.xp += n;
  }
  function level() {
    // 레벨 n에 필요한 누적 XP: 100 * n(n-1)/2
    let lv = 1;
    while (state.xp >= (100 * lv * (lv + 1)) / 2) lv++;
    const base = (100 * (lv - 1) * lv) / 2;
    const next = (100 * lv * (lv + 1)) / 2;
    return { lv, cur: state.xp - base, need: next - base };
  }

  function wrongWords() {
    return Object.keys(state.wrong)
      .filter((k) => wordByKey[k])
      .sort((a, b) => state.wrong[b].count - state.wrong[a].count)
      .map((k) => wordByKey[k]);
  }
  function learnedWords(setId) {
    return Object.keys(state.learned)
      .filter((k) => wordByKey[k] && (!setId || wordByKey[k].setId === setId))
      .map((k) => wordByKey[k]);
  }

  function toggleStar(w) {
    const k = keyOf(w);
    if (state.starred[k]) delete state.starred[k];
    else state.starred[k] = true;
    save();
    return !!state.starred[k];
  }

  function setBest(game, score, lowerIsBetter) {
    const prev = state.best[game];
    const better = prev == null || (lowerIsBetter ? score < prev : score > prev);
    if (better) {
      state.best[game] = score;
      save();
    }
    return better;
  }

  function addTest(t) {
    state.tests.push(t);
    addXp(Math.round((t.score / t.total) * 100));
    save();
  }

  function reset() {
    state = defaults();
    save();
  }

  window.Store = {
    DAILY_COUNT,
    sets,
    setById,
    keyOf,
    wordByKey,
    get state() {
      return state;
    },
    save,
    shuffle,
    today,
    getDaily,
    completeDaily,
    recordAnswer,
    addXp,
    level,
    wrongWords,
    learnedWords,
    toggleStar,
    setBest,
    addTest,
    onSave: (fn) => listeners.push(fn),
    reset,
  };
})();
