import { expect, type Locator, type Page } from '@playwright/test';
import { TEST_IDS } from './testConfig';

export interface ItemFormPayload {
  title: string;
  description: string;
  imageUrl?: string;
  queryTag?: string;
}

export class ScienceNetPage {
  public readonly page: Page;

  public readonly navTabSearch: Locator;
  public readonly navTabDatabase: Locator;
  public readonly btnOpenCreate: Locator;

  public readonly searchInput: Locator;
  public readonly btnSearchSubmit: Locator;
  public readonly originBadge: Locator;
  public readonly streamProgress: Locator;

  public readonly itemCards: Locator;
  public readonly itemCardImages: Locator;
  public readonly lazyLoadSentinel: Locator;

  public readonly detailModal: Locator;
  public readonly btnCloseDetail: Locator;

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

    this.navTabSearch = page.getByTestId(TEST_IDS.navTabSearch);
    this.navTabDatabase = page.getByTestId(TEST_IDS.navTabDatabase);
    this.btnOpenCreate = page.getByTestId(TEST_IDS.btnOpenCreate);

    this.searchInput = page.getByTestId(TEST_IDS.searchInput);
    this.btnSearchSubmit = page.getByTestId(TEST_IDS.btnSearchSubmit);
    this.originBadge = page.getByTestId(TEST_IDS.originBadge);
    this.streamProgress = page.getByTestId(TEST_IDS.streamProgress);

    this.itemCards = page.getByTestId(TEST_IDS.itemCard);
    this.itemCardImages = page.getByTestId(TEST_IDS.itemCardImage);
    this.lazyLoadSentinel = page.getByTestId(TEST_IDS.lazyLoadSentinel);

    this.detailModal = page.getByTestId(TEST_IDS.detailModal);
    this.btnCloseDetail = page.getByTestId(TEST_IDS.btnCloseDetail);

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

  public async goto(): Promise<void> {
    await this.page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(this.navTabSearch).toBeVisible();
    await expect(this.navTabDatabase).toBeVisible();
  }

  public async openSearchTab(): Promise<void> {
    await this.navTabSearch.click();
    await expect(this.searchInput).toBeVisible();
  }

  public async openDatabaseTab(): Promise<void> {
    await this.navTabDatabase.click();
  }

  public async submitSearch(query: string): Promise<void> {
    await this.searchInput.fill(query);
    await this.btnSearchSubmit.click();
  }

  public getCardByTitle(title: string): Locator {
    return this.itemCards.filter({ hasText: title });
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
