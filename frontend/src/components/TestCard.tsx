import type { TestOut } from "../api/types";
import { formatDateTime } from "../utils/format";

const STATUS_LABELS: Record<TestOut["status"], string> = {
  draft: "черновик",
  published: "опубликован",
  archived: "архив",
};

const STATUS_STYLES: Record<TestOut["status"], string> = {
  draft: "bg-amber-100 text-amber-800",
  published: "bg-emerald-100 text-emerald-800",
  archived: "bg-slate-200 text-slate-700",
};

export function TestCard({ test, generatedAt }: { test: TestOut; generatedAt?: string }) {
  const questions = [...test.questions].sort((left, right) => left.order_index - right.order_index);

  return (
    <section aria-label="Тест" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{test.title}</h2>
          {generatedAt && <p className="text-xs text-slate-500">Материал загружен {formatDateTime(generatedAt)}</p>}
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLES[test.status]}`}>
          {STATUS_LABELS[test.status]}
        </span>
      </header>

      <ol className="mt-4 space-y-5">
        {questions.map((question, index) => (
          <li key={question.id} className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Вопрос {index + 1}</span>
              <span>·</span>
              <span>{question.type === "closed" ? "закрытый" : "открытый"}</span>
              <span>·</span>
              <span>{question.points} б.</span>
            </div>
            <p className="mt-1 font-medium text-slate-900">{question.text}</p>
            {question.type === "closed" ? (
              <ul className="mt-2 space-y-1 text-sm">
                {[...question.options]
                  .sort((left, right) => left.order_index - right.order_index)
                  .map((option) => (
                    <li key={option.id} className="flex items-start gap-2">
                      <span aria-label={option.is_correct ? "верный вариант" : "вариант"} className="text-slate-400">
                        {option.is_correct ? "✓" : "•"}
                      </span>
                      <span className={option.is_correct ? "font-medium text-emerald-800" : "text-slate-700"}>
                        {option.text}
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <div className="mt-2 rounded-lg bg-white p-3 text-sm text-slate-700">
                <span className="font-medium">Эталонный ответ: </span>
                {question.reference_answer}
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
