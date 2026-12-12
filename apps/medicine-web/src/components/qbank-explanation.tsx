import { RichTextLines } from "@/components/rich-text-lines";
import { qbankOptionsForReading, reflowOcrText } from "@/lib/ocr-paragraphs";
import { practiceExplanationText } from "@/lib/practice-explanation";
import type { QbankQuestion } from "@/lib/types";

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/$/, "");

/** The question skin already owns the surrounding message or result panel. */
export function QbankExplanation({ text, question, reflow = false }: { text: string; question?: QbankQuestion; reflow?: boolean }) {
  const withOptions = question ? practiceExplanationText({ ...question, options: qbankOptionsForReading(question), explanation: text }) : text;
  const content = reflow ? reflowOcrText(withOptions) : withOptions;
  return <div data-highlight-block="explanation" className="qbank-feedback-body qbank-explanation">
    <RichTextLines lines={content.replace(/\r\n?/g, "\n").split("\n")} presentation="embedded" bulletStyle="plain" className="qbank-reading-text space-y-2.5" />
    {!!question?.pastExamLinks?.length && <section data-qbank-reference-links="" className="mt-5 border-t border-slate-200 pt-3">
      <h3 className="mb-2 text-sm font-semibold">관련 기출</h3>
      <ul className="space-y-2 text-sm leading-6">
        {question.pastExamLinks.map(item => <li key={item.id}>
          <a href={`${basePath}/review/qbank/reference/?id=${encodeURIComponent(item.id)}`}
            className="mr-2 inline-block font-semibold text-teal-700 underline underline-offset-4"
            target="_blank" rel="noopener noreferrer" aria-label={`${item.label} 기출문제 열기 · ${item.summary}`}>{item.label}</a>
          {item.summary}
        </li>)}
      </ul>
    </section>}
  </div>;
}
