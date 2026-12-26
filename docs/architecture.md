# FractaLab — Architecture

**Документ:** Архитектура программного обеспечения  
**Проект:** FractaLab  
**Версия документа:** 1.0  
**Статус:** Базовая архитектурная спецификация  
**Основной язык:** JavaScript ES Modules  
**Сборщик:** Vite  
**Платформа:** Web / GitHub Pages  
**Тип приложения:** Client-side SPA без обязательного backend

---

# 1. Назначение документа

Этот документ определяет архитектуру FractaLab, правила взаимодействия компонентов, ответственность модулей, основные интерфейсы и потоки данных.

Документ предназначен для разработчиков и ИИ-агентов, участвующих в реализации проекта.

Все архитектурные решения, описанные здесь, являются основой разработки. При реализации новых функций необходимо сохранять существующие архитектурные границы.

ИИ-агент обязан:

1. Изучить этот документ перед началом разработки.
2. Соблюдать описанную структуру модулей.
3. Не объединять независимые подсистемы без обоснованной необходимости.
4. Не создавать альтернативные механизмы управления состоянием, рендерингом или хранением данных.
5. Не изменять публичные интерфейсы модулей без проверки зависимостей.
6. Обновлять документацию при изменении архитектуры.
7. Не оставлять фиктивные реализации, заглушки или неподключённые модули, выдаваемые за готовую функциональность.

Если техническая реализация требует изменения архитектуры, сначала необходимо определить причину, затронутые модули и последствия изменения.

# 2. Общая архитектурная концепция

FractaLab строится как модульное клиентское приложение.

Основные архитектурные принципы:

- Separation of Concerns — разделение ответственности.
- Single Source of Truth — единый источник состояния приложения.
- Loose Coupling — слабая связанность компонентов.
- High Cohesion — высокая связность внутри модулей.
- Dependency Inversion — зависимости от интерфейсов, а не конкретных реализаций.
- Progressive Enhancement — использование дополнительных возможностей браузера при их наличии.
- Graceful Degradation — сохранение работоспособности при отсутствии отдельных API.

Архитектура должна обеспечивать независимость следующих частей:

1. Математические алгоритмы фракталов.
2. Вычислительные движки.
3. Система отображения.
4. Пользовательский интерфейс.
5. Управление состоянием.
6. Хранение пользовательских данных.
7. Дополнительные функции приложения.

Главная архитектурная цель — возможность добавлять новые фракталы, алгоритмы вычислений и функции без необходимости переписывать остальные подсистемы.

## 2.1. Общая схема

```mermaid
flowchart TB
    USER["User"]

    subgraph Presentation["Presentation Layer"]
        UI["UI Components"]
        INTERACTION["Interaction Manager"]
    end

    subgraph Application["Application Layer"]
        APP["Application Core"]
        STATE["State Manager"]
        CONFIG["Configuration Manager"]
        EVENTS["Event Bus"]
    end

    subgraph Domain["Domain Layer"]
        FRACTALS["Fractal Registry"]
        ALGORITHMS["Fractal Algorithms"]
        PRECISION["Precision Manager"]
    end

    subgraph Infrastructure["Infrastructure Layer"]
        ENGINE["Engine Manager"]
        CPU["CPU Engine"]
        WEBGL["WebGL2 Engine"]
        WEBGPU["WebGPU Engine"]
        WORKERS["Web Workers"]
    end

    subgraph Rendering["Rendering Layer"]
        RENDERER["Renderer"]
        VIEWPORT["Viewport"]
        PALETTE["Palette Manager"]
    end

    subgraph Features["Feature Layer"]
        PRESETS["Preset Manager"]
        URL["URL State Manager"]
        EXPORT["Export Manager"]
        STORAGE["Storage Manager"]
        PWA["PWA Manager"]
    end

    USER --> UI
    UI --> APP
    INTERACTION --> APP

    APP --> STATE
    APP --> CONFIG
    APP --> EVENTS
    APP --> ENGINE

    ENGINE --> FRACTALS
    FRACTALS --> ALGORITHMS
    ENGINE --> PRECISION

    ENGINE --> CPU
    ENGINE --> WEBGL
    ENGINE --> WEBGPU

    CPU --> WORKERS

    CPU --> RENDERER
    WEBGL --> RENDERER
    WEBGPU --> RENDERER

    RENDERER --> VIEWPORT
    RENDERER --> PALETTE

    STATE --> PRESETS
    STATE --> URL
    STATE --> STORAGE

    RENDERER --> EXPORT
    PWA --> STORAGE
```

Диаграмма показывает логические зависимости, а не разрешает произвольное прямое обращение между всеми модулями. В частности, UI не должен напрямую обращаться к GPU API или математическим реализациям.

# 3. Архитектурные слои

## 3.1. Presentation Layer

Содержит пользовательский интерфейс и обработчики взаимодействия.

Отвечает за:

- Отображение элементов управления.
- Получение действий пользователя.
- Отображение текущего состояния.
- Отображение уведомлений и ошибок.
- Передачу пользовательских команд Application Core.

Не отвечает за:

- Математические вычисления.
- Выбор алгоритмов фракталов.
- Непосредственное управление GPU.
- Сохранение конфигурации в IndexedDB.
- Реализацию логики Deep Zoom.

UI должен взаимодействовать с приложением через публичный API Application Core или специализированные контроллеры.

## 3.2. Application Layer

Содержит управляющую логику приложения.

Основные компоненты:

- Application Core.
- State Manager.
- Configuration Manager.
- Event Bus.

Отвечает за:

- Инициализацию приложения.
- Управление состоянием.
- Координацию подсистем.
- Обработку команд.
- Управление жизненным циклом.
- Запуск и отмену рендеринга.

Application Layer не должен содержать реализацию математических алгоритмов или конкретных GPU-шейдеров.

## 3.3. Domain Layer

