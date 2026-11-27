/*
 * 발음 기능
 * - 발음기호(IPA)와 원어민 녹음: Free Dictionary API (https://dictionaryapi.dev, Wiktionary 기반)
 * - 녹음이 없거나 오프라인이면 브라우저 내장 음성 합성(SpeechSynthesis)으로 읽어 준다
 */
(function () {
  "use strict";

  const API = "https://api.dictionaryapi.dev/api/v2/entries/en/";
  const CACHE_KEY = "vocab-dict-cache-v1";
  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch (e) {
    cache = {};
  }
  const inflight = {};

  function saveCache() {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch (e) {
      /* 용량 초과 시 캐시 비우기 */
      cache = {};
    }
  }

  // 사전 정보: { ipaUS, ipaUK, ipa, audioUS, audioUK, audio, defs:[{pos, def, example}] }
  function lookup(word) {
    const w = word.toLowerCase();
    if (cache[w]) return Promise.resolve(cache[w]);
    if (inflight[w]) return inflight[w];
    inflight[w] = fetch(API + encodeURIComponent(w))
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const info = parse(Array.isArray(data) ? data : []);
        cache[w] = info;
        saveCache();
        return info;
      })
      .catch(() => ({ offline: true, defs: [] }))
      .finally(() => delete inflight[w]);
    return inflight[w];
  }

  function parse(entries) {
    const info = { ipa: "", ipaUS: "", ipaUK: "", audio: "", audioUS: "", audioUK: "", defs: [] };
    entries.forEach((e) => {
      if (!info.ipa && e.phonetic) info.ipa = e.phonetic;
      (e.phonetics || []).forEach((p) => {
        const a = p.audio || "";
        const isUS = /-us\.mp3$/i.test(a);
        const isUK = /-(uk|gb)\.mp3$/i.test(a);
        if (p.text && !info.ipa) info.ipa = p.text;
        if (isUS) {
          info.audioUS = info.audioUS || a;
          if (p.text) info.ipaUS = info.ipaUS || p.text;
        } else if (isUK) {
          info.audioUK = info.audioUK || a;
          if (p.text) info.ipaUK = info.ipaUK || p.text;
        } else if (a && !info.audio) info.audio = a;
      });
      (e.meanings || []).forEach((m) => {
        (m.definitions || []).slice(0, 2).forEach((d) => {
          if (info.defs.length < 4) info.defs.push({ pos: m.partOfSpeech, def: d.definition, example: d.example || "" });
        });
      });
    });
    return info;
  }

  // ---- 음성 합성 ----
  let voices = [];
  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    voices = speechSynthesis.getVoices();
  }
  if ("speechSynthesis" in window) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }

  function tts(text, accent, rate) {
    if (!("speechSynthesis" in window)) return false;
    const lang = accent === "uk" ? "en-GB" : "en-US";
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = rate || 0.9;
    const v =
      voices.find((v) => v.lang === lang) ||
      voices.find((v) => v.lang && v.lang.replace("_", "-").startsWith(lang)) ||
      voices.find((v) => v.lang && v.lang.startsWith("en"));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
    return true;
  }

  let audioEl = null;
  // accent: "us" | "uk". 원어민 녹음이 있으면 녹음을, 없으면 음성 합성을 쓴다.
  function speakWord(word, accent) {
    accent = accent || "us";
    const info = cache[word.toLowerCase()];
    const url = info && (accent === "uk" ? info.audioUK : info.audioUS);
    if (url) {
      try {
        if (audioEl) audioEl.pause();
        audioEl = new Audio(url);
        audioEl.play().catch(() => tts(word, accent));
        return;
      } catch (e) {
        /* 녹음 재생 실패 시 아래 음성 합성 */
      }
    }
    tts(word, accent);
    // 다음 재생 때 녹음을 쓸 수 있도록 미리 조회
    if (!info) lookup(word);
  }

  function speakSentence(text, accent) {
    tts(text, accent || "us", 0.85);
  }

  function speakSlow(word) {
    tts(word, "us", 0.5);
  }

  window.Pronounce = { lookup, speakWord, speakSentence, speakSlow, hasTTS: "speechSynthesis" in window };
})();
