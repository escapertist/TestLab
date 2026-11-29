import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";

import { useApiError } from "../hooks/useApiError";
import { Button, Field, Input, Modal } from "./ui";

import { uploadMaterial } from "../api/materials";

export function UploadMaterialDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const mutation = useMutation({
    mutationFn: () => uploadMaterial(file as File, title.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["materials"] });
      setFile(null);
      setTitle("");
      onClose();
    },
  });
  const error = useApiError(mutation.error);

  if (!open) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (file) {
      mutation.mutate();
    }
  };

  return (
    <Modal title="Загрузка материала" onClose={onClose}>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field label="Название материала" htmlFor="material-title" error={error.fields.title}>
          <Input
            id="material-title"
            value={title}
            maxLength={255}
            required
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="PDF-файл" htmlFor="material-file" hint="Не больше 10 МБ, с текстовым слоем">
          <input
            id="material-file"
            type="file"
            accept="application/pdf,.pdf"
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </Field>
        {mutation.isError && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-semibold">{error.title}</p>
            <p className="mt-1">{error.message}</p>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={!file || mutation.isPending}>
            {mutation.isPending ? "Загружаем…" : "Загрузить"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
