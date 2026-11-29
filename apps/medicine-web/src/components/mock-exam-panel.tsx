"use client";

import { ChatSenderProvider } from "@/components/chat-contact";
import { SkinQuestionChoices, SkinQuestionWorkspace, SkinQuestionSendIcon, SkinQuestionReferences } from "@/components/skin-question";
import { SkinPanel } from "@/components/skin-panel";
import { isConceptTheme } from "@/lib/themes";

import { correctAnswers, selectedAnswers, selectionHint, toggleSelection } from "@/lib/qbank-grading";
import { SessionRetryActions } from "./session-retry-actions";
import { sessionWrongIds } from "@/lib/qbank-session-results";
import Link from "next/link";
import { DocumentToolbar } from "@/components/document-toolbar";
import { QbankReferenceToolbar } from "@/components/qbank-reference-workspace";
import { ChatOptionalTools } from "@/components/chat-room";
import { ChatMockExamResult, ChatMockExamTools } from "@/components/chat-mock-exam";
import { QbankSessionClock } from "@/components/qbank-session-clock";
import { useSkinTheme } from "@/components/theme-provider";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Flag, Info } from "lucide-react";
import { PrivateQuestionImage } from "@/components/private-question-image";
import { compareMockSubjects, createMockExamSummary, gradeMockExam, mockQuestionSubject, type MockExamState } from "@/lib/mock-exam";
import { countsTowardPracticeStats } from "@/lib/practice-selection";
import { gradeTotals } from "@/lib/practice-statistics";
import { PracticeResultAchievement } from "@/components/practice-result-achievement";
import { elapsedAt, type QbankElapsedClock } from "@/lib/qbank-elapsed-time";
import { isRoundTimeUp, type QbankRunningRoundClock } from "@/lib/qbank-round-timer";
import { recordMockExam } from "@/lib/qbank-store";
import { qbankOptionForReading, qbankStemForReading } from "@/lib/ocr-paragraphs";
import type { QbankAnswer, QbankQuestion } from "@/lib/types";
import { RelatedTheoryLauncher } from "@/components/related-theory-launcher";
import { QbankCopyButton } from "@/components/qbank-copy-button";
import { QbankExplanation } from "@/components/qbank-explanation";
import { QbankReviewCardButton } from "@/components/qbank-review-card-button";
import { QbankTextSizeButton } from "@/components/qbank-text-size-button";
import { QbankMemoButton, QbankMemoPanel } from "@/components/qbank-question-memo";
import { qbankCombinedCopyText, qbankExplanationCopyText, qbankQuestionCopyText } from "@/lib/qbank-copy";
import { markQbankSkipped, qbankPassIndex, resolveQbankSkipped, type QbankSkipState } from "@/lib/qbank-skips";
import { QbankSkipButton, QbankSkippedNavigation, QbankSkipPassActions } from "@/components/qbank-skip-controls";

