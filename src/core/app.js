import { Lifecycle } from './lifecycle.js';
import { StateManager } from './state_manager.js';
import { ConfigManager } from './config_manager.js';
import { EventBus } from './event_bus.js';
import { mountAppShell } from '../ui/app_shell.js';
import { RenderIdGenerator } from '../engines/render_contract.js';
import { CanvasManager } from '../rendering/canvas_manager.js';
import { Renderer } from '../rendering/renderer.js';
import { ZoomController } from '../interaction/zoom_controller.js';
import { PanController } from '../interaction/pan_controller.js';
import { RenderQueue } from './render_queue.js';
import { URLStateManager } from './url_state_manager.js';
import { PresetManager } from '../features/presets/preset_manager.js';
import { IndexedDBAdapter } from '../storage/indexed_db.js';
import { StorageManager } from '../storage/storage_manager.js';
import { ExportManager } from '../features/export/export_manager.js';
import { EngineManager } from '../engines/engine_manager.js';

/** Application Core entry point. Features register their resources here as they are added. */
export class Application {
  static #PREVIEW_SCALE = 0.25;
  static #PREVIEW_MAX_ITERATIONS = 100;
  #lifecycle = new Lifecycle();
  #stateManager;
  #configManager;
  #eventBus;
  #root;
  #unsubscribeState;
  #renderer;
  #renderIdGenerator;
  #resizeObserver;
  #resizeFrame;
  #paletteCleanup;
  #zoomController;
  #panController;
  #renderQueue;
  #controlCleanup;
  #urlStateManager;
  #presetManager;
  #exportManager;
  #exportCleanup;
  #engineManager;

