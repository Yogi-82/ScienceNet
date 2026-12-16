import { expect, test } from '@playwright/test';
import { BackendClient } from '../helpers/backendClient';
import { ScienceNetPage } from '../helpers/scienceNetPage';
import { TEST_IDS, TestConfig, UI_LABELS } from '../helpers/testConfig';

declare global {
  interface Window {
    __spaMarker?: string;
  }
}

const config = TestConfig.getInstance();

test.describe.serial('ScienceNet End-to-End Suite (Headed)', () => {
  let capturedImageUrl = config.fallbackImageUrl;

  test.beforeAll(async ({ request }) => {
    const backend = new BackendClient(request, config.backendUrl);
    await backend.clearAllItems();
    expect(await backend.countItems()).toBe(0);
  });

  test('Scenario 1: Empty DB -> First search streams from NASA API and displays cards with images', async ({
    page,
  }) => {
    const app = new ScienceNetPage(page);
    await app.goto();
    await app.openSearchTab();

    await app.submitSearch(config.searchQuery);

    // Wait for origin badge to confirm live NASA API source
    await expect(app.originBadge).toBeVisible({ timeout: 30_000 });
    await expect(app.originBadge).toContainText(UI_LABELS.originNasaApi);

    // Wait for streamed cards to arrive
    await expect(app.itemCards.first()).toBeVisible({ timeout: 30_000 });

    // Wait until streaming settles (either progress finishes or card count stabilizes)
    await page
      .waitForFunction(
        (progressTestId) => {
          const el = document.querySelector(`[data-testid="${progressTestId}"]`);
          if (!el) return true;
          const text = el.textContent ?? '';
          return /zakończ|gotowe|100%|pobrano|załadowano/i.test(text);
        },
        TEST_IDS.streamProgress,
        { timeout: 25_000 }
      )
      .catch(() => {
        // Stream progress may stay mounted or auto-hide depending on stream timing
      });

    const cardCount = await app.itemCards.count();
    expect(cardCount).toBeGreaterThan(0);

    // Verify rendered images have valid src URLs and load cleanly
    const firstImage = app.itemCardImages.first();
    await expect(firstImage).toBeVisible();

    const firstImageSrc = await firstImage.evaluate((el) => {
      const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
      return img?.getAttribute('src') ?? '';
    });
    expect(firstImageSrc.length).toBeGreaterThan(0);

    if (firstImageSrc.startsWith('http://') || firstImageSrc.startsWith('https://')) {
      capturedImageUrl = firstImageSrc;
    }

    await expect
      .poll(
        async () =>
          firstImage.evaluate((el) => {
            const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
            return Boolean(img && img.complete && img.naturalWidth > 0);
          }),
        { timeout: 20_000 }
      )
      .toBe(true);
  });

  test('Scenario 2: Second search for same query hits Database and returns persisted items', async ({
    page,
  }) => {
    const app = new ScienceNetPage(page);
    await app.goto();
    await app.openSearchTab();

    await app.submitSearch(config.searchQuery);

    await expect(app.originBadge).toBeVisible({ timeout: 20_000 });
    await expect(app.originBadge).toContainText(UI_LABELS.originDatabase);

    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });
    const persistedCount = await app.itemCards.count();
    expect(persistedCount).toBeGreaterThan(0);
  });

  test('Scenario 3: Full CRUD lifecycle (Create, Read Details, Edit + Persistence, Cancel/Confirm Delete)', async ({
    page,
  }) => {
    const app = new ScienceNetPage(page);
    const uniqueSuffix = Date.now().toString();
    const createdTitle = `E2E Exoplanet Observation ${uniqueSuffix}`;
    const createdDescription = `Initial spectrographic observation recorded by ScienceNet E2E (${uniqueSuffix}).`;
    const updatedTitle = `E2E Exoplanet Updated ${uniqueSuffix}`;
    const updatedDescription = `Updated peer-reviewed description persisted across reloads (${uniqueSuffix}).`;
    const queryTag = 'e2e-crud-tag';

    await app.goto();

    // Verify modal can be opened and canceled cleanly
    await app.openCreateModal();
    await app.cancelItemForm();

    // Create a new manual item via modal
    await app.openCreateModal();
    await app.fillItemForm({
      title: createdTitle,
      description: createdDescription,
      imageUrl: capturedImageUrl,
      queryTag,
    });
    await app.submitItemForm();

    // Switch to "Moja baza" and verify the newly created card appears
    await app.openDatabaseTab();
    const createdCard = await app.revealCardByTitle(createdTitle);
    await expect(createdCard).toBeVisible({ timeout: 15_000 });

    // Open Details modal and verify title & description
    await app.openCardDetails(createdCard);
    await expect(app.detailModal).toContainText(createdTitle);
    await expect(app.detailModal).toContainText(createdDescription);
    await app.closeCardDetails();

    // Edit title & description
    await app.openCardEdit(createdCard);
    await app.fillItemForm({
      title: updatedTitle,
      description: updatedDescription,
    });
    await app.submitItemForm();

    const updatedCard = await app.revealCardByTitle(updatedTitle);
    await expect(updatedCard).toBeVisible({ timeout: 15_000 });
    await expect(app.getCardByTitle(createdTitle)).toHaveCount(0);

    // Reload browser and verify edits persisted in SQLite/Database
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.openDatabaseTab();

    const persistedCard = await app.revealCardByTitle(updatedTitle);
    await expect(persistedCard).toBeVisible({ timeout: 15_000 });
    await app.openCardDetails(persistedCard);
    await expect(app.detailModal).toContainText(updatedTitle);
    await expect(app.detailModal).toContainText(updatedDescription);
    await app.closeCardDetails();

    // Verify Delete confirmation modal Cancel preserves item
    await app.openCardDeleteConfirm(persistedCard);
    await app.cancelDelete();
    await expect(persistedCard).toBeVisible();

    // Delete via confirmation modal and verify removal
    await app.openCardDeleteConfirm(persistedCard);
    await app.confirmDelete();
    await expect(app.getCardByTitle(updatedTitle)).toHaveCount(0);

    // Verify deletion persisted after reload
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.openDatabaseTab();
    await expect(app.getCardByTitle(updatedTitle)).toHaveCount(0);
  });

  test('Scenario 4: SPA navigation preserves document state and enables image/scroll lazy loading', async ({
    page,
    request,
  }) => {
    const app = new ScienceNetPage(page);
    const backend = new BackendClient(request, config.backendUrl);

    await app.goto();

    // Verify Polish tab labels match UI contract
    await expect(app.navTabSearch).toContainText(UI_LABELS.tabSearch);
    await expect(app.navTabDatabase).toContainText(UI_LABELS.tabDatabase);

    // Inject SPA marker on window to detect any full document reload
    const expectedMarker = 'sciencenet-spa-marker-active';
    await page.evaluate((marker) => {
      window.__spaMarker = marker;
    }, expectedMarker);

    // Navigate between "Moja baza" and "Wyszukiwarka" multiple times
    await app.openDatabaseTab();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    await app.openSearchTab();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    await app.openDatabaseTab();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    // Wait for cards in "Moja baza"
    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });

    // Verify every rendered card image has loading="lazy"
    const imageAttributes = await app.itemCardImages.evaluateAll((elements) =>
      elements.map((el) => {
        const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
        return img ? img.getAttribute('loading') : null;
      })
    );
    expect(imageAttributes.length).toBeGreaterThan(0);
    for (const loadingAttr of imageAttributes) {
      expect(loadingAttr).toBe('lazy');
    }

    // Verify lazy-load-sentinel scrolling behavior when more items exist than initial page
    const totalPersisted = await backend.countItems();
    const initialRenderedCount = await app.itemCards.count();

    if (totalPersisted > initialRenderedCount) {
      await expect(app.lazyLoadSentinel).toBeAttached({ timeout: 10_000 });
      await app.lazyLoadSentinel.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

      await expect
        .poll(async () => app.itemCards.count(), {
          timeout: 15_000,
          message: 'Scrolling to lazy-load-sentinel should load additional items',
        })
        .toBeGreaterThan(initialRenderedCount);
    } else if ((await app.lazyLoadSentinel.count()) > 0) {
      await app.lazyLoadSentinel.scrollIntoViewIfNeeded();
    }

    // SPA marker must remain intact after lazy scrolling
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);
  });
});
