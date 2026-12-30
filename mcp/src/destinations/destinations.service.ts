import type { CommuteMode, Destination, DestinationInput } from '../../../server/src/destinations/destination.type.ts';
import { api } from '../common/api.helper.ts';

export const COMMUTE_MODES = ['transit', 'bike', 'car'] as const satisfies readonly CommuteMode[];

export const listDestinations = () => api<Destination[]>('GET', '/destinations');

export const searchAddress = (query: string) => api<(Omit<DestinationInput, 'label' | 'preferred'> & { street: string | null })[]>('GET', `/destinations/search?q=${encodeURIComponent(query)}`);

export const saveDestination = ({ id, ...destination }: DestinationInput & { id?: string }) =>
  id ? api<Destination>('PUT', `/destinations/${encodeURIComponent(id)}`, destination) : api<Destination>('POST', '/destinations', destination);

export const removeDestination = (id: string) => api<void>('DELETE', `/destinations/${encodeURIComponent(id)}`);
