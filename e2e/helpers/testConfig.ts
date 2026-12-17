export const TEST_IDS = {
  btnOpenCreate: 'btn-open-create',
  searchInput: 'search-input',
  btnSearchSubmit: 'btn-search-submit',
  originBadge: 'origin-badge',
  streamProgress: 'stream-progress',
  itemCard: 'item-card',
  itemCardImage: 'item-card-image',
  btnItemDetails: 'btn-item-details',
  btnItemEdit: 'btn-item-edit',
  btnItemDelete: 'btn-item-delete',
  btnItemTranslate: 'btn-item-translate',
  lazyLoadSentinel: 'lazy-load-sentinel',
  detailModal: 'detail-modal',
  btnCloseDetail: 'btn-close-detail',
  btnDetailTranslate: 'btn-detail-translate',
  translationBadge: 'translation-badge',
  itemFormModal: 'item-form-modal',
  inputTitle: 'input-title',
  inputDescription: 'input-description',
  inputImageUrl: 'input-image-url',
  inputQueryTag: 'input-query-tag',
  btnFormSubmit: 'btn-form-submit',
  btnFormCancel: 'btn-form-cancel',
  confirmDeleteModal: 'confirm-delete-modal',
  btnConfirmDelete: 'btn-confirm-delete',
  btnCancelDelete: 'btn-cancel-delete',
  suggestedArticlesSection: 'suggested-articles-section',
  suggestedArticleCard: 'suggested-article-card',
  topicChip: 'topic-chip',
  btnShowSuggested: 'btn-show-suggested',
} as const;

export const UI_LABELS = {
  originNasaApi: 'Źródło: NASA API',
  originDatabase: 'Źródło: Baza danych',
  translateToPl: 'Przetłumacz na PL',
  showOriginal: 'Pokaż oryginał',
  translationBadgePl: 'PL',
} as const;

export const SUGGESTED_UI_DEFAULTS = {
  articleCardCount: 6,
  topicChipCount: 6,
  topicChipLabels: ['Mars', 'Apollo 11', 'Hubble', 'James Webb', 'Saturn', 'Mgławice'],
} as const;

export class TestConfig {
  private static instance: TestConfig | null = null;

  public readonly frontendUrl: string;
  public readonly backendUrl: string;
  public readonly searchQuery: string;
  public readonly fallbackImageUrl: string;

  private constructor() {
    this.frontendUrl = (process.env.FRONTEND_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    this.backendUrl = (process.env.BACKEND_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
    this.searchQuery = process.env.E2E_SEARCH_QUERY ?? 'mars';
    this.fallbackImageUrl =
      'https://images-assets.nasa.gov/image/PIA12235/PIA12235~thumb.jpg';
  }

  public static getInstance(): TestConfig {
    if (TestConfig.instance === null) {
      TestConfig.instance = new TestConfig();
    }
    return TestConfig.instance;
  }
}