Содержит математическую предметную область.

Основные компоненты:

- Fractal Registry.
- Fractal Algorithms.
- Precision Manager.
- Математические структуры и функции.

Отвечает за:

- Определение типов фракталов.
- Математические алгоритмы.
- Параметры алгоритмов.
- Валидацию математических конфигураций.
- Требования к точности вычислений.

Domain Layer не должен зависеть от DOM, Canvas, WebGL, WebGPU или UI.

## 3.4. Infrastructure Layer

Содержит технические реализации вычислений.

Основные компоненты:

- Engine Manager.
- CPU Engine.
- WebGL2 Engine.
- WebGPU Engine.
- Web Workers.

Отвечает за:

- Вычисление фрактальных изображений.
- Выполнение задач на CPU и GPU.
- Управление ресурсами вычислительных API.
- Обработку ошибок.
- Отмену вычислений.
- Предоставление информации о возможностях оборудования и браузера.

## 3.5. Rendering Layer

Отвечает за отображение результатов вычислений.

Основные компоненты:

- Renderer.
- Canvas Manager.
- Viewport.
- Palette Manager.
- Quality Manager.

Должен быть отделён от UI и математического ядра.

## 3.6. Feature Layer

Содержит независимые пользовательские функции:

- Preset Manager.
- URL State Manager.
- Export Manager.
- Storage Manager.
- PWA Manager.

Каждая функция должна использовать публичные интерфейсы Application Layer и Rendering Layer, не создавая прямых зависимостей от внутренних деталей других подсистем.

# 4. Структура проекта

```text
FractaLab/
│
├── index.html
├── package.json
├── vite.config.js
├── .gitignore
├── README.md
│
├── public/
│   ├── manifest.json
│   ├── favicon.svg
│   ├── icons/
│   └── sw.js
│
├── src/
│   ├── main.js
│   │
│   ├── core/
│   │   ├── app.js
│   │   ├── state_manager.js
│   │   ├── config_manager.js
│   │   ├── event_bus.js
│   │   └── lifecycle.js
│   │
│   ├── fractals/
│   │   ├── fractal_registry.js
│   │   ├── base_fractal.js
│   │   ├── mandelbrot.js
│   │   ├── julia.js
│   │   ├── burning_ship.js
│   │   ├── tricorn.js
│   │   ├── multibrot.js
│   │   └── newton.js
│   │
│   ├── engines/
│   │   ├── engine_manager.js
│   │   ├── engine_interface.js
│   │   │
│   │   ├── cpu/
│   │   │   ├── cpu_engine.js
│   │   │   ├── tile_scheduler.js
│   │   │   ├── workers/
│   │   │   │   └── fractal_worker.js
│   │   │   └── precision_math.js
│   │   │
│   │   ├── webgl/
│   │   │   ├── webgl_engine.js
│   │   │   ├── shader_manager.js
│   │   │   └── shaders/
│   │   │
│   │   └── webgpu/
│   │       ├── webgpu_engine.js
│   │       ├── pipeline_manager.js
│   │       └── shaders/
│   │
│   ├── precision/
│   │   ├── precision_manager.js
│   │   ├── double_double.js
│   │   ├── reference_orbit.js
│   │   └── perturbation.js
│   │
│   ├── rendering/
│   │   ├── renderer.js
│   │   ├── canvas_manager.js
│   │   ├── viewport.js
│   │   └── quality_manager.js
│   │
│   ├── interaction/
│   │   ├── interaction_manager.js
│   │   ├── zoom_controller.js
│   │   ├── pan_controller.js
│   │   └── coordinate_mapper.js
│   │
│   ├── palettes/
│   │   ├── palette_manager.js
│   │   ├── palette_registry.js
│   │   └── palettes.js
│   │
│   ├── features/
│   │   ├── presets/
│   │   ├── export/
│   │   └── url/
│   │
│   ├── storage/
│   │   ├── local_storage.js
│   │   ├── indexed_db.js
│   │   └── storage_manager.js
│   │
│   ├── ui/
│   │   ├── ui_manager.js
│   │   ├── components/
│   │   └── notifications.js
│   │
│   ├── pwa/
│   │   └── pwa_manager.js
│   │
│   ├── utils/
│   │   ├── math.js
│   │   ├── validation.js
│   │   ├── debounce.js
│   │   └── logger.js
│   │
│   └── styles/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── fixtures/
│
└── docs/
    ├── architecture.md
    ├── fractal_algorithms.md
    ├── rendering_engines.md
    ├── deep_zoom.md
    ├── performance.md
    ├── development.md
    └── roadmap.md
```

Необязательно создавать все файлы сразу. Каталоги и модули добавляются по мере реализации соответствующих подсистем.

Запрещается создавать пустые файлы только для формального соответствия структуре.

# 5. Application Core

## 5.1. Назначение

`src/core/app.js` является центральным координатором приложения.

Он связывает подсистемы и управляет жизненным циклом.

Пример публичного интерфейса:

```javascript
class Application {
  async initialize() {}

  async start() {}

  async updateConfig(patch) {}

  async render() {}

  async setEngine(engineId) {}

  async loadPreset(presetId) {}

  async exportImage(options) {}

  async dispose() {}
}
```

Это ориентировочный интерфейс. Реализация должна учитывать асинхронность вычислений и обработку ошибок.

## 5.2. Обязанности

Application Core должен:

1. Инициализировать State Manager.
2. Загружать начальную конфигурацию.
3. Инициализировать Engine Manager.
4. Создавать Renderer.
5. Подключать Interaction Manager.
6. Инициализировать UI.
7. Подключать хранилище и пользовательские функции.
8. Управлять запуском и отменой рендеринга.
9. Корректно освобождать ресурсы при завершении работы.

## 5.3. Ограничения

Application Core не должен:

