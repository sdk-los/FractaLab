# FractaLab — Development Guide

**Документ:** `development.md`  
**Проект:** FractaLab  
**Назначение:** руководство по разработке, настройке окружения, организации кода, тестированию, управлению Git и публикации проекта на GitHub Pages.

---

## 1. Назначение документа

Этот документ описывает практический процесс разработки FractaLab.

Он предназначен для разработчиков и ИИ-агентов, которые будут создавать, изменять и поддерживать проект.

Документ определяет:

- требования к рабочему окружению;
- установку и запуск проекта;
- использование Vite;
- структуру репозитория;
- правила организации JavaScript-модулей;
- правила работы с вычислительными движками;
- работу с Web Workers и шейдерами;
- тестирование;
- контроль качества кода;
- управление версиями через Git;
- автоматизацию CI;
- публикацию на GitHub Pages;
- обработку ошибок;
- правила взаимодействия ИИ-агента с проектом.

Основная цель — обеспечить воспроизводимый процесс разработки, при котором проект остаётся модульным, тестируемым и пригодным для дальнейшего расширения.

Документ дополняет:

- `architecture.md`;
- `fractal_algorithms.md`;
- `rendering_engines.md`;
- `deep_zoom.md`;
- `performance.md`.

---

## 2. Технологический стек

### 2.1. Основные технологии

| Технология | Назначение |
|---|---|
| HTML5 | Структура приложения |
| CSS3 | Оформление и интерфейс |
| JavaScript ES Modules | Основной язык разработки |
| Vite | Dev Server и Production Build |
| Node.js | Локальная разработка и сборка |
| npm | Управление зависимостями |
| Git | Контроль версий |
| GitHub | Хранение исходного кода |
| GitHub Actions | Автоматическое тестирование и публикация |
| GitHub Pages | Статический хостинг |
| Web Workers | Параллельные CPU-вычисления |
| WebGL2 | GPU-вычисления |
| WebGPU | Расширенные GPU-вычисления |
| IndexedDB | Локальное хранение больших данных |
| LocalStorage | Хранение небольших настроек |
| Service Worker | PWA и offline caching |

### 2.2. Архитектурный подход

Проект разрабатывается как модульное клиентское приложение.

Основной стек — нативный JavaScript без обязательного UI-фреймворка.

React, Vue и другие крупные UI-фреймворки не являются обязательными.

Это позволяет:

- уменьшить количество зависимостей;
- лучше контролировать производительность;
- сохранить прозрачную архитектуру;
- самостоятельно управлять Canvas и GPU;
- проще взаимодействовать с Web Workers;
- уменьшить размер итоговой сборки.

При необходимости отдельные библиотеки можно добавлять для конкретных задач, но не следует вводить зависимости без обоснования.

### 2.3. Роль Node.js

Node.js используется исключительно в процессе разработки и сборки.

Он необходим для:

- запуска Vite;
- установки зависимостей;
- запуска тестов;
- подготовки Production Build;
- работы вспомогательных инструментов.

Node.js не должен быть необходим пользователю опубликованного приложения.

После выполнения:

```bash
npm run build
```

Vite создаёт готовую статическую версию приложения в каталоге `dist`.

GitHub Pages публикует содержимое этого каталога.

Посетителю достаточно открыть ссылку в браузере.

---

## 3. Требования к рабочему окружению

### 3.1. Программное обеспечение

Для разработки необходимо:

- Windows 10/11, macOS или Linux;
- Visual Studio Code;
- Node.js;
- npm;
- Git;
- браузер с поддержкой современных Web API;
- учётная запись GitHub.

Для проверки GPU-функций желательно иметь несколько браузеров или устройств с различными графическими возможностями.

### 3.2. Node.js

Необходимо установить версию Node.js, совместимую с выбранной версией Vite и тестового окружения.

При использовании актуальных Vite и Vitest необходимо учитывать их требования к Node.js.

Для исходной конфигурации проекта рекомендуется использовать Node.js 24 LTS, если выбранные версии зависимостей официально поддерживают его.

Версию необходимо зафиксировать в `.nvmrc`:

```text
24
```

Также рекомендуется указать ограничение в `package.json`:

```json
{
  "engines": {
    "node": ">=22.12.0"
  }
}
```

Эти значения нужно проверять при обновлении Vite и Vitest. Фактическая версия Node.js на компьютере разработчика и в GitHub Actions должна быть согласована.

Официальные источники:

- https://nodejs.org/
- https://vite.dev/guide/
- https://vitest.dev/guide/

### 3.3. Проверка установки

В терминале выполнить:

```bash
node -v
npm -v
git --version
```

Если команды возвращают версии программ, окружение готово к дальнейшей настройке.

### 3.4. Visual Studio Code

Рекомендуемые расширения:

| Расширение | Назначение |
|---|---|
| ESLint | Проверка JavaScript |
| Prettier | Форматирование |
| GitLens | Работа с Git |
| Vitest | Работа с тестами |
| Playwright Test | E2E-тестирование |
| Error Lens | Отображение ошибок непосредственно в редакторе |

Расширения не должны становиться обязательными зависимостями приложения.

---

## 4. Создание проекта

### 4.1. Создание репозитория

Создать репозиторий GitHub:

```text
FractaLab
```

Рекомендуется использовать ветку:

```text
main
```

для стабильной версии проекта.

После создания репозитория клонировать его:

```bash
git clone https://github.com/USERNAME/FractaLab.git

cd FractaLab
```

### 4.2. Инициализация Vite

Создать проект на основе Vanilla JavaScript.

Можно использовать:

```bash
npm create vite@latest . -- --template vanilla
```

После создания структуры установить зависимости:

```bash
npm install
```

Если репозиторий уже содержит необходимые файлы, не следует повторно запускать инициализацию поверх существующей структуры.

### 4.3. Установка основных инструментов

Vite:

```bash
npm install -D vite
```

Vitest:

```bash
npm install -D vitest
```

Playwright:

```bash
npm install -D @playwright/test
```

Установка браузеров Playwright:

```bash
npx playwright install
```

Для Linux в CI можно использовать:

```bash
npx playwright install --with-deps
```

