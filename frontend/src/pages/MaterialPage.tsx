import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError } from "../api/http";
import { deleteMaterial, downloadMaterialFile, getMaterial } from "../api/materials";
import { listTests } from "../api/tests";
import { GenerateTestDialog } from "../components/GenerateTestDialog";
import { Pagination } from "../components/Pagination";
import { TestSummaryCard } from "../components/TestSummaryCard";
import { Alert, Button, Card, ConfirmDialog } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { useTestCounts } from "../hooks/useTestCounts";
import { saveBlob } from "../download";
import { formatDateTime } from "../utils/format";

const TESTS_PAGE_SIZE = 20;
const TAB_COUNTS = ["all", "draft", "published", "archived"] as const;

type TabStatus = (typeof TAB_COUNTS)[number];

const TEST_TABS: { status: TabStatus; label: string; emptyTitle: string; emptyHint: string }[] = [
  {
    status: "all",
    label: "Все тесты",
    emptyTitle: "Тестов пока нет",
    emptyHint: "Сгенерируйте тест по тексту PDF: модель составит закрытые и открытые вопросы с ответами.",
  },
  {
    status: "draft",
    label: "Черновики",
    emptyTitle: "Черновиков пока нет",
    emptyHint: "Сгенерируйте тест по тексту PDF: модель составит закрытые и открытые вопросы с ответами.",
  },
  {
    status: "published",
    label: "Опубликованные",
    emptyTitle: "Опубликованных тестов нет",
    emptyHint: "Опубликуйте черновик в карточке теста — он появится здесь.",
  },
  {
    status: "archived",
    label: "Архив",
    emptyTitle: "Архив пуст",
    emptyHint: "Сюда попадают тесты, отправленные в архив из карточки теста.",
  },
];

export function MaterialPage() {
  const { materialId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<TabStatus>("all");
  const [offset, setOffset] = useState(0);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [downloadError, setDownloadError] = useState<unknown>(null);

  const materialQuery = useQuery({
    queryKey: ["material", materialId],
    queryFn: () => getMaterial(materialId),
    enabled: Boolean(materialId),
  });

  const testsQuery = useQuery({
    queryKey: ["tests", materialId, status, offset],
    queryFn: () =>
      listTests({
        materialId,
        status: status === "all" ? undefined : status,
        limit: TESTS_PAGE_SIZE,
        offset,
      }),
    enabled: Boolean(materialId),
  });
  const counts = useTestCounts(TAB_COUNTS, materialId);

  const deleteMutation = useMutation({
    mutationFn: () => deleteMaterial(materialId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      queryClient.invalidateQueries({ queryKey: ["tests"] });
      queryClient.removeQueries({ queryKey: ["material", materialId] });
      navigate("/materials", { replace: true });
    },
  });

  const downloadMutation = useMutation({
    mutationFn: () => downloadMaterialFile(materialId),
    onSuccess: (blob) => {
      saveBlob(blob, materialQuery.data?.filename ?? "material.pdf");
    },
    onError: (error) => setDownloadError(error),
  });

  const notFound = materialQuery.error instanceof ApiError && materialQuery.error.status === 404;
  const error = useApiError(materialQuery.error);
  const testsError = useApiError(testsQuery.error);
  const downloadErrorView = useApiError(downloadError);
  const deleteErrorView = useApiError(deleteMutation.error);

  if (notFound) {
    return (
      <Card>
        <h1 className="text-lg font-semibold">Материал не найден</h1>
        <p className="mt-2 text-sm text-slate-600">
          Возможно, материал удалён или принадлежит другому преподавателю.
        </p>
        <Link to="/materials" className="mt-4 inline-block text-sm font-medium text-slate-900 hover:underline">
          ← Вернуться к материалам
        </Link>
      </Card>
    );
  }

  if (materialQuery.isError) {
    return (
      <Alert
        title={error.title}
        action={
          error.canRetry ? (
            <Button variant="secondary" onClick={() => materialQuery.refetch()}>
              Повторить
            </Button>
          ) : undefined
        }
      >
        {error.message}
      </Alert>
    );
  }

  if (materialQuery.isPending) {
    return <p className="text-sm text-slate-500">Загрузка материала…</p>;
  }

  const material = materialQuery.data;
  const tests = testsQuery.data?.items ?? [];
  const total = testsQuery.data?.total ?? 0;
  const currentTab = TEST_TABS.find((tab) => tab.status === status) ?? TEST_TABS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/materials" className="text-sm text-slate-500 hover:text-slate-900">
            ← Материалы
          </Link>
          <h1 className="mt-1 text-xl font-semibold">{material.title}</h1>
          <p className="text-sm text-slate-500">
            {material.filename} · загружен {formatDateTime(material.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => downloadMutation.mutate()} disabled={downloadMutation.isPending}>
            {downloadMutation.isPending ? "Скачиваем…" : "Скачать PDF"}
          </Button>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Удалить
          </Button>
        </div>
      </div>

      {downloadMutation.isError && (
        <Alert title={downloadErrorView.title}>{downloadErrorView.message}</Alert>
      )}
      {deleteMutation.isError && <Alert title={deleteErrorView.title}>{deleteErrorView.message}</Alert>}

      <section aria-label="Тесты материала" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Тесты</h2>
          <Button onClick={() => setGenerateOpen(true)}>Добавить тест</Button>
        </div>

        <div role="tablist" aria-label="Статус тестов" className="flex flex-wrap gap-2">
          {TEST_TABS.map((tab) => {
            const selected = tab.status === status;
            return (
              <button
                key={tab.status}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setStatus(tab.status);
                  setOffset(0);
                }}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  selected
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {tab.label}
                {counts[tab.status] === undefined ? "" : ` (${counts[tab.status]})`}
              </button>
            );
          })}
        </div>

        {testsQuery.isPending && <p className="text-sm text-slate-500">Загрузка тестов…</p>}

        {testsQuery.isError && (
          <Alert
            title={testsError.title}
            action={
              testsError.canRetry ? (
                <Button variant="secondary" onClick={() => testsQuery.refetch()}>
                  Повторить
                </Button>
              ) : undefined
            }
          >
            {testsError.message}
          </Alert>
        )}

        {testsQuery.isSuccess && tests.length === 0 && (
          <Card className="text-center">
            <h3 className="text-lg font-semibold">{currentTab.emptyTitle}</h3>
            <p className="mt-2 text-sm text-slate-600">{currentTab.emptyHint}</p>
            {(status === "all" || status === "draft") && (
              <Button className="mt-4" onClick={() => setGenerateOpen(true)}>
                Создать тест
              </Button>
            )}
          </Card>
        )}

        {tests.length > 0 && (
          <>
            <ul className="space-y-3">
              {tests.map((test) => (
                <TestSummaryCard key={test.id} test={test} />
              ))}
            </ul>
            {total > TESTS_PAGE_SIZE && (
              <Pagination
                total={total}
                offset={offset}
                limit={TESTS_PAGE_SIZE}
                label="Тестов"
                onChange={setOffset}
              />
            )}
          </>
        )}
      </section>

      <GenerateTestDialog
        open={generateOpen}
        materialId={materialId}
        onClose={() => setGenerateOpen(false)}
      />
      <ConfirmDialog
        open={deleteOpen}
        title="Удаление материала"
        description={
          <>
            Материал «{material.title}», его файл и все его тесты будут удалены без возможности
            восстановления.
          </>
        }
        confirmLabel="Удалить"
        pending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