- Самостоятельно вычислять фракталы.
- Содержать GLSL или WGSL.
- Содержать обработчики DOM всех элементов интерфейса.
- Самостоятельно сериализовать пресеты.
- Реализовывать алгоритмы экспорта.

# 6. State Manager и Configuration Manager

## 6.1. State Manager

`src/core/state_manager.js` является единым источником текущего состояния приложения.

Все подсистемы должны получать актуальные настройки через него, а не создавать собственные несогласованные копии конфигурации.

Публичный интерфейс:

```javascript
class StateManager {
  getState() {}

  getConfig() {}

  update(patch) {}

  replace(config) {}

  subscribe(callback) {}

  unsubscribe(callback) {}
}
```

Требования:

- Изменения состояния должны быть контролируемыми.
- Обновление должно создавать новую версию состояния.
- Подписчики должны получать уведомления об изменениях.
- Нельзя напрямую изменять вложенные объекты состояния.
- Подписчики должны иметь возможность отписаться.
- Частые изменения параметров должны по возможности объединяться.

Реализация `src/core/state_manager.js` предоставляет `getState()` / `getConfig()`,
`update(patch)`, `replace(config)`, `subscribe(callback)` и `unsubscribe(callback)`.
Снимки состояния глубоко заморожены; `update` принимает частичное обновление групп,
проверяет известные поля, типы, перечисления и числовые границы, затем увеличивает
`version`. Подписчик получает `(nextState, previousState, version)`. `subscribe`
возвращает функцию отписки. Значения параметров фрактала могут быть вложенными
JSON-подобными данными с конечными числами.

Для каждого обновления желательно использовать идентификатор версии конфигурации.

Реализованный `src/core/config_manager.js` оборачивает `StateManager`: `getDefaults()`
возвращает замороженные значения по умолчанию, `getConfig()` читает текущий снимок,
`update(patch)` применяет частичное обновление, а `replace(config)` валидирует
конфигурацию и заполняет пропущенные поля значениями по умолчанию. Проверка полей,
типов и диапазонов выполняется единым валидатором `StateManager`.

## 6.2. Configuration Manager

`src/core/config_manager.js` отвечает за структуру, значения по умолчанию и проверку конфигурации.

Пример:

```javascript
const defaultConfig = {
  schemaVersion: 1,

  fractal: {
    fractalId: "mandelbrot",
    maxIterations: 500,
    escapeRadius: 2,
    parameters: {}
  },

  viewport: {
    centerRe: -0.5,
    centerIm: 0,
    verticalSpan: 3,
    aspectRatio: 1
  },

  renderer: {
    engine: "auto",
    quality: "high",
    renderScale: 1
  },

  palette: {
    name: "classic",
    offset: 0,
    saturation: 1,
    brightness: 1,
    invert: false
  },

  precision: {
    mode: "standard",
    deepZoom: false
  },

  interface: {
    theme: "dark",
    showStats: true,
    panelCollapsed: false
  }
};
```

Важные правила:

- Все входящие конфигурации проверяются.
- Неизвестные значения не должны бесконтрольно попадать в состояние.
- Для отсутствующих полей используются значения по умолчанию.
- Параметры фрактала проверяются с учётом его типа.
- Конфигурация должна иметь версию схемы.
- Состояние интерфейса не должно смешиваться с математическими параметрами.

## 6.3. Разделение состояния

Следует логически разделять:

**Fractal State**
- Тип фрактала.
- Центр комплексной плоскости.
- Масштаб.
- Математические параметры.
- Количество итераций.

**Rendering State**
- Выбранный движок.
- Разрешение.
- Качество.
- Параметры рендеринга.

**Palette State**
- Палитра.
- Смещение.
- Яркость.
- Насыщенность.
- Инверсия.

**Precision State**
- Режим точности.
- Параметры Deep Zoom.

**UI State**
- Тема.
- Состояние панелей.
- Видимость статистики.

Это логические группы внутри общей конфигурации, а не независимые источники истины.

# 7. Event Bus

`src/core/event_bus.js` предоставляет механизм передачи событий между подсистемами, когда прямая зависимость нежелательна.

Пример:

```javascript
eventBus.emit("render:started", {
  renderId: 12
});

eventBus.emit("render:completed", {
  renderId: 12,
  duration: 250
});
```

Основные события:

| Событие | Назначение |
|---|---|
| `config:changed` | Изменение конфигурации |
| `fractal:changed` | Изменение типа фрактала |
| `viewport:changed` | Изменение области просмотра |
| `render:started` | Начало рендеринга |
| `render:progress` | Прогресс вычислений |
| `render:completed` | Завершение рендеринга |
| `render:cancelled` | Отмена рендеринга |
| `render:error` | Ошибка рендеринга |
| `engine:changed` | Изменение движка |
| `engine:unavailable` | Движок недоступен |
| `palette:changed` | Изменение палитры |
| `preset:loaded` | Загрузка пресета |
| `export:started` | Начало экспорта |
| `export:completed` | Завершение экспорта |

Event Bus не должен заменять State Manager.

События используются для уведомлений и координации, а актуальное состояние хранится только в State Manager.

`src/core/event_bus.js` предоставляет `on(name, listener)`, `once(name, listener)`,
`off(name, listener)`, `emit(name, payload)` и `clear(name?)`. Регистрация возвращает
функцию отписки; `emit` синхронно вызывает снимок подписчиков и возвращает их число.
Имена событий должны быть непустыми строками, обработчики — функциями.

Application Core связывает `ConfigManager`, `StateManager` и `EventBus`. После
фиксации обновления он публикует `config:changed` с `{ config, previous, version,
groups }`, а также `<group>:changed` для изменившихся групп и `engine:changed` при
изменении `renderer`. События отражают уже сохранённое состояние.

# 8. Fractal Core

## 8.1. Назначение

`src/fractals/` содержит математические определения и алгоритмы фракталов.

В первой версии поддерживаются:

