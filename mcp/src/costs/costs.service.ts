import type { CostSettings } from '../../../server/src/listings/listing.type.ts';
import { api } from '../common/api.helper.ts';

export const getCostSettings = () => api<{ settings: CostSettings; defaults: CostSettings }>('GET', '/costs');

export const saveCostSettings = (settings: CostSettings) => api<CostSettings>('PUT', '/costs', settings);
