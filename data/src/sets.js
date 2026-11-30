/*
 * 단어장 정의
 * 각 세트의 단어는 data/src/<세트>-<번호>.js 에서 addWords()로 추가합니다.
 * 형식: "영단어|품사|뜻|예문|예문 해석|동의어(쉼표 구분)|반의어(쉼표 구분)"
 * 품사: n. v. adj. adv. prep. conj.
 * 단어, 예문, 해석은 특정 교재를 옮긴 것이 아니라 이 프로젝트에서 직접 고르고 작성했습니다.
 * 수정한 뒤에는 npm run build 로 data/words.js 를 다시 만드세요.
 */
window.WORD_SETS = [
  { id: "middle", name: "중학 필수", desc: "중2~3·고입 수준 핵심 어휘", words: [] },
  { id: "high", name: "고교 필수", desc: "고등 내신·수능 독해 핵심 어휘", words: [] },
  { id: "suneung", name: "수능", desc: "수능 영어 독해·듣기 빈출 어휘", words: [] },
  { id: "toeic", name: "토익", desc: "비즈니스·사무·여행 빈출 어휘", words: [] },
  { id: "teps", name: "텝스", desc: "텝스 어휘·독해 고급 어휘", words: [] },
  { id: "toefl", name: "토플", desc: "대학 강의·학술 지문 어휘", words: [] },
  { id: "global", name: "IELTS·SAT·GRE", desc: "해외 영어시험 고급·학술 어휘", words: [] },
];
function addWords(setId, lines) {
  const set = window.WORD_SETS.find((s) => s.id === setId);
  set.words.push.apply(set.words, lines);
}