- Mandelbrot.
- Julia.
- Burning Ship.
- Tricorn.
- Multibrot.
- Newton.

Каждый фрактал должен иметь уникальный идентификатор и описание параметров.

## 8.2. Fractal Registry

`fractal_registry.js` хранит доступные определения фракталов.

Пример:

```javascript
const fractalRegistry = {
  mandelbrot: mandelbrotDefinition,
  julia: juliaDefinition,
  burningShip: burningShipDefinition
};
```

Публичный интерфейс:

```javascript
getFractal(id);

getAvailableFractals();

validateFractalConfig(id, config);
```

Registry не должен зависеть от UI.

## 8.3. Контракт фрактала

Каждое определение фрактала должно содержать:

```javascript
const fractalDefinition = {
  id: "mandelbrot",

  name: "Mandelbrot",

  defaults: {},

  validateParameters(params) {},

  getCpuImplementation() {},

  getGpuImplementation() {},

  getSupportedPrecisionModes() {}
};
```

Конкретные интерфейсы GPU-реализаций могут отличаться в зависимости от API, но математический смысл алгоритма должен совпадать.

Не следует хранить все алгоритмы в одном большом файле.

## 8.4. Математическая независимость

Математические алгоритмы не должны напрямую работать с DOM, Canvas или интерфейсными элементами.

CPU-реализация должна быть доступна для тестирования без браузерного интерфейса.

GPU-реализации должны иметь контрольные тесты на соответствие CPU-эталону с учётом различий точности.

# 9. Compute Engine Architecture

## 9.1. Общий принцип

Все вычислительные движки должны предоставлять единый внешний интерфейс.

Application Core не должен знать, как именно CPU, WebGL2 или WebGPU вычисляют изображение.

Выбор реализации выполняет Engine Manager.

Поддерживаемые движки:

- `cpu`
- `webgl2`
- `webgpu`

Дополнительный режим выбора:

- `auto`

`auto` — это режим выбора движка, а не отдельная реализация вычислений.

## 9.2. Engine Interface

`src/engines/engine_interface.js`

The reusable contract is implemented in `src/engines/engine_interface.js` and
`src/engines/render_contract.js`. `EngineInterface` defines the lifecycle
methods; concrete engines extend it and implement them. The contract helpers
validate requests, capabilities and CPU-style semantic frames. The interface
does not pretend to provide a working renderer: calling an unimplemented
method raises `EngineError` with code `NOT_IMPLEMENTED`.

Общий контракт:

```javascript
class EngineInterface {
  async initialize() {
    throw new Error("Not implemented");
  }

  async render(request, callbacks = {}) {
    throw new Error("Not implemented");
  }

  async cancel(renderId) {
    throw new Error("Not implemented");
  }

  getCapabilities() {
    throw new Error("Not implemented");
  }

  dispose() {
    throw new Error("Not implemented");
  }
}
```

`initialize()` and `dispose()` are asynchronous. `render(request, callbacks)`
returns a Promise resolving to a task result. A task result has a positive
`renderId`, one of `completed`, `cancelled` or `failed`, and a non-negative
`duration`; failed results carry an `Error`. `cancel(renderId)` reports whether
cancellation was accepted. `getCapabilities()` returns
`{ id, available, capabilities, limits }`; cancellation support is one of
`none`, `request`, `batch` or `immediate` when present. Unavailable limits and
features may be omitted.

`RenderIdGenerator` issues increasing positive safe integers for a single
application session. Callers must assign each new request a fresh id.

The initial `CpuEngine` is a single-threaded reference implementation. It
computes rows asynchronously and checks cancellation between rows. Its frame
contains typed iteration, smooth-iteration and status arrays, plus root indices
for Newton. The worker pool and finer cancellation batches are handled by
roadmap stage 7.2.

Структура запроса является канонической для всех движков:

```javascript
const renderRequest = {
  renderId: 1,

  fractalId: "mandelbrot",

  parameters: {
    maxIterations: 500
  },

  viewport: {
    centerRe: -0.5,
    centerIm: 0,
    verticalSpan: 3,
    aspectRatio: 1
  },

  precision: {
    mode: "standard",
    method: "native"
  },

  quality: {
    level: "normal",
    progressive: true
  },

  target: {
    width: 1920,
    height: 1080
  }
};
```

Канонические правила:

- `renderId` — уникальное положительное целое число конкретного запроса;
- `fractalId` — строковый идентификатор из Fractal Registry;
- `parameters` — проверенные параметры выбранного фрактала;
- `viewport` — каноническое представление области просмотра;
- `precision.mode` — `standard`, `high` или `deep`;
- `target` — фактическое разрешение вычисления;
- `quality` — настройки качества, не меняющие математическую модель.

`viewport` хранит действительную и мнимую часть центра отдельно:

```javascript
{
  centerRe: -0.5,
  centerIm: 0,
  verticalSpan: 3,
  aspectRatio: 1
}
```

Для Deep Zoom `centerRe`, `centerIm` и `verticalSpan` могут использовать
расширенное представление из `deep_zoom.md`; обычный JavaScript Number не
является каноническим форматом для произвольной глубины.

Результат должен содержать:

```javascript
const renderResult = {
  renderId: 1,

  status: "completed",

  duration: 250,

  metadata: {
    engine: "webgl2",
    width: 1920,
    height: 1080
  }
};
```

Результат может также содержать изображение, framebuffer или другой внутренний ресурс. Способ передачи результата определяется конкретной реализацией движка.

Семантический CPU-style кадр использует `schema: "fractal-field-v1"`,
`renderId`, `width`, `height` и `data`. Обязательные массивы `data.iteration`
(`Uint32Array`) и `data.status` (`Uint8Array`) имеют по одному элементу на
пиксель. `smoothIteration` и `distanceEstimate` имеют тип `Float32Array`,
`rootIndex` — `Uint8Array`; эти массивы необязательны. GPU движок может
передавать собственный ресурс кадра, сохраняя тот же `renderId` и семантику.
Проверки этого формата выполняет `validateRenderFrame`.

