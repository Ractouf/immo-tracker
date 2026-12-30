import type { ListingSearch } from '../../../server/src/searches/search.type.ts';
import { api } from '../common/api.helper.ts';

export const listSearches = () => api<ListingSearch[]>('GET', '/searches');

export const listSites = () => api<{ id: string; label: string }[]>('GET', '/sources');

export const saveSearch = ({ id, ...search }: Partial<ListingSearch> & { id: string }) => api<ListingSearch>('PUT', `/searches/${encodeURIComponent(id)}`, search);

export const removeSearch = (id: string) => api<void>('DELETE', `/searches/${encodeURIComponent(id)}`);
