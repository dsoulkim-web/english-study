/*
 * 주간 학습·시험 결과 메일 (EmailJS REST API)
 * 한 주가 끝난 뒤 앱을 처음 열면 지난주 결과를 자동으로 보낸다. 보낸 주는 기록해 두어 두 번 보내지 않는다.
 */
(function () {
  "use strict";

  const S = window.Store;
  const St = window.Stats;
  const cfg = window.EMAIL_CONFIG || {};
  const Report = { enabled: !!(cfg.serviceId && cfg.templateId && cfg.publicKey) };
  window.Report = Report;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pct = (t) => (t ? Math.round((t.score / t.total) * 100) + "점" : "미응시");

  function build(week) {
    const st = S.state;
    const s = St.weekStats(st, week);
    const name = st.studentName || "학생";
    const last = s.tests[s.tests.length - 1];
    const wrong = last ? last.wrong.map((k) => S.wordByKey[k]).filter(Boolean).map((w) => w.word + " (" + w.meaning + ")") : [];
    const days = St.weekDays(week);
    const dayNames = ["월", "화", "수", "목", "금", "토", "일"];
    const studied = days.map((d, i) => (s.studyDays.includes(d) ? dayNames[i] : null)).filter(Boolean);
    const sets = S.sets.map((x) => x.name + " " + S.learnedWords(x.id).length + "/" + x.words.length).join(", ");
    const rows = [
      ["공부한 날", s.studyDays.length + "일" + (studied.length ? " (" + studied.join(" ") + ")" : "")],
      ["새로 배운 단어", s.learned + "개"],
      ["푼 문제", s.answered + "문제"],
      ["정답률", s.accuracy == null ? "-" : s.accuracy + "%"],
      ["주간 시험", pct(s.best) + (s.tests.length > 1 ? " (" + s.tests.length + "회 응시, 최고 점수)" : "")],
      ["시험에서 틀린 단어", wrong.length ? wrong.join(", ") : "-"],
      ["오답 노트에 남은 단어", s.wrongNow + "개"],
      ["누적 학습 단어", s.totalLearned + "개 (" + sets + ")"],
    ];
    const text = name + " 학생 · " + s.label + "\n\n" + rows.map((r) => "- " + r[0] + ": " + r[1]).join("\n");
    const html =
      '<div style="font-family:sans-serif;font-size:14px;color:#1d2433">' +
      '<h2 style="margin:0 0 8px">' + esc(name) + " 학생 주간 보고 (" + esc(s.label) + ")</h2>" +
      '<table style="border-collapse:collapse">' +
      rows.map((r) => '<tr><td style="padding:6px 12px 6px 0;color:#6b7486;white-space:nowrap;vertical-align:top">' + esc(r[0]) + '</td><td style="padding:6px 0">' + esc(r[1]) + "</td></tr>").join("") +
      "</table></div>";
    return { subject: "[영단어 공부] " + name + " 주간 보고 " + s.label, text, html, stats: s };
  }

  async function send(week) {
    const r = build(week);
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: cfg.serviceId,
        template_id: cfg.templateId,
        user_id: cfg.publicKey,
        template_params: { subject: r.subject, student: S.state.studentName || "학생", week: r.stats.label, report_text: r.text, report_html: r.html },
      }),
    });
    if (!res.ok) throw new Error((await res.text()) || "HTTP " + res.status);
    S.state.reportsSent = S.state.reportsSent || {};
    S.state.reportsSent[week] = new Date().toISOString();
    S.save();
    return r;
  }

  // 지난 4주 가운데 공부했는데 아직 안 보낸 주를 보낸다 (오래된 주부터)
  async function sendPending() {
    if (!Report.enabled || !navigator.onLine) return [];
    const sent = S.state.reportsSent || {};
    const cur = St.weekOf(S.today());
    const first = S.state.firstUse || S.today();
    const done = [];
    for (let k = 4; k >= 1; k--) {
      const w = St.shiftWeek(cur, -k);
      if (sent[w] || St.shiftWeek(w, 1) <= St.weekOf(first)) continue; // 앱을 쓰기 전 주는 건너뜀
      const s = St.weekStats(S.state, w);
      if (!s.answered && !s.tests.length && !s.learned) continue;
      try {
        await send(w);
        done.push(w);
      } catch (e) {
        Report.lastError = e.message;
        break;
      }
    }
    return done;
  }

  Report.build = build;
  Report.send = send;
  Report.sendPending = sendPending;

  if (!S.state.firstUse) {
    S.state.firstUse = S.today();
    S.save();
  }
  if (Report.enabled) {
    setTimeout(() => {
      sendPending().then((weeks) => {
        if (weeks.length) window.dispatchEvent(new CustomEvent("report-sent", { detail: weeks }));
      });
    }, 2000);
  }
})();
