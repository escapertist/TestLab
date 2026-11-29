import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError } from "../api/http";
import { deleteMaterial, downloadMaterialFile, getMaterial } from "../api/materials";
import { GenerateTestDialog } from "../components/GenerateTestDialog";
import { TestCard } from "../components/TestCard";
import { Alert, Button, Card, ConfirmDialog } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { saveBlob } from "../download";
import { formatDateTime } from "../utils/format";

export function MaterialPage() {
  const { materialId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [generateOpen, setGenerateOpen] = useState<boolean | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [downloadError, setDownloadError] = useState<unknown>(null);

  const materialQuery = useQuery({
    queryKey: ["material", materialId],
    queryFn: () => getMaterial(materialId),
    enabled: Boolean(materialId),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteMaterial(materialId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["materials"] });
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
  const dialogOpen = generateOpen ?? (material.test === null);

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

      {conflict && (
        <Alert variant="warning" title="Тест уже создан">
          Карточка обновлена: второй тест по этому материалу не создаётся.
        </Alert>
      )}

      {downloadMutation.isError && (
        <Alert title={downloadErrorView.title}>{downloadErrorView.message}</Alert>
      )}
      {deleteMutation.isError && <Alert title={deleteErrorView.title}>{deleteErrorView.message}</Alert>}

      {material.test ? (
        <TestCard test={material.test} generatedAt={material.created_at} />
      ) : (
        <Card>
          <h2 className="text-lg font-semibold">Тест ещё не создан</h2>
          <p className="mt-2 text-sm text-slate-600">
            Сгенерируйте тест по тексту PDF: модель составит закрытые и открытые вопросы с ответами.
          </p>
          <Button className="mt-4" onClick={() => setGenerateOpen(true)}>
            Сгенерировать тест
          </Button>
        </Card>
      )}

      <GenerateTestDialog
        open={dialogOpen}
        materialId={materialId}
        onClose={() => setGenerateOpen(false)}
        onConflict={() => setConflict(true)}
      />
      <ConfirmDialog
        open={deleteOpen}
        title="Удаление материала"
        description={
          <>
            Материал «{material.title}», его файл и тест будут удалены без возможности восстановления.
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
