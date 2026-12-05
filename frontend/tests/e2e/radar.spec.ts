import { expect, test } from '@playwright/test';

test.describe('RADAR LAB end-to-end simulation flow', () => {
  test('loads live backend simulation, unlocks subcategories, interacts with 3D/2D radar, and exports', async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('requestfailed', (req) => {
      consoleErrors.push(`Request failed: ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
    });

    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: /Track the Signal/i }),
    ).toBeVisible();

    // Wait for initial backend simulation & noise comparison to populate real metrics
    await expect(page.getByText(/STEP 1 \/ 80/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('60.6%').first()).toBeVisible({ timeout: 20_000 });

    // Wait for 3D WebGL radar canvas (or fallback SVG) to finish mounting and painting
    const heroStageCanvas = page.locator('.hero__canvas-wrap canvas, .radar-fallback').first();
    await expect(heroStageCanvas).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(900);

    // Toggle sound FX and camera mode on the 3D radar stage
    await page.getByRole('button', { name: /Audio Off/i }).click();
    await expect(page.getByRole('button', { name: /Audio On/i })).toBeVisible();
    await page.getByRole('button', { name: /Top Scope/i }).click();
    await page.waitForTimeout(300);

    await page.screenshot({
      path: testInfo.outputPath(`e2e-${testInfo.project.name}-hero.png`),
      fullPage: false,
    });

    // Verify navigation unlocks in-page subcategories (desktop link or mobile drawer)
    if (testInfo.project.name === 'mobile') {
      const menuBtn = page.getByRole('button', { name: /Open navigation menu/i });
      await menuBtn.click();
      await page
        .getByRole('navigation', { name: /Mobile navigation/i })
        .getByRole('link', { name: 'How It Works' })
        .click();
    } else {
      await page
        .getByRole('navigation', { name: /Primary navigation/i })
        .getByRole('link', { name: 'How It Works' })
        .click();
    }

    // Verify interactive methodology tabs unlocked & functional
    const gainTab = page.getByRole('tab', { name: /Kalman Gain/i });
    await expect(gainTab).toBeVisible();
    await gainTab.click();
    await expect(gainTab).toHaveAttribute('aria-selected', 'true');

    // Step forward via FastAPI + WebSocket
    await page.locator('#simulator').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: /^Step$/i }).click();
    await expect(page.getByText(/STEP 2 \/ 80/i)).toBeVisible();

    // Start live playback at 4x and verify progress advances
    await page.getByRole('button', { name: '4x' }).click();
    await page.getByRole('button', { name: /Resume|Start/i }).click();
    await expect(page.getByText(/STEP ([3-9]|[1-7][0-9]|80) \/ 80/i)).toBeVisible({
      timeout: 10_000,
    });

    const pauseBtn = page.getByRole('button', { name: /^Pause$/i });
    if (await pauseBtn.isEnabled()) {
      await pauseBtn.click();
    }
    await page.getByRole('button', { name: /^Reset$/i }).click();
    await expect(page.getByText(/STEP 1 \/ 80/i)).toBeVisible();

    // Unlock advanced kinematics settings, update RNG Seed, and generate a new simulation run
    await page
      .getByRole('button', { name: /Unlock advanced position, speed & seed settings/i })
      .click();
    const seedInput = page.getByLabel('RNG Seed');
    await seedInput.fill('99');
    const [seedRunResponse] = await Promise.all([
      page.waitForResponse(
        (resp) => resp.url().endsWith('/api/v1/simulations') && resp.request().method() === 'POST',
      ),
      page.getByRole('button', { name: /Apply & Generate Run/i }).click(),
    ]);
    expect(seedRunResponse.status()).toBe(201);
    const seedRunBody = (await seedRunResponse.json()) as { config: { seed: number } };
    expect(seedRunBody.config.seed).toBe(99);
    await expect(page.getByRole('button', { name: /Apply & Generate Run/i })).toBeEnabled({
      timeout: 15_000,
    });

    // Restore seed 42 and switch noise preset to High (40 m) to confirm preset comparison
    await seedInput.fill('42');
    await page.getByRole('button', { name: /High.*40m/i }).click();
    await expect(page.getByText('48.87 m').first()).toBeVisible({ timeout: 20_000 });

    // Verify CSV and JSON downloads execute cleanly against the backend
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: /CSV/i }).click(),
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(/^radar_simulation_[a-f0-9]+\.csv$/);

    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: /JSON/i }).click(),
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/^radar_simulation_[a-f0-9]+\.json$/);

    // Capture workspace screenshot
    await page.locator('#simulator').scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath(`e2e-${testInfo.project.name}-workspace.png`),
      fullPage: false,
    });

    // Click highlighted inline link to unlock all 7 diagnostic graphs in-page
    await page
      .locator('#simulator')
      .getByRole('button', { name: /Unlock detailed trajectory/i })
      .click();
    await page.waitForTimeout(500);
    await page.screenshot({
      path: testInfo.outputPath(`e2e-${testInfo.project.name}-performance.png`),
      fullPage: false,
    });

    // Verify ECharts canvases actually rendered with non-zero bounding box
    const chartCanvasBox = await page
      .locator('#performance canvas')
      .first()
      .boundingBox();
    expect(chartCanvasBox?.width ?? 0).toBeGreaterThan(200);
    expect(chartCanvasBox?.height ?? 0).toBeGreaterThan(150);

    // Confirm no horizontal overflow at current viewport
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(hasHorizontalOverflow).toBe(false);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports prefers-reduced-motion without console or runtime errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByText(/STEP 1 \/ 80/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('60.6%').first()).toBeVisible({ timeout: 20_000 });
    expect(consoleErrors).toEqual([]);
  });
});
