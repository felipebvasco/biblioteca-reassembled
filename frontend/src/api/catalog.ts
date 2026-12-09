import { api, apiUpload } from './client'

export type AgeRating = 'L' | '10' | '12' | '14' | '16' | '18'
export const AGE_RATINGS: AgeRating[] = ['L', '10', '12', '14', '16', '18']

export type CopyCondition = 'good' | 'damaged' | 'repair' | 'lost'
export const COPY_CONDITIONS: CopyCondition[] = ['good', 'damaged', 'repair', 'lost']

export type Acquisition = 'purchase' | 'donation' | 'other'
export const ACQUISITIONS: Acquisition[] = ['purchase', 'donation', 'other']

export interface Genre {
  id: number
  name: string
  is_standard: boolean
}

export interface BookSummary {
  id: number
  title: string
  subtitle: string
  authors: string
  year: number | null
  cover_url: string
  age_rating: AgeRating
  age_rating_display: string
  genres: { id: number; name: string }[]
  copies_total: number
  copies_available: number
  /** Rated above the logged-in person's age: visible, but not for borrowing. */
  age_restricted: boolean
  is_active: boolean
}

export interface Book extends BookSummary {
  isbn: string
  publisher: string
  edition: string
  pages: number | null
  language: string
  synopsis: string
  shelf_location: string
  classification: string
}

export interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface CatalogPage extends Page<BookSummary> {
  library: { id: number; name: string; is_staff: boolean }
}

export interface Copy {
  id: number
  registration_number: number
  condition: CopyCondition
  condition_display: string
  acquisition: Acquisition
  acquisition_display: string
  acquired_on: string | null
  notes: string
  is_active: boolean
}

/** Fields the ISBN lookup can fill, and the service each one came from. */
export const LOOKUP_FIELDS = [
  'title',
  'subtitle',
  'authors',
  'publisher',
  'year',
  'pages',
  'language',
  'synopsis',
  'classification',
] as const
export type LookupField = (typeof LOOKUP_FIELDS)[number]

export interface IsbnLookup extends Partial<Record<LookupField, string | number>> {
  isbn: string
  found: boolean
  existing_book_id: number | null
  detail?: string
  sources?: Partial<Record<LookupField | 'cover_url', string>>
  cover_token?: string
  suggested_genre_ids?: number[]
  age_rating_hint?: AgeRating | ''
}

export interface BookInput {
  isbn: string
  title: string
  subtitle: string
  authors: string
  publisher: string
  year: number | null
  edition: string
  pages: number | null
  language: string
  synopsis: string
  age_rating: AgeRating | ''
  genres: number[]
  shelf_location: string
  classification: string
  cover_token?: string
  copies?: number
  acquisition?: Acquisition
  acquired_on?: string | null
}

export interface CatalogFilters {
  q?: string
  genre?: string | null
  age_max?: string | null
  available?: boolean
  inactive?: boolean
  page?: number
}

function query(filters: CatalogFilters): string {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.genre) params.set('genre', filters.genre)
  if (filters.age_max) params.set('age_max', filters.age_max)
  if (filters.available) params.set('available', '1')
  if (filters.inactive) params.set('inactive', '1')
  if (filters.page && filters.page > 1) params.set('page', String(filters.page))
  const text = params.toString()
  return text ? `?${text}` : ''
}

const base = (libraryId: number) => `/libraries/${libraryId}`

export const catalogApi = {
  books: (libraryId: number, filters: CatalogFilters = {}) =>
    api<CatalogPage>(`${base(libraryId)}/books/${query(filters)}`),
  book: (libraryId: number, bookId: number) =>
    api<Book>(`${base(libraryId)}/books/${bookId}/`),
  createBook: (libraryId: number, data: BookInput) =>
    api<Book>(`${base(libraryId)}/books/`, 'POST', data),
  updateBook: (libraryId: number, bookId: number, data: Partial<BookInput> & { is_active?: boolean }) =>
    api<Book>(`${base(libraryId)}/books/${bookId}/`, 'PATCH', data),
  uploadCover: (libraryId: number, bookId: number, file: File) => {
    const form = new FormData()
    form.append('cover', file)
    return apiUpload<{ cover_url: string }>(`${base(libraryId)}/books/${bookId}/cover/`, form)
  },
  removeCover: (libraryId: number, bookId: number) =>
    api<void>(`${base(libraryId)}/books/${bookId}/cover/`, 'DELETE'),
  lookupIsbn: (libraryId: number, isbn: string) =>
    api<IsbnLookup>(`${base(libraryId)}/catalog/isbn/${encodeURIComponent(isbn)}/`),
  stashedCoverUrl: (libraryId: number, token: string) =>
    `/api${base(libraryId)}/catalog/covers/${token}/`,
  copies: (libraryId: number, bookId: number) =>
    api<Copy[]>(`${base(libraryId)}/books/${bookId}/copies/`),
  addCopies: (
    libraryId: number,
    bookId: number,
    data: { count: number; acquisition: Acquisition; acquired_on: string | null },
  ) => api<Copy[]>(`${base(libraryId)}/books/${bookId}/copies/`, 'POST', data),
  updateCopy: (
    libraryId: number,
    copyId: number,
    data: Partial<Pick<Copy, 'condition' | 'notes' | 'is_active'>>,
  ) => api<Copy>(`${base(libraryId)}/copies/${copyId}/`, 'PATCH', data),
  genres: (libraryId: number) => api<Genre[]>(`${base(libraryId)}/genres/`),
  createGenre: (libraryId: number, data: { name_pt: string; name_en: string }) =>
    api<Genre>(`${base(libraryId)}/genres/`, 'POST', data),
}

/** Registration numbers (tombo) are shown with six digits: 000042. */
export function formatRegistration(n: number): string {
  return String(n).padStart(6, '0')
}
