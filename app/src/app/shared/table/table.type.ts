import { TableCellType } from "./table.enum";

export const SELECTION = 'selection';

export type SortStrategy = (a: unknown, b: unknown) => number;
export type SortStrategyMap = Partial<{ [key in TableCellType]: SortStrategy }> & { default: SortStrategy, action: () => number };

export type PageChanged = {
  currentPage: number;
  itemsPerPage: number;
  limitChanged: boolean;
};

export type TableAction = {
  label: string;

  title?: string | null | undefined;

  icon?: string;
  color?: string;
  backgroundColor?: string;
  hiddenFn?: (item: unknown) => boolean;
  iconFn?: (item: unknown) => string;
  colorFn?: (item: unknown) => string;
};

export type TableSort = { name: string; sorted: 1 | 2 };

export type TableActionEvent<T = unknown> = {
  action: TableAction;
  item: T;
};

export type TableAttribute = {
  name: string;

  label?: string;
  rawLabel?: string;
  unit?: string;

  type: TableCellType;

  path?: string;

  filterKey?: string;

  param?: string;
  paramValues?: Record<string, string>;

  size?: string;

  classes?: string[];
  sorted?: -1 | 0 | 1 | 2;
  sortable?: boolean;

  color?: string;

  isFilter?: boolean;
  isTable?: boolean;

  values?: any[];

  multi?: boolean;

  options?: TableAttributeOptions;

  filterComparison?: (itemValue: any, filterValue: any, item?: any) => boolean;
};

export type TableAttributeOptions = {

  color?: Function;

  true?: { label: string, color: string };
  false?: { label: string, color: string };

  format?: string;

  timezone?: string;

  name?: string;

  options?: {
    label: string;
    value: any;
  }[];

  tags?: {
    label: string;
    color: string;
  }[];

  goal?: string;
  progress?: string;

  inputType?: 'text' | 'number';
  inputPrefix?: string;
  inputStep?: string;
  inputMin?: number;

  titleTag?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  subtitleKey?: string;

  badgeKey?: string;
  badgeColor?: string;

  booleanItems?: { key: string; label: string }[];
};