/*
 * 로그인(Google)과 학습 기록 동기화 (Firebase Authentication + Cloud Firestore)
 * 기록은 users/{uid} 문서 하나에 저장한다. 설정이 비어 있으면 아무것도 하지 않는다.
 */
(function () {
  "use strict";

  const cfg = window.FIREBASE_CONFIG || {};
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const Cloud = { enabled: !!(cfg.apiKey && cfg.projectId), user: null, status: "" };
  window.Cloud = Cloud;
  if (!Cloud.enabled) return;

  const S = window.Store;
  const changed = () => window.dispatchEvent(new Event("cloud-change"));

  function load(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SDK + src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("load " + src));
      document.head.appendChild(s);
    });
  }

  let db = null;
  let auth = null;
  let timer = null;
  let ready = false; // 클라우드 기록을 받아 합친 뒤에만 올린다

  function summary(state) {
    const St = window.Stats;
    const w = St.weekStats(state, St.weekOf(S.today()));
    return { week: w.week, learned: w.learned, answered: w.answered, correct: w.correct, best: w.best ? w.best.score + "/" + w.best.total : null, totalLearned: w.totalLearned };
  }

  function push(now) {
    if (!Cloud.user || !ready) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const state = S.state;
      Cloud.status = "저장 중…";
      db.collection("users")
        .doc(Cloud.user.uid)
        .set({
          profile: { name: Cloud.user.displayName || "", email: Cloud.user.email || "" },
          state: JSON.stringify(state),
          summary: summary(state),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        })
        .then(() => {
          Cloud.status = "동기화됨";
        })
        .catch((e) => {
          Cloud.status = "저장 실패 (" + (e.code || e.message) + ")";
        });
    }, now === true ? 0 : 1500);
  }
  // 앱을 닫거나 다른 앱으로 넘어갈 때 기다리던 저장을 바로 보낸다
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && timer) push(true);
  });

  async function pull(user) {
    Cloud.status = "기록 불러오는 중…";
    changed();
    try {
      // 같은 기기에서 다른 학생이 쓰던 기록이 섞이지 않게
      if (S.state.owner && S.state.owner !== user.uid) S.reset();
      const snap = await db.collection("users").doc(user.uid).get();
      if (snap.exists && snap.data().state) S.merge(JSON.parse(snap.data().state));
      S.state.owner = user.uid;
      Cloud.status = "동기화됨";
    } catch (e) {
      Cloud.status = "불러오기 실패 (" + (e.code || e.message) + ")";
    }
    ready = true;
    push();
    changed();
  }

  Cloud.signIn = async function () {
    await Cloud.loaded;
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      await auth.signInWithPopup(provider);
    } catch (e) {
      // 팝업이 막히는 환경(일부 모바일 앱 내 브라우저)에서는 페이지 이동 방식으로
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") await auth.signInWithRedirect(provider);
      else throw e;
    }
  };
  Cloud.signOut = async function () {
    await Cloud.loaded;
    clearTimeout(timer);
    await auth.signOut();
    // 로그아웃하면 이 기기의 기록을 지운다 (계정에는 남아 있음)
    S.reset();
  };

  S.onSave(() => push());

  Cloud.loaded = load("firebase-app-compat.js")
    .then(() => Promise.all([load("firebase-auth-compat.js"), load("firebase-firestore-compat.js")]))
    .then(() => {
      firebase.initializeApp(cfg);
      auth = firebase.auth();
      db = firebase.firestore();
      auth.onAuthStateChanged((user) => {
        Cloud.user = user;
        ready = false;
        if (user) pull(user);
        else {
          Cloud.status = "";
          changed();
        }
      });
    })
    .catch(() => {
      Cloud.status = "로그인 서버에 연결할 수 없어요";
      changed();
    });
})();
