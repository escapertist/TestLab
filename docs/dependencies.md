# Диаграмма зависимостей

Слоистая архитектура: `routers` → `services` → `repositories` → `models`. Ввод-вывод через `schemas`, файлы/PDF — в `infrastructure`, работа с моделью — в `llm`, DI-проводка — в `dependencies`.

## Основной поток (направление вызовов)

```mermaid
flowchart TD
    HTTP[HTTP-запрос] --> R[routers]
    R -->|разбор ввода / схема ответа| SCH[schemas]
    R --> D[dependencies]
    R --> S[services]
    D -->|composition root| S
    S --> REP[repositories]
    S --> INF[infrastructure]
    S --> LLM[llm]
    REP --> M[models]
    REP --> DB[(database)]
    LLM --> M
    LLM --> EXT[GigaChat API]
    INF --> FS[(файловая система)]
    M --> DB
    S --> E[errors]
    R --> E
```

## Разрешённые зависимости по слоям

```mermaid
flowchart LR
    subgraph Presentation
        R[routers]
    end
    subgraph Domain
        S[services]
    end
    subgraph Persistence
        REP[repositories]
    end
    subgraph Data
        M[models]
        ENUMS[models.enums]
    end
    subgraph IO
        SCH[schemas]
        INF[infrastructure]
        LLM[llm]
    end
    subgraph Wiring
        D[dependencies]
    end
    subgraph CrossCutting
        E[errors]
        CFG[config]
        DB[(database)]
        SEC[security]
    end

    R --> SCH
    R --> S
    R --> D
    R --> E

    S --> M
    S --> REP
    S --> E
    S --> LLM
    S --> INF

    REP --> M
    REP --> E
    REP --> DB

    LLM --> M
    LLM --> E
    LLM --> CFG
    LLM --> EXT[GigaChat API]

    SCH --> ENUMS
    SCH --> PD[pydantic]

    INF --> CFG
    INF --> E

    D --> S
    D --> REP
    D --> INF
    D --> LLM
    D --> M
    D --> CFG
    D --> DB
```

## Матрица запретов

| Слой | Может импортировать | Запрещено |
|---|---|---|
| `routers/*` | `schemas`, `services`, `dependencies`, `errors` | `models`, `repositories`, `database`, `infrastructure`, `llm`, `langchain_core`, `langchain_gigachat` |
| `services/*` | `models`, `repositories`, `errors`, `llm`, `infrastructure` | `fastapi`, `sqlalchemy`, `httpx`, `langchain_core`, `langchain_gigachat` |
| `repositories/*` | `models`, `errors`, `sqlalchemy` | `services`, `infrastructure`, `llm` |
| `llm/*` | `models`, `errors`, `config`, `httpx`, `langchain_core`, `langchain_gigachat`, `gigachat` | `services`, `routers`, `repositories`, `database`, `fastapi` |
| `schemas/*` | `models.enums`, `pydantic` | остальные `models`, `services`, `repositories`, `infrastructure`, `database`, `llm` |
| `infrastructure/*` | `config`, `errors` | `models`, `services`, `repositories` |
| `dependencies/*` | всё (composition root) | бизнес-логика сверх проводки |

## Слои

1. **`routers`** — HTTP-эндпоинты: разбор ввода, вызов сервиса, возврат схемы. Без `try/except` и доступа к БД.
2. **`services`** — варианты использования и бизнес-логика; владеют транзакцией (`UnitOfWork.commit/rollback`).
3. **`repositories`** — доступ к данным через SQLAlchemy; только `flush`, отображение сбоев персистентности в доменные ошибки.
4. **`models`** — ORM-модели SQLAlchemy; `models.enums` — перечисления колонок.
5. **`schemas`** — Pydantic-схемы ввода-вывода.
6. **`infrastructure`** — файловое хранилище и PDF-адаптеры.
7. **`llm`** — всё взаимодействие с моделью (GigaChat).
8. **`dependencies`** — composition root: DI-проводка зависимостей.
9. **Сквозные** — `errors` (доменные исключения + HTTP-маппинг), `database` (движок/сессия), `config` (настройки), `security` (хеширование паролей).
