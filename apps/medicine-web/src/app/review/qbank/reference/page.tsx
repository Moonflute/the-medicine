"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PrivateQuestionImage } from "@/components/private-question-image";
import { QbankExplanation } from "@/components/qbank-explanation";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { loadPracticeQuestions } from "@/lib/practice-bank";
import { qbankOptionsForReading, qbankStemForReading } from "@/lib/ocr-paragraphs";
import { correctAnswers } from "@/lib/qbank-grading";
import type { QbankQuestion } from "@/lib/types";

// Reference reads must not create a practice session or write an attempt.
function Reference({ id }: { id: string }) {
  const [question, setQuestion] = useState<QbankQuestion | null>();
  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    let generation = 0;
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      const request = ++generation;
      setQuestion(session ? undefined : null);
      if (!session) return;
      // Run RPCs outside the auth change callback.
      window.setTimeout(() => {
        if (generation !== request) return;
        void loadPracticeQuestions([id]).then(items => {
          if (generation === request) setQuestion(items.find(item => item.id === id) ?? null);
        }).catch(() => { if (generation === request) setQuestion(null); });
      }, 0);
    });
    return () => { generation++; data.subscription.unsubscribe(); };
  }, [id]);
  if (!question) return <p role="status" className="p-4 text-sm">{question === null || !isSupabaseConfigured() ? "문항을 불러올 수 없습니다." : "불러오는 중…"}</p>;
  const answers = correctAnswers(question);
  const label = id.startsWith("QB-RES26-") ? "2026년 8월" : id.match(/-Y(\d{4})-/)?.[1] + "년";
  return <article className="surface mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
    <h1 className="text-base font-semibold">{label} · {question.bookDepartment || question.specialty} 기출</h1>
    <p className="whitespace-pre-line leading-7">{qbankStemForReading(question, true)}</p>
    {question.figures?.map(figure => <PrivateQuestionImage key={figure.path} path={figure.path} alt={figure.alt} />)}
    <ul className="space-y-2">{Object.entries(qbankOptionsForReading(question)).map(([key, value]) =>
      <li key={key} className="whitespace-pre-line">{key}. {value}</li>)}</ul>
    <details className="border-t border-slate-200 pt-3">
      <summary className="cursor-pointer font-semibold">정답 및 해설</summary>
      <p className="my-3 font-semibold">정답 {question.gradingMode === "all-credit" ? "전원 정답" : answers.join(question.gradingMode === "multiple-any" ? " 또는 " : ", ") || "보류"}</p>
      <QbankExplanation text={question.explanation || ""} question={question} reflow />
    </details>
  </article>;
}

function ReferenceRoute() {
  const id = useSearchParams().get("id") ?? "";
  if (!/^QB-(PF2026|RES26)-[A-Z0-9-]+-Y\d{4}-\d+$/.test(id)) return <p>문항을 불러올 수 없습니다.</p>;
  return <Reference key={id} id={id} />;
}

export default function Page() {
  return <Suspense><ReferenceRoute /></Suspense>;
}