export function MockExamPanel({ questions, exam, sessionId, currentIndex, roundClock, elapsedClock, isRunning, onChange, onMove, skips, onSkipsChange }: {
  questions: Array<QbankQuestion & { practiceIds?: string[] }>; exam: MockExamState; sessionId: string; currentIndex: number; roundClock?: QbankRunningRoundClock;
  elapsedClock?: QbankElapsedClock;
  isRunning: (clock: QbankRunningRoundClock) => boolean;
  onChange: (state: MockExamState) => void; onMove: (index: number) => void;
  skips: QbankSkipState; onSkipsChange: (state: QbankSkipState) => void;
}) {
  const { theme } = useSkinTheme();
  const chatLayout = theme === "chat";
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  const [freshResultSession, setFreshResultSession] = useState<string>();
  const [memoQuestion, setMemoQuestion] = useState<string>();
  const submitting = useRef(false);
  const current = questions[currentIndex];
  const currentSubject = mockQuestionSubject(current);
  const displayedOptions = Object.keys(current.options) as QbankAnswer[];
  const finished = Boolean(exam.finishedAt);
  const result = exam.results?.find(r => r.questionId === current.id);
  const answered = questions.filter(q => exam.drafts[q.id]).length;
  const marked = questions.filter(q => exam.flaggedIds.includes(q.id)).length;
  const deadlineAt = roundClock?.deadlineAt;
  const countdown = roundClock !== undefined && !finished;
  const timeUp = Boolean(exam.finishedAt && isRoundTimeUp(deadlineAt, Date.parse(exam.finishedAt)));
  const clock = !roundClock || countdown ? <QbankSessionClock roundClock={roundClock} elapsedClock={elapsedClock} startedAt={exam.startedAt} finishedAt={exam.finishedAt} isRunning={isRunning} onExpire={finish} /> : null;
  const subjects = [...new Set(questions.map(mockQuestionSubject))].sort(compareMockSubjects);
  const scoredQuestions = finished ? questions.filter(countsTowardPracticeStats) : [];
  const scoredIds = new Set(scoredQuestions.map(question => question.id));
  const scoredResults = exam.results?.filter(row => scoredIds.has(row.questionId)) ?? [];
  const { correct, total: graded } = gradeTotals(scoredResults);
  const statsExcluded = questions.length - scoredQuestions.length;
  const statsUnanswered = scoredQuestions.filter(question => !exam.drafts[question.id]).length;
  const scoreSubjects = [...new Set(scoredQuestions.map(mockQuestionSubject))].sort(compareMockSubjects).map(subject => ({
    subject, ...gradeTotals(scoredResults.filter(result => result.specialty === subject)),
  }));
  const questionIds = questions.map(question => question.id);
  const previousIndex = qbankPassIndex(questionIds, currentIndex, finished ? { ...skips, reviewing: false } : skips, -1);
  const nextIndex = qbankPassIndex(questionIds, currentIndex, finished ? { ...skips, reviewing: false } : skips);

  const choose = useCallback((answer: QbankAnswer) => {
    if (!finished && !isRoundTimeUp(deadlineAt)) {
      const next = toggleSelection(current, exam.drafts[current.id], answer);
      const drafts = { ...exam.drafts };
      if (next) drafts[current.id] = next; else delete drafts[current.id];
      onChange({ ...exam, drafts });
      onSkipsChange(next ? resolveQbankSkipped(skips, current.id) : { ...skips, passComplete: false });
    }
  }, [current, deadlineAt, exam, finished, onChange, onSkipsChange, skips]);
  useEffect(() => {
    function keyDown(event: KeyboardEvent) {
      if (document.documentElement.dataset.highlighterMode && document.documentElement.dataset.highlighterMode !== "read") return;
      if (confirm || skips.passComplete || document.querySelector("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(event.target.tagName)))) return;
      if (!finished && /^[1-5]$/.test(event.key)) {
        const answer = "ABCDE"[Number(event.key) - 1] as QbankAnswer;
        if (current.options[answer] !== undefined) { event.preventDefault(); choose(answer); }
      } else if (event.key === "ArrowRight" && nextIndex >= 0) { event.preventDefault(); onMove(nextIndex); }
      else if (event.key === "ArrowLeft" && previousIndex >= 0) { event.preventDefault(); onMove(previousIndex); }
    }
    window.addEventListener("keydown", keyDown);
    return () => window.removeEventListener("keydown", keyDown);
  }, [choose, confirm, current, finished, onMove, nextIndex, previousIndex, skips.passComplete]);

  function finish() {
    if (submitting.current || finished) return;
    submitting.current = true;
    try {
      const results = gradeMockExam(questions, exam.drafts);
      const now = Date.now();
      const finishedAt = new Date(deadlineAt === undefined ? now : Math.min(now, deadlineAt)).toISOString();
      const durationMs = elapsedAt(elapsedClock, Date.parse(finishedAt));
      const summary = createMockExamSummary(exam.title, results, durationMs === undefined ? undefined : durationMs / 1000);
      const versions = new Map(questions.map(question => [question.id, question.practiceIds]));
      recordMockExam({ id: `mock-${sessionId}`, startedAt: exam.startedAt, completedAt: finishedAt, questionIds: questions.map(q => q.id), correct: summary.correct, total: summary.graded, mockExam: summary }, results.map(result => ({ ...result, versions: versions.get(result.questionId) })));
      setFreshResultSession(sessionId);
      onChange({ ...exam, finishedAt, results }); setConfirm(false);
    } catch { submitting.current = false; setError("결과를 저장하지 못했습니다. 저장 공간을 확인한 뒤 다시 제출해 주세요."); }
  }

  function moveToQuestion(index: number) {
    if (index < 0 || index >= questions.length) return;
    if (skips.passComplete) onSkipsChange({ ...skips, passComplete: false });
    onMove(index);
    if (finished) setReview(true);
    window.requestAnimationFrame(() => document.getElementById("mock-question")?.scrollIntoView({ block: "start" }));
  }
  function toggleFlag() {
    if (finished || isRoundTimeUp(deadlineAt)) return;
    onChange({ ...exam, flaggedIds: exam.flaggedIds.includes(current.id) ? exam.flaggedIds.filter(id => id !== current.id) : [...exam.flaggedIds, current.id] });
  }
  function clearAnswer() {
    if (finished || isRoundTimeUp(deadlineAt)) return;
    const drafts = { ...exam.drafts };
    delete drafts[current.id];
    onChange({ ...exam, drafts });
  }
  function requestSubmit() {
    setError("");
    setConfirm(true);
  }

  function advance() {
    if (!finished && isRoundTimeUp(deadlineAt)) return;
    const state = exam.drafts[current.id] && !finished ? resolveQbankSkipped(skips, current.id) : skips;
    if (nextIndex >= 0) {
      onSkipsChange({ ...state, passComplete: false });
      onMove(nextIndex);
    } else if (!finished && state.ids.length) onSkipsChange({ ...state, passComplete: true });
    else if (!finished) requestSubmit();
  }
  function skip() {
    if (finished || isRoundTimeUp(deadlineAt)) return;
    const state = markQbankSkipped(skips, current.id);
    const index = qbankPassIndex(questionIds, currentIndex, state);
    onSkipsChange({ ...state, passComplete: index < 0 });
    if (index >= 0) onMove(index);
  }
  function reviewSkipped() {
    const index = questionIds.findIndex(id => skips.ids.includes(id));
    if (index < 0 || finished) return;
    setConfirm(false);
    onSkipsChange({ ...skips, reviewing: true, passComplete: false });
    onMove(index);
  }
  function showAll() { onSkipsChange({ ...skips, reviewing: false, passComplete: false }); }

  const sheet = <SkinPanel id="mock-answer-sheet" className="surface min-w-0 p-4 sm:p-5" label="모의고사 답안표" title="모의고사 답안표" ordinal={1}>
    <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">답안표</h2><span className="text-xs text-slate-500">{answered}/{questions.length} 응답 · 보류 {marked}</span></div>
    <p className="mt-2 text-xs leading-5 text-slate-500">{finished ? "문항을 누르면 해설을 확인합니다. 정답은 초록색, 오답은 빨간색입니다." : "번호를 눌러 이동 · 파랑: 응답 · 주황 테두리: 보류"}</p>
    {subjects.map(subject => <div key={subject} className="mt-4"><h3 className="mb-2 text-xs font-semibold text-slate-600">{subject}</h3><div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-5">{questions.map((q, index) => {
      if (mockQuestionSubject(q) !== subject) return null;
      const r = exam.results?.find(item => item.questionId === q.id);
      const flagged = exam.flaggedIds.includes(q.id);
      const skipped = !finished && skips.ids.includes(q.id);
      const chosen = exam.drafts[q.id];
      return <button key={q.id} type="button" aria-current={index === currentIndex ? "step" : undefined} aria-label={`${index + 1}번 ${subject}, ${chosen ? `${chosen} 선택` : "미응답"}${skipped ? ", 건너뜀" : ""}${flagged ? ", 보류" : ""}${finished ? r?.correct === null ? ", 채점 제외" : r?.correct ? ", 정답" : ", 오답" : ""}`} onClick={() => moveToQuestion(index)} className={`min-h-11 rounded-md border px-1 py-1 text-xs tabular-nums ${flagged ? "border-amber-500" : "border-slate-200"} ${finished ? r?.correct === null ? "bg-slate-100 text-slate-500" : r?.correct ? "bg-teal-100 text-teal-900" : "bg-rose-100 text-rose-900" : skipped ? "bg-amber-50 text-amber-900" : chosen ? "bg-blue-50 text-blue-900" : "bg-white text-slate-500"} ${index === currentIndex ? "ring-2 ring-teal-600 ring-offset-1" : ""}`}><span className="block font-semibold">{index + 1}{flagged ? " ·" : ""}</span><span className="block">{skipped ? "건너뜀" : selectedAnswers(chosen).join(", ") || "—"}</span></button>;
    })}</div></div>)}
  </SkinPanel>;

  return <div className={chatLayout ? "chat-mock-exam" : theme === "notebook" ? "notebook-mock-exam space-y-5" : theme === "pixel" ? "pixel-mock-exam space-y-5" : "space-y-5"}>
    {chatLayout ? <ChatMockExamTools questions={questions} exam={exam} currentIndex={currentIndex} answered={answered} marked={marked} skippedIds={skips.ids} clock={clock} countdown={countdown} timeUp={timeUp} confirm={confirm} error={error} onMove={moveToQuestion} onToggleFlag={toggleFlag} onClearAnswer={clearAnswer} onRequestSubmit={requestSubmit} onCancelSubmit={() => setConfirm(false)} onFinish={finish} /> : <SkinPanel id="qbank-mock-overview" className="surface flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5" title="시험 정보" ordinal={1}><div><p className="text-xs font-medium text-teal-700">실전 모의고사{timeUp ? " · 제한시간 종료" : finished ? " · 제출 완료" : ""}</p><h1 className="mt-1 text-xl font-semibold">{exam.title}</h1>{clock && <p className="mt-1 text-xs text-slate-500">{countdown ? "남은 시간" : finished ? "총 경과시간" : "시작 후 경과시간"} {clock}{!countdown && (elapsedClock ? " · 중단 시간 제외" : " · 이전 기록: 중단 시간 포함")}</p>}</div><div className="qbank-mock-actions flex flex-wrap gap-2"><QbankReferenceToolbar /><a className="secondary-action" href="#mock-answer-sheet">답안표</a><Link className="secondary-action" href="/review/qbank">{finished ? "문제은행" : "나중에 이어풀기"}</Link>{!finished && <button type="button" className="primary-action" onClick={requestSubmit}>시험 종료</button>}{finished && <Link className="primary-action" href="/review/qbank/stats">학습 통계</Link>}</div></SkinPanel>}
    {error && (!chatLayout || !confirm) && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {finished && <PracticeResultAchievement key={sessionId} sessionId={`mock-${sessionId}`} fresh={freshResultSession === sessionId} />}
    {!chatLayout && confirm && !finished && <section role="region" aria-label="제출 확인" className="rounded-xl border border-amber-300 bg-amber-50 p-5"><h2 className="font-semibold">답안을 제출하고 채점할까요?</h2><p className="mt-2 text-sm">미응답 {questions.length - answered}문항 · 보류 {marked}문항 · 건너뜀 {skips.ids.length}문항입니다. 전원 정답 문항을 제외한 채점 가능한 미응답은 오답으로 처리되며 제출 후 답을 바꿀 수 없습니다.</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" className="primary-action" onClick={finish}>제출하고 채점</button><button type="button" className="secondary-action" onClick={() => setConfirm(false)}>계속 풀기</button></div></section>}
    {finished && (chatLayout ? <ChatMockExamResult subject={currentSubject} correct={correct} graded={graded} unanswered={statsUnanswered} omitted={scoredQuestions.length - graded} scores={scoreSubjects} review={review} onToggleReview={() => setReview(!review)}><SessionRetryActions ids={sessionWrongIds(exam.results ?? [])} /></ChatMockExamResult> : <SkinPanel className="surface p-6" title="채점 결과" ordinal={2}>
      <p className="text-sm text-slate-500">모의고사 결과</p>
      <p className="mt-2 text-3xl font-bold">{correct} / {graded} <span className="text-lg font-medium text-teal-700">{graded ? Math.round(correct / graded * 100) : 0}%</span></p>
      <p className="mt-2 text-xs text-slate-500">미응답 {statsUnanswered}문항 · 채점 제외 {scoredQuestions.length - graded}문항</p>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{scoreSubjects.map(({ subject, correct, total }) => <div key={subject} className="rounded-lg bg-slate-50 p-3 text-sm"><span className="block text-slate-500">{subject}</span><span className="font-semibold">{correct}/{total}</span></div>)}</div>
      <button type="button" className="secondary-action mt-4" onClick={() => setReview(!review)}>{review ? "해설 접기" : "문제·해설 확인"}</button>
      <div className="mt-3"><SessionRetryActions ids={sessionWrongIds(exam.results ?? [])} /></div>
    </SkinPanel>)}
    {finished && statsExcluded > 0 && <p className="px-2 text-sm text-slate-500">기타 분과 {statsExcluded}문항은 연습용이며 성적 통계에서 제외됩니다.</p>}
    <div className={chatLayout ? "chat-mock-layout" : theme === "notebook" ? "notebook-mock-layout" : theme === "pixel" ? "pixel-mock-layout" : "grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]"}>
      {(!finished || review) && <ChatSenderProvider name={currentSubject}><article data-highlight-document={`qbank:${current.id}`} id="mock-question" className="skin-q-article surface min-w-0 scroll-mt-20 p-5 sm:p-7">
        {!chatLayout && <DocumentToolbar title={`${currentIndex + 1}번 · ${currentSubject}`} className="document-toolbar--inset" metadata={<><span>{current.questionType}</span><span className="qbank-session-position">{currentIndex + 1} / {questions.length}</span></>}>
          {!finished && <button type="button" aria-pressed={exam.flaggedIds.includes(current.id)} className="secondary-action" onClick={toggleFlag}><Flag className="h-4 w-4" />{exam.flaggedIds.includes(current.id) ? "보류 해제" : "보류"}</button>}
          <QbankTextSizeButton />
          <details className="relative"><summary className="secondary-action h-9 w-9 cursor-pointer list-none !px-0" aria-label="문제 ID 보기" title="문제 ID 보기"><Info className="h-4 w-4" /></summary><div className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"><p className="break-all text-xs text-slate-600">{current.id}</p></div></details>
          <QbankMemoButton questionId={current.id} open={memoQuestion === current.id} onToggle={() => setMemoQuestion(previous => previous === current.id ? undefined : current.id)} panelId="mock-personal-memo" />
        </DocumentToolbar>}
        {chatLayout && <ChatOptionalTools><QbankMemoButton questionId={current.id} open={memoQuestion === current.id} onToggle={() => setMemoQuestion(previous => previous === current.id ? undefined : current.id)} panelId="mock-personal-memo" /></ChatOptionalTools>}
        {memoQuestion === current.id && <QbankMemoPanel key={current.id} questionId={current.id} panelId="mock-personal-memo" onClose={() => setMemoQuestion(undefined)} />}
        {!chatLayout && !finished && (skips.ids.length > 0 || skips.reviewing) && <div className="qbank-mock-progress mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500"><QbankSkippedNavigation questions={questions} state={skips} currentIndex={currentIndex} onMove={moveToQuestion} onReview={reviewSkipped} onShowAll={showAll} /></div>}
        <SkinQuestionWorkspace questionId={current.id} mode="mock" sourceTitle={currentSubject} number={currentIndex + 1} total={questions.length} choicesCount={displayedOptions.length} submitted={finished} hint={selectionHint(current)} correct={finished ? result?.correct ?? null : null}
          progressTools={!finished && <QbankSkippedNavigation questions={questions} state={skips} currentIndex={currentIndex} onMove={moveToQuestion} onReview={reviewSkipped} onShowAll={showAll} chatOnly />}
          answerText={selectedAnswers(exam.drafts[current.id]).map(key => `${key}. ${qbankOptionForReading(current, key, true)}`).join("\n")}
          question={<div className="qbank-question-content"><p data-highlight-block="question" className="mt-5 whitespace-pre-line text-[15px] leading-7"><span className="qbank-reading-text">{qbankStemForReading(current, true)}</span></p>{current.figures?.map((figure, i) => <figure key={figure.path} className="mt-4"><PrivateQuestionImage path={figure.path} alt={figure.alt} /><figcaption className="text-xs text-slate-500">{figure.caption ?? `그림 ${i + 1}`}</figcaption></figure>)}</div>}
          choices={<><SkinQuestionChoices disabled={finished} onSelect={choose} choices={displayedOptions.map(key => ({key, label:key, text:qbankOptionForReading(current, key, true), selected:selectedAnswers(exam.drafts[current.id]).includes(key), correct:finished && correctAnswers(current).includes(key), wrong:finished && result?.correct === false && selectedAnswers(exam.drafts[current.id]).includes(key) && !correctAnswers(current).includes(key)}))} />{!chatLayout && !finished && exam.drafts[current.id] && <button type="button" className="mt-3 text-xs text-slate-500 underline" onClick={clearAnswer}>답 선택 지우기</button>}</>}
          copy={<QbankCopyButton key={`question:${current.id}`} text={qbankQuestionCopyText(current, displayedOptions, "source")} label="문제와 보기 텍스트 복사" title="문제와 보기 텍스트 복사 · 이미지는 제외" iconOnly />}
          response={finished && <section className="qbank-feedback mt-6 rounded-lg bg-slate-50 p-4">
            <h2 className="qbank-feedback-status font-semibold"><span className="qbank-reading-text">{result?.correct === null ? "채점 제외" : current.gradingMode === "all-credit" ? "전원 정답 처리 · 조건/보기 불완전" : result?.correct ? "정답" : `오답 · 정답 ${(result?.correctAnswers ?? correctAnswers(current)).join(", ")}`}</span></h2>
            <QbankExplanation text={current.explanation} question={current} reflow />
            <SkinQuestionReferences key={current.id} available={Boolean(current.evidenceReferences?.some(ref => ref.url.startsWith("https://")) || (current.questionBank === "practice" && (current.relatedDocuments?.length || current.relatedDiseaseSlugs.length || current.relatedCcSlugs.length)))}>
            <div className="qbank-feedback-links">{current.evidenceReferences?.filter(ref => ref.url.startsWith("https://")).map(ref => <a key={ref.url} className="text-xs text-teal-700 underline" target="_blank" rel="noopener noreferrer" href={ref.url}>{ref.title}</a>)}</div>
            <RelatedTheoryLauncher key={current.id} question={current} />
            </SkinQuestionReferences>
            <div className="mt-3"><QbankReviewCardButton key={current.id} question={current} /></div>
            <ChatOptionalTools className="qbank-feedback-tools mt-3 flex flex-wrap justify-end gap-1.5 border-t border-slate-200 pt-2"><QbankCopyButton key={`explanation:${current.id}`} text={qbankExplanationCopyText(current, displayedOptions, "source")} label="해설 복사" /><QbankCopyButton key={`both:${current.id}`} text={qbankCombinedCopyText(current, displayedOptions, "source")} label="문제+해설 복사" title="문제와 보기 및 해설 텍스트 복사 · 이미지는 제외" /></ChatOptionalTools>
            {nextIndex >= 0 && <div className="qbank-feedback-next qbank-question-actions"><button type="button" className="primary-action" onClick={() => moveToQuestion(nextIndex)}>다음 문제<ChevronRight className="h-4 w-4" aria-hidden="true" /></button></div>}
          </section>}
          actions={skips.passComplete && !finished && skips.ids.length > 0 ? <QbankSkipPassActions count={skips.ids.length} onReview={reviewSkipped} onFinish={requestSubmit} exam /> : <div className="qbank-question-actions"><button type="button" aria-label="이전 문제" className="secondary-action disabled:opacity-40" disabled={previousIndex < 0} onClick={() => moveToQuestion(previousIndex)}><ChevronLeft className="h-4 w-4" /><span className={chatLayout ? "sr-only" : undefined}>이전</span></button>{!finished && <QbankSkipButton onSkip={skip} />}{nextIndex >= 0 || !finished ? <button type="button" aria-label={nextIndex >= 0 ? "다음 문제" : skips.ids.length ? "건너뛴 문제 확인" : "답안 제출"} className="primary-action" onClick={advance}><span className={chatLayout ? "sr-only" : undefined}>{nextIndex >= 0 ? "다음" : skips.ids.length ? "건너뛴 문제 확인" : "답안 제출"}</span>{nextIndex >= 0 || skips.ids.length ? <ChevronRight className="h-4 w-4" /> : chatLayout && <SkinQuestionSendIcon fallback={<Check className="h-4 w-4" aria-hidden="true" />} />}</button> : null}</div>}
        />
      </article></ChatSenderProvider>}
      {!chatLayout && <div className={finished && !review ? "xl:col-span-2" : "min-w-0 xl:sticky xl:top-20"}>{theme === "notebook" ? <details className="notebook-answer-sheet"><summary>답안 모아보기 · {answered}/{questions.length}</summary>{sheet}</details> : theme === "pixel" ? <details className="pixel-battle-map"><summary>전투 지도 · 답안 {answered}/{questions.length}</summary>{sheet}</details> : isConceptTheme(theme) ? <details className="concept-answer-sheet"><summary>{theme === "mail" ? "첨부: 답안표" : theme === "social" ? "전체 답안 보기" : "answers.json"} · {answered}/{questions.length}</summary>{sheet}</details> : sheet}</div>}
    </div>
  </div>;
}
