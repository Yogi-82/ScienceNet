import { expect, test } from '@playwright/test';
import { BackendClient } from '../helpers/backendClient';
import { ScienceNetPage } from '../helpers/scienceNetPage';
import { SUGGESTED_UI_DEFAULTS, TEST_IDS, TestConfig, UI_LABELS } from '../helpers/testConfig';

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

    await app.submitSearch(config.searchQuery);

    // Wait for origin badge to confirm live NASA API source
    await expect(app.originBadge).toBeVisible({ timeout: 30_000 });
    await expect(app.originBadge).toContainText(UI_LABELS.originNasaApi);

    // Wait for streamed cards to arrive
    await expect(app.itemCards.first()).toBeVisible({ timeout: 30_000 });

    // Wait until streaming settles (either progress finishes or unmounts)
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

    await app.submitSearch(config.searchQuery);

    await expect(app.originBadge).toBeVisible({ timeout: 20_000 });
    await expect(app.originBadge).toContainText(UI_LABELS.originDatabase);

    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });
    const persistedCount = await app.itemCards.count();
    expect(persistedCount).toBeGreaterThan(0);
  });

  test('Scenario 3: Polish translation translates NASA card, shows PL badge, and toggles cleanly on card and detail modal', async ({
    page,
  }) => {
    const app = new ScienceNetPage(page);
    const pageErrors: string[] = [];
    const failedTranslateResponses: string[] = [];

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });
    page.on('response', (response) => {
      if (
        response.request().method() === 'POST' &&
        /\/api\/items\/[^/]+\/translate\/?$/.test(new URL(response.url()).pathname) &&
        !response.ok()
      ) {
        failedTranslateResponses.push(`${response.status()} ${response.url()}`);
      }
    });

    await app.goto();
    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });

    // Select a NASA card with descriptive English text
    const visibleCards = await app.itemCards.count();
    expect(visibleCards).toBeGreaterThan(0);

    let targetIndex = 0;
    let originalCardText = '';
    for (let index = 0; index < Math.min(visibleCards, 5); index += 1) {
      const candidateText = await app.extractContentText(app.itemCards.nth(index));
      if (index === 0) {
        originalCardText = candidateText;
      }
      if (candidateText.length >= 20) {
        targetIndex = index;
        originalCardText = candidateText;
        break;
      }
    }

    const targetCard = app.itemCards.nth(targetIndex);
    const cardTranslateBtn = app.getCardTranslateButton(targetCard);
    const cardTranslationBadge = app.getCardTranslationBadge(targetCard);

    await expect(cardTranslateBtn).toBeVisible();
    await expect(cardTranslateBtn).toContainText(UI_LABELS.translateToPl);
    await expect(cardTranslationBadge).toBeHidden();

    // Trigger Polish translation and verify backend endpoint succeeds and persists Polish fields
    const translateResponsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/items\/[^/]+\/translate\/?$/.test(new URL(response.url()).pathname),
      { timeout: 30_000 }
    );
    await cardTranslateBtn.click();
    const translateResponse = await translateResponsePromise;
    expect(translateResponse.ok()).toBe(true);

    const translatePayload = (await translateResponse.json()) as Record<string, unknown>;
    const hasPolishField =
      (typeof translatePayload.title_pl === 'string' &&
        translatePayload.title_pl.trim().length > 0) ||
      (typeof translatePayload.description_pl === 'string' &&
        translatePayload.description_pl.trim().length > 0);
    expect(hasPolishField).toBe(true);

    // Verify card displays PL badge, toggle button label, and translated content
    await expect(cardTranslationBadge).toBeVisible({ timeout: 20_000 });
    await expect(cardTranslationBadge).toContainText(UI_LABELS.translationBadgePl);
    await expect(cardTranslateBtn).toContainText(UI_LABELS.showOriginal);

    const translatedCardText = await app.extractContentText(targetCard);
    expect(translatedCardText.length).toBeGreaterThan(0);
    expect(translatedCardText).not.toBe(originalCardText);

    // Toggle back to original English text on the card
    await cardTranslateBtn.click();
    await expect(cardTranslationBadge).toBeHidden();
    await expect(cardTranslateBtn).toContainText(UI_LABELS.translateToPl);
    expect(await app.extractContentText(targetCard)).toBe(originalCardText);

    // Toggle back to Polish translation on the card without error
    await cardTranslateBtn.click();
    await expect(cardTranslationBadge).toBeVisible();
    await expect(cardTranslationBadge).toContainText(UI_LABELS.translationBadgePl);
    await expect(cardTranslateBtn).toContainText(UI_LABELS.showOriginal);
    expect(await app.extractContentText(targetCard)).toBe(translatedCardText);

    // Open detail modal and verify translation toggle inside detail-modal
    await app.openCardDetails(targetCard);
    await expect(app.btnDetailTranslate).toBeVisible();

    const detailBadge = app.getDetailTranslationBadge();
    if (await detailBadge.isVisible()) {
      await expect(detailBadge).toContainText(UI_LABELS.translationBadgePl);
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.showOriginal);
      const detailPolishText = await app.extractContentText(app.detailModal);

      await app.btnDetailTranslate.click();
      await expect(detailBadge).toBeHidden();
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.translateToPl);
      const detailOriginalText = await app.extractContentText(app.detailModal);
      expect(detailPolishText).not.toBe(detailOriginalText);

      await app.btnDetailTranslate.click();
      await expect(detailBadge).toBeVisible();
      await expect(detailBadge).toContainText(UI_LABELS.translationBadgePl);
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.showOriginal);
      expect(await app.extractContentText(app.detailModal)).toBe(detailPolishText);
    } else {
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.translateToPl);
      const detailOriginalText = await app.extractContentText(app.detailModal);

      await app.btnDetailTranslate.click();
      await expect(detailBadge).toBeVisible({ timeout: 20_000 });
      await expect(detailBadge).toContainText(UI_LABELS.translationBadgePl);
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.showOriginal);
      const detailPolishText = await app.extractContentText(app.detailModal);
      expect(detailPolishText).not.toBe(detailOriginalText);

      await app.btnDetailTranslate.click();
      await expect(detailBadge).toBeHidden();
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.translateToPl);
      expect(await app.extractContentText(app.detailModal)).toBe(detailOriginalText);

      await app.btnDetailTranslate.click();
      await expect(detailBadge).toBeVisible();
      await expect(app.btnDetailTranslate).toContainText(UI_LABELS.showOriginal);
    }

    await app.closeCardDetails();

    expect(pageErrors).toEqual([]);
    expect(failedTranslateResponses).toEqual([]);
  });

  test('Scenario 4: Full CRUD lifecycle on unified view (Create, Read Details, Edit + Persistence, Cancel/Confirm Delete)', async ({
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

    // Verify the newly created card appears directly in the unified grid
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

    // Reload browser and verify edits persisted in SQLite/Database on unified view
    await page.reload({ waitUntil: 'domcontentloaded' });
    await app.waitForUnifiedView();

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
    await app.waitForUnifiedView();
    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });
    await expect(app.getCardByTitle(updatedTitle)).toHaveCount(0);
  });

  test('Scenario 5: SPA interactions preserve document state and enable image/scroll lazy loading', async ({
    page,
    request,
  }) => {
    const app = new ScienceNetPage(page);
    const backend = new BackendClient(request, config.backendUrl);
    const uniqueSuffix = Date.now().toString();
    const spaItemTitle = `E2E SPA Marker Item ${uniqueSuffix}`;
    const spaItemDescription = `Temporary item verifying SPA state preservation (${uniqueSuffix}).`;

    await app.goto();
    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });

    // Inject SPA marker on window to detect any full document reload
    const expectedMarker = 'sciencenet-spa-marker-active';
    await page.evaluate((marker) => {
      window.__spaMarker = marker;
    }, expectedMarker);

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

    // Verify lazy-load-sentinel scrolling reveals additional items when more exist than initial batch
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
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    // Verify creating an item, opening/closing modals, and deleting preserve SPA document state
    await app.openCreateModal();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    await app.fillItemForm({
      title: spaItemTitle,
      description: spaItemDescription,
      imageUrl: capturedImageUrl,
      queryTag: 'e2e-spa-tag',
    });
    await app.submitItemForm();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    const spaCard = await app.revealCardByTitle(spaItemTitle);
    await expect(spaCard).toBeVisible({ timeout: 15_000 });
    await app.openCardDetails(spaCard);
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);
    await app.closeCardDetails();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    await app.openCardDeleteConfirm(spaCard);
    await app.confirmDelete();
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    // Verify searching does NOT trigger a full page reload
    await app.submitSearch(config.searchQuery);
    await expect(app.originBadge).toBeVisible({ timeout: 20_000 });
    await expect(app.originBadge).toContainText(UI_LABELS.originDatabase);
    await expect(app.itemCards.first()).toBeVisible({ timeout: 20_000 });
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);
  });

  test('Scenario 6: Suggested articles, topic chips, and return-to-suggested work smoothly in SPA without reload', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);

    const app = new ScienceNetPage(page);
    const backend = new BackendClient(request, config.backendUrl);
    const pageErrors: string[] = [];
    const anyValidOriginPattern = new RegExp(
      `${UI_LABELS.originNasaApi}|${UI_LABELS.originDatabase}`
    );

    page.on('pageerror', (error) => {
      pageErrors.push(error.message);
    });

    // Reset DB after Scenarios 1-5 to verify the fresh empty-home suggested articles view
    await backend.clearAllItems();
    expect(await backend.countItems()).toBe(0);

    await app.goto();
    await app.waitForSuggestedArticlesView(
      SUGGESTED_UI_DEFAULTS.articleCardCount,
      SUGGESTED_UI_DEFAULTS.topicChipCount
    );

    // Inject SPA marker on window to ensure zero full document reloads across all interactions
    const expectedMarker = 'sciencenet-spa-suggested-marker';
    await page.evaluate((marker) => {
      window.__spaMarker = marker;
    }, expectedMarker);

    // Clicking a suggested article card triggers search and streams real cards without page reload
    await app.clickSuggestedArticle(0);
    await expect(app.suggestedArticlesSection).toBeHidden({ timeout: 15_000 });
    await expect(app.originBadge).toBeVisible({ timeout: 30_000 });
    await expect(app.originBadge).toContainText(anyValidOriginPattern);
    await expect(app.itemCards.first()).toBeVisible({ timeout: 30_000 });
    await app.waitForStreamToSettle();
    expect(await app.itemCards.count()).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    // Clicking btn-show-suggested brings back suggested-articles-section smoothly in SPA without reload
    await app.showSuggestedArticles();
    await expect(app.suggestedArticleCards).toHaveCount(SUGGESTED_UI_DEFAULTS.articleCardCount);
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    // Clicking a fresh topic chip (Saturn) triggers search and streams real cards without page reload
    await app.clickTopicChip('Saturn');
    await expect(app.suggestedArticlesSection).toBeHidden({ timeout: 15_000 });
    await expect(app.originBadge).toBeVisible({ timeout: 30_000 });
    await expect(app.originBadge).toContainText(anyValidOriginPattern);
    await expect(app.itemCards.first()).toBeVisible({ timeout: 30_000 });
    await app.waitForStreamToSettle();
    expect(await app.itemCards.count()).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    // Returning to suggested articles after topic chip search also preserves SPA document state
    await app.showSuggestedArticles();
    await expect(app.suggestedArticleCards).toHaveCount(SUGGESTED_UI_DEFAULTS.articleCardCount);
    expect(await page.evaluate(() => window.__spaMarker)).toBe(expectedMarker);

    expect(pageErrors).toEqual([]);
  });
});