Не следует заставлять GPU-движки копировать изображение на CPU после каждого рендеринга, если это не требуется.

### 9.2.1. Асинхронность и отмена

`render(request, callbacks)` возвращает Promise. Callback-объект является
необязательным и может содержать:

- `onProgress(progress)`;
- `onFrame(frame)`;
- `onError(error)`.

Promise разрешается в итоговый `renderResult`. При вычислительной ошибке
результат получает `status: "failed"` и содержит `error`; `onError` вызывается
до итогового результата. Отмена разрешается с `status: "cancelled"`.

Новый запрос всегда получает новый `renderId`. Движок должен:

1. прекращать выдачу новых частей отменённого запроса;
2. игнорировать его устаревшие результаты;
3. не допускать перезаписи актуального кадра;
4. освобождать временные ресурсы.

Клиент принимает результат только при совпадении `renderId` с активным
запросом.

## 9.3. Engine Manager

`src/engines/engine_manager.js`

Основные обязанности:

- Обнаружение доступных API.
- Инициализация движков.
- Автоматический выбор.
- Ручное переключение.
- Управление текущим движком.
- Обработка ошибок.
- Fallback.
- Освобождение ресурсов.

Пример интерфейса:

```javascript
class EngineManager {
  async initialize() {}

  async detectCapabilities() {}

  async selectEngine(engineId) {}

  async render(request) {}

  async cancel(renderId) {}

  getCurrentEngine() {}

  getAvailableEngines() {}

  getCapabilities() {}

  dispose() {}
}
```

## 9.4. Автоматический выбор

При выборе Auto система должна:

1. Проверить доступность WebGPU.
2. Проверить возможность создания WebGL2 context.
3. Проверить возможность выполнения CPU-вычислений.
4. Учитывать режим точности.
5. Учитывать ограничения конкретного алгоритма.
6. Выбрать подходящий движок.

Наличие WebGPU само по себе не означает, что он всегда является лучшим вариантом.

Приоритет выбора должен учитывать:

- Совместимость алгоритма.
- Поддержку требуемой точности.
- Доступную память.
- Предполагаемую нагрузку.
- Результаты предварительного тестирования производительности.

Если выбранный движок не поддерживает нужный режим, Engine Manager должен предложить совместимую реализацию или сообщить о невозможности выполнения.

## 9.5. CPU Engine

CPU Engine реализуется на JavaScript с использованием Web Workers.

Основной поток:
- Создаёт запрос.
- Передаёт данные Worker.
- Получает результаты.
- Обновляет прогресс.
- Отображает итоговое изображение.

Worker:
- Получает вычислительную задачу.
- Вычисляет назначенный участок.
- Передаёт результат.
- Сообщает о завершении.

Требования:

- Не выполнять тяжёлые вычисления в основном потоке.
- Использовать transferable ArrayBuffer.
- Поддерживать отмену задач.
- Использовать идентификаторы рендеринга.
- Не применять результаты устаревших задач.
- Разделять изображение на тайлы.
- Управлять количеством Worker.
- Корректно освобождать ресурсы.

Для отмены вычислений использовать сообщения управления или завершение Worker при необходимости. Обычная передача флага отмены не должна считаться достаточной, если Worker не имеет возможности обработать это сообщение во время длительного синхронного цикла.

## 9.6. WebGL2 Engine

WebGL2 Engine использует GLSL ES 3.00.

Основной способ вычисления — fragment shader.

Каждый пиксель соответствует точке комплексной плоскости.

GPU-движок должен:

- Создавать и компилировать shaders.
- Проверять ошибки компиляции.
- Управлять uniforms.
- Управлять framebuffer.
- Выполнять рендеринг.
- Обрабатывать потерю контекста.
- Освобождать GPU-ресурсы.

Шейдеры должны храниться отдельно от JavaScript-кода.

Нельзя размещать весь код шейдеров внутри `webgl_engine.js`.

## 9.7. WebGPU Engine

WebGPU Engine использует WGSL.

Архитектура должна предусматривать:

- Проверку `navigator.gpu`.
- Получение GPU adapter.
- Создание GPU device.
- Создание pipeline.
- Управление буферами.
- Управление shader modules.
- Обработку ошибок устройства.
- Повторную инициализацию при необходимости.

WebGPU может использовать compute shaders или render pipeline в зависимости от задачи.

WebGPU не должен быть обязательным для запуска приложения.

# 10. Precision Architecture

## 10.1. Назначение

`src/precision/` отвечает за численную точность вычислений.

Обычный режим визуализации и Deep Zoom должны использовать разные стратегии вычислений.

Нельзя считать увеличение параметра zoom достаточной реализацией Deep Zoom.

## 10.2. Режимы точности

| Режим | Назначение |
|---|---|
| Standard | Обычная визуализация |
| High | Повышенная точность |
| Deep | Глубокое увеличение с использованием специальных алгоритмов |

## 10.3. Precision Manager

Отвечает за:

- Определение требуемой точности.
- Выбор подходящего вычислительного метода.
- Подготовку параметров для движка.
- Проверку ограничений движка.
- Определение необходимости reference orbit.
- Обработку численной нестабильности.

## 10.4. Deep Zoom

Первая реализация Deep Zoom должна поддерживать Mandelbrot.

Основные компоненты:

- Double-double arithmetic.
- Reference Orbit.
- Perturbation Rendering.
- Проверка численной нестабильности.
- Дополнительные вычисления при необходимости.

Алгоритм Deep Zoom должен быть документирован отдельно в `docs/deep_zoom.md`.

Нельзя заявлять поддержку произвольной глубины увеличения без проверки точности.

## 10.5. Совместимость с GPU

Обычный GPU-рендеринг может использовать Float32.

