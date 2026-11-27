// 빌드 스크립트
// 1) CMU 발음 사전으로 단어별 발음기호(IPA)를 만들어 data/ipa.js 에 저장
// 2) claude.ai 아티팩트용 단일 페이지(dist/artifact/index.html + words.json) 생성
//
// 사용법: npm install && npm run build
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dictionary as cmu } from "cmu-pronouncing-dictionary";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const SRC = "data/src";

// ---- 단어 데이터 읽기 ----
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read(`${SRC}/sets.js`), ctx);
ctx.addWords = ctx.window.addWords || ctx.addWords;
const parts = fs
  .readdirSync(path.join(root, SRC))
  .filter((f) => f !== "sets.js" && f.endsWith(".js"))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
for (const f of parts) vm.runInContext(read(`${SRC}/${f}`), ctx, { filename: f });
const sets = ctx.window.WORD_SETS;

// ---- 검사: 형식, 세트 안 중복 ----
let problems = 0;
const seen = new Map();
for (const s of sets) {
  for (const line of s.words) {
    const parts = line.split("|");
    if (parts.length !== 7 || parts.slice(0, 5).some((x) => !x.trim())) {
      console.error(`[형식 오류] ${s.id}: ${line}`);
      problems++;
    }
    const w = parts[0];
    if (seen.has(w)) {
      console.error(`[중복] ${w}: ${seen.get(w)}, ${s.id}`);
      problems++;
    } else seen.set(w, s.id);
  }
}
if (problems) {
  console.error(`문제 ${problems}건. 고친 뒤 다시 빌드하세요.`);
  process.exit(1);
}

// ---- ARPAbet -> IPA ----
const V = {
  AA: "ɑ", AE: "æ", AH: "ʌ", AO: "ɔ", AW: "aʊ", AY: "aɪ", EH: "ɛ", ER: "ɝ", EY: "eɪ",
  IH: "ɪ", IY: "i", OW: "oʊ", OY: "ɔɪ", UH: "ʊ", UW: "u",
};
const C = {
  B: "b", CH: "tʃ", D: "d", DH: "ð", F: "f", G: "ɡ", HH: "h", JH: "dʒ", K: "k", L: "l", M: "m",
  N: "n", NG: "ŋ", P: "p", R: "r", S: "s", SH: "ʃ", T: "t", TH: "θ", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ",
};
// 음절 첫소리로 올 수 있는 자음 묶음 (강세 기호 위치를 정할 때 사용)
const ONSETS = new Set(
  ("b d f g hh k l m n p r s t v w y z ch jh sh th dh zh " +
    "p-l p-r b-l b-r t-r d-r k-l k-r g-l g-r f-l f-r th-r sh-r s-p s-t s-k s-m s-n s-l s-w t-w d-w k-w g-w th-w " +
    "s-p-l s-p-r s-t-r s-k-r s-k-w p-y b-y k-y g-y f-y v-y m-y hh-y s-k-y")
    .split(" ")
    .map((x) => x.toUpperCase().replace(/-/g, " "))
);

function toIpa(arpa) {
  const ph = arpa.split(" ");
  const out = [];
  for (let i = 0; i < ph.length; i++) {
    const m = ph[i].match(/^([A-Z]+)([012])?$/);
    const base = m[1];
    const stress = m[2];
    if (V[base]) {
      let v = V[base];
      if (base === "AH" && stress === "0") v = "ə";
      if (base === "ER" && stress === "0") v = "ər";
      else if (base === "ER") v = "ɜːr";
      if (base === "IY" && stress === "0" && i === ph.length - 1) v = "i";
      if (stress === "1" || stress === "2") {
        // 앞쪽 자음 중 가능한 가장 긴 첫소리 앞에 강세 기호를 넣는다
        let j = out.length;
        let k = i;
        const cons = [];
        while (k > 0 && C[ph[k - 1]]) {
          cons.unshift(ph[k - 1]);
          k--;
        }
        let take = 0;
        for (let n = Math.min(3, cons.length); n > 0; n--) {
          if (ONSETS.has(cons.slice(cons.length - n).join(" "))) {
            take = n;
            break;
          }
        }
        j = out.length - take;
        out.splice(j, 0, stress === "1" ? "ˈ" : "ˌ");
      }
      out.push(v);
    } else if (C[base]) out.push(C[base]);
  }
  // 1음절 단어는 강세 표시를 생략
  const syl = ph.filter((p) => /[012]$/.test(p)).length;
  let s = out.join("");
  if (syl <= 1) s = s.replace(/[ˈˌ]/g, "");
  return s;
}

const ipa = {};
let missing = [];
for (const s of sets) {
  for (const line of s.words) {
    const w = line.split("|")[0].toLowerCase();
    const parts = w.split(/[\s-]+/);
    const prons = parts.map((p) => cmu[p]);
    if (prons.every(Boolean)) ipa[w] = prons.map(toIpa).join(" ");
    else missing.push(w);
  }
}
fs.writeFileSync(
  path.join(root, "data/words.js"),
  "/* 자동 생성 파일: data/src 를 고친 뒤 npm run build 로 다시 만드세요.\n" +
    " * 발음기호는 CMU Pronouncing Dictionary 기반 미국식 발음입니다. */\n" +
    "window.WORD_SETS = " + JSON.stringify(sets) + ";\n" +
    "window.WORD_IPA = " + JSON.stringify(ipa) + ";\n"
);

// ---- 아티팩트용 페이지 ----
const html = read("index.html");
const body = html
  .slice(html.indexOf("<body>") + 6, html.indexOf("</body>"))
  .replace(/<script[^>]*>[\s\S]*?<\/script>\s*/g, "");
const css = read("css/style.css");
const appJs = ["js/stats.js", "js/store.js", "js/pronounce.js", "js/report.js", "js/app.js"].map(read).join("\n");
const page =
  `<title>영단어 공부</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>
${css}
</style>
${body.trim()}
<div id="boot" class="boot">단어장을 불러오는 중…</div>
<script>
function bootApp() {
${appJs}
}
fetch("words.json")
  .then(function (r) { return r.json(); })
  .then(function (d) {
    window.WORD_SETS = d.sets;
    window.WORD_IPA = d.ipa;
    document.getElementById("boot").remove();
    bootApp();
  })
  .catch(function () {
    document.getElementById("boot").textContent = "단어장을 불러오지 못했어요. 새로고침해 주세요.";
  });
</script>
`;
const out = path.join(root, "dist/artifact");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), page);
fs.writeFileSync(path.join(out, "words.json"), JSON.stringify({ sets, ipa }));

const total = sets.reduce((n, s) => n + s.words.length, 0);
console.log(sets.map((s) => `${s.name} ${s.words.length}`).join(", ") + ` | 합계 ${total}`);
console.log(`발음기호 ${Object.keys(ipa).length}개, 사전에 없음 ${missing.length}개` + (missing.length ? ": " + missing.slice(0, 40).join(", ") : ""));