  constructor({
    root = globalThis.document?.querySelector('#app'),
    initialState,
    stateManager,
    configManager,
    eventBus = new EventBus(),
    renderer,
    renderIdGenerator = new RenderIdGenerator(),
    renderQueue,
    urlStateManager,
    presetManager,
    exportManager,
    engineManager,
  } = {}) {
    this.#root = root;
    this.#stateManager = stateManager ?? new StateManager(initialState);
    this.#configManager = configManager ?? new ConfigManager({ stateManager: this.#stateManager });
    this.#eventBus = eventBus;
    this.#renderer = renderer;
    this.#renderIdGenerator = renderIdGenerator;
    this.#renderQueue = renderQueue ?? new RenderQueue();
    this.#urlStateManager = urlStateManager ?? new URLStateManager({ stateManager: this.#stateManager });
    this.#presetManager = presetManager ?? new PresetManager({
      configManager: this.#configManager,
      stateManager: this.#stateManager,
      storageManager: new StorageManager({ adapter: new IndexedDBAdapter() }),
    });
    this.#exportManager = exportManager;
    this.#engineManager = engineManager;
    this.#zoomController = new ZoomController({ stateManager: this.#stateManager });
    this.#panController = new PanController({ stateManager: this.#stateManager });
    this.#unsubscribeState = this.#stateManager.subscribe((config, previous, version) => {
      const groups = Object.keys(config).filter((group) => config[group] !== previous[group]);
      const event = { config, previous, version, groups };
      this.#eventBus.emit('config:changed', event);
      for (const group of groups) this.#eventBus.emit(`${group}:changed`, event);
      if (groups.includes('renderer')) this.#eventBus.emit('engine:changed', event);
      if (groups.includes('palette')) {
        this.#renderer?.setPalette?.(config.palette);
        this.#syncPaletteControls(config.palette.name);
      }
      if (groups.some((group) => ['fractal', 'renderer', 'viewport', 'interface'].includes(group))) {
        this.#syncControlPanel(config);
      }
      if (groups.includes('viewport') && this.#lifecycle.state === 'started') {
        void this.#renderCurrent().catch((error) => console.error('FractaLab render failed.', error));
      }
    });
  }

  get state() {
    return this.#lifecycle.state;
  }

  get stateManager() {
    return this.#stateManager;
  }

  get configManager() {
    return this.#configManager;
  }

  get eventBus() {
    return this.#eventBus;
  }

  get zoomController() {
    return this.#zoomController;
  }

  get panController() {
    return this.#panController;
  }

  get urlStateManager() {
    return this.#urlStateManager;
  }

  get presetManager() {
    return this.#presetManager;
  }

  get engineManager() {
    return this.#engineManager;
  }

  async updateConfig(patch) {
    return this.#configManager.update(patch);
  }

  zoom(factor, cursor) {
    return this.#zoomController.zoom(factor, cursor);
  }

  pan(deltaX, deltaY, width, height) {
    return this.#panController.pan(deltaX, deltaY, width, height);
  }

  async initialize() {
    if (this.#lifecycle.state === 'initialized' || this.#lifecycle.state === 'started') return this;
    if (!this.#root) throw new Error('Application root element "#app" was not found.');

    await this.#presetManager.initialize();
    if (this.#presetManager.lastError) {
      console.warn('FractaLab preset storage is unavailable or invalid.', this.#presetManager.lastError);
    }
    this.#urlStateManager.initialize();
    mountAppShell(this.#root);
    this.#setRenderStatus('loading');
    this.#bindPaletteControls();
    this.#bindControlPanel();
    if (!this.#renderer) {
      const container = this.#root.querySelector('[data-canvas-container]');
      const canvasManager = new CanvasManager({ container });
      this.#engineManager ??= new EngineManager({
        canvasProvider: () => canvasManager.canvas,
      });
      this.#renderer = new Renderer({ engine: this.#engineManager, canvasManager });
    }
    await this.#renderer.initialize();
    this.#renderer.setPalette?.(this.#stateManager.getConfig().palette);
    if (!this.#exportManager && this.#renderer.engine && this.#renderer.paletteManager) {
      this.#exportManager = new ExportManager({
        engine: this.#renderer.engine,
        paletteManager: this.#renderer.paletteManager,
        renderIdGenerator: this.#renderIdGenerator,
      });
    }
    this.#lifecycle.initialize();
    this.#syncControlPanel(this.#stateManager.getConfig());
    this.#bindExportControls();
    this.#lifecycle.addCleanup(() => this.#renderer.dispose());
    this.#lifecycle.addCleanup(() => this.#exportManager?.cancel());
    const container = this.#root.querySelector('[data-canvas-container]');
    if (container) {
      const cleanupPan = this.#panController.bind(container);
      this.#lifecycle.addCleanup(cleanupPan);
      const cleanupWheel = this.#zoomController.bindWheel(container);
      this.#lifecycle.addCleanup(cleanupWheel);
    }
    return this;
  }

  async start() {
    if (this.#lifecycle.state === 'started') return this;
    if (this.#lifecycle.state !== 'initialized') {
      throw new Error(`Cannot start application from state "${this.#lifecycle.state}".`);
    }
    this.#lifecycle.start();
    await this.#renderCurrent();
    this.#observeResize();
    return this;
  }

  addCleanup(cleanup) {
    return this.#lifecycle.addCleanup(cleanup);
  }

  async dispose() {
    if (this.#resizeFrame !== undefined) {
      globalThis.cancelAnimationFrame?.(this.#resizeFrame);
      this.#resizeFrame = undefined;
    }
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = undefined;
    this.#paletteCleanup?.();
    this.#paletteCleanup = undefined;
    this.#controlCleanup?.();
    this.#controlCleanup = undefined;
    this.#exportCleanup?.();
    this.#exportCleanup = undefined;
    this.#urlStateManager.dispose();
    this.#presetManager.dispose();
    this.#renderQueue.dispose();
    try {
      await this.#lifecycle.dispose();
    } finally {
      this.#unsubscribeState?.();
      this.#unsubscribeState = undefined;
    }
  }

  #bindPaletteControls() {
    const handlers = [...this.#root.querySelectorAll('[data-palette]')].map((button) => {
      const handler = () => {
        void this.updateConfig({ palette: { name: button.dataset.palette } })
          .catch((error) => console.error('FractaLab palette update failed.', error));
      };
      button.addEventListener('click', handler);
      return { button, handler };
    });
    this.#paletteCleanup = () => {
      for (const { button, handler } of handlers) button.removeEventListener('click', handler);
    };
    this.#syncPaletteControls(this.#stateManager.getConfig().palette.name);
  }

  #syncPaletteControls(name) {
    if (!this.#root?.querySelectorAll) return;
    for (const button of this.#root.querySelectorAll('[data-palette]')) {
      button.setAttribute('aria-current', button.dataset.palette === name ? 'true' : 'false');
    }
  }

  #bindControlPanel() {
      const bindings = [];
      const bind = (element, event, handler) => {
        if (!element) return;
        element.addEventListener(event, handler);
        bindings.push({ element, event, handler });
      };
      const update = (patch) => {
        void this.updateConfig(patch).catch((error) => console.error('FractaLab control update failed.', error));
      };
      const fractalSelect = this.#root.querySelector('[data-fractal-select]');
      const qualitySelect = this.#root.querySelector('[data-quality-select]');
      const engineSelect = this.#root.querySelector('[data-engine-select]');
      const iterationsInput = this.#root.querySelector('[data-iterations-input]');
      const juliaCRe = this.#root.querySelector('[data-julia-c-re]');
      const juliaCIm = this.#root.querySelector('[data-julia-c-im]');
      const multibrotDegree = this.#root.querySelector('[data-multibrot-degree]');
      const viewportCenterRe = this.#root.querySelector('[data-viewport-center-re]');
      const viewportCenterIm = this.#root.querySelector('[data-viewport-center-im]');
      const viewportSpan = this.#root.querySelector('[data-viewport-span]');
      const wheelZoomEnabled = this.#root.querySelector('[data-wheel-zoom-enabled]');
      const centerLinesEnabled = this.#root.querySelector('[data-center-lines-enabled]');

      bind(fractalSelect, 'change', () => {
        const config = this.#stateManager.getConfig();
        const parameters = { ...config.fractal.parameters };
        if (fractalSelect.value === 'julia') {
          parameters.cRe ??= -0.8;
          parameters.cIm ??= 0.156;
        }
        if (fractalSelect.value === 'multibrot') parameters.degree ??= 2;
        update({ fractal: { fractalId: fractalSelect.value, parameters } });
      });
      bind(qualitySelect, 'change', () => update({ renderer: { quality: qualitySelect.value } }));
      bind(engineSelect, 'change', () => update({ renderer: { engine: engineSelect.value } }));
      bind(iterationsInput, 'input', () => {
        const value = iterationsInput.valueAsNumber;
        if (Number.isFinite(value)) update({ fractal: { maxIterations: value } });
      });
      bind(juliaCRe, 'input', () => {
        const value = juliaCRe.valueAsNumber;
        if (Number.isFinite(value)) {
          update({ fractal: { parameters: { ...this.#stateManager.getConfig().fractal.parameters, cRe: value } } });
        }
      });
      bind(juliaCIm, 'input', () => {
        const value = juliaCIm.valueAsNumber;
        if (Number.isFinite(value)) {
          update({ fractal: { parameters: { ...this.#stateManager.getConfig().fractal.parameters, cIm: value } } });
        }
      });
      bind(multibrotDegree, 'input', () => {
        const value = multibrotDegree.valueAsNumber;
        if (Number.isFinite(value)) {
          update({ fractal: { parameters: { ...this.#stateManager.getConfig().fractal.parameters, degree: value } } });
        }
      });
      for (const [element, key] of [
        [viewportCenterRe, 'centerRe'],
        [viewportCenterIm, 'centerIm'],
        [viewportSpan, 'verticalSpan'],
      ]) {
        bind(element, 'input', () => {
          const value = element.valueAsNumber;
          if (Number.isFinite(value)) update({ viewport: { [key]: value } });
        });
      }
      bind(wheelZoomEnabled, 'change', () => {
        update({ interface: { wheelZoomEnabled: wheelZoomEnabled.checked } });
      });
      bind(centerLinesEnabled, 'change', () => {
        update({ interface: { showCenterLines: centerLinesEnabled.checked } });
      });
      for (const button of this.#root.querySelectorAll('[data-viewport-zoom]')) {
        const handler = () => this.zoom(button.dataset.viewportZoom === 'in' ? 2 : 0.5);
        bind(button, 'click', handler);
      }
      for (const resetButton of this.#root.querySelectorAll('[data-viewport-reset]')) {
        bind(resetButton, 'click', () => {
          const defaults = this.#configManager.getDefaults().viewport;
          update({ viewport: { centerRe: defaults.centerRe, centerIm: defaults.centerIm, verticalSpan: defaults.verticalSpan } });
        });
      }

      this.#controlCleanup = () => {
        for (const { element, event, handler } of bindings) element.removeEventListener(event, handler);
      };
      this.#syncControlPanel(this.#stateManager.getConfig());
    }

    #bindExportControls() {
      const openButton = this.#root?.querySelector?.('[data-export-open]');
      const dialog = this.#root?.querySelector?.('[data-export-dialog]');
      const form = this.#root?.querySelector?.('[data-export-form]');
      const closeButton = this.#root?.querySelector?.('[data-export-close]');
      const cancelButton = this.#root?.querySelector?.('[data-export-cancel]');
      const resolution = this.#root?.querySelector?.('[data-export-resolution]');
      const quality = this.#root?.querySelector?.('[data-export-quality]');
      const submit = this.#root?.querySelector?.('[data-export-submit]');
      const bindings = [];
      const bind = (element, event, handler) => {
        if (!element) return;
        element.addEventListener(event, handler);
        bindings.push({ element, event, handler });
      };

      if (!this.#exportManager) {
        if (openButton) openButton.disabled = true;
        return;
      }
      if (openButton) openButton.disabled = false;

      const close = () => {
        if (dialog?.close) dialog.close();
        else if (dialog) dialog.hidden = true;
      };
      const open = () => {
        if (dialog?.showModal) {
          if (!dialog.open) dialog.showModal();
        } else if (dialog) {
          dialog.hidden = false;
        }
      };
      const cancel = () => {
        void this.#exportManager.cancel();
        this.#setExportProgress('cancelled');
      };

      bind(openButton, 'click', open);
      bind(closeButton, 'click', () => {
        void this.#exportManager.cancel();
        close();
      });
      bind(cancelButton, 'click', cancel);
      bind(dialog, 'cancel', (event) => {
        event.preventDefault();
        cancel();
        close();
      });
      bind(form, 'submit', (event) => {
        event.preventDefault();
        if (!resolution || !quality) return;
        const config = this.#stateManager.getConfig();
        const fractal = config.fractal.fractalId;
        const exportTask = this.#exportManager.export({
          config,
          resolution: resolution.value,
          quality: quality.value,
          filename: `fracta-lab-${fractal}.png`,
          onProgress: ({ progress }) => this.#setExportProgress('rendering', progress),
        });
        this.#setExportBusy(true);
        this.#setExportProgress('rendering', 0);
        void exportTask.then((result) => {
          if (result.status === 'cancelled') this.#setExportProgress('cancelled');
          else this.#setExportProgress('completed');
        }).catch((error) => {
          this.#setExportProgress('error');
          this.#showNotification(error, 'экспорта');
        }).finally(() => this.#setExportBusy(false));
      });

      this.#exportCleanup = () => {
        for (const { element, event, handler } of bindings) element.removeEventListener(event, handler);
      };
    }

    #setExportBusy(busy) {
      const submit = this.#root?.querySelector?.('[data-export-submit]');
      const cancel = this.#root?.querySelector?.('[data-export-cancel]');
      const resolution = this.#root?.querySelector?.('[data-export-resolution]');
      const quality = this.#root?.querySelector?.('[data-export-quality]');
      if (submit) submit.disabled = busy;
      if (cancel) cancel.disabled = !busy;
      if (resolution) resolution.disabled = busy;
      if (quality) quality.disabled = busy;
    }

    #setExportProgress(state, progress) {
      const container = this.#root?.querySelector?.('[data-export-progress]');
      const bar = this.#root?.querySelector?.('[data-export-progress-bar]');
      const fill = this.#root?.querySelector?.('[data-export-progress-fill]');
      const value = this.#root?.querySelector?.('[data-export-progress-value]');
      const status = this.#root?.querySelector?.('[data-export-status]');
      const percentage = typeof progress === 'number'
        ? Math.max(0, Math.min(100, Math.round(progress * 100)))
        : state === 'completed' ? 100 : 0;
      if (container) container.hidden = state === 'idle';
      if (bar) {
        bar.setAttribute('aria-valuenow', String(percentage));
        bar.setAttribute('aria-valuetext', `${percentage}%`);
      }
      if (fill) fill.style.width = `${percentage}%`;
      if (value) value.textContent = `${percentage}%`;
      if (status) {
        status.textContent = state === 'rendering' ? 'Экспортируется…'
          : state === 'completed' ? 'PNG сохранён'
          : state === 'cancelled' ? 'Экспорт отменён'
          : state === 'error' ? 'Ошибка экспорта'
          : 'Готово';
      }
    }

    #syncControlPanel(config) {
      const setValue = (selector, value) => {
        const element = this.#root?.querySelector?.(selector);
        if (element) element.value = value;
      };
      const setChecked = (selector, checked) => {
        const element = this.#root?.querySelector?.(selector);
        if (element) element.checked = checked;
      };
      const setText = (selector, value) => {
        const element = this.#root?.querySelector?.(selector);
        if (element) element.textContent = value;
      };
      const setHidden = (selector, hidden) => {
        const element = this.#root?.querySelector?.(selector);
        if (element) element.hidden = hidden;
      };
      const setClass = (selector, className, enabled) => {
        const element = this.#root?.querySelector?.(selector);
        if (element) element.classList.toggle(className, enabled);
      };
      const parameters = config.fractal.parameters;
      setValue('[data-fractal-select]', config.fractal.fractalId);
      setValue('[data-quality-select]', config.renderer.quality);
      setValue('[data-engine-select]', config.renderer.engine);
      setValue('[data-iterations-input]', config.fractal.maxIterations);
      setText('[data-iterations-value]', String(config.fractal.maxIterations));
      setValue('[data-julia-c-re]', parameters.cRe ?? -0.8);
      setValue('[data-julia-c-im]', parameters.cIm ?? 0.156);
      setValue('[data-multibrot-degree]', parameters.degree ?? 2);
      setValue('[data-viewport-center-re]', config.viewport.centerRe);
      setValue('[data-viewport-center-im]', config.viewport.centerIm);
      setValue('[data-viewport-span]', config.viewport.verticalSpan);
      setChecked('[data-wheel-zoom-enabled]', config.interface.wheelZoomEnabled);
      setChecked('[data-center-lines-enabled]', config.interface.showCenterLines);
      setClass('.visualization', 'center-lines-hidden', !config.interface.showCenterLines);
      setHidden('[data-julia-controls]', config.fractal.fractalId !== 'julia');
      setHidden('[data-multibrot-controls]', config.fractal.fractalId !== 'multibrot');

      const titles = {
        mandelbrot: 'Mandelbrot Set',
        julia: 'Julia Set',
        'burning-ship': 'Burning Ship',
        tricorn: 'Tricorn',
        multibrot: 'Multibrot',
        newton: 'Newton',
      };
      setText('[data-workspace-title]', titles[config.fractal.fractalId] ?? config.fractal.fractalId);
      setText('[data-info-center-re]', config.viewport.centerRe.toFixed(6));
      setText('[data-info-center-im]', config.viewport.centerIm.toFixed(6));
      setText('[data-info-span]', config.viewport.verticalSpan.toFixed(6));
      const currentEngineId = this.#engineManager?.getCurrentEngineId?.() ?? config.renderer.engine;
      setText('[data-info-engine]', config.renderer.engine === 'auto'
        ? `${currentEngineId.toUpperCase()} · AUTO`
        : currentEngineId.toUpperCase());
      setText('[data-info-engine-status]', `${currentEngineId.toUpperCase()} доступен`);
      setText('[data-info-quality]', { low: 'Быстрое', medium: 'Стандартное', high: 'Высокое' }[config.renderer.quality]);
      setText('[data-footer-center]', `ЦЕНТР ${config.viewport.centerRe.toPrecision(6)} ${config.viewport.centerIm >= 0 ? '+' : '−'} ${Math.abs(config.viewport.centerIm).toPrecision(6)}i`);
      setText('[data-footer-scale]', `МАСШТАБ ${(3 / config.viewport.verticalSpan).toFixed(2)}× · РАЗРЕШЕНИЕ —`);
    }

  async #renderCurrent() {
    try {
      const config = this.#stateManager.getConfig();
      const precisionMode = config.precision.mode === 'double-double'
        ? 'high'
        : config.precision.mode === 'perturbation' ? 'deep' : 'standard';
      await this.#engineManager?.selectEngine?.(config.renderer.engine, { precisionMode });
      const container = this.#root.querySelector('[data-canvas-container]');
      const bounds = container?.getBoundingClientRect?.();
      const cssWidth = bounds?.width || container?.clientWidth;
      const cssHeight = bounds?.height || container?.clientHeight;
      if (!cssWidth || !cssHeight) throw new RangeError('Visualization container has no usable size.');

      const cancellation = this.#renderer.cancel?.();
      const finalTarget = this.#renderer.resize(cssWidth, cssHeight, config.renderer.renderScale);
      const previewTarget = this.#renderer.resize(cssWidth, cssHeight, config.renderer.renderScale * Application.#PREVIEW_SCALE);
      const quality = config.renderer.quality === 'medium' ? 'normal' : config.renderer.quality;
      const baseRequest = {
        renderId: this.#renderIdGenerator.next(),
        fractalId: config.fractal.fractalId,
        parameters: {
          ...config.fractal.parameters,
          maxIterations: config.fractal.maxIterations,
          escapeRadius: config.fractal.escapeRadius,
        },
        viewport: {
          ...config.viewport,
          aspectRatio: finalTarget.width / finalTarget.height,
        },
        precision: { mode: precisionMode },
      };
      const previewRequest = {
        ...baseRequest,
        parameters: {
          ...baseRequest.parameters,
          maxIterations: Math.min(baseRequest.parameters.maxIterations, Application.#PREVIEW_MAX_ITERATIONS),
        },
        quality: { level: 'low', progressive: true },
        target: previewTarget,
      };
      const finalRequest = {
        ...baseRequest,
        renderId: this.#renderIdGenerator.next(),
        quality: { level: quality, progressive: true },
        target: finalTarget,
      };
      return await this.#renderQueue.scheduleViewportUpdate({
        preview: async ({ isCurrent }) => {
          await cancellation;
          if (!isCurrent()) return;
          this.#renderer.resize(cssWidth, cssHeight, config.renderer.renderScale * Application.#PREVIEW_SCALE);
          this.#setRenderStatus('preview', 0);
          const preview = await this.#renderer.render(previewRequest, {
            onProgress: ({ progress }) => {
              if (isCurrent()) this.#setRenderStatus('preview', progress);
            },
          });
          if (preview.status === 'failed') throw preview.error;
        },
        final: async ({ isCurrent }) => {
          if (!isCurrent()) return;
          this.#renderer.resize(cssWidth, cssHeight, config.renderer.renderScale);
          this.#setRenderStatus('final', 0);
          const finalResult = await this.#renderer.render(finalRequest, {
            onProgress: ({ progress }) => {
              if (isCurrent()) this.#setRenderStatus('final', progress);
            },
          });
          if (finalResult.status === 'failed') throw finalResult.error;
          if (finalResult.status === 'completed' && isCurrent()) this.#setRenderStatus('ready');
        },
      });
    } catch (error) {
      this.#setRenderStatus('error');
      this.#showNotification(error);
      throw error;
    }
  }

  #setRenderStatus(state, progress) {
    const badge = this.#root?.querySelector?.('[data-render-status]');
    const loading = this.#root?.querySelector?.('[data-render-loading]');
    const progressBar = this.#root?.querySelector?.('[data-render-progress]');
    const progressFill = this.#root?.querySelector?.('[data-render-progress-fill]');
    const progressValue = this.#root?.querySelector?.('[data-render-progress-value]');
    const loadingLabel = this.#root?.querySelector?.('[data-render-loading-label]');
    const status = this.#root?.querySelector?.('[data-info-status]');
    const percentage = typeof progress === 'number'
      ? Math.max(0, Math.min(100, Math.round(progress * 100)))
      : state === 'ready' ? 100 : 0;
    if (badge) {
      badge.dataset.renderState = state;
      badge.textContent = state === 'preview' ? `PREVIEW ${percentage}%` : state === 'final' ? `FINAL ${percentage}%` : state === 'error' ? 'ERROR' : state === 'loading' ? 'LOADING' : 'READY';
    }
    if (loading) loading.hidden = state === 'ready' || state === 'error';
    if (progressBar) {
      progressBar.setAttribute('aria-valuenow', String(percentage));
      progressBar.setAttribute('aria-valuetext', `${percentage}%`);
    }
    if (progressFill) progressFill.style.width = `${percentage}%`;
    if (progressValue) progressValue.textContent = `${percentage}%`;
    if (loadingLabel) {
      loadingLabel.textContent = state === 'preview' ? 'Быстрый предпросмотр' : state === 'final' ? 'Финальный рендеринг' : 'Загрузка движка';
    }
    if (status) {
      status.textContent = state === 'preview' ? 'Предпросмотр' : state === 'final' ? 'Рендеринг' : state === 'error' ? 'Ошибка' : state === 'loading' ? 'Загрузка' : 'Готов';
    }
    if (state === 'ready') this.#clearNotification();
  }

  #showNotification(error, context = 'рендеринга') {
    const region = this.#root?.querySelector?.('[data-ui-notifications]');
    if (!region) return;
    const message = error instanceof Error && error.message ? error.message : 'Неизвестная ошибка.';
    const notification = globalThis.document?.createElement?.('div');
    if (!notification) {
      region.textContent = `Ошибка рендеринга: ${message}`;
      return;
    }
    notification.className = 'ui-notification';
    notification.setAttribute('role', 'alert');
    notification.textContent = `Ошибка ${context}: ${message}`;
    region.replaceChildren(notification);
  }

  #clearNotification() {
    const region = this.#root?.querySelector?.('[data-ui-notifications]');
    region?.replaceChildren?.();
  }

  #observeResize() {
    if (typeof ResizeObserver !== 'function') return;
    this.#resizeObserver = new ResizeObserver(() => {
      if (this.#resizeFrame !== undefined) return;
      const schedule = globalThis.requestAnimationFrame ?? ((callback) => globalThis.setTimeout(callback, 16));
      this.#resizeFrame = schedule(() => {
        this.#resizeFrame = undefined;
        void this.#renderCurrent().catch((error) => console.error('FractaLab render failed.', error));
      });
    });
    const container = this.#root.querySelector('[data-canvas-container]');
    if (container) this.#resizeObserver.observe(container);
    this.#lifecycle.addCleanup(() => this.#resizeObserver?.disconnect());
  }
}