Дополнительные инструменты следует устанавливать только тогда, когда для них существует практическая необходимость.

### 4.4. Фиксация зависимостей

После установки необходимо сохранить:

- `package.json`;
- `package-lock.json`.

Файл `package-lock.json` должен находиться в Git.

Для воспроизводимой установки использовать:

```bash
npm ci
```

Не следует использовать `npm install` в автоматических Production Build, если требуется строгое воспроизведение lock-файла.

---

## 5. Настройка Vite

### 5.1. Назначение Vite

Vite используется для двух основных задач.

**Development Server**

Позволяет запускать проект локально, отслеживать изменения файлов и автоматически обновлять страницу.

**Production Build**

Компилирует и оптимизирует проект, подготавливая статические файлы для публикации.

Vite не должен выполнять математические вычисления фракталов на сервере.

Вычисления происходят непосредственно в браузере.

### 5.2. vite.config.js

Основной конфигурационный файл:

```javascript
import { defineConfig } from 'vite';

export default defineConfig({
    base: '/FractaLab/',

    build: {
        outDir: 'dist',
        emptyOutDir: true,
        sourcemap: false,
    },

    worker: {
        format: 'es',
    },
});
```

Значение:

```javascript
base: '/FractaLab/'
```

необходимо для публикации проекта в репозитории с адресом:

```text
https://USERNAME.github.io/FractaLab/
```

Если название репозитория изменится, значение `base` необходимо изменить.

Если проект будет опубликован непосредственно на корневом домене или пользовательском домене, базовый путь обычно будет `/`.

### 5.3. index.html

`index.html` должен находиться в корне проекта.

Пример:

```html
<!doctype html>
<html lang="ru">
<head>
    <meta charset="UTF-8">

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    >

    <meta
        name="theme-color"
        content="#080b12"
    >

    <meta
        name="description"
        content="FractaLab — интерактивная визуализация математических фракталов."
    >

    <title>FractaLab</title>
</head>

<body>
    <div id="app"></div>

    <script
        type="module"
        src="/src/main.js"
    ></script>
</body>
</html>
```

Этот файл является точкой входа Vite.

Не следует помещать основной `index.html` в каталог `public`.

### 5.4. npm scripts

В `package.json` необходимо предусмотреть стандартные команды:

```json
{
    "scripts": {
        "dev": "vite",
        "build": "vite build",
        "preview": "vite preview",

        "test": "vitest run",
        "test:watch": "vitest",
        "test:unit": "vitest run",
        "test:e2e": "playwright test",

        "check": "npm run test:unit && npm run build"
    }
}
```

Команды:

| Команда | Назначение |
|---|---|
| `npm run dev` | Локальная разработка |
| `npm run build` | Production Build |
| `npm run preview` | Локальный просмотр сборки |
| `npm run test` | Запуск тестов |
| `npm run test:watch` | Тестирование с отслеживанием изменений |
| `npm run test:unit` | Unit-тесты |
| `npm run test:e2e` | E2E-тесты |
| `npm run check` | Основная проверка проекта |

`vite preview` предназначен для локальной проверки готовой сборки, а не для размещения Production-сайта.

### 5.5. Работа с Vite Assets

Для ресурсов, которые должны обрабатываться сборщиком, следует использовать импорты.

Пример:

```javascript
import logoUrl from './assets/logo.svg';
```

Для GLSL и WGSL можно использовать импорт содержимого как строки:

```javascript
import mandelbrotShader from './shaders/mandelbrot.wgsl?raw';
```

Для Worker следует использовать поддерживаемую Vite форму импорта:

```javascript
const worker = new Worker(
    new URL(
        './workers/fractal_worker.js',
        import.meta.url
    ),
    {
        type: 'module',
    }
);
```

Такой подход позволяет Vite корректно включать Worker в итоговую сборку.

Нельзя жёстко прописывать пути к исходным файлам из каталога `src` в производственном коде.

---

## 6. Структура репозитория

### 6.1. Общая структура

Рекомендуемая структура:

```text
FractaLab/
│
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── playwright.config.js
├── .nvmrc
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
│   │   ├── mandelbrot.js
│   │   ├── julia.js
│   │   ├── burning_ship.js
│   │   ├── tricorn.js
│   │   ├── multibrot.js
│   │   └── newton.js
│   │
│   ├── engines/
│   │   ├── engine_interface.js
│   │   ├── engine_manager.js
│   │   ├── cpu/
│   │   ├── webgl/
│   │   └── webgpu/
│   │
│   ├── precision/
│   │   ├── precision_manager.js
│   │   ├── arithmetic/
│   │   ├── viewport/
│   │   └── perturbation/
│   │
│   ├── rendering/
│   │   ├── renderer.js
│   │   ├── canvas_manager.js
│   │   ├── viewport.js
│   │   ├── resolution_manager.js
│   │   └── progressive_renderer.js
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
│   ├── performance/
│   │   ├── performance_manager.js
│   │   ├── benchmark_manager.js
│   │   ├── quality_manager.js
│   │   └── memory_manager.js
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
│       ├── main.css
│       ├── variables.css
│       ├── layout.css
│       ├── components.css
│       └── themes.css
│
├── tests/
│   ├── unit/
│   │   ├── fractals/
│   │   ├── precision/
│   │   ├── rendering/
│   │   └── utils/
│   │
│   ├── integration/
│   │   ├── engines/
│   │   ├── viewport/
│   │   └── storage/
│   │
│   ├── e2e/
│   │   ├── application.spec.js
│   │   ├── rendering.spec.js
│   │   └── navigation.spec.js
│   │
│   └── fixtures/
│       ├── fractals/
│       └── viewport/
│
├── docs/
│   ├── architecture.md
│   ├── fractal_algorithms.md
│   ├── rendering_engines.md
│   ├── deep_zoom.md
│   ├── performance.md
│   ├── development.md
│   └── roadmap.md
│
└── .github/
    └── workflows/
        ├── ci.yml
        └── deploy.yml
```

### 6.2. Правила размещения файлов

Каждый модуль должен отвечать за одну логическую область.

Примеры:

