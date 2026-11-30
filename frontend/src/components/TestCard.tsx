import type { QuestionOut, TestOut } from "../api/types";
import { QuestionCard } from "./QuestionCard";
import { TestStatusBadge } from "./TestStatusBadge";

export function TestCard({
  test,
  caption,
  onEditQuestion,
  onDeleteQuestion,
}: {
  test: TestOut;
  caption?: string;
  onEditQuestion?: (question: QuestionOut) => void;
  onDeleteQuestion?: (question: QuestionOut) => void;
}) {
  const questions = [...test.questions].sort((left, right) => left.order_index - right.order_index);

  return (
    <section aria-label="Тест" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{test.title}</h2>
          {caption && <p className="text-xs text-slate-500">{caption}</p>}
        </div>
        <TestStatusBadge status={test.status} />
      </header>

      <ol className="mt-4 space-y-5">
        {questions.map((question, index) => (
          <QuestionCard
            key={question.id}
            question={question}
            index={index}
            onEdit={onEditQuestion}
            onDelete={onDeleteQuestion}
          />
        ))}
      </ol>
    </section>
  );
}
