// 지난주 학습·시험 결과를 모아 메일로 보낸다. (GitHub Actions 에서 매주 실행)
//
// 필요한 환경 변수 (GitHub 저장소 Settings → Secrets and variables → Actions)
//   FIREBASE_SERVICE_ACCOUNT  Firebase 서비스 계정 키(JSON 전체)
//   GMAIL_USER                보내는 Gmail 주소
//   GMAIL_APP_PASSWORD        그 Gmail 계정의 앱 비밀번호(16자리)
//   REPORT_TO                 받는 주소 (쉼표로 여러 개 가능)
// 선택: REPORT_WEEK=2026-11-23 (그 주 월요일) 로 특정 주를 보낼 수 있다. DRY_RUN=1 이면 메일 대신 화면에 출력.
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { globalThis: {} };
ctx.window = ctx.globalThis;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, "js/stats.js"), "utf8"), ctx);
const Stats = ctx.window.Stats;

// 단어 키 → 단어 (틀린 단어 표시용)
vm.runInContext(fs.readFileSync(path.join(root, "data/words.js"), "utf8"), ctx);
const meaningOf = {};
for (const s of ctx.window.WORD_SETS) for (const line of s.words) {
  const [w, , ko] = line.split("|");
  meaningOf[s.id + "::" + w] = w + " (" + ko + ")";
}

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const today = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
const week = process.env.REPORT_WEEK || Stats.shiftWeek(Stats.weekOf(today), -1);
const label = Stats.weekLabel(week);

async function loadUsers() {
  if (process.env.USERS_JSON) return JSON.parse(fs.readFileSync(process.env.USERS_JSON, "utf8")); // 테스트용
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  const snap = await getFirestore().collection("users").get();
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function buildReport(users) {
  const rows = users
    .map((u) => {
      let state = {};
      try {
        state = typeof u.state === "string" ? JSON.parse(u.state) : u.state || {};
      } catch (e) {}
      const s = Stats.weekStats(state, week);
      const name = (u.profile && (u.profile.name || u.profile.email)) || u.uid;
      const wrongWords = s.tests.length
        ? s.tests[s.tests.length - 1].wrong.slice(0, 10).map((k) => meaningOf[k] || k.split("::")[1])
        : [];
      return { name, email: (u.profile && u.profile.email) || "", s, wrongWords };
    })
    .sort((a, b) => b.s.answered - a.s.answered);

  const pct = (t) => (t ? Math.round((t.score / t.total) * 100) + "점" : "미응시");
  const th = 'style="padding:6px 8px;border-bottom:2px solid #ccd;text-align:left;white-space:nowrap"';
  const td = 'style="padding:6px 8px;border-bottom:1px solid #e3e7ef;vertical-align:top"';
  const html =
    `<div style="font-family:sans-serif;font-size:14px;color:#1d2433">` +
    `<h2 style="margin:0 0 4px">영단어 공부 주간 보고 (${label})</h2>` +
    `<p style="color:#6b7486;margin:0 0 12px">학생 ${rows.length}명 · 주는 월요일부터 일요일까지</p>` +
    `<table style="border-collapse:collapse;width:100%"><thead><tr>` +
    `<th ${th}>학생</th><th ${th}>공부한 날</th><th ${th}>새 단어</th><th ${th}>푼 문제</th><th ${th}>정답률</th><th ${th}>주간 시험</th><th ${th}>누적 단어</th></tr></thead><tbody>` +
    rows
      .map(
        (r) =>
          `<tr><td ${td}><b>${esc(r.name)}</b><br><span style="color:#6b7486;font-size:12px">${esc(r.email)}</span></td>` +
          `<td ${td}>${r.s.studyDays.length}일</td><td ${td}>${r.s.learned}</td><td ${td}>${r.s.answered}</td>` +
          `<td ${td}>${r.s.accuracy == null ? "-" : r.s.accuracy + "%"}</td>` +
          `<td ${td}>${pct(r.s.best)}${r.s.tests.length > 1 ? ` (${r.s.tests.length}회)` : ""}` +
          (r.wrongWords.length ? `<br><span style="color:#6b7486;font-size:12px">틀린 단어: ${esc(r.wrongWords.join(", "))}</span>` : "") +
          `</td><td ${td}>${r.s.totalLearned}</td></tr>`
      )
      .join("") +
    `</tbody></table></div>`;
  const text =
    `영단어 공부 주간 보고 (${label})\n\n` +
    rows
      .map((r) => `${r.name}: 공부 ${r.s.studyDays.length}일, 새 단어 ${r.s.learned}, 문제 ${r.s.answered}, 정답률 ${r.s.accuracy == null ? "-" : r.s.accuracy + "%"}, 시험 ${pct(r.s.best)}`)
      .join("\n");
  return { subject: `[영단어 공부] 주간 보고 ${label}`, html, text };
}

const users = await loadUsers();
const report = buildReport(users);

if (process.env.DRY_RUN) {
  console.log(report.subject + "\n\n" + report.text);
  fs.writeFileSync("weekly-report.html", report.html);
} else {
  const nodemailer = (await import("nodemailer")).default;
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  });
  await transport.sendMail({ from: `영단어 공부 <${process.env.GMAIL_USER}>`, to: process.env.REPORT_TO, subject: report.subject, html: report.html, text: report.text });
  console.log("sent", report.subject, "users:", users.length);
}