- формулы Mandelbrot находятся в математической подсистеме;
- управление Worker Pool находится в CPU Engine;
- создание GPU Pipelines находится в WebGPU Engine;
- изменение масштаба находится в Interaction Layer;
- цветовые переходы находятся в Palette Manager;
- отображение Canvas находится в Renderer.

Нельзя создавать большие файлы, содержащие одновременно интерфейс, математические алгоритмы и управление GPU.

### 6.3. Разделение кода

В каждом крупном модуле допускаются дополнительные подкаталоги.

Например, CPU Engine может содержать:

```text
cpu/
├── cpu_engine.js
├── worker_pool.js
├── tile_scheduler.js
├── result_buffer.js
└── workers/
    ├── fractal_worker.js
    └── worker_protocol.js
```

Это предпочтительнее одного файла на несколько тысяч строк.

### 6.4. Идентификаторы

Для идентификаторов фракталов и других сущностей необходимо использовать единый стиль kebab-case:

```text
mandelbrot
julia
burning-ship
tricorn
multibrot
newton
```

Идентификаторы должны быть стабильными.

Их не следует менять только ради изменения отображаемого названия.

---

## 7. Правила организации JavaScript-кода

### 7.1. ES Modules

Весь основной JavaScript должен использовать ES Modules.

Пример:

```javascript
import { EngineManager } from './engine_manager.js';

export class Application {
    constructor() {
        this.engineManager = new EngineManager();
    }
}
```

Не рекомендуется использовать глобальные переменные для передачи состояния между подсистемами.

### 7.2. Separation of Concerns

Каждый модуль должен иметь одну чёткую ответственность.

Например:

- `EngineManager` выбирает движок;
- `CPUEngine` выполняет CPU-вычисления;
- `Renderer` управляет отображением;
- `PaletteManager` окрашивает результаты;
- `PrecisionManager` выбирает уровень точности.

Один модуль не должен напрямую выполнять работу нескольких независимых подсистем.

### 7.3. Зависимости между модулями

Предпочтительно использовать передачу зависимостей через конструкторы или явные параметры.

Не следует импортировать внутренние модули приложения из произвольных мест.

Необходимо избегать циклических зависимостей.

Слои Domain и Math не должны зависеть от UI.

### 7.4. Именование

Рекомендуемый стиль:

- файлы — `snake_case.js`;
- переменные и функции — `camelCase`;
- классы — `PascalCase`;
- константы — `UPPER_SNAKE_CASE`;
- CSS-классы — `kebab-case`.

Пример:

```javascript
const MAX_ITERATIONS = 1000;

function calculateMandelbrot() {
    // Implementation
}

class PrecisionManager {
    // Implementation
}
```

### 7.5. Комментарии

Комментарии должны объяснять:

- математически сложные операции;
- нетривиальные решения;
- причины ограничения;
- особенности работы с GPU;
- особенности управления памятью;
- условия совместимости.

Не нужно комментировать каждую очевидную строку.

### 7.6. Обработка ошибок

Ошибки не должны игнорироваться.

Нежелательно:

```javascript
try {
    initializeEngine();
} catch (error) {}
```

Предпочтительно:

```javascript
try {
    await initializeEngine();
} catch (error) {
    logger.error(
        'Engine initialization failed',
        error
    );

    throw error;
}
```

Ошибки должны либо обрабатываться соответствующим компонентом, либо передаваться выше по архитектуре.

### 7.7. Асинхронность

Все длительные операции должны быть асинхронными.

Это касается:

- инициализации движков;
- создания GPU Pipeline;
- выполнения экспорта;
- работы с IndexedDB;
- загрузки ресурсов;
- вычислений, распределённых между Worker.

Необходимо корректно обрабатывать отмену задач и устаревшие результаты.

### 7.8. Горячие вычислительные циклы

В математических циклах необходимо минимизировать:

- создание новых объектов;
- выделение памяти;
- преобразования типов;
- повторные вычисления одинаковых выражений;
- вызовы дорогих функций.

Оптимизация должна сопровождаться тестами корректности.

---

## 8. Работа с HTML, CSS и интерфейсом

### 8.1. Принцип построения

Интерфейс должен быть разделён на логические компоненты.

Рекомендуемые основные области:

- Application Shell;
- Header;
- Fractal Canvas;
- Main Toolbar;
- Settings Panel;
- Fractal Selector;
- Palette Selector;
- Performance Panel;
- Export Panel;
- Notifications;
- Contextual Controls.

### 8.2. Независимость UI

UI-компоненты должны взаимодействовать с Application Core через определённые интерфейсы.

Они не должны:

- самостоятельно вычислять фракталы;
- выбирать математические алгоритмы;
- напрямую создавать GPU Pipelines;
- самостоятельно управлять Worker Pool.

### 8.3. CSS

Стили следует разделять по назначению.

Основные принципы:

- использовать CSS Variables;
- не дублировать значения цветов и отступов;
- разделять стили компонентов;
- предусматривать адаптивность;
- сохранять контрастность интерфейса;
- избегать чрезмерно сложных селекторов;
- по возможности не использовать принудительное переопределение стилей через `!important`.

### 8.4. Состояние интерфейса

Данные приложения должны храниться централизованно.

UI должен подписываться на изменения состояния, а не самостоятельно изменять внутренние структуры других модулей.

Это позволяет сохранять единое состояние при переключении движка, палитры и параметров фрактала.

---

## 9. Работа с Web Workers и GPU

### 9.1. Web Workers

Worker должны находиться в соответствующих каталогах вычислительных движков.

Рекомендуется использовать модульные Worker:

```javascript
const worker = new Worker(
    new URL(
        './workers/fractal_worker.js',
        import.meta.url
    ),
    {
        type: 'module',
    }
);
```

Необходимо:

- использовать единый протокол сообщений;
- включать `renderId` в сообщения;
- не передавать некорректные данные;
- использовать Transferable Objects при необходимости;
- правильно освобождать Worker;
- обрабатывать ошибки.

### 9.2. SharedArrayBuffer

SharedArrayBuffer допускается использовать как дополнительную оптимизацию.

Но он не должен быть обязательным для работы CPU Engine.

Его использование зависит от cross-origin isolation и соответствующих заголовков безопасности.

Нельзя строить обязательную архитектуру приложения на предположении, что SharedArrayBuffer доступен на GitHub Pages во всех условиях.

