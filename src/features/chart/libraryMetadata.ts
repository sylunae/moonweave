export type Visibility = 'draft' | 'private' | 'published'
export interface LibraryMetadata {
  charter: string
  description: string
  tags: string[]
  status: Visibility
}

export function libraryMetadata(input: unknown): LibraryMetadata {
  const value = (input && typeof input === 'object' ? input : {}) as Partial<LibraryMetadata>
  return {
    charter: typeof value.charter === 'string' ? value.charter : '',
    description: typeof value.description === 'string' ? value.description : '',
    tags: Array.isArray(value.tags) ? value.tags.filter((v): v is string => typeof v === 'string').slice(0, 32) : [],
    status: value.status === 'published' || value.status === 'private' ? value.status : 'draft',
  }
}
