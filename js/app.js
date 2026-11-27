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

  function wordRegex(word) {
    const stem = word.length > 4 ? word.replace(/(e|y)$/, "") : word;
    return new RegExp("\\b(" + stem.replace(/[-]/g, "\\-") + "[a-z]*)\\b", "i");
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
      '<div class="ipa" data-ipa="' + esc(w.word) + '">발음기호 불러오는 중…</div></div>' +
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
      P.lookup(word).then((info) => {
        if (!el.isConnected) return;
        if (info.offline) {
          el.textContent = "발음기호를 불러오지 못했어요 (오프라인)";
          return;
        }
        const parts = [];
        if (info.ipaUS) parts.push("미 " + info.ipaUS);
        if (info.ipaUK) parts.push("영 " + info.ipaUK);
        if (!parts.length && info.ipa) parts.push(info.ipa);
        el.textContent = parts.length ? parts.join("   ") : "발음기호 정보 없음";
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
    const dailyLabel = d.done ? "오늘 학습 완료! 한 번 더 복습하기" : d.step === "quiz" ? "확인 퀴즈 이어서 하기" : "오늘의 " + S.DAILY_COUNT + "단어 시작";

    render(
      '<section class="card hero">' +
      '<div class="hero-top"><div><div class="muted">오늘의 목표</div><h1>하루 ' + S.DAILY_COUNT + "단어</h1></div>" +
      '<div class="ring" style="--p:' + (d.done ? 100 : 0) + '">' + (d.done ? "✓" : "0/" + S.DAILY_COUNT) + "</div></div>" +
      '<button class="btn primary big" data-go="daily">' + dailyLabel + "</button>" +
      '<div class="xpbar"><div style="width:' + Math.round((lv.cur / lv.need) * 100) + '%"></div></div>' +
      '<div class="muted tiny">Lv.' + lv.lv + " · 다음 레벨까지 " + (lv.need - lv.cur) + " XP · 연속 " + st.streak + "일째</div>" +
      "</section>" +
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
      '<button class="card tile" data-go="wrong"><span class="big-emoji">❗</span><b>오답 노트</b><span class="muted">' + wrongN + "개 다시 공부하기</span></button>" +
      '<button class="card tile" data-go="games"><span class="big-emoji">🎮</span><b>게임</b><span class="muted">짝 맞추기 · 스피드 · 퍼즐</span></button>' +
      '<button class="card tile" data-go="quiz"><span class="big-emoji">📝</span><b>퀴즈</b><span class="muted">뜻 · 듣기 · 철자 · 빈칸</span></button>' +
      '<button class="card tile" data-go="words"><span class="big-emoji">📚</span><b>단어장</b><span class="muted">발음·예문·유의어 보기</span></button>' +
      "</section>"
    );

    $$(".set-btn").forEach((b) =>
      b.addEventListener("click", () => {
        if (S.state.setId === b.dataset.set) return;
        const d = S.state.daily;
        if (d && d.date === S.today() && !d.done && d.step === "quiz" && !confirm("오늘 진행 중인 학습이 있어요. 단어장을 바꾸면 오늘 단어가 새로 정해져요. 바꿀까요?")) return;
        S.state.setId = b.dataset.set;
        S.save();
        viewHome();
      })
    );
  }

  // ---------- 오늘의 학습 ----------
  function viewDaily() {
    const d = S.getDaily();
    const words = d.keys.map((k) => S.wordByKey[k]).filter(Boolean);
    if (d.step === "quiz") return dailyQuiz(words);
    runFlashcards(words, {
      title: "오늘의 단어 · " + S.setById[d.setId].name,
      onDone: () => {
        d.step = "quiz";
        S.save();
        dailyQuiz(words);
      },
    });
  }

  function dailyQuiz(words) {
    const d = S.getDaily();
    runQuiz({
      title: "확인 퀴즈",
      words,
      modes: ["en2ko", "ko2en", "blank", "listen"],
      onDone: (res) => {
        S.completeDaily();
        resultScreen(res, {
          title: d.done ? "오늘의 학습 완료!" : "확인 퀴즈 끝!",
          extra: "오늘 " + words.length + "단어를 공부했어요. +50 XP",
          retry: res.wrong.length ? () => retryLoop(res.wrong) : null,
        });
      },
    });
  }

  // 틀린 단어는 다 맞힐 때까지 바로 다시
  function retryLoop(words) {
    runQuiz({
      title: "틀린 단어 다시 풀기",
      words,
      modes: ["en2ko", "ko2en", "spell"],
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
  const MODE_NAMES = { en2ko: "영어 → 뜻", ko2en: "뜻 → 영어", listen: "듣고 고르기", spell: "철자 쓰기", blank: "예문 빈칸" };

  function distractors(w, n, field) {
    const set = S.setById[w.setId].words;
    const same = set.filter((x) => x.word !== w.word && x.pos === w.pos && x[field] !== w[field]);
    const other = set.filter((x) => x.word !== w.word && x.pos !== w.pos && x[field] !== w[field]);
    const pool = sample(same, n);
    return pool.concat(sample(other, n - pool.length));
  }

  function makeQuestion(w, mode) {
    if (mode === "listen" && !P.hasTTS) mode = "en2ko";
    if (mode === "blank" && !wordRegex(w.word).test(w.example)) mode = "ko2en";
    if (mode === "spell") return { w, mode };
    const ko = mode === "en2ko" || mode === "listen";
    const field = ko ? "meaning" : "word";
    const opts = S.shuffle([w].concat(distractors(w, 3, field)));
    return { w, mode, opts, field };
  }

  function questionHtml(q) {
    const w = q.w;
    let prompt = "";
    if (q.mode === "en2ko") prompt = '<div class="word huge">' + esc(w.word) + "</div>" + sayButtons(w.word);
    else if (q.mode === "ko2en") prompt = '<div class="q-ko">' + esc(w.meaning) + ' <small class="pos">' + esc(w.pos) + "</small></div>";
    else if (q.mode === "listen") prompt = '<button class="btn listen" data-say="' + esc(w.word) + '" data-accent="us">🔊 다시 듣기</button><div class="muted">들리는 단어의 뜻을 고르세요</div>';
    else if (q.mode === "blank") {
      const blanked = esc(w.example).replace(wordRegex(w.word), "<span class=\"blank\">_____</span>");
      prompt = '<div class="q-blank">' + blanked + '</div><div class="muted">' + esc(w.exampleKo) + "</div>";
    } else if (q.mode === "spell") {
      prompt =
        '<div class="q-ko">' + esc(w.meaning) + ' <small class="pos">' + esc(w.pos) + "</small></div>" +
        '<div class="muted">힌트: ' + esc(w.word[0]) + " " + "_ ".repeat(w.word.length - 1) + "(" + w.word.length + "글자)</div>" +
        '<form class="spell-form"><input id="spell-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="영어 단어를 입력하세요"><button class="btn primary">확인</button></form>' +
        '<button class="link" id="spell-skip">모르겠어요</button>';
      return prompt;
    }
    return (
      prompt +
      '<div class="choices">' +
      q.opts.map((o, idx) => '<button class="choice" data-idx="' + idx + '"><span class="num">' + (idx + 1) + "</span>" + esc(o[q.field]) + "</button>").join("") +
      "</div>"
    );
  }

  /*
   * opts: { title, words, modes, onDone(result), timeLimit?, onAnswer? }
   * result: { correct, total, wrong:[word] }
   */
  function runQuiz(opts) {
    const order = S.shuffle(opts.words);
    let i = 0;
    let correct = 0;
    const wrong = [];
    let keyHandler = null;

    function next() {
      if (i >= order.length) {
        document.removeEventListener("keydown", keyHandler);
        return opts.onDone({ correct, total: order.length, wrong });
      }
      const mode = opts.modes[Math.floor(Math.random() * opts.modes.length)];
      const q = makeQuestion(order[i], mode);
      render(
        '<div class="run-head"><button class="link" data-go="home">✕ 그만하기</button><span>' + esc(opts.title) + " · " + MODE_NAMES[q.mode] + "</span><b>" + (i + 1) + " / " + order.length + "</b></div>" +
        '<div class="progress"><div style="width:' + Math.round((i / order.length) * 100) + '%"></div></div>' +
        '<section class="card quiz">' + questionHtml(q) + '<div class="feedback" hidden></div></section>'
      );
      if (q.mode === "listen" || q.mode === "en2ko") P.speakWord(q.w.word, "us");
      let answered = false;

      function finish(ok, picked) {
        if (answered) return;
        answered = true;
        S.recordAnswer(q.w, ok);
        updateTopbar();
        if (ok) correct++;
        else if (!wrong.includes(q.w)) wrong.push(q.w);
        if (q.opts) {
          $$(".choice").forEach((b, idx) => {
            b.disabled = true;
            if (q.opts[idx] === q.w) b.classList.add("right");
            else if (idx === picked) b.classList.add("bad");
          });
        }
        const fb = $(".feedback");
        fb.hidden = false;
        fb.className = "feedback " + (ok ? "ok" : "no");
        fb.innerHTML =
          "<b>" + (ok ? "정답! 🎉" : "아쉬워요 😢") + "</b>" +
          '<div class="fb-word"><button class="link" data-open="' + esc(S.keyOf(q.w)) + '">' + esc(q.w.word) + "</button> " + esc(q.w.meaning) + " " + sayButtons(q.w.word) + "</div>" +
          '<div class="muted">' + highlight(q.w.example, q.w.word) + "</div>" +
          '<button class="btn primary" id="q-next">다음 ▶</button>';
        if (!ok) P.speakWord(q.w.word, "us");
        $("#q-next").focus();
        $("#q-next").addEventListener("click", () => {
          i++;
          next();
        });
      }

      $$(".choice").forEach((b) =>
        b.addEventListener("click", () => {
          const idx = +b.dataset.idx;
          finish(q.opts[idx] === q.w, idx);
        })
      );
      const form = $(".spell-form");
      if (form) {
        const input = $("#spell-in");
        input.focus();
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const v = input.value.trim().toLowerCase();
          if (!v) return;
          input.disabled = true;
          const ok = v === q.w.word.toLowerCase();
          if (!ok) input.classList.add("bad");
          finish(ok);
        });
        $("#spell-skip").addEventListener("click", () => finish(false));
      }
      document.removeEventListener("keydown", keyHandler);
      keyHandler = (e) => {
        if (e.target.tagName === "INPUT") return;
        if (!answered && q.opts && /^[1-4]$/.test(e.key)) {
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
      (o.retry ? '<button class="btn primary" id="r-retry">틀린 ' + res.wrong.length + "개 다시 풀기</button>" : "") +
      '<button class="btn" data-go="games">🎮 게임하러 가기</button><button class="btn" data-go="home">🏠 홈</button></div>' +
      (res.wrong.length
        ? '<h3>틀린 단어 (오답 노트에 저장됨)</h3><ul class="wordlist">' + res.wrong.map(rowHtml).join("") + "</ul>"
        : "") +
      "</section>"
    );
    if (o.retry) $("#r-retry").addEventListener("click", o.retry);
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
    const modes = viewQuiz.modes || ["en2ko", "ko2en"];
    render(
      '<section class="card"><h2>퀴즈</h2>' +
      "<h3>범위</h3>" + sourcePicker(4) +
      "<h3>문제 유형 (여러 개 선택 가능)</h3>" +
      '<div class="seg wrap" id="modes">' +
      Object.keys(MODE_NAMES)
        .map((m) => '<button data-m="' + m + '" class="' + (modes.includes(m) ? "on" : "") + '">' + MODE_NAMES[m] + "</button>")
        .join("") +
      "</div>" +
      "<h3>문제 수</h3>" +
      '<div class="seg" id="qcount">' + [10, 20, 30].map((n) => '<button data-n="' + n + '" class="' + (n === (viewQuiz.n || 10) ? "on" : "") + '">' + n + "문제</button>").join("") + "</div>" +
      '<button class="btn primary big" id="q-start">퀴즈 시작</button>' +
      '<p class="muted tiny">틀린 단어는 자동으로 오답 노트에 저장되고, 오답 노트 단어를 연속 2번 맞히면 노트에서 빠져요.</p></section>'
    );
    bindSource();
    $("#modes").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      b.classList.toggle("on");
      if (!$$("#modes .on").length) b.classList.add("on");
    });
    $("#qcount").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      viewQuiz.n = +b.dataset.n;
      $$("#qcount button").forEach((x) => x.classList.toggle("on", x === b));
    });
    $("#q-start").addEventListener("click", () => {
      viewQuiz.modes = $$("#modes .on").map((b) => b.dataset.m);
      const words = sample(pickedWords(), viewQuiz.n || 10);
      runQuiz({
        title: "퀴즈",
        words,
        modes: viewQuiz.modes,
        onDone: (res) => resultScreen(res, { title: "퀴즈 결과", retry: res.wrong.length ? () => retryLoop(res.wrong) : null }),
      });
    });
  }

  // ---------- 오답 노트 ----------
  function viewWrong() {
    const words = S.wrongWords();
    render(
      '<section class="card"><h2>오답 노트</h2>' +
      '<p class="muted">퀴즈와 게임에서 틀린 단어가 모여요. 연속 2번 맞히면 졸업!</p>' +
      (words.length
        ? '<div class="row gap wrap"><button class="btn primary" id="wr-cards">📇 카드로 다시 보기</button><button class="btn primary" id="wr-quiz">📝 오답 퀴즈</button><button class="btn" id="wr-spell">✍️ 철자 연습</button></div>' +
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
      runFlashcards(sample(words, 20), { title: "오답 카드", onDone: () => quiz(["en2ko", "ko2en", "blank"]) })
    );
    $("#wr-quiz").addEventListener("click", () => quiz(["en2ko", "ko2en", "blank", "listen"]));
    $("#wr-spell").addEventListener("click", () => quiz(["spell"]));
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
      const q = makeQuestion(w, Math.random() < 0.5 ? "en2ko" : "ko2en");
      seen.push(w);
      const box = $("#sp-q");
      box.innerHTML = questionHtml(q);
      $$(".choice", box).forEach((b) =>
        b.addEventListener("click", () => {
          const ok = q.opts[+b.dataset.idx] === w;
          S.recordAnswer(w, ok);
          if (ok) {
            combo++;
            score += 10 + Math.min(combo - 1, 5) * 2;
            b.classList.add("right");
          } else {
            combo = 0;
            if (!wrongs.includes(w)) wrongs.push(w);
            b.classList.add("bad");
            $$(".choice", box)[q.opts.indexOf(w)].classList.add("right");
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
  const routes = { home: viewHome, daily: viewDaily, words: viewWords, quiz: viewQuiz, games: viewGames, wrong: viewWrong };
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