### 9.3. GLSL

Шейдеры WebGL2 должны храниться отдельно от JavaScript.

Для каждого фрактала желательно иметь отдельную математическую реализацию.

Общие части шейдеров можно выносить в переиспользуемые модули, если это не нарушает математическую семантику.

Перед использованием Shader Program необходимо проверять результат компиляции и связывания.

### 9.4. WGSL

Шейдеры WebGPU должны храниться отдельно.

Для каждого Pipeline необходимо:

- проверять ошибки создания;
- корректно настраивать Bind Groups;
- проверять размеры буферов;
- учитывать GPU Limits;
- использовать согласованные структуры данных.

### 9.5. Общий математический контракт

CPU, WebGL2 и WebGPU должны реализовывать одну математическую модель.

Нельзя исправлять расхождение между движками только визуальной коррекцией цветов.

При обнаружении расхождения необходимо проверить:

- порядок операций;
- координатное преобразование;
- условие выхода;
- номер итерации;
- точность арифметики;
- преобразование результатов.

---

## 10. Тестирование

### 10.1. Общая стратегия

Тестирование должно проводиться на нескольких уровнях:

1. Unit Tests.
2. Integration Tests.
3. End-to-End Tests.
4. GPU Tests.
5. Performance Tests.
6. Regression Tests.

Каждая новая математическая функция должна сопровождаться тестами.

### 10.2. Unit Tests

Для Unit Tests рекомендуется использовать Vitest.

Он интегрируется с Vite и позволяет использовать общую конфигурацию проекта.

Путь:

```text
tests/unit/
```

Тестировать необходимо:

- комплексную арифметику;
- Mandelbrot;
- Julia;
- Burning Ship;
- Tricorn;
- Multibrot;
- Newton;
- преобразование координат;
- Double-Double;
- Precision Manager;
- сериализацию Viewport;
- работу палитр;
- математические утилиты.

Пример:

```javascript
import { describe, expect, it } from 'vitest';

import {
    mandelbrot
} from '../../../src/fractals/mandelbrot.js';

describe('Mandelbrot', () => {
    it('keeps zero inside the set', () => {
        const result = mandelbrot(
            0,
            0,
            100
        );

        expect(result.status).toBe('bounded');
    });
});
```

Это иллюстрация структуры теста. Фактический контракт результата должен соответствовать `fractal_algorithms.md`.

### 10.3. Integration Tests

Integration Tests должны проверять взаимодействие модулей.

Например:

- Engine Manager и CPU Engine;
- CPU Engine и Worker Pool;
- Renderer и Canvas Manager;
- Precision Manager и Reference Orbit;
- Palette Manager и Render Frame;
- Export Manager и выбранный движок.

### 10.4. End-to-End Tests

Для E2E рекомендуется использовать Playwright.

Тесты должны проверять поведение приложения в настоящем браузере.

Примеры сценариев:

1. Открытие приложения.
2. Отображение стартового фрактала.
3. Изменение фрактала.
4. Изменение палитры.
5. Zoom.
6. Pan.
7. Изменение количества итераций.
8. Сохранение состояния в URL.
9. Восстановление сохранённого состояния.
10. Экспорт PNG.
11. Переключение движка.
12. Работа CPU fallback.

### 10.5. GPU Tests

GPU-тесты должны быть отдельной категорией.

Необходимо учитывать, что доступность WebGL2 и WebGPU в тестовом окружении может отличаться от доступности на обычном компьютере пользователя.

Поэтому:

- наличие API проверяется автоматически;
- недоступность API должна обрабатываться как отдельный результат теста;
- CPU fallback обязательно проверяется;
- реальные GPU-сценарии дополнительно тестируются на физических устройствах;
- сравнение GPU и CPU выполняется с учётом допустимой численной погрешности.

Нельзя считать отсутствие WebGPU в CI доказательством неправильной реализации WebGPU.

### 10.6. Regression Tests

Необходимо сохранять контрольные математические значения.

После изменения алгоритмов следует проверять:

- контрольные точки фракталов;
- численную точность;
- координатную систему;
- корректность выхода;
- сходимость Newton;
- отсутствие ошибок в GPU-шейдерах;
- корректность Deep Zoom.

Сравнение изображений может использоваться как дополнительная проверка, но не должно заменять математические тесты.

### 10.7. Performance Tests

Benchmark должен проверять:

- скорость CPU;
- скорость GPU;
- работу Worker Pool;
- влияние размера тайлов;
- время окрашивания;
- потребление памяти;
- скорость построения Reference Orbit;
- количество Glitches;
- время экспорта.

Тесты производительности должны использовать одинаковые входные данные.

### 10.8. Тестовые команды

Основные команды:

```bash
npm run test:unit
```

```bash
npm run test:e2e
```

```bash
npm run build
```

Перед публикацией все обязательные проверки должны завершаться успешно.

---

## 11. Конфигурация тестирования

### 11.1. Vitest

В `vite.config.js` можно добавить параметры Vitest.

Пример:

```javascript
/// <reference types="vitest/config" />

import { defineConfig } from 'vite';

export default defineConfig({
    base: '/FractaLab/',

    build: {
        outDir: 'dist',
        emptyOutDir: true,
    },

    test: {
        environment: 'node',

        include: [
            'tests/unit/**/*.test.js',
        ],

        coverage: {
            include: [
                'src/fractals/**/*.js',
                'src/precision/**/*.js',
                'src/utils/**/*.js',
            ],

            exclude: [
                'src/**/*.worker.js',
            ],
        },
    },
});
```

Это базовая конфигурация.

Требования к среде тестирования отдельных модулей могут отличаться.

Например, модули, использующие `window`, Canvas или другие браузерные API, следует тестировать в подходящем браузерном окружении или с явно настроенными заглушками.

### 11.2. Playwright

Рекомендуется использовать отдельный конфигурационный файл:

```text
playwright.config.js
```

Пример:

```javascript
import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './tests/e2e',

    fullyParallel: true,

    retries: 1,

    reporter: 'html',

    use: {
        baseURL: 'http://127.0.0.1:4173',
        headless: true,
    },

    webServer: {
        command: 'npm run dev -- --host 127.0.0.1',

        url: 'http://127.0.0.1:5173',

        reuseExistingServer: !process.env.CI,

        timeout: 30000,
    },
});
```

