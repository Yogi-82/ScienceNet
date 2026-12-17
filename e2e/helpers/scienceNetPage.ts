import { expect, type Locator, type Page } from '@playwright/test';
import { SUGGESTED_UI_DEFAULTS, TEST_IDS } from './testConfig';

export interface ItemFormPayload {
  title: string;
  description: string;
  imageUrl?: string;
  queryTag?: string;
}

export class ScienceNetPage {
  public readonly page: Page;

  public readonly btnOpenCreate: Locator;

  public readonly searchInput: Locator;
  public readonly btnSearchSubmit: Locator;
  public readonly originBadge: Locator;

  public readonly suggestedArticlesSection: Locator;
  public readonly suggestedArticleCards: Locator;
  public readonly topicChips: Locator;
  public readonly btnShowSuggested: Locator;

  public readonly itemCards: Locator;
  public readonly itemCardImages: Locator;
  public readonly lazyLoadSentinel: Locator;

  public readonly detailModal: Locator;
  public readonly btnCloseDetail: Locator;
  public readonly btnDetailTranslate: Locator;

  public readonly itemFormModal: Locator;
  public readonly inputTitle: Locator;
  public readonly inputDescription: Locator;
  public readonly inputImageUrl: Locator;
  public readonly inputQueryTag: Locator;
  public readonly btnFormSubmit: Locator;
  public readonly btnFormCancel: Locator;

  public readonly confirmDeleteModal: Locator;
  public readonly btnConfirmDelete: Locator;
  public readonly btnCancelDelete: Locator;

  public constructor(page: Page) {
    this.page = page;

    this.btnOpenCreate = page.getByTestId(TEST_IDS.btnOpenCreate);

    this.searchInput = page.getByTestId(TEST_IDS.searchInput);
    this.btnSearchSubmit = page.getByTestId(TEST_IDS.btnSearchSubmit);
    this.originBadge = page.getByTestId(TEST_IDS.originBadge);

    this.suggestedArticlesSection = page.getByTestId(TEST_IDS.suggestedArticlesSection);
    this.suggestedArticleCards = page.getByTestId(TEST_IDS.suggestedArticleCard);
    this.topicChips = page.getByTestId(TEST_IDS.topicChip);
    this.btnShowSuggested = page.getByTestId(TEST_IDS.btnShowSuggested);

    this.itemCards = page.getByTestId(TEST_IDS.itemCard);
    this.itemCardImages = page.getByTestId(TEST_IDS.itemCardImage);
    this.lazyLoadSentinel = page.getByTestId(TEST_IDS.lazyLoadSentinel);

    this.detailModal = page.getByTestId(TEST_IDS.detailModal);
    this.btnCloseDetail = page.getByTestId(TEST_IDS.btnCloseDetail);
    this.btnDetailTranslate = page.getByTestId(TEST_IDS.btnDetailTranslate);

    this.itemFormModal = page.getByTestId(TEST_IDS.itemFormModal);
    this.inputTitle = page.getByTestId(TEST_IDS.inputTitle);
    this.inputDescription = page.getByTestId(TEST_IDS.inputDescription);
    this.inputImageUrl = page.getByTestId(TEST_IDS.inputImageUrl);
    this.inputQueryTag = page.getByTestId(TEST_IDS.inputQueryTag);
    this.btnFormSubmit = page.getByTestId(TEST_IDS.btnFormSubmit);
    this.btnFormCancel = page.getByTestId(TEST_IDS.btnFormCancel);

    this.confirmDeleteModal = page.getByTestId(TEST_IDS.confirmDeleteModal);
    this.btnConfirmDelete = page.getByTestId(TEST_IDS.btnConfirmDelete);
    this.btnCancelDelete = page.getByTestId(TEST_IDS.btnCancelDelete);
  }

  public async waitForUnifiedView(): Promise<void> {
    await expect(this.btnOpenCreate).toBeVisible();
    await expect(this.searchInput).toBeVisible();
  }

  public async goto(): Promise<void> {
    await this.page.goto('/', { waitUntil: 'domcontentloaded' });
    await this.waitForUnifiedView();
  }

  public async submitSearch(query: string): Promise<void> {
    await this.searchInput.fill(query);
    await this.btnSearchSubmit.click();
  }

  public getSuggestedArticleCard(index: number): Locator {
    return this.suggestedArticleCards.nth(index);
  }

  public getTopicChipByLabel(label: string): Locator {
    return this.topicChips.filter({ hasText: label }).first();
  }

  public async waitForSuggestedArticlesView(
    expectedCards: number = SUGGESTED_UI_DEFAULTS.articleCardCount,
    expectedChips: number = SUGGESTED_UI_DEFAULTS.topicChipCount
  ): Promise<void> {
    await expect(this.suggestedArticlesSection).toBeVisible();
    await expect(this.suggestedArticleCards).toHaveCount(expectedCards);
    await expect(this.topicChips).toHaveCount(expectedChips);
  }

