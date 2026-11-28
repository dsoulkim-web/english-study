/* 화면 구성과 학습·퀴즈·게임 로직 */
(function () {
  "use strict";

  const S = window.Store;
  const P = window.Pronounce;
  const $view = document.getElementById("view");
  const $modal = document.getElementById("modal");
  const $modalBody = document.getElementById("modal-body");
  const $toast = document.getElementById("toast");

  // ---------- 공통 유틸 ----------
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const sample = (arr, n) => S.shuffle(arr).slice(0, n);
  let cleanup = null; // 화면을 떠날 때 타이머 등을 정리

  function render(html) {
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
    $view.innerHTML = html;
    window.scrollTo(0, 0);
    updateTopbar();
  }

  function toast(msg) {
    $toast.textContent = msg;
    $toast.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => ($toast.hidden = true), 1800);
  }

  function updateTopbar() {
    const st = S.state;
    $("#streak-pill").textContent = "🔥 " + st.streak + "일";
    const lv = S.level();
    $("#xp-pill").textContent = "⭐ Lv." + lv.lv;
    $("#xp-pill").title = "경험치 " + lv.cur + " / " + lv.need;
  }

  function openModal(html) {
    $modalBody.innerHTML = html;
    $modal.hidden = false;
  }
  function closeModal() {
    $modal.hidden = true;
    $modalBody.innerHTML = "";
  }
  $modal.addEventListener("click", (e) => {
    if (e.target === $modal || e.target.closest(".modal-close")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$modal.hidden) closeModal();
  });

  // 발음 버튼 공통 처리 (data-say="word", data-accent="us|uk", data-sentence)
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-say]");
    if (b) {
      e.stopPropagation();
      if (b.hasAttribute("data-sentence")) P.speakSentence(b.dataset.say, b.dataset.accent);
      else P.speakWord(b.dataset.say, b.dataset.accent);
      return;
    }
    const star = e.target.closest("[data-star]");
    if (star) {
      e.stopPropagation();
      const w = S.wordByKey[star.dataset.star];
      const on = S.toggleStar(w);
      $$('[data-star="' + CSS.escape(star.dataset.star) + '"]').forEach((el) => {
        el.textContent = on ? "★" : "☆";
        el.classList.toggle("on", on);
      });
      toast(on ? "즐겨찾기에 추가했어요" : "즐겨찾기에서 뺐어요");
      return;
    }
    const open = e.target.closest("[data-open]");
    if (open) {
      showWordModal(S.wordByKey[open.dataset.open]);
      return;
    }
    const go = e.target.closest("[data-go]");
    if (go) {
      location.hash = go.dataset.go;
    }
  });

  // ---------- 단어 상세 정보 ----------
  function sayButtons(word) {
    return (
      '<span class="say-group">' +
      '<button class="say" data-say="' + esc(word) + '" data-accent="us" title="미국식 발음">🔊 미국</button>' +
      '<button class="say" data-say="' + esc(word) + '" data-accent="uk" title="영국식 발음">🔊 영국</button>' +
      "</span>"
    );
  }

  function chips(list, cls) {
    if (!list.length) return '<span class="muted">-</span>';
    return list.map((x) => '<span class="chip ' + cls + '">' + esc(x) + "</span>").join("");
  }

  function highlight(sentence, word) {
    const re = wordRegex(word);
    return esc(sentence).replace(re, "<mark>$1</mark>");
  }

  // 예문 속 불규칙 변화형 (빈칸 문제, 강조 표시용)
  const IRREGULAR = {
    fight: "fought", hide: "hid|hidden", lead: "led", lose: "lost", steal: "stole|stolen", cling: "clung",
    overcome: "overcame", shrink: "shrank|shrunk", withdraw: "withdrew|withdrawn", undertake: "undertook|undertaken",
    uphold: "upheld", underwrite: "underwrote|underwritten", bury: "buried|buries", deny: "denied|denies", defy: "defied|defies",
    "résumé": "résumé",
  };
  function wordRegex(word) {
    const stem = word.length > 4 ? word.replace(/(e|y)$/, "") : word;
    const forms = [stem.replace(/[-]/g, "\\-") + "[a-z]*"].concat(IRREGULAR[word] ? IRREGULAR[word].split("|") : []);
    return new RegExp("(?<![\\p{L}])(" + forms.join("|") + ")(?![\\p{L}])", "iu");
  }

  // 단어 전체 정보 (카드 뒷면, 모달에서 공통 사용)
  function detailHtml(w, opts) {
    opts = opts || {};
    const k = S.keyOf(w);
    const starred = !!S.state.starred[k];
    return (
      '<div class="detail">' +
      '<div class="detail-head">' +
      '<div><h2 class="word">' + esc(w.word) + ' <small class="pos">' + esc(w.pos) + "</small></h2>" +
      '<div class="ipa" data-ipa="' + esc(w.word) + '"></div></div>' +
      '<button class="star ' + (starred ? "on" : "") + '" data-star="' + esc(k) + '" title="즐겨찾기">' + (starred ? "★" : "☆") + "</button>" +
      "</div>" +
      sayButtons(w.word) +
      '<p class="meaning">' + esc(w.meaning) + "</p>" +
      '<div class="example"><div class="ex-en">' + highlight(w.example, w.word) +
      ' <button class="say small" data-say="' + esc(w.example) + '" data-sentence title="예문 듣기">🔊</button></div>' +
      '<div class="ex-ko">' + esc(w.exampleKo) + "</div></div>" +
      '<div class="rel"><span class="rel-label">동의어</span>' + chips(w.synonyms, "syn") + "</div>" +
      '<div class="rel"><span class="rel-label">반의어</span>' + chips(w.antonyms, "ant") + "</div>" +
      (opts.dict ? '<div class="dict" data-dict="' + esc(w.word) + '"></div>' : "") +
      '<div class="muted tiny">' + esc(S.setById[w.setId].name) + "</div>" +
      "</div>"
    );
  }

  // 발음기호와 영영 뜻을 비동기로 채운다
  function fillDict(root) {
    $$("[data-ipa]", root).forEach((el) => {
      const word = el.dataset.ipa;
      // 앱에 내장된 발음기호(CMU 발음 사전에서 변환)를 먼저 쓴다
      const local = (window.WORD_IPA || {})[word.toLowerCase()];
      if (local) {
        el.textContent = "/" + local + "/";
        return;
      }
      el.textContent = "";
      P.lookup(word).then((info) => {
        if (!el.isConnected || info.offline) return;
        const ipa = info.ipaUS || info.ipa || info.ipaUK;
        if (ipa) el.textContent = ipa;
      });
    });
    $$("[data-dict]", root).forEach((el) => {
      P.lookup(el.dataset.dict).then((info) => {
        if (!el.isConnected || !info.defs || !info.defs.length) return;
        el.innerHTML =
          '<div class="rel-label">영영 풀이</div><ol>' +
          info.defs
            .map(
              (d) =>
                "<li><i>" + esc(d.pos) + "</i> " + esc(d.def) +
                (d.example ? '<div class="muted">“' + esc(d.example) + "”</div>" : "") + "</li>"
            )
            .join("") +
          '</ol><div class="muted tiny">출처: Wiktionary (Free Dictionary API)</div>';
      });
    });
  }

  function showWordModal(w) {
    openModal(detailHtml(w, { dict: true }));
    fillDict($modalBody);
    P.speakWord(w.word, "us");
  }

  // ---------- 홈 ----------
  function viewHome() {
    const st = S.state;
    const d = S.getDaily();
    const set = S.setById[st.setId];
    const learned = S.learnedWords(st.setId).length;
    const wrongN = S.wrongWords().length;
    const lv = S.level();
    const pct = Math.round((learned / set.words.length) * 100);

    render(
      heroCard(d, set, lv, st) +
      weeklyCard() +
      '<section class="card"><h3>빠른 퀴즈 <small class="muted">10문제</small></h3><div class="preset-grid">' +
      PRESETS.slice(0, 4)
        .map((p) => '<button class="preset" data-preset="' + p.id + '"><b>' + p.name + "</b><span>" + esc(p.desc) + "</span></button>")
        .join("") +
      "</div>" +
      (wrongN ? '<button class="btn warn wide" id="h-wrong">❗ 오답 ' + wrongN + "개 다시 풀기</button>" : "") +
      '<button class="link" data-go="quiz">문제 유형·범위 직접 고르기 ›</button></section>' +
      '<section class="card"><h3>단어장 고르기</h3><div class="set-grid">' +
      S.sets
        .map((s) => {
          const n = S.learnedWords(s.id).length;
          return (
            '<button class="set-btn ' + (s.id === st.setId ? "active" : "") + '" data-set="' + s.id + '">' +
            "<b>" + esc(s.name) + "</b><span>" + esc(s.desc) + "</span>" +
            '<span class="muted tiny">' + n + " / " + s.words.length + "단어</span></button>"
          );
        })
        .join("") +
      "</div>" +
      '<div class="progress"><div style="width:' + pct + '%"></div></div>' +
      '<div class="muted tiny">' + esc(set.name) + " 진도 " + learned + " / " + set.words.length + " (" + pct + "%)</div></section>" +
      '<section class="grid2">' +
      '<button class="card tile" data-go="games"><span class="big-emoji">🎮</span><b>게임</b><span class="muted">짝 맞추기 · 스피드 · 퍼즐</span></button>' +
      '<button class="card tile" data-go="words"><span class="big-emoji">📚</span><b>단어장</b><span class="muted">발음·예문·유의어 보기</span></button>' +
      "</section>"
    );

    if ($("#h-test")) $("#h-test").addEventListener("click", startWeeklyTest);
    ["#h-dtest", "#h-dtest2"].forEach((id) => $(id) && $(id).addEventListener("click", startDailyTest));
    $$("[data-preset]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = PRESETS.find((x) => x.id === b.dataset.preset);
        const lw = S.learnedWords(S.state.setId);
        const pool = lw.length >= 10 ? lw : S.setById[S.state.setId].words;
        startQuiz(p.name.replace(/^\S+\s/, "") + " 퀴즈", sample(pool, 10), p.modes);
      })
    );
    if ($("#h-wrong")) $("#h-wrong").addEventListener("click", () => startQuiz("오답 재학습", sample(S.wrongWords(), 20), ALL_MODES));

    $$(".set-btn").forEach((b) =>
      b.addEventListener("click", () => {
        if (S.state.setId === b.dataset.set) return;
        const d = S.state.daily;
        if (d && d.date === S.today() && !d.done && d.started && !b.classList.contains("confirm")) {
          b.classList.add("confirm");
          toast("오늘 풀던 단어가 바뀌어요. 바꾸려면 한 번 더 누르세요");
          return;
        }
        S.state.setId = b.dataset.set;
        S.save();
        viewHome();
      })
    );
  }

  const DOW = ["월", "화", "수", "목", "금"];
  const md = (d) => Number(d.slice(5, 7)) + "/" + Number(d.slice(8, 10));
  const ATT = {
    done: ["✓", "출석(시험 통과)"],
    part: ["△", "덜 함"],
    "today-part": ["…", "하는 중"],
    miss: ["✗", "빠짐"],
    today: ["오늘", ""],
    future: ["", ""],
    before: ["–", ""],
  };
  function attRow(w, withSat) {
    const days = window.Stats.weekDays(w.week);
    return (
      '<div class="week-dots">' +
      w.attendance
        .map((a, k) => '<div class="att-' + a.status + (a.date === S.today() ? " today" : "") + '" title="' + md(a.date) + " " + ATT[a.status][1] + '"><b>' + DOW[k] + "</b><span>" + ATT[a.status][0] + "</span><i>" + md(a.date) + "</i></div>")
        .join("") +
      (withSat
        ? '<div class="sat' + (w.passed ? " on" : w.best ? " fail" : "") + (days[5] === S.today() ? " today" : "") + '"><b>토</b><span>' + (w.best ? pctOf(w.best) + "점" : "시험") + "</span><i>" + md(days[5]) + "</i></div>"
        : "") +
      "</div>"
    );
  }
  function missedTxt(w) {
    if (!w.missed.length) return "";
    return '<p class="missed">빠진 날: ' + w.missed.map((d) => DOW[w.attendance.findIndex((a) => a.date === d)] + "(" + md(d) + ")").join(", ") + "</p>";
  }

  function heroCard(d, set, lv, st) {
    const St = window.Stats;
    const type = St.dayType(S.today());
    const w = St.weekStats(st, St.weekOf(S.today()));
    const xp =
      '<div class="xpbar"><div style="width:' + Math.round((lv.cur / lv.need) * 100) + '%"></div></div>' +
      '<div class="muted tiny">Lv.' + lv.lv + " · 다음 레벨까지 " + (lv.need - lv.cur) + " XP · 연속 " + st.streak + "일째 (월~금)</div>";
    if (type !== "study") {
      const wt = weeklyTestInfo();
      const last = wt.tests[wt.tests.length - 1];
      const status = wt.passed
        ? '<p class="pass-msg">✅ 주간 시험 통과 (' + pctOf(wt.best) + "점)</p>"
        : last
        ? '<p class="fail-msg">❗ ' + last.attempt + "회차 " + pctOf(last) + "점 · 90점을 넘을 때까지 재시험이에요</p>"
        : "";
      const canTest = type === "review" || (last && !wt.passed);
      return (
        '<section class="card hero review"><div class="muted">' + (type === "review" ? "토요일" : "일요일") + " · " + w.label + "</div>" +
        "<h1>" + (type === "review" ? "주간 점검" : wt.passed || !last ? "오늘은 쉬는 날 😴" : "주간 재시험") + "</h1>" +
        attRow(w, false) + missedTxt(w) +
        '<div class="stat-grid">' +
        "<div><b>" + w.studyDone + "/5</b><span>출석</span></div>" +
        "<div><b>" + wt.weekWords.length + "</b><span>이번 주 단어</span></div>" +
        "<div><b>" + (w.accuracy == null ? "-" : w.accuracy + "%") + "</b><span>정답률</span></div>" +
        "<div><b>" + (wt.best ? pctOf(wt.best) + "점" : "-") + "</b><span>주간 시험</span></div></div>" +
        status +
        (canTest && !wt.passed
          ? '<button class="btn ' + (last ? "warn" : "primary") + ' big" id="h-test">' + (last ? "🔁 주간 재시험 (" + (last.attempt + 1) + "회차, " : "📝 주간 시험 보기 (") + wt.count + "문제)</button>"
          : type === "rest" ? '<p class="muted">내일(월요일)부터 새 단어 ' + S.DAILY_COUNT + "개가 다시 시작돼요.</p>" : "") +
        '<button class="link" data-go="progress">이번 주 결과 자세히 보기 ›</button>' + xp + "</section>"
      );
    }
    const dt = dailyTestInfo();
    const last = dt.tests[dt.tests.length - 1];
    const step = (done, n, label) => '<li class="' + (done ? "done" : "") + '"><span>' + (done ? "✓" : n) + "</span>" + label + "</li>";
    let main;
    if (dt.passed) main = '<p class="pass-msg">✅ 오늘의 시험 통과 (' + pctOf(dt.best) + "점) · 출석 완료</p>" + '<button class="btn big" data-go="daily-list">📖 오늘의 단어 다시 보기</button>';
    else if (last) main = '<p class="fail-msg">❗ ' + last.attempt + "회차 " + pctOf(last) + "점 · 90점을 넘을 때까지 재시험이에요</p>" + '<button class="btn warn big" id="h-dtest">🔁 재시험 (' + (last.attempt + 1) + "회차) · 순서와 문제 유형을 바꿔요</button>";
    else if (!d.viewed) main = '<button class="btn primary big" data-go="daily-list">📖 오늘의 단어 ' + d.keys.length + "개 보기</button>";
    else if (!d.practiced) main = '<button class="btn primary big" data-go="daily">✏️ 연습 퀴즈 풀기</button>';
    else main = '<button class="btn primary big" id="h-dtest">📝 일별 시험 보기 (' + d.keys.length + "문제)</button>";
    return (
      '<section class="card hero">' +
      '<div class="hero-top"><div><div class="muted">오늘의 단어 · ' + esc(set.name) + "</div><h1>오늘의 " + d.keys.length + "단어</h1></div>" +
      '<div class="ring" style="--p:' + (dt.passed ? 100 : 0) + '">' + (dt.passed ? "✓" : last ? pctOf(last) : "0/" + d.keys.length) + "</div></div>" +
      '<ol class="steps">' +
      step(d.viewed, 1, '<button class="link" data-go="daily-list">단어 전체 보기</button>') +
      step(d.practiced, 2, '<button class="link" data-go="daily">연습 퀴즈</button> <button class="link" data-go="daily-cards">카드</button>') +
      step(dt.passed, 3, (d.viewed || last ? '<button class="link" id="h-dtest2">일별 시험</button>' : "일별 시험") + ' <span class="muted tiny">30단어 전부 · 90점 넘으면 통과</span>') +
      "</ol>" + main + xp + "</section>"
    );
  }

  function weeklyCard() {
    const St = window.Stats;
    if (St.dayType(S.today()) !== "study") return "";
    const w = St.weekStats(S.state, St.weekOf(S.today()));
    return (
      '<section class="card weekly"><h3>📅 이번 주 출석 ' + w.studyDone + "/5일</h3>" +
      attRow(w, true) + missedTxt(w) +
      '<div class="muted tiny">일별 시험을 통과하면 출석으로 기록돼요. 토요일에 주간 시험을 봐요.</div></section>'
    );
  }

  function startQuiz(title, words, modes) {
    runQuiz({
      title,
      words,
      modes,
      onDone: (res) => resultScreen(res, { title: title + " 결과", retry: res.wrong.length ? () => retryLoop(res.wrong) : null }),
    });
  }

  // ---------- 오늘의 학습 (퀴즈 중심, 카드는 선택) ----------
  function dailyWords() {
    const d = S.getDaily();
    return d.keys.map((k) => S.wordByKey[k]).filter(Boolean);
  }
  function viewDaily() {
    const d = S.getDaily();
    if (d.weekend) {
      toast("새 단어는 월~금에 나와요");
      return viewHome();
    }
    d.started = true;
    S.save();
    dailyQuiz(dailyWords());
  }
  function viewDailyCards() {
    if (S.getDaily().weekend) return viewHome();
    const words = dailyWords();
    runFlashcards(words, { title: "오늘의 단어 카드", onDone: () => viewDailyList() });
  }

  // 오늘 공부할 단어 전체 보기
  function viewDailyList() {
    const d = S.getDaily();
    if (d.weekend) return viewHome();
    d.viewed = true;
    d.started = true;
    S.save();
    const words = dailyWords();
    const dt = dailyTestInfo();
    render(
      '<section class="card"><div class="row between"><h2>📖 오늘의 단어 ' + words.length + "개</h2>" +
      '<button class="btn small" id="dl-toggle">뜻 가리기</button></div>' +
      '<p class="muted tiny">' + esc(S.setById[d.setId].name) + " · " + S.today() + " · 단어를 누르면 자세히 보여요. 일별 시험에는 이 " + words.length + "단어가 모두 나와요.</p>" +
      '<ol class="daylist">' +
      words
        .map((w) => {
          const ipa = ipaOf(w);
          return (
            '<li data-open="' + esc(S.keyOf(w)) + '"><div class="dl-head"><b>' + esc(w.word) + "</b> <small class=\"pos\">" + esc(w.pos) + "</small>" +
            (ipa ? ' <span class="ipa">/' + esc(ipa) + "/</span>" : "") + " " + sayButtons(w.word) + "</div>" +
            '<div class="dl-mean">' + esc(w.meaning) + "</div>" +
            '<div class="dl-ex muted">' + highlight(w.example, w.word) + "<br>" + esc(w.exampleKo) + "</div>" +
            (w.synonyms.length || w.antonyms.length
              ? '<div class="dl-syn tiny">' + (w.synonyms.length ? "≒ " + esc(w.synonyms.join(", ")) : "") + (w.antonyms.length ? " ↔ " + esc(w.antonyms.join(", ")) : "") + "</div>"
              : "") +
            "</li>"
          );
        })
        .join("") +
      "</ol></section>" +
      '<div class="sticky-actions"><button class="btn" data-go="daily-cards">📇 카드</button><button class="btn" data-go="daily">✏️ 연습</button>' +
      (dt.passed ? '<button class="btn" data-go="home">🏠 홈</button>' : '<button class="btn primary" id="dl-test">📝 시험</button>') + "</div>"
    );
    $("#dl-toggle").addEventListener("click", (e) => {
      const hide = $(".daylist").classList.toggle("hide-mean");
      e.target.textContent = hide ? "뜻 보이기" : "뜻 가리기";
    });
    if ($("#dl-test")) $("#dl-test").addEventListener("click", startDailyTest);
  }

  // 연습 퀴즈: 정답과 예문을 바로 보여 준다 (출석은 일별 시험 통과로)
  function dailyQuiz(words) {
    runQuiz({
      title: "오늘의 연습 퀴즈",
      words,
      modes: ["en2ko", "ko2en", "syn", "ant", "blank", "spellpick", "listen", "listen2en", "ipa"],
      onDone: (res) => {
        const d = S.getDaily();
        d.practiced = true;
        S.save();
        resultScreen(res, {
          title: "연습 끝!",
          extra: "이제 일별 시험을 봐요. 30단어가 모두 나오고, 90점을 넘어야 통과예요." + (res.wrong.length ? " 틀린 단어는 먼저 다시 풀어 봐도 좋아요." : ""),
          retry: res.wrong.length ? () => retryLoop(res.wrong) : null,
          next: dailyTestInfo().passed ? null : { label: "📝 일별 시험 보기", fn: startDailyTest },
        });
      },
    });
  }

  // 틀린 단어는 다 맞힐 때까지 바로 다시 (이번엔 직접 써 보기 포함)
  function retryLoop(words) {
    runQuiz({
      title: "틀린 단어 다시 풀기",
      words,
      modes: ["ko2en", "spell", "dictation", "blanktype", "syn"],
      onDone: (res) =>
        resultScreen(res, {
          title: res.wrong.length ? "조금만 더!" : "모두 맞혔어요!",
          retry: res.wrong.length ? () => retryLoop(res.wrong) : null,
        }),
    });
  }

  // ---------- 플래시카드 ----------
  function runFlashcards(words, opts) {
    let i = 0;
    const unsure = [];
    function show() {
      if (i >= words.length) return opts.onDone(unsure);
      const w = words[i];
      render(
        '<div class="run-head"><button class="link" data-go="home">✕ 그만하기</button><span>' + esc(opts.title) + "</span><b>" + (i + 1) + " / " + words.length + "</b></div>" +
        '<div class="progress"><div style="width:' + Math.round((i / words.length) * 100) + '%"></div></div>' +
        '<div class="flash" tabindex="0">' +
        '<div class="flash-front"><div class="word huge">' + esc(w.word) + '</div><div class="ipa" data-ipa="' + esc(w.word) + '"></div>' + sayButtons(w.word) +
        '<p class="muted">카드를 눌러 뜻을 확인하세요</p></div>' +
        '<div class="flash-back" hidden>' + detailHtml(w) + "</div>" +
        "</div>" +
        '<div class="row gap flash-actions" hidden><button class="btn warn" id="fc-no">🤔 헷갈려요</button><button class="btn ok" id="fc-yes">😀 알아요</button></div>'
      );
      fillDict($view);
      P.speakWord(w.word, "us");
      const flash = $(".flash");
      const flip = () => {
        $(".flash-front").hidden = true;
        $(".flash-back").hidden = false;
        $(".flash-actions").hidden = false;
      };
      flash.addEventListener("click", (e) => {
        if (!e.target.closest("button")) flip();
      });
      flash.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          flip();
        }
      });
      flash.focus();
      $("#fc-yes").addEventListener("click", () => {
        i++;
        show();
      });
      $("#fc-no").addEventListener("click", () => {
        unsure.push(w);
        // 헷갈린 단어는 뒤쪽에 한 번 더 보여 준다
        if (words.indexOf(w, i + 1) === -1) words = words.concat([w]);
        i++;
        show();
      });
    }
    words = words.slice();
    show();
  }

  // ---------- 퀴즈 엔진 ----------
  // type: obj(객관식) | sub(주관식), skill: 뜻 | 철자 | 발음
  const MODES = {
    en2ko: { name: "영어 → 뜻", type: "obj", skill: "뜻" },
    ko2en: { name: "뜻 → 영어", type: "obj", skill: "뜻" },
    syn: { name: "동의어 고르기", type: "obj", skill: "뜻" },
    ant: { name: "반의어 고르기", type: "obj", skill: "뜻" },
    blank: { name: "예문 빈칸 고르기", type: "obj", skill: "뜻" },
    spellpick: { name: "바른 철자 고르기", type: "obj", skill: "철자" },
    listen: { name: "듣고 뜻 고르기", type: "obj", skill: "발음" },
    listen2en: { name: "듣고 단어 고르기", type: "obj", skill: "발음" },
    ipa: { name: "발음기호 → 단어", type: "obj", skill: "발음" },
    spell: { name: "뜻 보고 쓰기", type: "sub", skill: "철자" },
    blanktype: { name: "예문 빈칸 쓰기", type: "sub", skill: "철자" },
    dictation: { name: "듣고 받아쓰기", type: "sub", skill: "발음" },
  };
  const MODE_NAMES = Object.fromEntries(Object.keys(MODES).map((m) => [m, MODES[m].name]));
  const ALL_MODES = Object.keys(MODES);
  const PRESETS = [
    { id: "mix", name: "🎯 종합", desc: "모든 유형을 섞어서", modes: ALL_MODES },
    { id: "mean", name: "💡 뜻", desc: "뜻 · 동의어 · 반의어 · 빈칸", modes: ["en2ko", "ko2en", "syn", "ant", "blank"] },
    { id: "spell", name: "✍️ 철자", desc: "철자 고르기 · 쓰기 · 빈칸 쓰기", modes: ["spellpick", "spell", "blanktype"] },
    { id: "sound", name: "🔊 발음", desc: "듣기 · 발음기호 · 받아쓰기", modes: ["listen", "listen2en", "ipa", "dictation"] },
    { id: "obj", name: "🔢 객관식만", desc: "보기 4개 중 고르기", modes: ALL_MODES.filter((m) => MODES[m].type === "obj") },
    { id: "sub", name: "⌨️ 주관식만", desc: "직접 입력하기", modes: ALL_MODES.filter((m) => MODES[m].type === "sub") },
  ];

  const ipaOf = (w) => (window.WORD_IPA || {})[w.word.toLowerCase()];
  const norm = (s) =>
    String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  const simpleWord = (w) => /^[a-z]+$/i.test(w.word);

  function levenshtein(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }

  function distractors(w, n, field) {
    const set = S.setById[w.setId].words;
    const same = set.filter((x) => x.word !== w.word && x.pos === w.pos && x[field] !== w[field]);
    const other = set.filter((x) => x.word !== w.word && x.pos !== w.pos && x[field] !== w[field]);
    const pool = sample(same, n);
    return pool.concat(sample(other, n - pool.length));
  }

  // 철자가 비슷한 단어 (듣기·발음기호 문제를 헷갈리게)
  let ALL_WORDS = null;
  function lookalikes(w, n) {
    if (!ALL_WORDS) ALL_WORDS = S.sets.reduce((a, s) => a.concat(s.words), []);
    const t = w.word.toLowerCase();
    const scored = [];
    ALL_WORDS.forEach((x) => {
      const s = x.word.toLowerCase();
      if (s === t) return;
      let p = 0;
      while (p < s.length && p < t.length && s[p] === t[p]) p++;
      const score = p * 3 - Math.abs(s.length - t.length) + (s.slice(-2) === t.slice(-2) ? 2 : 0);
      scored.push({ x, score });
    });
    scored.sort((a, b) => b.score - a.score);
    const seen = new Set([t]);
    const out = [];
    sample(scored.slice(0, 12), 12).forEach(({ x }) => {
      const k = x.word.toLowerCase();
      if (out.length < n && !seen.has(k)) {
        seen.add(k);
        out.push(x);
      }
    });
    return out;
  }

  // 그럴듯한 오답 철자 만들기
  const SPELL_RULES = [
    [/ie/, "ei"], [/ei/, "ie"], [/ible/, "able"], [/able/, "ible"], [/ance/, "ence"], [/ence/, "ance"],
    [/ant\b/, "ent"], [/ent\b/, "ant"], [/([bcdfglmnprst])\1/, "$1"], [/([aeiou])([bcdfglmnprst])([aeiou])/, "$1$2$2$3"],
    [/c(?=[ei])/, "s"], [/s(?=[ei])/, "c"], [/ph/, "f"], [/y/, "i"], [/i(?=[a-z])/, "y"], [/ous\b/, "eous"],
    [/tion\b/, "sion"], [/sion\b/, "tion"], [/er\b/, "or"], [/or\b/, "er"], [/ary\b/, "ery"], [/ery\b/, "ary"],
    [/e(?=[a-z]{2,}$)/, "i"], [/a(?=[a-z]{2,}$)/, "e"], [/o(?=[a-z]{2,}$)/, "u"],
  ];
  function misspell(word) {
    const out = new Set();
    const lower = word.toLowerCase();
    S.shuffle(SPELL_RULES).forEach(([re, rep]) => {
      if (re.test(lower)) out.add(lower.replace(re, rep));
    });
    // 이웃한 글자 바꾸기, 한 글자 빼기
    for (let k = 0; k < 6; k++) {
      const i = 1 + Math.floor(Math.random() * (lower.length - 2));
      out.add(lower.slice(0, i) + lower[i + 1] + lower[i] + lower.slice(i + 2));
      out.add(lower.slice(0, i) + lower.slice(i + 1));
    }
    if (!ALL_WORDS) ALL_WORDS = S.sets.reduce((a, s) => a.concat(s.words), []);
    const real = new Set(ALL_WORDS.map((x) => x.word.toLowerCase()));
    return S.shuffle(Array.from(out).filter((x) => x !== lower && x.length > 2 && !real.has(x)));
  }

  function choiceQ(w, mode, prompt, correct, wrongs, opts) {
    const options = S.shuffle([correct].concat(wrongs.slice(0, 3)));
    return Object.assign({ w, mode, prompt, options, answer: options.indexOf(correct) }, opts || {});
  }

  function makeQuestion(w, mode) {
    if (["listen", "listen2en", "dictation"].includes(mode) && !P.hasTTS) mode = mode === "dictation" ? "spell" : "ipa";
    if (mode === "ipa" && !ipaOf(w)) mode = "listen2en";
    if (["blank", "blanktype"].includes(mode) && !wordRegex(w.word).test(w.example)) mode = mode === "blank" ? "ko2en" : "spell";
    if (["spellpick", "dictation", "spell"].includes(mode) && !simpleWord(w)) mode = "ko2en";
    if (mode === "syn" && !w.synonyms.length) mode = "en2ko";
    if (mode === "ant" && !w.antonyms.length) mode = w.synonyms.length ? "syn" : "ko2en";

    const meaning = '<div class="q-ko">' + esc(w.meaning) + ' <small class="pos">' + esc(w.pos) + "</small></div>";
    const big = '<div class="word huge">' + esc(w.word) + "</div>";
    const listenBtn =
      '<div class="row gap center"><button class="btn listen" data-say="' + esc(w.word) + '" data-accent="us">🔊 다시 듣기</button>' +
      '<button class="btn" data-slow="' + esc(w.word) + '">🐢 천천히</button></div>';

    if (mode === "en2ko" || mode === "listen") {
      const wrongs = distractors(w, 3, "meaning").map((x) => x.meaning);
      const prompt = mode === "en2ko" ? big + sayButtons(w.word) : listenBtn + '<div class="muted">들리는 단어의 뜻을 고르세요</div>';
      return choiceQ(w, mode, prompt, w.meaning, wrongs, { speak: true });
    }
    if (mode === "ko2en") return choiceQ(w, mode, meaning + '<div class="muted">알맞은 영어 단어를 고르세요</div>', w.word, distractors(w, 3, "word").map((x) => x.word));
    if (mode === "listen2en") {
      return choiceQ(w, mode, listenBtn + '<div class="muted">들리는 단어를 고르세요 (철자가 비슷한 보기 주의!)</div>', w.word, lookalikes(w, 3).map((x) => x.word), { speak: true });
    }
    if (mode === "ipa") {
      return choiceQ(w, mode, '<div class="ipa-q">/' + esc(ipaOf(w)) + '/</div><div class="muted">이 발음기호로 읽는 단어는?</div>', w.word, lookalikes(w, 3).map((x) => x.word));
    }
    if (mode === "syn" || mode === "ant") {
      const isSyn = mode === "syn";
      const own = isSyn ? w.synonyms : w.antonyms;
      const correct = sample(own, 1)[0];
      const avoid = new Set([w.word].concat(w.synonyms, w.antonyms).map(norm));
      // 반대 관계 단어를 하나 섞어서 헷갈리게
      const trap = (isSyn ? w.antonyms : w.synonyms).filter((x) => !own.includes(x));
      const wrongs = sample(trap, 1);
      const field = isSyn ? "synonyms" : "antonyms";
      distractors(w, 12, "word").forEach((x) => {
        const cand = sample(x[field].length ? x[field] : [x.word], 1)[0];
        if (wrongs.length < 3 && cand && !avoid.has(norm(cand)) && !wrongs.includes(cand)) wrongs.push(cand);
      });
      return choiceQ(
        w,
        mode,
        big + '<div class="muted">' + esc(w.meaning) + '</div><div class="q-ask">' + (isSyn ? "뜻이 <b>비슷한</b> 단어는?" : "뜻이 <b>반대인</b> 단어는?") + "</div>",
        correct,
        wrongs
      );
    }
    if (mode === "blank") {
      const blanked = esc(w.example).replace(wordRegex(w.word), '<span class="blank">_____</span>');
      return choiceQ(w, mode, '<div class="q-blank">' + blanked + '</div><div class="muted">' + esc(w.exampleKo) + "</div>", w.word, distractors(w, 3, "word").map((x) => x.word));
    }
    if (mode === "spellpick") {
      const wrongs = misspell(w.word);
      if (wrongs.length < 3) return makeQuestion(w, "ko2en");
      return choiceQ(w, mode, meaning + sayButtons(w.word) + '<div class="muted">철자가 바른 것을 고르세요</div>', w.word.toLowerCase(), wrongs, { speak: true });
    }

    // ---- 주관식 ----
    let answer = w.word;
    let prompt = "";
    if (mode === "spell") prompt = meaning + '<div class="muted">뜻에 맞는 영어 단어를 쓰세요</div>';
    else if (mode === "dictation") prompt = listenBtn + '<div class="muted">들리는 단어를 철자대로 쓰세요</div>';
    else if (mode === "blanktype") {
      answer = w.example.match(wordRegex(w.word))[1];
      const blanked = esc(w.example).replace(wordRegex(w.word), '<span class="blank">_____</span>');
      prompt = '<div class="q-blank">' + blanked + '</div><div class="muted">' + esc(w.exampleKo) + "</div>" + '<div class="muted tiny">뜻: ' + esc(w.meaning) + " · 문장에 맞는 형태로 쓰세요</div>";
    }
    const hint = answer[0] + " " + "_ ".repeat(answer.length - 1) + "(" + answer.length + "글자)";
    return { w, mode, prompt, typed: true, answer, hint, speak: mode === "dictation" };
  }

  function questionHtml(q) {
    if (q.typed) {
      return (
        q.prompt +
        '<div class="hint" id="hint" hidden>힌트: ' + esc(q.hint) + "</div>" +
        '<form class="spell-form"><input id="spell-in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="영어로 입력하세요"><button class="btn primary">확인</button></form>' +
        '<div class="row gap center"><button class="link" id="spell-hint">💡 힌트 보기</button><button class="link" id="spell-skip">모르겠어요</button></div>'
      );
    }
    return (
      q.prompt +
      '<div class="choices">' +
      q.options.map((o, idx) => '<button class="choice" data-idx="' + idx + '"><span class="num">' + (idx + 1) + "</span>" + esc(o) + "</button>").join("") +
      "</div>"
    );
  }

  /*
   * opts: { title, words, modes, onDone(result) }
   * result: { correct, total, wrong:[word] }
   */
  function runQuiz(opts) {
    const order = S.shuffle(opts.words);
    let i = 0;
    let correct = 0;
    let combo = 0;
    const wrong = [];
    let keyHandler = null;
    let lastMode = null;
    const answers = [];
    const exam = !!opts.exam;

    function next() {
      if (i >= order.length) {
        document.removeEventListener("keydown", keyHandler);
        return opts.onDone({ correct, total: order.length, wrong, answers });
      }
      // 같은 유형이 연달아 나오지 않게
      let pool = opts.modes.length > 1 ? opts.modes.filter((m) => m !== lastMode) : opts.modes;
      const mode = opts.modeFor ? opts.modeFor(order[i], lastMode) : pool[Math.floor(Math.random() * pool.length)];
      lastMode = mode;
      const q = makeQuestion(order[i], mode);
      window.__lastQ = q; // 자동 테스트용
      const meta = MODES[q.mode];
      render(
        '<div class="run-head"><button class="link" data-go="home">✕ 그만하기</button><span>' + esc(opts.title) + "</span><b>" + (i + 1) + " / " + order.length + "</b></div>" +
        '<div class="progress"><div style="width:' + Math.round((i / order.length) * 100) + '%"></div></div>' +
        (exam && i === 0 && opts.notice ? '<div class="notice">' + opts.notice + "</div>" : "") +
        '<section class="card quiz">' +
        '<div class="q-tags"><span class="qtag ' + meta.type + '">' + (meta.type === "obj" ? "객관식" : "주관식") + '</span><span class="qtag">' + meta.skill + "</span><span class=\"qtag plain\">" + esc(meta.name) + "</span>" +
        (combo >= 2 && !exam ? '<span class="qtag combo">🔥 ' + combo + "연속</span>" : "") + "</div>" +
        questionHtml(q) + '<div class="feedback" hidden></div></section>'
      );
      if (exam && $("#spell-hint")) $("#spell-hint").remove();
      if (q.speak) P.speakWord(q.w.word, "us");
      $$("[data-slow]").forEach((b) => b.addEventListener("click", () => P.speakSlow(b.dataset.slow)));
      let answered = false;

      function finish(ok, picked, typedVal) {
        if (answered) return;
        answered = true;
        S.recordAnswer(q.w, ok);
        updateTopbar();
        if (ok) {
          correct++;
          combo++;
        } else {
          combo = 0;
          if (!wrong.includes(q.w)) wrong.push(q.w);
        }
        answers.push({ w: q.w, ok, mode: q.mode, given: q.options ? (picked != null ? q.options[picked] : "") : typedVal || "", answer: q.options ? q.options[q.answer] : q.answer });
        if (exam) {
          // 시험 중에는 정답을 보여 주지 않고 바로 다음 문제로
          if (q.options && picked != null) $$(".choice")[picked].classList.add("picked");
          $$(".choice").forEach((b) => (b.disabled = true));
          setTimeout(() => {
            i++;
            next();
          }, 300);
          return;
        }
        if (q.options) {
          $$(".choice").forEach((b, idx) => {
            b.disabled = true;
            if (idx === q.answer) b.classList.add("right");
            else if (idx === picked) b.classList.add("bad");
          });
        }
        let typedNote = "";
        if (q.typed && typedVal) {
          const dist = levenshtein(norm(typedVal), norm(q.answer));
          typedNote = ok
            ? ""
            : '<div class="typed">내 답: <s>' + esc(typedVal) + "</s> → 정답: <b>" + esc(q.answer) + "</b>" + (dist === 1 ? " <span class=\"tag warn\">아깝다! 한 글자 차이</span>" : "") + "</div>";
        } else if (q.typed && !ok) typedNote = '<div class="typed">정답: <b>' + esc(q.answer) + "</b></div>";
        const ipa = ipaOf(q.w);
        const fb = $(".feedback");
        fb.hidden = false;
        fb.className = "feedback " + (ok ? "ok" : "no");
        fb.innerHTML =
          "<b>" + (ok ? (combo >= 3 ? "정답! 🔥 " + combo + "연속" : "정답! 🎉") : "아쉬워요 😢") + "</b>" + typedNote +
          '<div class="fb-word"><button class="link" data-open="' + esc(S.keyOf(q.w)) + '">' + esc(q.w.word) + "</button>" +
          (ipa ? ' <span class="ipa">/' + esc(ipa) + "/</span>" : "") + " " + esc(q.w.meaning) + " " + sayButtons(q.w.word) + "</div>" +
          (q.mode === "syn" || q.mode === "ant"
            ? '<div class="muted">동의어: ' + esc(q.w.synonyms.join(", ") || "-") + " · 반의어: " + esc(q.w.antonyms.join(", ") || "-") + "</div>"
            : "") +
          '<div class="muted">' + highlight(q.w.example, q.w.word) + "</div>" +
          '<button class="btn primary" id="q-next">다음 ▶</button>';
        if (!ok || q.mode === "ipa" || q.mode === "spell" || q.mode === "blanktype") P.speakWord(q.w.word, "us");
        $("#q-next").focus();
        $("#q-next").addEventListener("click", () => {
          i++;
          next();
        });
      }

      $$(".choice").forEach((b) =>
        b.addEventListener("click", () => {
          const idx = +b.dataset.idx;
          finish(idx === q.answer, idx);
        })
      );
      const form = $(".spell-form");
      if (form) {
        const input = $("#spell-in");
        input.focus();
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          if (answered) return;
          const v = input.value;
          if (!norm(v)) return;
          input.disabled = true;
          const ok = norm(v) === norm(q.answer);
          if (!exam) input.classList.add(ok ? "good" : "bad");
          finish(ok, null, v.trim());
        });
        if ($("#spell-hint")) $("#spell-hint").addEventListener("click", () => ($("#hint").hidden = false));
        $("#spell-skip").addEventListener("click", () => {
          input.disabled = true;
          finish(false);
        });
      }
      document.removeEventListener("keydown", keyHandler);
      keyHandler = (e) => {
        if (e.target.tagName === "INPUT") return;
        if (!answered && q.options && /^[1-4]$/.test(e.key)) {
          const b = $('.choice[data-idx="' + (+e.key - 1) + '"]');
          if (b) b.click();
        }
      };
      document.addEventListener("keydown", keyHandler);
      const kh = keyHandler;
      cleanup = () => document.removeEventListener("keydown", kh);
    }
    next();
  }

  function resultScreen(res, o) {
    const pct = res.total ? Math.round((res.correct / res.total) * 100) : 0;
    const msg = pct === 100 ? "완벽해요! 🏆" : pct >= 80 ? "아주 잘했어요! 👏" : pct >= 50 ? "좋아요, 조금만 더! 💪" : "틀린 단어를 다시 보면 금방 늘어요 📖";
    render(
      '<section class="card result"><h2>' + esc(o.title) + "</h2>" +
      '<div class="score">' + res.correct + " / " + res.total + "</div><p>" + msg + "</p>" +
      (o.extra ? '<p class="muted">' + esc(o.extra) + "</p>" : "") +
      '<div class="row gap wrap">' +
      (o.next ? '<button class="btn primary" id="r-next">' + o.next.label + "</button>" : "") +
      (o.retry ? '<button class="btn ' + (o.next ? "" : "primary") + '" id="r-retry">틀린 ' + res.wrong.length + "개 다시 풀기</button>" : "") +
      '<button class="btn" data-go="games">🎮 게임하러 가기</button><button class="btn" data-go="home">🏠 홈</button></div>' +
      (res.wrong.length
        ? '<h3>틀린 단어 (오답 노트에 저장됨)</h3><ul class="wordlist">' + res.wrong.map(rowHtml).join("") + "</ul>"
        : "") +
      "</section>"
    );
    if (o.retry) $("#r-retry").addEventListener("click", o.retry);
    if (o.next) $("#r-next").addEventListener("click", o.next.fn);
  }

  // ---------- 단어 목록 행 ----------
  function rowHtml(w) {
    const k = S.keyOf(w);
    const st = S.state;
    const tag = st.wrong[k] ? '<span class="tag no">오답 ' + st.wrong[k].count + "</span>" : st.learned[k] ? '<span class="tag ok">학습</span>' : "";
    return (
      '<li class="wrow" data-open="' + esc(k) + '">' +
      '<button class="say small" data-say="' + esc(w.word) + '" data-accent="us" title="발음 듣기">🔊</button>' +
      '<div class="wrow-main"><b>' + esc(w.word) + '</b> <small class="pos">' + esc(w.pos) + "</small> " + tag +
      '<div class="muted">' + esc(w.meaning) + "</div></div>" +
      '<button class="star ' + (st.starred[k] ? "on" : "") + '" data-star="' + esc(k) + '">' + (st.starred[k] ? "★" : "☆") + "</button>" +
      "</li>"
    );
  }

  // ---------- 단어장 ----------
  function viewWords() {
    const st = S.state;
    let setId = viewWords.setId || st.setId;
    let filter = viewWords.filter || "all";
    render(
      '<section class="card"><h2>단어장</h2>' +
      '<div class="seg" id="w-sets">' +
      S.sets.map((s) => '<button data-id="' + s.id + '" class="' + (s.id === setId ? "on" : "") + '">' + esc(s.name) + "</button>").join("") +
      '<button data-id="__all" class="' + (setId === "__all" ? "on" : "") + '">전체</button></div>' +
      '<input id="w-search" type="search" placeholder="영어 또는 뜻으로 검색" value="' + esc(viewWords.q || "") + '">' +
      '<div class="seg small" id="w-filter">' +
      [["all", "전체"], ["new", "안 배운 단어"], ["learned", "배운 단어"], ["star", "★ 즐겨찾기"]]
        .map((f) => '<button data-f="' + f[0] + '" class="' + (f[0] === filter ? "on" : "") + '">' + f[1] + "</button>")
        .join("") +
      '</div><div class="muted tiny" id="w-count"></div><ul class="wordlist" id="w-list"></ul></section>'
    );
    function draw() {
      const q = ($("#w-search").value || "").trim().toLowerCase();
      viewWords.q = q;
      let list = setId === "__all" ? S.sets.flatMap((s) => s.words) : S.setById[setId].words;
      if (filter === "new") list = list.filter((w) => !st.learned[S.keyOf(w)]);
      if (filter === "learned") list = list.filter((w) => st.learned[S.keyOf(w)]);
      if (filter === "star") list = list.filter((w) => st.starred[S.keyOf(w)]);
      if (q)
        list = list.filter(
          (w) => w.word.toLowerCase().includes(q) || w.meaning.includes(q) || w.synonyms.some((s) => s.toLowerCase().includes(q))
        );
      list = list.slice().sort((a, b) => a.word.localeCompare(b.word));
      $("#w-count").textContent = list.length + "개 단어 · 단어를 누르면 발음·예문·동의어·반의어를 볼 수 있어요";
      $("#w-list").innerHTML = list.map(rowHtml).join("") || '<li class="muted">해당하는 단어가 없어요</li>';
    }
    $("#w-sets").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      setId = viewWords.setId = b.dataset.id;
      $$("#w-sets button").forEach((x) => x.classList.toggle("on", x === b));
      draw();
    });
    $("#w-filter").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      filter = viewWords.filter = b.dataset.f;
      $$("#w-filter button").forEach((x) => x.classList.toggle("on", x === b));
      draw();
    });
    $("#w-search").addEventListener("input", draw);
    draw();
  }

  // ---------- 단어 범위 선택 (퀴즈/게임 공통) ----------
  function sources() {
    const st = S.state;
    const d = S.getDaily();
    return [
      { id: "today", name: "오늘의 단어", words: d.keys.map((k) => S.wordByKey[k]).filter(Boolean) },
      { id: "learned", name: "배운 단어", words: S.learnedWords(st.setId) },
      { id: "set", name: S.setById[st.setId].name + " 전체", words: S.setById[st.setId].words },
      { id: "wrong", name: "오답 노트", words: S.wrongWords() },
      { id: "star", name: "즐겨찾기", words: Object.keys(st.starred).map((k) => S.wordByKey[k]).filter(Boolean) },
    ];
  }

  function sourcePicker(min) {
    const list = sources();
    const def = viewQuiz.src && list.find((s) => s.id === viewQuiz.src && s.words.length >= min) ? viewQuiz.src : list.find((s) => s.words.length >= min).id;
    return (
      '<div class="seg wrap" id="src">' +
      list
        .map(
          (s) =>
            '<button data-src="' + s.id + '" class="' + (s.id === def ? "on" : "") + '" ' + (s.words.length < min ? "disabled" : "") + ">" +
            esc(s.name) + " <small>" + s.words.length + "</small></button>"
        )
        .join("") +
      "</div>"
    );
  }
  function bindSource() {
    $("#src").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      viewQuiz.src = b.dataset.src;
      $$("#src button").forEach((x) => x.classList.toggle("on", x === b));
    });
  }
  function pickedWords() {
    const id = $("#src .on").dataset.src;
    return sources().find((s) => s.id === id).words;
  }

  // ---------- 퀴즈 ----------
  function viewQuiz() {
    const modes = viewQuiz.modes || ALL_MODES;
    const group = (type, title) =>
      "<h4>" + title + "</h4>" +
      '<div class="seg wrap modes">' +
      ALL_MODES.filter((m) => MODES[m].type === type)
        .map((m) => '<button data-m="' + m + '" class="' + (modes.includes(m) ? "on" : "") + '">' + MODES[m].name + ' <small>' + MODES[m].skill + "</small></button>")
        .join("") +
      "</div>";
    render(
      '<section class="card"><h2>퀴즈</h2>' +
      '<p class="muted">뜻 · 철자 · 발음을 객관식과 주관식으로 골고루 익혀요.</p>' +
      "<h3>추천 묶음</h3>" +
      '<div class="preset-grid">' +
      PRESETS.map((p) => '<button class="preset" data-preset="' + p.id + '"><b>' + p.name + "</b><span>" + esc(p.desc) + "</span></button>").join("") +
      "</div>" +
      "<h3>범위</h3>" + sourcePicker(4) +
      "<h3>문제 유형 <small class=\"muted\">(여러 개 선택)</small></h3>" +
      group("obj", "🔢 객관식") + group("sub", "⌨️ 주관식") +
      "<h3>문제 수</h3>" +
      '<div class="seg" id="qcount">' + [10, 20, 30].map((n) => '<button data-n="' + n + '" class="' + (n === (viewQuiz.n || 10) ? "on" : "") + '">' + n + "문제</button>").join("") + "</div>" +
      '<button class="btn primary big" id="q-start">퀴즈 시작</button>' +
      '<p class="muted tiny">틀린 단어는 자동으로 오답 노트에 저장되고, 오답 노트 단어를 연속 2번 맞히면 노트에서 빠져요.</p></section>'
    );
    bindSource();
    const setModes = (list) => $$(".modes button").forEach((b) => b.classList.toggle("on", list.includes(b.dataset.m)));
    $$(".modes").forEach((el) =>
      el.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        b.classList.toggle("on");
        if (!$$(".modes .on").length) b.classList.add("on");
        $$(".preset").forEach((x) => x.classList.remove("on"));
      })
    );
    $$(".preset").forEach((b) =>
      b.addEventListener("click", () => {
        setModes(PRESETS.find((p) => p.id === b.dataset.preset).modes);
        $$(".preset").forEach((x) => x.classList.toggle("on", x === b));
      })
    );
    $("#qcount").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      viewQuiz.n = +b.dataset.n;
      $$("#qcount button").forEach((x) => x.classList.toggle("on", x === b));
    });
    $("#q-start").addEventListener("click", () => {
      viewQuiz.modes = $$(".modes .on").map((b) => b.dataset.m);
      startQuiz("퀴즈", sample(pickedWords(), viewQuiz.n || 10), viewQuiz.modes);
    });
  }

  // ---------- 오답 노트 ----------
  function viewWrong() {
    const words = S.wrongWords();
    render(
      '<section class="card"><h2>오답 노트</h2>' +
      '<p class="muted">퀴즈와 게임에서 틀린 단어가 모여요. 연속 2번 맞히면 졸업!</p>' +
      (words.length
        ? '<div class="row gap wrap"><button class="btn primary" id="wr-cards">📇 카드로 다시 보기</button><button class="btn primary" id="wr-quiz">📝 객관식 오답 퀴즈</button><button class="btn" id="wr-spell">✍️ 주관식 (쓰기·받아쓰기)</button></div>' +
          '<ul class="wordlist">' + words.map(rowHtml).join("") + "</ul>"
        : '<div class="empty">🎉 틀린 단어가 없어요!<br><button class="btn" data-go="quiz">퀴즈 풀러 가기</button></div>') +
      "</section>"
    );
    if (!words.length) return;
    const quiz = (modes) =>
      runQuiz({
        title: "오답 재학습",
        words: sample(words, 20),
        modes,
        onDone: (res) => resultScreen(res, { title: "오답 재학습 결과", extra: "남은 오답: " + S.wrongWords().length + "개", retry: res.wrong.length ? () => retryLoop(res.wrong) : null }),
      });
    $("#wr-cards").addEventListener("click", () =>
      runFlashcards(sample(words, 20), { title: "오답 카드", onDone: () => quiz(ALL_MODES) })
    );
    $("#wr-quiz").addEventListener("click", () => quiz(ALL_MODES.filter((m) => MODES[m].type === "obj")));
    $("#wr-spell").addEventListener("click", () => quiz(["spell", "dictation", "blanktype"]));
  }

  // ---------- 시험 (일별·주간), 기록 ----------
  const TEST_MODES = ["en2ko", "ko2en", "syn", "blank", "spellpick", "listen2en", "spell", "blanktype", "dictation"];
  const WEEKLY_MIN = 0.8; // 주간 시험은 그 주 단어의 80% 이상
  const thisWeek = () => window.Stats.weekOf(S.today());
  const pctOf = (t) => (t.total ? Math.floor((t.score / t.total) * 100) : 0);
  const isPass = (t) => window.Stats.isPass(t);

  function dailyTestInfo() {
    const d = S.getDaily();
    const tests = S.state.tests.filter((t) => t.kind === "daily" && t.date === S.today() && t.setId === d.setId);
    const best = tests.reduce((b, t) => (!b || t.score / t.total > b.score / b.total ? t : b), null);
    return { tests, best, passed: tests.some(isPass) };
  }

  // 이번 주(월~금)에 받은 단어 전체
  function weekWordList(week) {
    const days = window.Stats.weekDays(week).slice(0, 5);
    const keys = new Set();
    days.forEach((d) => ((S.state.days || {})[d] ? S.state.days[d].keys : []).forEach((k) => keys.add(k)));
    if (!keys.size) Object.keys(S.state.learned).forEach((k) => days.includes(S.state.learned[k].date) && keys.add(k));
    return Array.from(keys).map((k) => S.wordByKey[k]).filter(Boolean);
  }
  function weeklyTestInfo() {
    const week = thisWeek();
    const weekWords = weekWordList(week);
    const tests = S.state.tests.filter((t) => t.week === week && (t.kind || "weekly") === "weekly");
    const best = tests.reduce((b, t) => (!b || t.score / t.total > b.score / b.total ? t : b), null);
    const count = weekWords.length >= 10 ? Math.ceil(weekWords.length * WEEKLY_MIN) : 30;
    return { week, weekWords, tests, best, passed: tests.some(isPass), count };
  }

  // 지난 회차와 다른 유형을 단어마다 고른다
  function modePicker(prevModes) {
    return (w, lastMode) => {
      const prev = prevModes[S.keyOf(w)];
      const okFor = (m) => !["blank", "blanktype"].includes(m) || wordRegex(w.word).test(w.example);
      let pool = TEST_MODES.filter((m) => m !== prev && m !== lastMode && okFor(m));
      if (!pool.length) pool = TEST_MODES.filter((m) => m !== prev);
      return pool[Math.floor(Math.random() * pool.length)];
    };
  }

  function runTest({ kind, title, words, prev, onSaved }) {
    const attempt = prev.length + 1;
    const last = prev[prev.length - 1];
    runQuiz({
      title: title + (attempt > 1 ? " · " + attempt + "회차" : ""),
      words,
      modes: TEST_MODES,
      modeFor: modePicker((last && last.modes) || {}),
      exam: true,
      notice: attempt > 1 ? "🔁 재시험 " + attempt + "회차: 단어 순서와 문제 유형이 지난번과 달라요. 90점을 넘으면 통과!" : "📝 " + words.length + "문제 · 다 풀 때까지 정답은 보여 주지 않아요 · 90점을 넘으면 통과",
      onDone: (res) => {
        const modes = {};
        res.answers.forEach((a) => (modes[S.keyOf(a.w)] = a.mode));
        const t = {
          kind,
          week: thisWeek(),
          date: kind === "daily" ? S.today() : new Date().toISOString(),
          setId: kind === "daily" ? S.getDaily().setId : S.state.setId,
          score: res.correct,
          total: res.total,
          attempt,
          wrong: res.wrong.map(S.keyOf),
          modes,
        };
        t.passed = isPass(t);
        S.addTest(t);
        if (onSaved) onSaved(t);
        updateTopbar();
        testResult(t, res, kind);
      },
    });
  }

  function testResult(t, res, kind) {
    const again = kind === "daily" ? startDailyTest : startWeeklyTest;
    render(
      '<section class="card result ' + (t.passed ? "passed" : "failed") + '"><h2>' + (kind === "daily" ? "일별 시험" : "주간 시험") + " " + t.attempt + "회차</h2>" +
      '<div class="score">' + pctOf(t) + "점</div>" +
      "<p>" + t.score + " / " + t.total + " 정답</p>" +
      (t.passed
        ? '<p class="pass-msg">🎉 통과! ' + (kind === "daily" ? "오늘 출석이 기록됐어요." : "이번 주 공부를 마쳤어요.") + "</p>"
        : '<p class="fail-msg">90점을 넘어야 통과예요. 틀린 단어를 확인하고 재시험을 봐요. 다음 회차는 단어 순서와 문제 유형이 바뀌어요.</p>') +
      '<div class="row gap wrap">' +
      (t.passed ? "" : '<button class="btn warn big" id="t-again">🔁 재시험 (' + (t.attempt + 1) + "회차)</button>") +
      (res.wrong.length ? '<button class="btn" id="t-retry">틀린 ' + res.wrong.length + "개 연습하기</button>" : "") +
      (kind === "daily" && !t.passed ? '<button class="btn" data-go="daily-list">📖 단어 다시 보기</button>' : "") +
      '<button class="btn" data-go="' + (t.passed ? "home" : "progress") + '">' + (t.passed ? "🏠 홈" : "📊 기록") + "</button></div>" +
      '<h3>문제별 결과</h3><ul class="answers">' +
      res.answers
        .map(
          (a) =>
            '<li class="' + (a.ok ? "ok" : "no") + '"><span>' + (a.ok ? "⭕" : "❌") + "</span>" +
            '<div><button class="link" data-open="' + esc(S.keyOf(a.w)) + '">' + esc(a.w.word) + "</button> " + esc(a.w.meaning) +
            '<div class="muted tiny">' + esc(MODES[a.mode].name) + (a.ok ? "" : " · 내 답: " + esc(a.given || "(모름)") + " · 정답: " + esc(a.answer)) + "</div></div></li>"
        )
        .join("") +
      "</ul></section>"
    );
    if ($("#t-again")) $("#t-again").addEventListener("click", again);
    if ($("#t-retry"))
      $("#t-retry").addEventListener("click", () =>
        runQuiz({
          title: "틀린 단어 연습",
          words: res.wrong,
          modes: ["ko2en", "spell", "dictation", "blanktype", "syn"],
          onDone: (r) =>
            resultScreen(r, {
              title: "연습 끝",
              next: t.passed ? null : { label: "🔁 재시험 (" + (t.attempt + 1) + "회차)", fn: again },
              retry: r.wrong.length ? () => retryLoop(r.wrong) : null,
            }),
        })
      );
  }

  // 일별 시험: 오늘 받은 단어 전부
  function startDailyTest() {
    const d = S.getDaily();
    if (d.weekend) return viewHome();
    d.started = true;
    S.save();
    const info = dailyTestInfo();
    runTest({
      kind: "daily",
      title: "일별 시험",
      words: dailyWords(),
      prev: info.tests,
      onSaved: (t) => t.passed && !info.passed && S.completeDaily(),
    });
  }

  // 주간 시험: 이번 주 단어의 80% 이상 (틀렸던 단어 우선)
  function startWeeklyTest() {
    const info = weeklyTestInfo();
    let words;
    if (info.weekWords.length >= 10) {
      const wrongKeys = new Set(Object.keys(S.state.wrong));
      info.tests.forEach((t) => (t.wrong || []).forEach((k) => wrongKeys.add(k)));
      const first = S.shuffle(info.weekWords.filter((w) => wrongKeys.has(S.keyOf(w))));
      const rest = S.shuffle(info.weekWords.filter((w) => !wrongKeys.has(S.keyOf(w))));
      words = first.concat(rest).slice(0, info.count);
    } else {
      // 이번 주에 공부한 단어가 거의 없으면 배운 단어와 현재 단어장에서 30문제
      let pool = info.weekWords.concat(S.shuffle(S.learnedWords().filter((w) => !info.weekWords.includes(w))));
      if (pool.length < 30) pool = pool.concat(S.shuffle(S.setById[S.state.setId].words.filter((w) => !pool.includes(w))));
      words = pool.slice(0, 30);
    }
    runTest({ kind: "weekly", title: "주간 시험", words, prev: info.tests });
  }

  // 출석부: 최근 8주, 월~금 + 토 시험
  function attendanceBook(weeks) {
    const shown = weeks;
    let done = 0;
    let due = 0;
    shown.forEach((w) =>
      w.attendance.forEach((a) => {
        if (a.status === "done") done++;
        if (["done", "part", "miss"].includes(a.status)) due++;
      })
    );
    return (
      '<section class="card"><h3>📆 출석부</h3>' +
      '<p class="muted tiny">기기 날짜로 매일 기록해요. 지난 학습일 ' + due + "일 중 " + done + "일 출석" + (due ? " (" + Math.round((done / due) * 100) + "%)" : "") + "</p>" +
      '<table class="att"><thead><tr><th>주</th>' + DOW.map((n) => "<th>" + n + "</th>").join("") + "<th>토 시험</th></tr></thead><tbody>" +
      shown
        .map(
          (w) =>
            "<tr><td>" + w.label + "</td>" +
            w.attendance.map((a) => '<td class="att-' + a.status + '">' + (a.status === "today" ? "·" : ATT[a.status][0]) + "</td>").join("") +
            '<td class="' + (w.passed ? "att-done" : w.best ? "att-miss" : "") + '">' + (w.best ? pctOf(w.best) + "점" : "-") + "</td></tr>"
        )
        .join("") +
      "</tbody></table></section>"
    );
  }

  function viewProgress() {
    const st = S.state;
    const St = window.Stats;
    const week = thisWeek();
    const w = St.weekStats(st, week);
    const weeks = [];
    for (let k = 0; k < 8; k++) {
      const ws = St.weekStats(st, St.shiftWeek(week, -k));
      if (k === 0 || ws.attendance.some((x) => x.status !== "before") || ws.tests.length) weeks.push(ws);
    }
    const pctTxt = (s) => (s.best ? pctOf(s.best) + "점" + (s.passed ? "" : "✗") : "-");
    const wt = weeklyTestInfo();
    const wl = wt.tests[wt.tests.length - 1];

    const type = St.dayType(S.today());
    const testDone = !!w.best;
    const history = wt.tests.length
      ? '<p class="tiny">응시 기록: ' + wt.tests.map((t) => t.attempt + "회 " + pctOf(t) + "점" + (t.passed ? " ✅" : "")).join(" → ") + "</p>"
      : "";
    let testBody;
    if (wt.passed) testBody = '<p class="pass-msg">✅ 통과 (최고 ' + pctOf(wt.best) + "점)</p>" + history;
    else if (type === "review" || (type === "rest" && wl))
      testBody =
        '<p class="muted">이번 주 단어 ' + wt.weekWords.length + "개 중 " + wt.count + "개(80% 이상)가 나와요. 객관식과 주관식이 섞여 있고, 다 풀 때까지 정답은 보여 주지 않아요. <b>90점 이하면 통과할 때까지 재시험</b>이고, 회차마다 순서와 문제 유형이 바뀌어요.</p>" +
        history +
        '<button class="btn ' + (wl ? "warn" : "primary") + ' big" id="weekly-test">' + (wl ? "🔁 재시험 (" + (wl.attempt + 1) + "회차)" : "시험 시작 (" + wt.count + "문제)") + "</button>";
    else if (type === "rest") testBody = '<p class="muted">이번 주 시험은 어제(토요일)였어요. 다음 시험은 토요일에 열려요.</p>';
    else testBody = '<p class="muted">월~금에 받은 단어의 80% 이상으로 <b>토요일</b>에 시험을 봐요. 90점을 넘을 때까지 재시험이에요.</p>';
    const dt = St.dayType(S.today()) === "study" ? dailyTestInfo() : null;
    const dailyCard = dt
      ? '<section class="card"><h3>📝 오늘의 일별 시험</h3>' +
        (dt.tests.length
          ? '<p class="tiny">' + dt.tests.map((t) => t.attempt + "회 " + pctOf(t) + "점" + (t.passed ? " ✅" : "")).join(" → ") + "</p>"
          : '<p class="muted">오늘의 ' + S.getDaily().keys.length + "단어가 모두 나와요. 90점을 넘으면 출석 완료.</p>") +
        (dt.passed ? "" : '<button class="btn ' + (dt.tests.length ? "warn" : "primary") + ' wide" id="daily-test">' + (dt.tests.length ? "🔁 재시험 (" + (dt.tests.length + 1) + "회차)" : "일별 시험 보기") + "</button>") +
        "</section>"
      : "";
    render(
      '<section class="card"><h3>📅 이번 주 (' + w.label + ") · 출석 " + w.studyDone + "/5일</h3>" +
      attRow(w, true) + missedTxt(w) +
      '<div class="legend tiny"><span class="att-done">✓ 출석(일별 시험 통과)</span><span class="att-part">△ 덜 함</span><span class="att-miss">✗ 빠짐</span></div>' +
      '<div class="stat-grid">' +
      '<div><b>' + w.learned + "</b><span>새로 배운 단어</span></div>" +
      '<div><b>' + w.answered + "</b><span>푼 문제</span></div>" +
      '<div><b>' + (w.accuracy == null ? "-" : w.accuracy + "%") + "</b><span>정답률</span></div>" +
      '<div><b>' + pctTxt(w) + "</b><span>주간 시험</span></div>" +
      "</div></section>" +
      dailyCard +
      '<section class="card test-card" id="test-card"><h3>📝 주간 시험 (토요일)</h3>' + testBody + "</section>" +
      attendanceBook(weeks) +
      '<section class="card"><h3>📈 주간 기록</h3><table class="weeks"><thead><tr><th>주</th><th>출석</th><th>새 단어</th><th>정답률</th><th>시험</th></tr></thead><tbody>' +
      weeks
        .map((s) => "<tr><td>" + s.label + "</td><td>" + s.studyDone + "/5</td><td>" + s.learned + "</td><td>" + (s.accuracy == null ? "-" : s.accuracy + "%") + "</td><td>" + pctTxt(s) + "</td></tr>")
        .join("") +
      "</tbody></table></section>" +
      '<section class="card"><h3>📚 단어장별 진도</h3>' +
      S.sets
        .map((s) => {
          const n = S.learnedWords(s.id).length;
          const p = Math.round((n / s.words.length) * 100);
          return '<div class="set-prog"><div class="row"><b>' + esc(s.name) + '</b><span class="muted tiny">' + n + " / " + s.words.length + " (" + p + '%)</span></div><div class="progress"><div style="width:' + p + '%"></div></div></div>';
        })
        .join("") +
      '<button class="btn wide" data-go="wrong">❗ 오답 노트 (' + S.wrongWords().length + "개)</button></section>"
    );
    if ($("#weekly-test")) $("#weekly-test").addEventListener("click", startWeeklyTest);
    if ($("#daily-test")) $("#daily-test").addEventListener("click", startDailyTest);
  }

  // ---------- 게임 ----------
  function viewGames() {
    const b = S.state.best;
    render(
      '<section class="card"><h2>게임</h2><h3>범위</h3>' + sourcePicker(6) + "</section>" +
      '<section class="grid1">' +
      '<button class="card game" data-game="match"><span class="big-emoji">🧩</span><div><b>짝 맞추기</b><div class="muted">영어와 뜻 카드 6쌍을 최대한 빨리 맞혀요</div>' +
      '<div class="tiny">최고 기록: ' + (b.match != null ? b.match.toFixed(1) + "초" : "-") + "</div></div></button>" +
      '<button class="card game" data-game="speed"><span class="big-emoji">⚡</span><div><b>60초 스피드 퀴즈</b><div class="muted">60초 동안 몇 문제나 맞힐 수 있을까요? 연속 정답 보너스!</div>' +
      '<div class="tiny">최고 점수: ' + (b.speed != null ? b.speed + "점" : "-") + "</div></div></button>" +
      '<button class="card game" data-game="scramble"><span class="big-emoji">🔤</span><div><b>철자 퍼즐</b><div class="muted">뒤섞인 알파벳을 순서대로 눌러 단어를 완성해요</div>' +
      '<div class="tiny">최고 점수: ' + (b.scramble != null ? b.scramble + "점" : "-") + "</div></div></button>" +
      "</section>"
    );
    bindSource();
    $$("[data-game]").forEach((el) =>
      el.addEventListener("click", () => {
        const words = pickedWords();
        ({ match: gameMatch, speed: gameSpeed, scramble: gameScramble })[el.dataset.game](words);
      })
    );
  }

  function gameHead(title, right) {
    return '<div class="run-head"><button class="link" data-go="games">✕ 나가기</button><span>' + esc(title) + '</span><b id="g-right">' + (right || "") + "</b></div>";
  }

  // 짝 맞추기
  function gameMatch(pool) {
    // 뜻이 겹치지 않는 6개 고르기
    const picked = [];
    for (const w of S.shuffle(pool)) {
      if (!picked.some((p) => p.meaning === w.meaning)) picked.push(w);
      if (picked.length === 6) break;
    }
    const tiles = S.shuffle(
      picked.flatMap((w, i) => [
        { id: i, text: w.word, en: true },
        { id: i, text: w.meaning, en: false },
      ])
    );
    const start = performance.now();
    let found = 0;
    let miss = 0;
    let first = null;
    render(
      gameHead("짝 맞추기", "0.0초") +
      '<div class="match-grid">' +
      tiles.map((t, idx) => '<button class="mtile ' + (t.en ? "en" : "ko") + '" data-idx="' + idx + '">' + esc(t.text) + "</button>").join("") +
      '</div><p class="muted tiny center">영어 카드를 누르면 발음이 나와요</p>'
    );
    const timer = setInterval(() => {
      $("#g-right").textContent = ((performance.now() - start) / 1000).toFixed(1) + "초";
    }, 100);
    cleanup = () => clearInterval(timer);

    $$(".mtile").forEach((b) =>
      b.addEventListener("click", () => {
        const t = tiles[+b.dataset.idx];
        if (b.classList.contains("done") || b === first) return;
        if (t.en) P.speakWord(t.text, "us");
        if (!first) {
          first = b;
          b.classList.add("sel");
          return;
        }
        const t1 = tiles[+first.dataset.idx];
        if (t1.id === t.id && t1.en !== t.en) {
          [first, b].forEach((x) => {
            x.classList.remove("sel");
            x.classList.add("done");
          });
          found++;
          S.addXp(3);
          if (found === picked.length) {
            clearInterval(timer);
            const sec = (performance.now() - start) / 1000 + miss * 2;
            const isBest = S.setBest("match", Math.round(sec * 10) / 10, true);
            S.save();
            setTimeout(
              () =>
                gameOver("짝 맞추기 완료!", sec.toFixed(1) + "초", "실수 " + miss + "번 (1번에 +2초)", isBest, [], () => gameMatch(pool)),
              400
            );
          }
        } else {
          miss++;
          const a = first;
          a.classList.add("shake");
          b.classList.add("shake");
          setTimeout(() => {
            a.classList.remove("sel", "shake");
            b.classList.remove("shake");
          }, 400);
        }
        first = null;
      })
    );
  }

  // 60초 스피드 퀴즈
  function gameSpeed(pool) {
    let score = 0;
    let combo = 0;
    let left = 60;
    const seen = [];
    const wrongs = [];
    render(
      gameHead("60초 스피드 퀴즈", "60초") +
      '<div class="speed-top"><span>점수 <b id="sp-score">0</b></span><span id="sp-combo"></span></div>' +
      '<div class="timebar"><div id="sp-bar"></div></div><section class="card quiz" id="sp-q"></section>'
    );
    const timer = setInterval(() => {
      left--;
      $("#g-right").textContent = left + "초";
      $("#sp-bar").style.width = (left / 60) * 100 + "%";
      if (left <= 0) end();
    }, 1000);
    cleanup = () => clearInterval(timer);
    let done = false;
    function end() {
      if (done) return;
      done = true;
      clearInterval(timer);
      const isBest = S.setBest("speed", score);
      S.save();
      gameOver("시간 끝!", score + "점", "푼 문제 " + seen.length + "개 · 틀린 문제 " + wrongs.length + "개", isBest, wrongs, () => gameSpeed(pool));
    }
    function ask() {
      if (done) return;
      const w = pool[Math.floor(Math.random() * pool.length)];
      const SPEED_MODES = ["en2ko", "ko2en", "syn", "spellpick"];
      const q = makeQuestion(w, SPEED_MODES[Math.floor(Math.random() * SPEED_MODES.length)]);
      seen.push(w);
      const box = $("#sp-q");
      box.innerHTML = questionHtml(q);
      $$(".choice", box).forEach((b) =>
        b.addEventListener("click", () => {
          const ok = +b.dataset.idx === q.answer;
          S.recordAnswer(w, ok);
          if (ok) {
            combo++;
            score += 10 + Math.min(combo - 1, 5) * 2;
            b.classList.add("right");
          } else {
            combo = 0;
            if (!wrongs.includes(w)) wrongs.push(w);
            b.classList.add("bad");
            $$(".choice", box)[q.answer].classList.add("right");
          }
          $$(".choice", box).forEach((x) => (x.disabled = true));
          $("#sp-score").textContent = score;
          $("#sp-combo").textContent = combo >= 2 ? "🔥 " + combo + " 연속!" : "";
          setTimeout(ask, ok ? 350 : 900);
        })
      );
    }
    ask();
  }

  // 철자 퍼즐
  function gameScramble(pool) {
    const rounds = sample(pool.filter((w) => /^[a-z]+$/i.test(w.word)), 10);
    let r = 0;
    let score = 0;
    const wrongs = [];
    function round() {
      if (r >= rounds.length) {
        const isBest = S.setBest("scramble", score);
        S.save();
        return gameOver("퍼즐 완료!", score + "점", rounds.length + "문제 중 " + (rounds.length - wrongs.length) + "개 성공", isBest, wrongs, () => gameScramble(pool));
      }
      const w = rounds[r];
      const target = w.word.toLowerCase();
      let letters = S.shuffle(target.split(""));
      if (letters.join("") === target && target.length > 1) letters = letters.reverse();
      let typed = "";
      let hints = 0;
      let mistakes = 0;
      render(
        gameHead("철자 퍼즐", r + 1 + " / " + rounds.length) +
        '<section class="card quiz"><div class="q-ko">' + esc(w.meaning) + ' <small class="pos">' + esc(w.pos) + "</small></div>" +
        '<div class="slots" id="sc-slots"></div><div class="letters" id="sc-letters">' +
        letters.map((c, i) => '<button class="letter" data-i="' + i + '">' + esc(c) + "</button>").join("") +
        '</div><div class="row gap"><button class="btn" id="sc-hint">💡 힌트</button><button class="btn" id="sc-skip">포기</button></div>' +
        '<div class="feedback" hidden></div></section>'
      );
      const slots = $("#sc-slots");
      const drawSlots = () =>
        (slots.innerHTML = target
          .split("")
          .map((c, i) => '<span class="slot ' + (i < typed.length ? "filled" : "") + '">' + (i < typed.length ? esc(typed[i]) : "") + "</span>")
          .join(""));
      drawSlots();
      function press(btn) {
        const c = btn.textContent;
        if (c === target[typed.length]) {
          typed += c;
          btn.disabled = true;
          btn.classList.add("used");
          drawSlots();
          if (typed === target) solved(true);
        } else {
          mistakes++;
          btn.classList.add("shake");
          setTimeout(() => btn.classList.remove("shake"), 300);
        }
      }
      $$(".letter").forEach((b) => b.addEventListener("click", () => press(b)));
      $("#sc-hint").addEventListener("click", () => {
        const need = target[typed.length];
        const b = $$(".letter").find((x) => !x.disabled && x.textContent === need);
        if (b) {
          hints++;
          press(b);
        }
      });
      $("#sc-skip").addEventListener("click", () => solved(false));
      let over = false;
      function solved(ok) {
        if (over) return;
        over = true;
        const pts = ok ? Math.max(2, 10 - hints * 2 - mistakes) : 0;
        score += pts;
        S.recordAnswer(w, ok && hints === 0);
        if (!ok || hints > 0) wrongs.push(w);
        P.speakWord(w.word, "us");
        $$(".letter, #sc-hint, #sc-skip").forEach((x) => (x.disabled = true));
        const fb = $(".feedback");
        fb.hidden = false;
        fb.className = "feedback " + (ok ? "ok" : "no");
        fb.innerHTML =
          "<b>" + (ok ? "+" + pts + "점 🎉" : "정답은 " + esc(w.word)) + "</b>" +
          '<div class="muted">' + highlight(w.example, w.word) + "</div>" +
          '<button class="btn primary" id="sc-next">다음 ▶</button>';
        $("#sc-next").addEventListener("click", () => {
          r++;
          round();
        });
      }
    }
    round();
  }

  function gameOver(title, score, sub, isBest, review, again) {
    updateTopbar();
    render(
      '<section class="card result"><h2>' + esc(title) + '</h2><div class="score">' + esc(score) + "</div>" +
      (isBest ? '<p class="best">🏆 최고 기록 달성!</p>' : "") + '<p class="muted">' + esc(sub) + "</p>" +
      '<div class="row gap wrap"><button class="btn primary" id="g-again">다시 하기</button><button class="btn" data-go="games">다른 게임</button><button class="btn" data-go="home">🏠 홈</button></div>' +
      (review.length ? "<h3>복습할 단어</h3><ul class=\"wordlist\">" + review.map(rowHtml).join("") + "</ul>" : "") +
      "</section>"
    );
    $("#g-again").addEventListener("click", again);
  }

  // ---------- 라우팅 ----------
  const routes = { home: viewHome, daily: viewDaily, "daily-cards": viewDailyCards, words: viewWords, quiz: viewQuiz, games: viewGames, wrong: viewWrong, progress: viewProgress, "daily-list": viewDailyList };
  function route() {
    closeModal();
    const name = (location.hash || "#home").slice(1);
    (routes[name] || viewHome)();
    $$(".tabbar button").forEach((b) => b.classList.toggle("on", b.dataset.go === name));
  }
  window.addEventListener("hashchange", route);
  // 같은 해시를 다시 눌러도 화면이 새로 열리게
  document.addEventListener(
    "click",
    (e) => {
      const go = e.target.closest("[data-go]");
      if (go && location.hash.slice(1) === go.dataset.go) setTimeout(route, 0);
    },
    true
  );
  route();
})();