Для тестирования Production Build вместо Dev Server допускается использовать `vite preview`.

Для CI рекомендуется использовать один Worker Playwright на тестовый процесс, если параллельное выполнение создаёт нестабильность.

### 11.3. Тестирование GitHub Pages Base Path

Отдельно необходимо проверять работу приложения в подкаталоге.

Например:

```text
/FractaLab/
```

Тест должен подтверждать, что:

- index.html открывается;
- JavaScript загружается;
- CSS загружается;
- Worker создаются;
- шейдеры доступны;
- иконки загружаются;
- Service Worker регистрируется по правильному пути;
- отсутствуют запросы к ошибочным корневым URL.

---

## 12. Git и управление версиями

### 12.1. Основные ветки

Рекомендуется использовать:

```text
main
```

для стабильной версии.

Для разработки создаются отдельные ветки.

Примеры:

```text
feature/deep-zoom
feature/webgpu-engine
feature/palette-system

fix/viewport-coordinates
fix/worker-cancellation

docs/development-guide
docs/architecture-update
```

### 12.2. Рабочий процесс

Рекомендуемая последовательность:

1. Создать ветку от `main`.
2. Выполнить изменение.
3. Добавить или обновить тесты.
4. Запустить обязательные проверки.
5. Проверить Production Build.
6. Создать Commit.
7. Отправить ветку в GitHub.
8. Создать Pull Request.
9. Проверить результаты CI.
10. После проверки объединить изменения с `main`.

### 12.3. Commit Messages

Рекомендуется использовать Conventional Commits.

Примеры:

```text
feat: add Julia fractal
feat: implement CPU worker pool
fix: correct viewport coordinate mapping
fix: handle WebGPU device loss
perf: optimize Mandelbrot iterations
test: add Double-Double arithmetic tests
docs: update development guide
refactor: separate palette processing
```

Основные типы:

| Тип | Назначение |
|---|---|
| `feat` | Новая функция |
| `fix` | Исправление |
| `perf` | Оптимизация |
| `refactor` | Изменение структуры без изменения поведения |
| `test` | Тесты |
| `docs` | Документация |
| `build` | Сборка и инструменты |
| `chore` | Вспомогательные изменения |

### 12.4. Размер изменений

Не рекомендуется объединять в один Commit:

- полное переписывание Engine Manager;
- изменение нескольких математических алгоритмов;
- переработку интерфейса;
- обновление всей документации.

Лучше разделять большие изменения на логически независимые этапы.

### 12.5. Запрет на прямые изменения main

По возможности следует включить защиту основной ветки:

- Pull Request обязателен;
- обязательные проверки CI;
- запрет Force Push;
- запрет удаления основной ветки.

Для небольшого личного проекта эти правила можно упростить, но проверка перед публикацией должна сохраняться.

---

## 13. GitHub Actions и автоматизация

### 13.1. Назначение

GitHub Actions должен выполнять автоматические проверки проекта.

Основные задачи:

- установка зависимостей;
- запуск Unit Tests;
- проверка сборки;
- проверка Pull Request;
- публикация готовой версии на GitHub Pages.

### 13.2. CI Workflow

Файл:

```text
.github/workflows/ci.yml
```

Пример:

```yaml
name: FractaLab CI

on:
  pull_request:
    branches:
      - main

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1

      - name: Setup Node
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version-file: '.nvmrc'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run unit tests
        run: npm run test:unit

      - name: Build
        run: npm run build
```

Версии GitHub Actions в примере закреплены по commit SHA.

При обновлении Actions необходимо проверять актуальные версии и их SHA в официальных репозиториях.

### 13.3. Deployment Workflow

Файл:

```text
.github/workflows/deploy.yml
```

Пример:

```yaml
name: Deploy FractaLab

on:
  push:
    branches:
      - main

  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest

    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}

    steps:
      - name: Checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1

      - name: Setup Node
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version-file: '.nvmrc'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run unit tests
        run: npm run test:unit

      - name: Build
        run: npm run build

      - name: Setup Pages
        uses: actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d

      - name: Upload artifact
        uses: actions/upload-pages-artifact@184611a949513b20f61dfa428290541c8711cfdf
        with:
          path: './dist'

      - name: Deploy
        id: deployment
        uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346
```

Это пример конфигурации для актуальных версий Actions, опубликованных в документации Vite на момент подготовки документа.

При обновлении зависимостей Actions необходимо повторно проверить совместимость и актуальные SHA.

### 13.4. Результат CI

Если проверка завершилась успешно:

- сборка считается готовой;
- Production Build загружается в GitHub Pages;
- приложение публикуется по адресу GitHub Pages.

Если Unit Tests или Build завершились ошибкой, публикация не должна происходить.

### 13.5. Настройка GitHub Pages

В репозитории открыть:

```text
Settings → Pages
```

В разделе Build and deployment выбрать:

```text
Source: GitHub Actions
```

После этого GitHub Actions сможет публиковать содержимое `dist`.

### 13.6. URL проекта

При названии репозитория:

```text
FractaLab
```

сайт будет доступен по адресу:

```text
https://USERNAME.github.io/FractaLab/
```

Фактический URL определяется владельцем GitHub-аккаунта и настройками репозитория.

---

## 14. Работа с путями и GitHub Pages

### 14.1. Особенность GitHub Pages

Project Site размещается в подкаталоге:

```text
/FractaLab/
```

Поэтому абсолютные пути вида:

```javascript
fetch('/src/shader.wgsl');
```

могут работать локально, но неправильно работать после публикации.

### 14.2. BASE_URL

Для формирования адресов статических ресурсов следует использовать:

```javascript
import.meta.env.BASE_URL
```

Пример:

```javascript
const iconUrl =
    `${import.meta.env.BASE_URL}icons/app.svg`;
```

### 14.3. Worker

Для Worker рекомендуется использовать:

```javascript
new URL('./workers/fractal_worker.js', import.meta.url)
```

Vite сможет обработать такую зависимость при сборке.

### 14.4. Шейдеры

