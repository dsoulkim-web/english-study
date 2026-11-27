/* 단어 데이터 파싱과 학습 기록 저장 (브라우저 localStorage) */
(function () {
  "use strict";

  const DAILY_COUNT = 20;
  const KEY = "vocab-app-v1";

  // ---- 단어 데이터 ----
  const sets = window.WORD_SETS.map((s) => ({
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
  function yesterday() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return today(d);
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
    history: {}, // date -> 학습 단어 수
    log: {}, // date -> { answered, correct }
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

  // ---- 오늘의 20단어 ----
  function getDaily() {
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
    save();
    return state.daily;
  }

  function completeDaily() {
    const d = getDaily();
    if (d.done) return;
    d.done = true;
    d.step = "done";
    d.keys.forEach((k) => {
      if (!state.learned[k]) state.learned[k] = { date: today(), correct: 0, wrong: 0 };
    });
    if (state.lastDoneDate !== today()) {
      state.streak = state.lastDoneDate === yesterday() ? state.streak + 1 : 1;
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

  // 다른 기기(클라우드)에 저장된 기록과 합친다. 어느 쪽 학습도 잃지 않게 합집합·최댓값으로.
  function merge(remote) {
    if (!remote) return;
    const a = state;
    const b = Object.assign(defaults(), remote);
    const out = Object.assign({}, b, a);
    const newer = (a.updatedAt || 0) >= (b.updatedAt || 0) ? a : b;
    out.setId = setById[newer.setId] ? newer.setId : a.setId;
    out.daily = newer.daily;
    out.xp = Math.max(a.xp || 0, b.xp || 0);
    if ((b.lastDoneDate || "") > (a.lastDoneDate || "")) {
      out.lastDoneDate = b.lastDoneDate;
      out.streak = b.streak;
    } else if (a.lastDoneDate === b.lastDoneDate) out.streak = Math.max(a.streak || 0, b.streak || 0);
    out.learned = Object.assign({}, b.learned, a.learned);
    out.starred = Object.assign({}, b.starred, a.starred);
    out.wrong = Object.assign({}, b.wrong, newer.wrong);
    out.best = {};
    new Set(Object.keys(a.best).concat(Object.keys(b.best))).forEach((g) => {
      const x = a.best[g], y = b.best[g];
      out.best[g] = x == null ? y : y == null ? x : g === "match" ? Math.min(x, y) : Math.max(x, y);
    });
    const maxMap = (x, y) => {
      const o = Object.assign({}, x);
      Object.keys(y || {}).forEach((k) => (o[k] = Math.max(o[k] || 0, y[k])));
      return o;
    };
    out.history = maxMap(a.history, b.history);
    out.log = {};
    new Set(Object.keys(a.log).concat(Object.keys(b.log))).forEach((d) => {
      const x = a.log[d] || { answered: 0, correct: 0 }, y = b.log[d] || { answered: 0, correct: 0 };
      out.log[d] = x.answered >= y.answered ? x : y;
    });
    const seen = new Set();
    out.tests = a.tests.concat(b.tests).filter((t) => {
      const id = t.week + "|" + t.date + "|" + t.score + "|" + t.total;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    out.tests.sort((x, y) => (x.date < y.date ? -1 : 1));
    state = out;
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
    merge,
    onSave: (fn) => listeners.push(fn),
    reset,
  };
})();
