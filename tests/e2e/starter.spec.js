import { expect, test } from '@playwright/test';

test('application shell loads at the repository base path', async ({ page }) => {
  await page.goto('./');

  await expect(page).toHaveTitle('FractaLab');
  await expect(page.getByRole('heading', { name: 'Исследование' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Mandelbrot Set' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Область визуализации фрактала' })).toBeVisible();
  await expect(page.locator('canvas.fractal-canvas')).toBeVisible();
  await expect.poll(async () => page.locator('canvas.fractal-canvas').evaluate((canvas) => {
    const context = canvas.getContext('2d');
    const pixel = context.getImageData(0, 0, 1, 1).data;
    return canvas.width > 0 && canvas.height > 0 && pixel[0] > 0;
  })).toBe(true);
});

test('fractal controls update the rendered configuration', async ({ page }) => {
  await page.goto('./');

  await page.locator('[data-fractal-select]').selectOption('julia');
  await expect(page.getByRole('heading', { name: 'Julia Set' })).toBeVisible();
  await expect(page.locator('[data-julia-controls]')).toBeVisible();

  await page.locator('[data-julia-c-re]').fill('0.25');
  await page.locator('[data-julia-c-im]').fill('-0.5');
  await page.locator('[data-quality-select]').selectOption('low');
  await page.locator('[data-iterations-input]').evaluate((input) => {
    input.value = '750';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('[data-viewport-center-re]').fill('-0.25');

  await expect(page.locator('[data-julia-c-re]')).toHaveValue('0.25');
  await expect(page.locator('[data-julia-c-im]')).toHaveValue('-0.5');
  await expect(page.locator('[data-quality-select]')).toHaveValue('low');
  await expect(page.locator('[data-iterations-value]')).toHaveText('750');
  await expect(page.locator('[data-info-center-re]')).toHaveText('-0.250000');
});

test('wheel zoom can be enabled and disabled from the interface', async ({ page }) => {
  await page.goto('./');

  const wheelZoom = page.locator('[data-wheel-zoom-enabled]');
  const span = page.locator('[data-viewport-span]');
  const container = page.locator('[data-canvas-container]');
  await expect(wheelZoom).toBeChecked();

  await container.dispatchEvent('wheel', {
    deltaY: -100,
    clientX: 100,
    clientY: 50,
    bubbles: true,
    cancelable: true,
  });
  await expect.poll(async () => Number(await span.inputValue())).toBeLessThan(3);

  await wheelZoom.uncheck();
  const disabledSpan = await span.inputValue();
  await container.dispatchEvent('wheel', {
    deltaY: -100,
    clientX: 100,
    clientY: 50,
    bubbles: true,
    cancelable: true,
  });
  await expect(span).toHaveValue(disabledSpan);
});

test('mobile zoom controls appear directly below the fractal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');

  const visualization = page.locator('.visualization');
  const mobileActions = page.locator('.viewport-actions--mobile');
  const desktopZoomButtons = page.locator('.viewport-zoom-button--desktop');
  await expect(mobileActions).toBeVisible();
  await expect(desktopZoomButtons.first()).toBeHidden();

  const visualizationBox = await visualization.boundingBox();
  const actionsBox = await mobileActions.boundingBox();
  expect(actionsBox.y).toBeGreaterThanOrEqual(visualizationBox.y + visualizationBox.height);

  await mobileActions.locator('[data-viewport-zoom="in"]').click();
  await expect(page.locator('[data-viewport-span]')).toHaveValue('1.5');

  await mobileActions.locator('[data-viewport-reset]').click();
  await expect(page.locator('[data-viewport-span]')).toHaveValue('3');
});

test('center lines can be enabled and disabled from the interface', async ({ page }) => {
  await page.goto('./');

  const toggle = page.locator('[data-center-lines-enabled]');
  const visualization = page.locator('.visualization');
  await expect(toggle).toBeChecked();
  await expect(visualization).not.toHaveClass(/center-lines-hidden/);

  await toggle.uncheck();
  await expect(visualization).toHaveClass(/center-lines-hidden/);
  await expect.poll(async () => visualization.evaluate((element) => ({
    horizontal: getComputedStyle(element, '::before').display,
    vertical: getComputedStyle(element, '::after').display,
  }))).toEqual({ horizontal: 'none', vertical: 'none' });

  await toggle.check();
  await expect(visualization).not.toHaveClass(/center-lines-hidden/);
  await expect.poll(async () => visualization.evaluate((element) => ({
    canvasZIndex: getComputedStyle(element.querySelector('[data-canvas-container]')).zIndex,
    horizontalZIndex: getComputedStyle(element, '::before').zIndex,
    verticalZIndex: getComputedStyle(element, '::after').zIndex,
  }))).toEqual({ canvasZIndex: '0', horizontalZIndex: '1', verticalZIndex: '1' });
});

test('exports a PNG from the export dialog', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('[data-export-open]')).toBeEnabled();

  await page.locator('[data-export-open]').click();
  await expect(page.locator('[data-export-dialog]')).toBeVisible();
  await page.locator('[data-export-resolution]').selectOption('1920x1080');
  await page.locator('[data-export-quality]').selectOption('low');

  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.locator('[data-export-submit]').click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('fracta-lab-mandelbrot.png');
  await expect(page.locator('[data-export-status]')).toHaveText('PNG сохранён');
});