GLSL и WGSL можно импортировать через `?raw`.

Пример:

```javascript
import mandelbrotShader
    from './shaders/mandelbrot.wgsl?raw';
```

Это исключает необходимость вручную формировать абсолютный путь к файлу.

### 14.5. Public Directory

В `public` следует хранить ресурсы, которым необходимо сохранить имя и которые не требуется обрабатывать через граф импортов.

Например:

- `manifest.json`;
- `favicon.svg`;
- иконки;
- `sw.js`;
- `robots.txt`.

Vite копирует содержимое `public` в корень `dist`.

При использовании публичных ресурсов необходимо учитывать `BASE_URL`.

### 14.6. URL Routing

GitHub Pages не предоставляет универсальную серверную настройку fallback для произвольных SPA-маршрутов.

Поэтому для FractaLab рекомендуется:

- одна основная точка входа;
- хранение параметров фрактала в query string;
- использование URL hash для внутренней навигации, если она понадобится;
- отказ от обязательных серверных маршрутов.

Например:

```text
https://USERNAME.github.io/FractaLab/?fractal=mandelbrot
```

Это также упрощает совместное использование ссылок на определённую область фрактала.

---

## 15. PWA и Service Worker

### 15.1. Назначение

PWA позволяет FractaLab:

- устанавливаться как приложение;
- иметь собственную иконку;
- запускаться в отдельном окне;
- сохранять основные статические ресурсы;
- открываться в офлайн-режиме после успешной первоначальной загрузки.

### 15.2. Manifest

Файл:

```text
public/manifest.json
```

должен содержать:

- название приложения;
- короткое название;
- описание;
- start_url;
- scope;
- display;
- theme_color;
- background_color;
- icons.

Пример:

```json
{
    "name": "FractaLab",
    "short_name": "FractaLab",
    "description": "Interactive fractal visualization",
    "start_url": "./",
    "scope": "./",
    "display": "standalone",
    "theme_color": "#080b12",
    "background_color": "#080b12",
    "icons": [
        {
            "src": "./icons/icon-192.png",
            "sizes": "192x192",
            "type": "image/png"
        },
        {
            "src": "./icons/icon-512.png",
            "sizes": "512x512",
            "type": "image/png"
        }
    ]
}
```

Пути и scope должны быть проверены с учётом базового пути GitHub Pages.

### 15.3. Регистрация Service Worker

Регистрацию следует выполнять через `PWA Manager`.

Пример:

```javascript
if ('serviceWorker' in navigator) {
    const serviceWorkerUrl =
        `${import.meta.env.BASE_URL}sw.js`;

    navigator.serviceWorker.register(
        serviceWorkerUrl,
        {
            scope: import.meta.env.BASE_URL,
        }
    );
}
```

### 15.4. Кэширование

Service Worker должен кэшировать необходимые ресурсы приложения:

- HTML;
- CSS;
- JavaScript;
- иконки;
- manifest;
- другие статические ресурсы.

Следует предусмотреть версионирование кэша.

При обновлении приложения старые кэши должны корректно очищаться.

### 15.5. Offline Mode

Нельзя гарантировать офлайн-работу, пока Service Worker не установлен и необходимые ресурсы не попали в кэш.

Следует предусмотреть:

- индикатор офлайн-состояния;
- обработку отсутствующих ресурсов;
- корректное обновление приложения;
- сохранение пользовательских настроек;
- отсутствие удаления IndexedDB при обновлении Service Worker.

### 15.6. Особенности GitHub Pages

GitHub Pages не предоставляет серверные API для хранения данных.

Поэтому Service Worker, Cache API, LocalStorage и IndexedDB работают локально в браузере пользователя.

Для первоначальной версии PWA не должна быть обязательным условием запуска приложения.

---

## 16. Хранение данных

### 16.1. LocalStorage

Используется для небольших настроек:

- выбранный фрактал;
- палитра;
- тема интерфейса;
- предпочтительный движок;
- настройки качества;
- последний использованный режим.

Не следует сохранять большие изображения и длинные массивы вычислительных результатов в LocalStorage.

### 16.2. IndexedDB

Используется для более крупных и структурированных данных:

- пользовательские пресеты;
- сохранённые Viewport;
- дополнительные конфигурации;
- кэш Reference Orbit;
- пользовательские настройки;
- другие данные, требующие асинхронного доступа.

### 16.3. Версионирование

Формат сохранённых данных должен иметь версию.

При изменении схемы необходимо предусмотреть миграцию.

Пример:

```javascript
{
    schemaVersion: 1,
    presets: [],
    settings: {}
}
```

Нельзя предполагать, что все пользователи всегда используют самую последнюю версию сохранённых данных.

### 16.4. Резервное копирование

Пользовательские пресеты должны иметь возможность экспорта в JSON.

Это особенно важно, поскольку очистка данных браузера может привести к удалению локальной информации.

### 16.5. Приватность

FractaLab не должен отправлять пользовательские данные на сервер без отдельного обоснования и явного механизма.

В базовой архитектуре:

- вычисления выполняются локально;
- Viewport хранится в браузере или URL;
- пресеты хранятся локально;
- экспорт выполняется локально.

---

## 17. Безопасность

### 17.1. Отсутствие серверных секретов

Все ресурсы Production Build доступны посетителю сайта.

Нельзя размещать в клиентском коде:

- API-ключи;
- пароли;
- секретные токены;
- приватные ключи;
- конфиденциальные данные.

Переменные окружения Vite, предназначенные для клиентского кода, не являются хранилищем секретов.

Значения, доступные через `import.meta.env`, могут попасть в итоговую сборку.

### 17.2. GitHub Pages

Следует учитывать, что опубликованный сайт доступен посетителям из интернета.

Секретные данные нельзя хранить в исходном коде и собранных файлах.

### 17.3. Валидация параметров

Все значения, получаемые из:

- URL;
- LocalStorage;
- IndexedDB;
- пользовательского ввода;
- импортируемых JSON-файлов;

необходимо проверять.

Особенно важно проверять:

- количество итераций;
- размеры изображения;
- значения масштаба;
- координаты;
- параметры фрактала;
- размер импортируемых файлов.

