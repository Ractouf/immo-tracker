import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  search(table: any[], filterBy: string, attributes?: any[]): any[] {

    let filteredTable = [] as any[];

    if (!attributes) {
      let columns = {} as any;
      for (const o of table) {
        const keys = Object.keys(o);
        for (const k of keys) {
          columns[k] = k;
        }
      }
      columns = Object.keys(columns);
      attributes = [];
      for (const c of columns) {
        attributes.push({ name: c });
      }
    }

    const getPath = (a: { name?: string; formatted?: string }) => (a.formatted ?? a.name ?? '');

    if (!filterBy) { filterBy = ''; }
    const filters = [this.formatItem(filterBy).toLowerCase().trim()];

    if (filters.length === 1 && filters[0] !== '') {
      filteredTable = table.filter(p => {

        for (const a of attributes) {
          const path = getPath(a);
          const values: any[] = path ? [this.getValue(path, p)] : [];
          const subtitleKey = (a as { options?: { subtitleKey?: string } }).options?.subtitleKey;
          if (subtitleKey) {
            values.push(this.getValue(subtitleKey, p));
          }

          for (const value of values) {
            if (value == null) continue;
            const str = String(value);

            for (const filter of filters) {

              if (isNaN(+str) && this.formatItem(str).toLowerCase().includes(filter)) {
                return true;

              } else if (!isNaN(+str) && !isNaN(+filter) && +str === +filter) {
                return true;

              }
            }
          }
        }

        return false;
      });

    } else {
      filteredTable = table;
    }

    return filteredTable;
  }

  formatItem(item: string): string {
    return item.toLowerCase().replace(/[àâ]/g, 'a').replace(/[éèê]/g, 'e');
  }

  private getValue(path: string, item: any): any {
    if (!path) return undefined;
    return path.split('.').reduce((prev: any, key) => (prev != null ? prev[key] : undefined), item);
  }
}