  public async clickSuggestedArticle(index = 0): Promise<void> {
    const card = this.getSuggestedArticleCard(index);
    await expect(card).toBeVisible();
    await card.click();
  }

  public async clickTopicChip(label: string): Promise<void> {
    const chip = this.getTopicChipByLabel(label);
    await expect(chip).toBeVisible();
    await chip.click();
  }

  public async showSuggestedArticles(): Promise<void> {
    await expect(this.btnShowSuggested).toBeVisible();
    await this.btnShowSuggested.click();
    await expect(this.suggestedArticlesSection).toBeVisible();
  }

  public async waitForStreamToSettle(timeout = 25_000): Promise<void> {
    await this.page
      .waitForFunction(
        (progressTestId) => {
          const el = document.querySelector(`[data-testid="${progressTestId}"]`);
          if (!el) return true;
          const text = el.textContent ?? '';
          return /zakończ|gotowe|100%|pobrano|załadowano/i.test(text);
        },
        TEST_IDS.streamProgress,
        { timeout }
      )
      .catch(() => {
        // Stream progress may stay mounted or auto-hide depending on stream timing
      });
  }

  public getCardByTitle(title: string): Locator {
    return this.itemCards.filter({ hasText: title });
  }

  public getCardTranslateButton(card: Locator): Locator {
    return card.getByTestId(TEST_IDS.btnItemTranslate);
  }

  public getCardTranslationBadge(card: Locator): Locator {
    return card.getByTestId(TEST_IDS.translationBadge);
  }

  public getDetailTranslationBadge(): Locator {
    return this.detailModal.getByTestId(TEST_IDS.translationBadge);
  }

  public async extractContentText(container: Locator): Promise<string> {
    return container.evaluate((el, badgeTestId) => {
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(`button, [data-testid="${badgeTestId}"]`).forEach((node) => {
        node.remove();
      });
      const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
      const parts: string[] = [];
      let current = walker.nextNode();
      while (current !== null) {
        const value = (current.textContent ?? '').trim();
        if (value.length > 0) {
          parts.push(value);
        }
        current = walker.nextNode();
      }
      return parts.join(' ').replace(/\s+/g, ' ').trim();
    }, TEST_IDS.translationBadge);
  }

  public async revealCardByTitle(title: string): Promise<Locator> {
    const card = this.getCardByTitle(title);
    for (let attempt = 0; attempt < 8; attempt += 1) {
      if ((await card.count()) > 0) {
        await card.first().scrollIntoViewIfNeeded();
        return card.first();
      }
      if ((await this.lazyLoadSentinel.count()) === 0) {
        break;
      }
      await this.lazyLoadSentinel.scrollIntoViewIfNeeded();
      await this.page.waitForTimeout(300);
    }
    return card.first();
  }

  public async openCreateModal(): Promise<void> {
    await this.btnOpenCreate.click();
    await expect(this.itemFormModal).toBeVisible();
  }

  public async fillItemForm(payload: ItemFormPayload): Promise<void> {
    await this.inputTitle.fill(payload.title);
    await this.inputDescription.fill(payload.description);
    if (payload.imageUrl !== undefined) {
      await this.inputImageUrl.fill(payload.imageUrl);
    }
    if (payload.queryTag !== undefined) {
      await this.inputQueryTag.fill(payload.queryTag);
    }
  }

  public async submitItemForm(): Promise<void> {
    await this.btnFormSubmit.click();
    await expect(this.itemFormModal).toBeHidden();
  }

  public async cancelItemForm(): Promise<void> {
    await this.btnFormCancel.click();
    await expect(this.itemFormModal).toBeHidden();
  }

  public async openCardDetails(card: Locator): Promise<void> {
    await card.getByTestId(TEST_IDS.btnItemDetails).click();
    await expect(this.detailModal).toBeVisible();
  }

  public async closeCardDetails(): Promise<void> {
    await this.btnCloseDetail.click();
    await expect(this.detailModal).toBeHidden();
  }

  public async openCardEdit(card: Locator): Promise<void> {
    await card.getByTestId(TEST_IDS.btnItemEdit).click();
    await expect(this.itemFormModal).toBeVisible();
  }

  public async openCardDeleteConfirm(card: Locator): Promise<void> {
    await card.getByTestId(TEST_IDS.btnItemDelete).click();
    await expect(this.confirmDeleteModal).toBeVisible();
  }

  public async confirmDelete(): Promise<void> {
    await this.btnConfirmDelete.click();
    await expect(this.confirmDeleteModal).toBeHidden();
  }

  public async cancelDelete(): Promise<void> {
    await this.btnCancelDelete.click();
    await expect(this.confirmDeleteModal).toBeHidden();
  }
}