### 17.4. Защита от чрезмерной нагрузки

Пользователь может случайно или намеренно ввести чрезмерные параметры.

Необходимо предусмотреть:

- верхние пределы размеров;
- ограничения количества итераций;
- лимиты одновременных задач;
- контроль размера буферов;
- возможность отмены;
- обработку нехватки памяти.

---

## 18. Локальная разработка

### 18.1. Первый запуск

После клонирования репозитория:

```bash
npm ci
```

Запуск Development Server:

```bash
npm run dev
```

Vite откроет локальный адрес, обычно:

```text
http://localhost:5173/
```

### 18.2. Проверка сборки

Создать Production Build:

```bash
npm run build
```

После этого появится:

```text
dist/
```

Именно содержимое этой папки должно попадать на GitHub Pages.

### 18.3. Проверка Production Build

Запустить:

```bash
npm run preview
```

После запуска необходимо проверить готовую сборку в браузере.

Особенно важно убедиться, что:

- все JavaScript-модули загружаются;
- CSS загружается;
- Worker запускаются;
- шейдеры доступны;
- ресурсы используют корректные пути;
- Console не содержит ошибок.

### 18.4. Проверка подкаталога

Необходимо отдельно проверить Production Build с путём проекта:

```text
/FractaLab/
```

Локальный Development Server и Production Build могут вести себя по-разному относительно путей ресурсов.

Проверка только в режиме `npm run dev` не является достаточной.

---

## 19. Обработка ошибок разработки

### 19.1. Ошибки Build

При ошибке сборки необходимо:

1. Проверить сообщение Vite.
2. Проверить импортируемые модули.
3. Проверить пути к ресурсам.
4. Проверить наличие зависимостей.
5. Проверить синтаксис JavaScript.
6. Повторить Build.

Нельзя обходить ошибку путём случайного удаления модулей.

### 19.2. Ошибки Worker

Необходимо проверять:

- правильность пути;
- создание Worker;
- корректность протокола;
- доступность передаваемых данных;
- обработку сообщений;
- отмену задач.

### 19.3. Ошибки GPU

Для GPU необходимо отдельно диагностировать:

- отсутствие API;
- невозможность получить контекст;
- ошибку компиляции шейдера;
- несовместимые форматы;
- ошибки Pipeline;
- потерю GPU Context;
- потерю GPU Device.

При ошибке GPU должен быть предусмотрен fallback.

### 19.4. Ошибки GitHub Pages

При проблемах после публикации необходимо проверить:

- `vite.config.js`;
- параметр `base`;
- пути к Worker;
- пути к шейдерам;
- расположение `manifest.json`;
- регистрацию Service Worker;
- результат `npm run build`;
- структуру каталога `dist`;
- GitHub Actions logs;
- Console и Network в браузере.

---

## 20. Работа с документацией

### 20.1. Общий принцип

Документация является частью проекта.

При изменении архитектуры необходимо обновлять соответствующие документы.

Нельзя оставлять документацию в состоянии, противоречащем реальной реализации.

### 20.2. Когда обновлять документы

| Изменение | Документ |
|---|---|
| Изменение архитектуры | `architecture.md` |
| Новый фрактал или формула | `fractal_algorithms.md` |
| Изменение Engine API | `rendering_engines.md` |
| Новый метод повышенной точности | `deep_zoom.md` |
| Изменение системы производительности | `performance.md` |
| Изменение разработки и CI | `development.md` |
| Изменение последовательности реализации | `roadmap.md` |

### 20.3. Формат документации

Все проектные документы должны:

- иметь единое название;
- описывать назначение;
- содержать актуальные решения;
- разделять обязательные требования и будущие функции;
- не содержать противоречивых примеров;
- обновляться вместе с кодом.

### 20.4. Статус функций

В документации необходимо различать:

- Planned;
- In Progress;
- Implemented;
- Tested;
- Deprecated.

Нельзя указывать функцию как реализованную только потому, что она описана в архитектуре.

---

## 21. Правила для ИИ-агента

ИИ-агент должен соблюдать следующие требования:

1. Перед изменением кода изучить относящиеся к задаче документы.
2. Не переписывать существующую архитектуру без необходимости.
3. Не создавать альтернативную реализацию уже существующей подсистемы.
4. Не смешивать UI, математические алгоритмы и вычислительные движки.
5. Сохранять единый контракт между модулями.
6. Не удалять существующие тесты без обоснования.
7. Добавлять тесты для новых функций.
8. Не объявлять задачу завершённой без проверки сборки.
9. Не игнорировать ошибки линтера или тестов.
10. Не использовать заглушки вместо обязательной реализации без явного согласования.
11. Не изменять математические формулы без объяснения и тестов.
12. Не использовать обычную точность для Deep Zoom без соответствующей проверки.
13. Не добавлять API-ключи и секреты в клиентский код.
14. Не использовать абсолютные пути, несовместимые с GitHub Pages.
15. Не добавлять обязательный backend.
16. Не выполнять продолжительные вычисления в основном UI-потоке.
17. Не использовать WebGPU как единственный обязательный движок.
18. Не удалять функции ради упрощения сборки без проверки влияния.
19. Обновлять соответствующую документацию после архитектурных изменений.
20. Перед Commit запускать обязательные проверки.
21. Проверять итоговую Production Build, а не только Development Server.
22. При обнаружении противоречий в документации сначала выявлять актуальную реализацию и фиксировать принятое решение.
23. Не считать примерный код из документации готовой производственной реализацией без тестирования.
24. Сохранять совместимость с Node.js, Vite и зависимостями, зафиксированными в проекте.

### 21.1. Обязательный отчёт по выполненной задаче

После завершения работы ИИ-агент должен указать:

- какие файлы созданы;
- какие файлы изменены;
- какие функции реализованы;
- какие тесты добавлены;
- какие проверки выполнены;
- результат Production Build;
- какие ограничения остались.

Если задача выполнена частично, это должно быть указано явно.

---

## 22. Рекомендуемый процесс разработки

Каждая новая функция должна разрабатываться по следующей последовательности.

### Шаг 1. Изучение требований

Определить:

- назначение функции;
- соответствующие документы;
- зависимые модули;
- ожидаемый результат;
- ограничения.

