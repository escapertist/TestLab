import type { QuestionOut } from "../api/types";
import { Button } from "./ui";

const ICON_PROPS = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  className: "h-4 w-4",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function PencilIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export function QuestionCard({
  question,
  index,
  onEdit,
  onDelete,
}: {
  question: QuestionOut;
  index: number;
  onEdit?: (question: QuestionOut) => void;
  onDelete?: (question: QuestionOut) => void;
}) {
  const options = [...question.options].sort((left, right) => left.order_index - right.order_index);
  const editable = Boolean(onEdit || onDelete);

  return (
    <li className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Вопрос {index + 1}</span>
          <span>·</span>
          <span>{question.type === "closed" ? "закрытый" : "открытый"}</span>
          <span>·</span>
          <span>{question.points} б.</span>
        </div>
        {editable && (
          <div className="flex items-center gap-2">
            {onEdit && (
              <Button
                variant="ghost"
                className="px-2 py-1"
                aria-label={`Изменить вопрос ${index + 1}`}
                title="Изменить"
                onClick={() => onEdit(question)}
              >
                <PencilIcon />
              </Button>
            )}
            {onDelete && (
              <Button
                variant="ghost"
                className="px-2 py-1"
                aria-label={`Удалить вопрос ${index + 1}`}
                title="Удалить"
                onClick={() => onDelete(question)}
              >
                <TrashIcon />
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="mt-1 font-medium text-slate-900">{question.text}</p>
      {question.type === "closed" ? (
        <ul className="mt-2 space-y-1 text-sm">
          {options.map((option) => (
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
  );
}