Для глубокого увеличения следует предусмотреть специализированную стратегию:

- Вычисление опорной орбиты на CPU с повышенной точностью.
- Передача необходимых данных GPU.
- Вычисление отклонений на GPU, если выбранный алгоритм и формат данных это позволяют.
- Дополнительный CPU fallback для нестабильных участков.

При необходимости Deep Zoom может выполняться на CPU, даже если обычный режим использует GPU.

Выбранный движок и фактический метод точности должны отображаться в интерфейсе раздельно.

# 11. Rendering Layer

## 11.1. Renderer

`src/rendering/renderer.js` отвечает за организацию отображения.

Публичный интерфейс:

```javascript
class Renderer {
  async initialize() {}

  async render(request) {}

  resize(width, height) {}

  getViewport() {}

  dispose() {}
}
```

Renderer не должен самостоятельно вычислять фракталы.

Он получает результат от выбранного движка и обеспечивает его отображение.

## 11.2. Canvas Manager

Отвечает за:

- Создание Canvas.
- Изменение размеров.
- Учет devicePixelRatio.
- Управление контекстом.
- Очистку ресурсов.

## 11.3. Viewport

Viewport содержит канонические параметры видимой области:

```javascript
const viewport = {
  centerRe: -0.5,
  centerIm: 0,
  verticalSpan: 3,
  aspectRatio: 16 / 9
};
```

Внутреннее представление координат должно быть единым для всех движков.

`zoom` является пользовательским или конфигурационным удобством и не является
каноническим полем Viewport. При создании render request он преобразуется в
`verticalSpan` по правилам `fractal_algorithms.md`.

Необходимо определить и документировать преобразование:

- Координаты экрана.
- Нормализованные координаты.
- Координаты комплексной плоскости.

Все движки должны использовать одинаковые правила преобразования.

## 11.4. Quality Manager

Управляет качеством рендеринга.

Параметры:

- Render Scale.
- Preview Quality.
- Final Quality.
- Target FPS.
- Maximum Iterations.

Во время активного перемещения можно временно снижать качество.

После завершения взаимодействия необходимо запускать финальный рендеринг.

Изменение качества не должно менять математическую конфигурацию фрактала.

# 12. Interaction Layer

## 12.1. Interaction Manager

Отвечает за пользовательские действия:

- Wheel.
- Pointer Down.
- Pointer Move.
- Pointer Up.
- Touch.
- Keyboard.
- Resize.

Не должен напрямую обращаться к вычислительным движкам.

Изменения viewport передаются через Application Core или State Manager.

## 12.2. Zoom Controller

Должен обеспечивать:

- Увеличение и уменьшение масштаба.
- Масштабирование относительно позиции курсора.
- Ограничение недопустимых значений.
- Плавность взаимодействия.

## 12.3. Pan Controller

Должен обеспечивать перемещение по изображению с сохранением корректных координат комплексной плоскости.

## 12.4. Coordinate Mapper

Единая реализация преобразования координат.

Запрещается независимо реализовывать преобразование координат в UI, CPU Engine и GPU Engine.

Для всех движков должна использоваться одна математическая система координат.

# 13. Palette Manager

`src/palettes/` отвечает за цветовую обработку.

Палитра должна быть независима от математического алгоритма.

Основные функции:

- Получение палитры.
- Интерполяция цветов.
- Смещение цветов.
- Изменение яркости.
- Изменение насыщенности.
- Инверсия.
- Регистрация новых палитр.

Палитра может применяться:

- В GPU shader.
- При обработке CPU-результатов.
- Во время экспорта.

Если вычислительный движок возвращает данные об итерациях, изменение палитры не должно требовать повторного вычисления орбит.

Для GPU предпочтительно применять палитру непосредственно в shader.

Для CPU желательно разделять вычисление фрактальных данных и их цветовое преобразование.

# 14. Export Manager

`src/features/export/` отвечает за экспорт изображения.

Экспорт должен использовать текущую конфигурацию приложения, но не изменять основной экран.

Основные обязанности:

- Получение конфигурации.
- Создание отдельного render request.
- Выбор разрешения.
- Запуск рендеринга.
- Получение итогового изображения.
- Создание Blob.
- Скачивание PNG.

Экспорт не должен использовать простую растянутую копию текущего canvas, если запрошено более высокое разрешение.

Для больших изображений следует предусмотреть тайловый рендеринг.

Экспорт должен корректно учитывать Deep Zoom, если выбран соответствующий режим точности.

# 15. Preset Manager

`src/features/presets/preset_manager.js` отвечает за пользовательские и встроенные пресеты.
LocalStorage доступен только через `src/storage/storage_manager.js` и
`src/storage/local_storage.js`.

Формат данных должен содержать:

- Версию схемы.
- Название.
- Дату создания.
- Конфигурацию фрактала.
- Конфигурацию палитры.
- Параметры рендеринга.
- Параметры точности.

Основные операции:

```javascript
createPreset(name, config);

getPreset(id);

getAllPresets();

updatePreset(id, data);

deletePreset(id);

importPreset(file);

exportPreset(id);
```

Встроенные пресеты должны храниться отдельно от пользовательских.

Импортированные данные обязательно валидируются.

Загрузка пресета должна проходить через Configuration Manager, а не напрямую изменять состояние приложения.

Реализация этапа 12.2:

- встроенные пресеты доступны без записи в LocalStorage;
- пользовательские пресеты сохраняются в одном версионированном объекте;
- последняя конфигурация сохраняется вместе с пользовательскими пресетами;
- схема хранения имеет `schemaVersion`;
- данные схемы 0 мигрируются в текущую схему;
- неизвестные будущие версии отклоняются;
- повреждённый JSON или невалидная конфигурация фиксируются в `lastError`;
- недоступный LocalStorage не должен прекращать работу приложения;
- изменения состояния автоматически сохраняются как последняя конфигурация;
- пользовательские пресеты поддерживают создание, обновление, удаление,
  загрузку, импорт и экспорт;
