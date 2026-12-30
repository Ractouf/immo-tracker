import type { SyncSummary } from '../../../server/src/listings/listing.type.ts';
import { api } from '../common/api.helper.ts';

export const sync = () => api<SyncSummary>('POST', '/listings/sync');
