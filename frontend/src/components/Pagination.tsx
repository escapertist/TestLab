import { Button } from "./ui";

export function Pagination({
  total,
  offset,
  limit,
  label = "Всего материалов",
  onChange,
}: {
  total: number;
  offset: number;
  limit: number;
  label?: string;
  onChange: (offset: number) => void;
}) {
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
      <span>
        {label}: {total}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="secondary" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          Назад
        </Button>
        <span>
          Страница {page} из {pages}
        </span>
        <Button variant="secondary" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
          Вперёд
        </Button>
      </div>
    </div>
  );
}