### Шаг 2. Проектирование

Определить:

- где будет находиться новый код;
- какие модули будут изменены;
- какие интерфейсы потребуются;
- какие тесты необходимо добавить.

### Шаг 3. Реализация

Создать минимально необходимую реализацию.

Не следует одновременно создавать несколько крупных функций, пока базовые компоненты не проверены.

### Шаг 4. Тестирование

Запустить:

- связанные Unit Tests;
- Integration Tests;
- при необходимости E2E Tests;
- проверку математических результатов.

### Шаг 5. Build

Выполнить:

```bash
npm run build
```

### Шаг 6. Проверка браузера

Проверить:

- работу интерфейса;
- отсутствие ошибок Console;
- корректность загрузки ресурсов;
- поведение на разных размерах окна;
- работу выбранного вычислительного движка.

### Шаг 7. Документация

Обновить соответствующий документ, если изменились контракты, архитектура или порядок работы.

### Шаг 8. Commit

Создать Commit с понятным описанием.

### Шаг 9. Pull Request

Проверить изменения и результаты CI.

### Шаг 10. Публикация

После объединения с `main` GitHub Actions должен автоматически собрать и опубликовать приложение.

---

## 23. Этапы первоначальной разработки проекта

Рекомендуемая последовательность реализации.

### Этап 1. Базовая инфраструктура

Создать:

- репозиторий;
- Vite;
- `index.html`;
- базовую структуру каталогов;
- CSS;
- Application Core;
- State Manager;
- базовый UI.

Результат: приложение запускается локально и собирается.

### Этап 2. Математическое ядро

Реализовать:

- Complex Arithmetic;
- Mandelbrot;
- Julia;
- Burning Ship;
- Tricorn;
- Multibrot;
- Newton;
- Unit Tests.

Результат: все базовые фракталы корректно рассчитываются на CPU.

### Этап 3. Canvas Renderer

Реализовать:

- Canvas Manager;
- Renderer;
- Viewport;
- Coordinate Mapper;
- Zoom;
- Pan;
- Palette Manager.

Результат: пользователь может интерактивно исследовать фракталы.

### Этап 4. CPU Engine

Реализовать:

- Worker Pool;
- Tile Scheduler;
- CPU Worker;
- передачу результатов;
- отмену задач;
- Progressive Rendering.

Результат: вычисления выполняются вне основного UI-потока.

### Этап 5. WebGL2

Реализовать:

- Shader Manager;
- Fragment Shaders;
- Textures;
- Framebuffers;
- Palette Pass;
- fallback.

Результат: стандартная визуализация получает GPU-ускорение.

### Этап 6. WebGPU

Реализовать:

- Adapter и Device;
- Compute Pipeline;
- WGSL;
- GPU Buffers;
- GPU Textures;
- Render Pipeline;
- обработку Device Loss.

Результат: приложение может использовать WebGPU при наличии поддержки.

### Этап 7. Deep Zoom

Реализовать:

- Double-Double;
- High-Precision Viewport;
- Reference Orbit;
- Perturbation;
- Glitch Detection;
- дополнительные Reference Orbits.

Результат: глубокое увеличение Mandelbrot с контролем численной точности.

### Этап 8. Performance

Реализовать:

- Quality Manager;
- Memory Manager;
- Benchmark;
- Adaptive Resolution;
- оптимизацию тайлов;
- управление очередями.

Результат: приложение адаптируется к производительности устройства.

### Этап 9. Дополнительные функции

Реализовать:

- Export PNG;
- пользовательские Presets;
- URL State;
- IndexedDB;
- PWA;
- Service Worker;
- Performance Monitor.

Результат: полноценное приложение с возможностью сохранения и совместного использования настроек.

### Этап 10. Публикация

Настроить:

- GitHub Actions;
- CI;
- Production Build;
- GitHub Pages;
- проверку путей;
- тестирование в опубликованной версии.

Результат: FractaLab доступен по публичной ссылке.

---

## 24. Критерии готовности разработки

Базовая инфраструктура считается готовой, если:

- проект запускается через Vite;
- Node.js используется только при разработке и сборке;
- структура модулей соответствует архитектуре;
- исходный код разделён по подсистемам;
- существует рабочий CPU fallback;
- тесты запускаются локально;
- Production Build выполняется успешно;
- GitHub Actions запускает обязательные проверки;
- GitHub Pages публикует каталог `dist`;
- все ресурсы работают с базовым путём `/FractaLab/`;
- пользователю не требуется Node.js;
- серверные вычисления не требуются;
- исходный код находится в GitHub;
- документация соответствует текущей реализации.

Полностью готовой разработка считается после выполнения функциональных, математических, производительных и эксплуатационных критериев остальных проектных документов.

---

## 25. Основные архитектурные решения

| Область | Принятое решение |
|---|---|
| Язык | JavaScript ES Modules |
| UI Framework | Не обязателен |
| Сборщик | Vite |
| Runtime на стороне пользователя | Браузер |
| Node.js | Только разработка и сборка |
| Пакетный менеджер | npm |
| Контроль версий | Git |
| Репозиторий | GitHub |
| Тестирование | Vitest + Playwright |
| CI/CD | GitHub Actions |
| Хостинг | GitHub Pages |
| Папка публикации | `dist/` |
| Основная ветка | `main` |
| Вычисления | CPU, WebGL2, WebGPU |
| Хранение данных | LocalStorage + IndexedDB |
| PWA | Service Worker |
| Backend | Не требуется |
| Серверные API | Не обязательны |

---

## 26. Итоговая концепция

FractaLab должен разрабатываться как модульное клиентское приложение с использованием Vite.

В процессе разработки Node.js обеспечивает выполнение инструментов, сборщика и тестовой инфраструктуры.

В Production используется только готовая статическая сборка.

GitHub хранит исходный код и историю изменений.

GitHub Actions выполняет автоматические проверки и сборку.

GitHub Pages публикует готовое приложение.

Браузер пользователя выполняет все математические и графические вычисления.

**Основной принцип разработки: исходный код должен оставаться понятным, модульным и проверяемым, а опубликованная версия — полностью автономной от Node.js и серверной инфраструктуры.**