import type { ListingSearch } from '../../../server/src/searches/search.type.ts';
import { api } from '../common/api.helper.ts';

export const listSearches = () => api<ListingSearch[]>('GET', '/searches');
