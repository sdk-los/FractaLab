const brandMark = `
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.8c3.8 0 7 3.2 7 7 0 4.8-7 11.4-7 11.4S5 14.6 5 9.8c0-3.8 3.2-7 7-7Z" stroke="currentColor" stroke-width="1.5" />
    <path d="M12 6.5v8M8 10.5h8" stroke="currentColor" stroke-width="1.3" opacity=".8" />
  </svg>`;

const controls = `
  <section class="control-panel control-panel--left" aria-labelledby="explore-heading">
    <h2 class="panel-heading" id="explore-heading">Исследование <span class="panel-index">01 / VIEW</span></h2>
    <div class="control-group">
      <label class="control-label" for="fractal-select">Семейство фрактала <span class="control-value">CORE</span></label>
      <div class="select-shell">
        <select class="control-select" id="fractal-select" data-fractal-select>
          <option value="mandelbrot">Mandelbrot</option>
          <option value="julia">Julia</option>
          <option value="burning-ship">Burning Ship</option>
          <option value="tricorn">Tricorn</option>
          <option value="multibrot">Multibrot</option>
          <option value="newton">Newton</option>
        </select>
      </div>
    </div>
    <div class="control-group">
      <label class="control-label" for="quality-select">Качество вычислений</label>
      <div class="select-shell">
        <select class="control-select" id="quality-select" data-quality-select>
          <option value="low">Быстрое</option>
          <option value="medium">Стандартное</option>
          <option value="high">Высокое</option>
        </select>
      </div>
    </div>
    <div class="control-group">
      <label class="control-label" for="engine-select">Вычислительный движок</label>
      <div class="select-shell">
        <select class="control-select" id="engine-select" data-engine-select>
          <option value="auto">Автоматически</option>
          <option value="webgpu">WebGPU</option>
          <option value="webgl2">WebGL2</option>
          <option value="cpu">CPU</option>
        </select>
      </div>
    </div>
    <div class="control-group">
      <label class="control-label" for="iterations-input"><span>Итерации</span><output class="control-value" data-iterations-value for="iterations-input">500</output></label>
      <input class="control-range" id="iterations-input" data-iterations-input type="range" min="100" max="10000" step="50" value="500" />
      <div class="range-scale"><span>100</span><span>5 000</span><span>10 000</span></div>
    </div>
    <div class="control-group control-subgroup" data-julia-controls hidden>
      <div class="control-label"><span>Параметры Julia</span><span class="control-value">C</span></div>
      <label class="field-label" for="julia-c-re">Действительная часть</label>
      <input class="control-input" id="julia-c-re" data-julia-c-re type="number" step="0.001" value="-0.8" />
      <label class="field-label" for="julia-c-im">Мнимая часть</label>
      <input class="control-input" id="julia-c-im" data-julia-c-im type="number" step="0.001" value="0.156" />
    </div>
    <div class="control-group control-subgroup" data-multibrot-controls hidden>
      <label class="control-label" for="multibrot-degree">Степень Multibrot</label>
      <input class="control-input" id="multibrot-degree" data-multibrot-degree type="number" min="2" max="6" step="1" value="2" />
    </div>
    <div class="control-group">
      <div class="control-label"><span>Viewport</span><span class="control-value">CENTER / SPAN</span></div>
      <label class="field-label" for="viewport-center-re">Центр: действительная часть</label>
      <input class="control-input" id="viewport-center-re" data-viewport-center-re type="number" step="0.001" value="-0.5" />
      <label class="field-label" for="viewport-center-im">Центр: мнимая часть</label>
      <input class="control-input" id="viewport-center-im" data-viewport-center-im type="number" step="0.001" value="0" />
      <label class="field-label" for="viewport-span">Высота области</label>
      <input class="control-input" id="viewport-span" data-viewport-span type="number" min="0.000000000000000000000000000000000000000000000000000001" step="any" value="3" />
      <div class="viewport-actions viewport-actions--desktop">
        <button class="compact-button viewport-zoom-button--desktop" type="button" data-viewport-zoom="out">− Масштаб</button>
        <button class="compact-button viewport-zoom-button--desktop" type="button" data-viewport-zoom="in">+ Масштаб</button>
        <button class="compact-button" type="button" data-viewport-reset>Сброс</button>
      </div>
      <label class="toggle-row" for="wheel-zoom-enabled">
        <input class="toggle-checkbox" id="wheel-zoom-enabled" data-wheel-zoom-enabled type="checkbox" checked />
        <span>Zoom колесом мыши</span>
      </label>
      <label class="toggle-row" for="center-lines-enabled">
        <input class="toggle-checkbox" id="center-lines-enabled" data-center-lines-enabled type="checkbox" checked />
        <span>Линии центра</span>
      </label>
    </div>
    <div class="control-group">
      <div class="control-label"><span>Цветовая палитра</span><span class="control-value">01</span></div>
      <div class="palette-list" aria-label="Доступные палитры">
        <button class="palette-option" type="button" data-palette="classic" aria-current="true"><span class="palette-swatch"></span>Classic</button>
        <button class="palette-option" type="button" data-palette="fire" aria-current="false"><span class="palette-swatch palette-swatch--fire"></span>Fire</button>
        <button class="palette-option" type="button" data-palette="ice" aria-current="false"><span class="palette-swatch palette-swatch--ice"></span>Ice</button>
        <button class="palette-option" type="button" data-palette="electric" aria-current="false"><span class="palette-swatch palette-swatch--electric"></span>Electric</button>
        <button class="palette-option" type="button" data-palette="ocean" aria-current="false"><span class="palette-swatch palette-swatch--ocean"></span>Ocean</button>
        <button class="palette-option" type="button" data-palette="neon" aria-current="false"><span class="palette-swatch palette-swatch--neon"></span>Neon</button>
        <button class="palette-option" type="button" data-palette="sunset" aria-current="false"><span class="palette-swatch palette-swatch--sunset"></span>Sunset</button>
        <button class="palette-option" type="button" data-palette="monochrome" aria-current="false"><span class="palette-swatch palette-swatch--monochrome"></span>Monochrome</button>
        <button class="palette-option" type="button" data-palette="spectrum" aria-current="false"><span class="palette-swatch palette-swatch--spectrum"></span>Spectrum</button>
      </div>
    </div>
  </section>`;

