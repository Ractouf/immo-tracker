import type { ChecklistTemplateItem } from '../../../server/src/listings/listing.type.ts';
import { api } from '../common/api.helper.ts';

export const listChecklist = () => api<ChecklistTemplateItem[]>('GET', '/checklist');

export const saveChecklistPoint = ({ id, ...point }: Omit<ChecklistTemplateItem, 'id'> & { id?: string }) =>
  id ? api<ChecklistTemplateItem>('PUT', `/checklist/${encodeURIComponent(id)}`, point) : api<ChecklistTemplateItem>('POST', '/checklist', point);

export const removeChecklistPoint = (id: string) => api<void>('DELETE', `/checklist/${encodeURIComponent(id)}`);
