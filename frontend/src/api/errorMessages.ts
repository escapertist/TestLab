import { ApiError } from "./http";

export interface ErrorView {
  title: string;
  message: string;
  fields: Record<string, string>;
  canRetry: boolean;
}

const MESSAGES: Record<number, { title: string; message: string; canRetry: boolean }> = {
  0: { title: "Нет связи", message: "Нет связи с сервером. Проверьте, что API запущен.", canRetry: true },
  400: { title: "Запрос отклонён", message: "Сервер отклонил запрос.", canRetry: false },
  401: { title: "Требуется вход", message: "Сессия истекла, войдите заново.", canRetry: false },
  403: { title: "Недостаточно прав", message: "Действие недоступно для вашей роли.", canRetry: false },
  404: { title: "Не найдено", message: "Объект не найден или удалён.", canRetry: false },
  409: { title: "Конфликт", message: "Действие уже выполнено.", canRetry: false },
  413: { title: "Файл слишком большой", message: "Файл больше допустимого размера (10 МБ).", canRetry: false },
  422: { title: "Проверьте поля", message: "Некоторые поля заполнены некорректно.", canRetry: false },
  500: { title: "Ошибка сервера", message: "Сервер не смог выполнить запрос. Попробуйте позже.", canRetry: true },
  502: { title: "Модель недоступна", message: "GigaChat не ответил. Попробуйте позже.", canRetry: true },
  503: {
    title: "Сервис недоступен",
    message: "Сервис временно недоступен. Попробуйте позже.",
    canRetry: true,
  },
};

const FALLBACK = { title: "Ошибка", message: "Не удалось выполнить запрос.", canRetry: true };

export function describeError(error: unknown): ErrorView {
  if (error instanceof ApiError) {
    const base = MESSAGES[error.status] ?? FALLBACK;
    return {
      title: base.title,
      message: error.detail || base.message,
      fields: error.fields,
      canRetry: base.canRetry,
    };
  }
  return { ...FALLBACK, fields: {} };
}