const details = `
  <section class="control-panel control-panel--right" aria-labelledby="details-heading">
    <h2 class="panel-heading" id="details-heading">Параметры <span class="panel-index">02 / INFO</span></h2>
    <section class="info-card" aria-label="Центр вида">
      <h3 class="info-title">Центр вида</h3>
      <div class="info-row"><span>Действительная часть</span><strong data-info-center-re>−0.500000</strong></div>
      <div class="info-row"><span>Мнимая часть</span><strong data-info-center-im>0.000000</strong></div>
      <div class="info-row"><span>Высота области</span><strong data-info-span>3.000000</strong></div>
    </section>
    <section class="info-card" aria-label="Состояние движка">
      <h3 class="info-title">Вычислительный движок</h3>
      <div class="info-row"><span>Режим</span><strong data-info-engine>CPU</strong></div>
      <div class="info-row"><span>Доступность</span><strong data-info-engine-status>CPU доступен</strong></div>
      <div class="info-row"><span>Точность</span><strong data-info-quality>Высокое</strong></div>
      <div class="info-row"><span>Статус</span><strong data-info-status>Ожидание</strong></div>
    </section>
    <p class="status-note">Изменения параметров применяются к следующему рендерингу.</p>
  </section>`;

/** Mounts the responsive application shell without coupling UI to rendering logic. */
export function mountAppShell(root) {
  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="./" aria-label="FractaLab — главная">
          <span class="brand-mark">${brandMark}</span>
          <span class="brand-name">FractaLab</span>
          <span class="brand-caption">visual mathematics</span>
        </a>
        <div class="topbar-center"><span class="live-dot" aria-hidden="true"></span><span>Рабочее пространство</span></div>
        <div class="topbar-actions" aria-label="Действия приложения">
          <button class="icon-button" type="button" disabled aria-label="Сохранить изображение" title="Экспорт PNG" data-export-open><svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        </div>
      </header>
      <main class="app-layout">
        ${controls}
        <section class="workspace" aria-labelledby="workspace-title">
          <div class="workspace-heading">
            <div><p class="eyebrow">Фрактальная лаборатория / 001</p><h1 class="workspace-title" id="workspace-title" data-workspace-title>Mandelbrot Set</h1><p class="workspace-subtitle" data-workspace-subtitle>Комплексная плоскость · начальная область обзора</p></div>
            <span class="view-badge" data-render-status aria-live="polite">READY</span>
          </div>
          <div class="visualization" role="img" aria-label="Область визуализации фрактала">
            <div class="canvas-container" data-canvas-container></div>
            <div class="render-loading" data-render-loading hidden>
              <span class="render-loading__label" data-render-loading-label>Загрузка движка</span>
              <div class="render-progress" role="progressbar" aria-label="Прогресс рендеринга" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-render-progress>
                <span class="render-progress__fill" data-render-progress-fill></span>
              </div>
              <span class="render-loading__value" data-render-progress-value>0%</span>
            </div>
            <span class="canvas-coord canvas-coord--tl">RE −2.00 / IM +1.50</span>
            <span class="canvas-coord canvas-coord--br">RE +1.00 / IM −1.50</span>
          </div>
          <div class="viewport-actions viewport-actions--mobile" aria-label="Изменение масштаба">
            <button class="compact-button" type="button" data-viewport-zoom="out">− Масштаб</button>
            <button class="compact-button" type="button" data-viewport-zoom="in">+ Масштаб</button>
            <button class="compact-button" type="button" data-viewport-reset>Сброс</button>
          </div>
          <footer class="workspace-footer"><span data-footer-center>ЦЕНТР −0.5 + 0i</span><span data-footer-scale>МАСШТАБ 1.00× &nbsp;·&nbsp; РАЗРЕШЕНИЕ —</span></footer>
        </section>
        ${details}
      </main>
      <dialog class="export-dialog" data-export-dialog aria-labelledby="export-heading">
        <form class="export-form" data-export-form>
          <div class="export-heading">
            <div><p class="eyebrow">Экспорт изображения</p><h2 id="export-heading">Сохранить PNG</h2></div>
            <button class="dialog-close" type="button" aria-label="Закрыть" data-export-close>×</button>
          </div>
          <label class="field-label" for="export-resolution">Разрешение</label>
          <div class="select-shell">
            <select class="control-select" id="export-resolution" data-export-resolution>
              <option value="1920x1080">Full HD · 1920 × 1080</option>
              <option value="2560x1440">QHD · 2560 × 1440</option>
              <option value="3840x2160">4K · 3840 × 2160</option>
              <option value="4096x4096">Квадрат · 4096 × 4096</option>
            </select>
          </div>
          <label class="field-label" for="export-quality">Качество вычислений</label>
          <div class="select-shell">
            <select class="control-select" id="export-quality" data-export-quality>
              <option value="low">Быстрое</option>
              <option value="normal" selected>Стандартное</option>
              <option value="high">Высокое</option>
            </select>
          </div>
          <div class="export-progress" data-export-progress hidden>
            <div class="export-progress__row"><span data-export-status>Экспортируется…</span><strong data-export-progress-value>0%</strong></div>
            <div class="render-progress" role="progressbar" aria-label="Прогресс экспорта" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-export-progress-bar>
              <span class="render-progress__fill" data-export-progress-fill></span>
            </div>
          </div>
          <div class="export-actions">
            <button class="compact-button" type="button" data-export-cancel>Отменить</button>
            <button class="compact-button compact-button--accent" type="submit" data-export-submit>Сохранить PNG</button>
          </div>
        </form>
      </dialog>
      <div class="notification-region" data-ui-notifications aria-live="polite" aria-atomic="true"></div>
    </div>`;
}