- встроенные пресеты нельзя изменять или удалять.

`PresetManager.initialize()` восстанавливает последнюю конфигурацию, если она
сохранена. URL State Manager применяется после него и имеет приоритет для
явно переданной ссылки.

# 16. URL State Manager

`src/features/url/` отвечает за сериализацию конфигурации в URL.

Поддерживать:

- Создание URL из текущего состояния.
- Восстановление состояния по URL.
- Проверку параметров.
- Версионирование формата.
- Кодирование сложных конфигураций.

Для простых конфигураций использовать читаемые query-параметры.

Для сложных — компактное представление JSON с кодированием Base64URL.

URL должен восстанавливать математически значимые параметры и настройки палитры.

Технические параметры устройства, например доступность GPU, не следует жёстко кодировать в ссылке как обязательное условие выполнения.

При открытии URL конфигурация проходит проверку и только после этого передаётся State Manager.

# 17. Storage Layer

## 17.1. LocalStorage

Используется для небольших данных:

- Последняя конфигурация.
- Настройки интерфейса.
- Предпочтения пользователя.

Реализация этапа 12.2 использует ключ `fracta-lab:presets` и JSON-объект:

```javascript
{
  schemaVersion: 1,
  customPresets: [],
  lastConfig: {
    savedAt: "2026-01-01T00:00:00.000Z",
    config: {}
  }
}
```

Все значения проходят через Config Manager. При чтении проверяются типы,
диапазоны, названия, даты и идентификаторы. Невалидные данные не передаются
State Manager. LocalStorage не должен использоваться напрямую из UI или
Application Core.

## 17.2. IndexedDB

Используется для:

- Пользовательских пресетов.
- Импортированных конфигураций.
- Потенциально крупных данных.

## 17.3. Storage Manager

Предоставляет единый интерфейс для хранения данных.

UI и Application Core не должны напрямую выполнять запросы к IndexedDB или LocalStorage.

Хранилище должно поддерживать обработку ошибок, недоступности и повреждённых данных.

# 18. PWA Architecture

PWA реализуется через:

- Web App Manifest.
- Service Worker.
- Cache API.

Service Worker отвечает за кэширование статических ресурсов приложения.

Основные требования:

- Корректная работа на GitHub Pages.
- Учет базового пути репозитория.
- Версионирование кэша.
- Удаление устаревших кэшей.
- Обновление приложения.
- Offline-запуск после первоначальной загрузки.

PWA не должна кэшировать динамические вычислительные результаты без отдельной необходимости.

Обновление приложения не должно приводить к потере пользовательских пресетов.

# 19. Поток данных при рендеринге

Основной сценарий:

1. Пользователь меняет параметр через UI.
2. UI передаёт действие Application Core.
3. Application Core вызывает Configuration Manager.
4. Configuration Manager проверяет изменения.
5. State Manager обновляет состояние.
6. Генерируется событие изменения конфигурации.
7. Application Core формирует render request.
8. Engine Manager выбирает движок.
9. Вычислительный движок выполняет задачу.
10. Renderer отображает результат.
11. UI получает обновлённый статус.

Диаграмма:

```mermaid
sequenceDiagram
    participant U as User
    participant UI as UI
    participant APP as Application Core
    participant STATE as State Manager
    participant ENGINE as Engine Manager
    participant WORK as Compute Engine
    participant RENDER as Renderer

    U->>UI: Change parameter
    UI->>APP: Update configuration
    APP->>STATE: Update state
    STATE-->>APP: Updated state
    APP->>ENGINE: Render request
    ENGINE->>WORK: Execute
    WORK-->>ENGINE: Result
    ENGINE-->>RENDER: Render result
    RENDER-->>UI: Update status
```

# 20. Управление параллельными рендерингами

При быстром перемещении и масштабировании могут возникать многочисленные запросы на вычисления.

Необходимо реализовать механизм управления заданиями.

Каждому запросу присваивается уникальный `renderId`.

Если поступает новый запрос:

1. Предыдущий запрос помечается устаревшим.
2. Движок получает команду отмены, если это возможно.
3. Новый запрос получает новый `renderId`.
4. Результаты устаревших задач игнорируются.
5. Только актуальный результат может обновить основной экран.

Нельзя допускать, чтобы медленный старый запрос заменял более новый результат.

Для CPU Engine использовать отмену задач на уровне Worker и планировщика тайлов.

Для GPU Engine использовать механизм управления очередью запросов и актуальностью результатов.

# 21. Обработка ошибок и жизненный цикл

Каждая подсистема должна иметь определённый жизненный цикл:

- Initialize.
- Ready.
- Running.
- Error.
- Disposed.

Обработка ошибок должна быть централизованной настолько, насколько это возможно, но не должна скрывать источник ошибки.

Примеры:

- WebGL2 недоступен.
- WebGPU недоступен.
- Ошибка компиляции shader.
- Потеря GPU-контекста.
- Ошибка создания Worker.
- Ошибка IndexedDB.
- Некорректный пресет.
- Ошибка экспорта.
- Невозможность выполнить Deep Zoom с текущими ресурсами.

Пользователь должен получать понятное сообщение.

Техническая информация должна записываться в диагностический журнал.

Нельзя безусловно перехватывать ошибки и продолжать выполнение с некорректным состоянием.

# 22. Правила производительности

1. Тяжёлые CPU-вычисления выполняются в Web Workers.
2. GPU-вычисления выполняются через WebGL2 или WebGPU.
3. Не выполнять лишнее копирование больших массивов.
4. Использовать transferable objects для передачи буферов.
5. Повторно использовать Worker и GPU-ресурсы.
6. Не пересоздавать shader и pipeline при каждом рендеринге без необходимости.
7. Использовать адаптивное разрешение.
8. Приостанавливать необязательные вычисления при скрытии вкладки.
9. Не обновлять UI слишком часто.
10. Освобождать ресурсы при переключении движка и закрытии приложения.
11. Не выполнять повторный математический расчёт при изменении только палитры, если сохранены необходимые данные.
12. Ограничивать параллельные задачи с учётом доступных ресурсов.

