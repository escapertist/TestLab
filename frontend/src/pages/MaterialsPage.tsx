import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";

import { deleteMaterial, listMaterials } from "../api/materials";
import type { MaterialOut } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { Pagination } from "../components/Pagination";
import { UploadMaterialDialog } from "../components/UploadMaterialDialog";
import { Alert, Button, Card, ConfirmDialog } from "../components/ui";
import { useApiError } from "../hooks/useApiError";
import { formatDateTime } from "../utils/format";

const PAGE_SIZE = 20;

function StudentPlaceholder() {
  return (
    <Card>
      <h1 className="text-lg font-semibold">Раздел студента пока не готов</h1>
      <p className="mt-2 text-sm text-slate-600">
        В API ещё нет назначений и прохождения тестов, поэтому студенту пока нечего открывать. Доступны
        только вход и регистрация.
      </p>
    </Card>
  );
}

export function MaterialsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MaterialOut | null>(null);

  const materialsQuery = useQuery({
    queryKey: ["materials", offset],
    queryFn: () => listMaterials({ limit: PAGE_SIZE, offset }),
    enabled: user?.role === "teacher",
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteMaterial(id),
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
    onError: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
  const deleteError = useApiError(deleteMutation.error);

  if (user?.role === "student") {
    return <StudentPlaceholder />;
  }

  const materials = materialsQuery.data?.items ?? [];
  const error = useApiError(materialsQuery.error);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Материалы</h1>
          <p className="text-sm text-slate-500">Загрузите PDF и сгенерируйте по нему тест</p>
        </div>
        <Button onClick={() => setUploadOpen(true)}>Загрузить PDF</Button>
      </div>

      {deleteMutation.isError && <Alert title={deleteError.title}>{deleteError.message}</Alert>}

      {materialsQuery.isPending && <p className="text-sm text-slate-500">Загрузка материалов…</p>}

      {materialsQuery.isError && (
        <Alert
          title={error.title}
          action={
            error.canRetry ? (
              <Button variant="secondary" onClick={() => materialsQuery.refetch()}>
                Повторить
              </Button>
            ) : undefined
          }
        >
          {error.message}
        </Alert>
      )}

      {materialsQuery.isSuccess && materials.length === 0 && (
        <Card className="text-center">
          <h2 className="text-lg font-semibold">Материалов пока нет</h2>
          <p className="mt-2 text-sm text-slate-600">
            Загрузите первый PDF: сервис проверит текстовый слой и сохранит материал.
          </p>
          <Button className="mt-4" onClick={() => setUploadOpen(true)}>
            Загрузить PDF
          </Button>
        </Card>
      )}

      {materials.length > 0 && (
        <>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Название</th>
                  <th className="px-4 py-3 font-medium">Файл</th>
                  <th className="px-4 py-3 font-medium">Загружен</th>
                  <th className="px-4 py-3 text-right font-medium">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.map((material) => (
                  <tr key={material.id}>
                    <td className="px-4 py-3 font-medium">
                      <Link to={`/materials/${material.id}`} className="hover:underline">
                        {material.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{material.filename}</td>
                    <td className="px-4 py-3 text-slate-500">{formatDateTime(material.created_at)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" onClick={() => setPendingDelete(material)}>
                        Удалить
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            total={materialsQuery.data?.total ?? materials.length}
            offset={offset}
            limit={PAGE_SIZE}
            onChange={setOffset}
          />
        </>
      )}

      <UploadMaterialDialog open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Удаление материала"
        description={
          <>
            Материал «{pendingDelete?.title}», его файл и связанный тест будут удалены без возможности
            восстановления.
          </>
        }
        confirmLabel="Удалить"
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (pendingDelete) {
            deleteMutation.mutate(pendingDelete.id);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