# 23. Правила расширения архитектуры

## 23.1. Добавление нового фрактала

При добавлении фрактала необходимо:

1. Создать отдельное определение в `src/fractals/`.
2. Реализовать математическую CPU-версию.
3. Добавить определение в Registry.
4. Добавить GPU-реализации, если они поддерживаются.
5. Добавить проверку параметров.
6. Добавить контрольные математические тесты.
7. Добавить UI-параметры, если они необходимы.
8. Обновить документацию.

Добавление фрактала не должно требовать переписывания Application Core.

## 23.2. Добавление нового движка

Новый движок должен:

1. Реализовывать Engine Interface.
2. Иметь собственную проверку доступности.
3. Поддерживать управление жизненным циклом.
4. Поддерживать отмену задач или документированные ограничения отмены.
5. Возвращать согласованный формат результата.
6. Быть зарегистрированным в Engine Manager.
7. Иметь тесты совместимости.

## 23.3. Добавление новой функции

Новая функция должна располагаться в отдельной подсистеме, если она имеет самостоятельную ответственность.

Не следует добавлять всю новую функциональность в `app.js`.

# 24. Тестирование архитектуры

Обязательные уровни тестирования:

**Unit Tests**
- Математические алгоритмы.
- Coordinate Mapper.
- Configuration Manager.
- State Manager.
- Palette Manager.
- Precision Manager.
- URL State Manager.

**Integration Tests**
- Engine Manager.
- CPU Engine.
- WebGL2 Engine.
- WebGPU Engine.
- Preset Manager.
- Export Manager.
- Storage Manager.

**Compatibility Tests**
- Браузеры с WebGL2.
- Браузеры с WebGPU.
- Браузеры без WebGPU.
- CPU fallback.
- Offline PWA.

Для математических алгоритмов должны использоваться контрольные точки и ожидаемые результаты.

Для GPU необходимо учитывать допустимые погрешности вычислений.

# 25. Правила для ИИ-агента

При разработке FractaLab ИИ-агент должен соблюдать следующие правила.

1. Перед изменением файла изучать его текущую реализацию и зависимости.
2. Перед созданием нового модуля проверять, не существует ли уже соответствующая функциональность.
3. Не дублировать существующие механизмы.
4. Не помещать всю реализацию в один файл.
5. Не смешивать UI, математические алгоритмы и GPU-код.
6. Не использовать глобальные переменные для передачи состояния.
7. Не создавать циклические зависимости между модулями.
8. Не обращаться к внутренним переменным другого модуля.
9. Использовать ES Modules.
10. Соблюдать единый стиль именования.
11. Проверять корректность типов и параметров на границах подсистем.
12. Обрабатывать асинхронные ошибки.
13. Не оставлять фиктивные реализации.
14. Добавлять тесты для новой математической функциональности.
15. Обновлять документацию при изменении публичных интерфейсов.
16. Не менять архитектуру ради локального упрощения кода без оценки последствий.
17. Не использовать backend для функций, которые могут выполняться непосредственно в браузере.
18. Не добавлять зависимости без обоснованной необходимости.
19. Не хранить секреты или приватные ключи в клиентском коде.
20. Проверять production-сборку перед завершением значимого этапа.

Если задача затрагивает несколько подсистем, агент должен сначала определить последовательность изменений и зависимости между ними.

# 26. Критерии архитектурной готовности

Архитектура считается реализованной корректно, когда:

- Application Core не содержит математических алгоритмов.
- UI не зависит напрямую от GPU API.
- Fractal Core не зависит от DOM.
- Все вычислительные движки используют общий контракт.
- Engine Manager может переключать движки.
- State Manager является единым источником состояния.
- CPU Engine использует Web Workers.
- Renderer отделён от вычислительных алгоритмов.
- Deep Zoom изолирован в Precision Layer.
- Пресеты и URL используют общую схему конфигурации.
- Экспорт не зависит от текущего размера экранного Canvas.
- PWA работает без backend.
- Подсистемы можно тестировать независимо.
- Добавление нового фрактала не требует переписывания существующих слоёв.

# 27. Архитектурные решения, которые нельзя менять без обоснования

| Решение | Причина |
|---|---|
| Модульная архитектура ES Modules | Поддерживаемость и разделение ответственности |
| Единый State Manager | Исключение рассинхронизации состояния |
| Общий Engine Interface | Независимость UI от вычислительной технологии |
| CPU через Web Workers | Отсутствие блокировки интерфейса |
| WebGL2 как основной GPU fallback | Совместимость |
| WebGPU как дополнительный движок | Доступ к современным GPU-возможностям |
| Отдельный Precision Layer | Изоляция сложной численной логики |
| Независимый Renderer | Разделение вычислений и отображения |
| IndexedDB для пресетов | Поддержка структурированных пользовательских данных |
| GitHub Pages | Статическое размещение без backend |

---

# 28. Заключение

Архитектура FractaLab должна обеспечивать развитие приложения от базового визуализатора Mandelbrot до полноценной системы исследования фракталов с несколькими вычислительными движками, повышенной точностью и автономной работой.

Приоритетом является не максимальное количество модулей, а правильное разделение ответственности и согласованные интерфейсы между ними.

Любая новая функциональность должна вписываться в существующую архитектуру, а не создавать параллельную систему управления состоянием, вычислениями или отображением.

**Главное правило:** математическое ядро определяет, что вычислять; вычислительный движок определяет, как вычислять; Renderer определяет, как отображать; Application Core координирует работу; UI предоставляет пользователю управление.
