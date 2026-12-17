// French labels for the codes stored on a listing's details (Immoweb's codes, shared by every site).

export const HEATING_LABELS: Record<string, string> = {
  GAS: 'Gaz',
  ELECTRIC: 'Électrique',
  FUELOIL: 'Mazout',
  PELLET: 'Pellets',
  WOOD: 'Bois',
  SOLAR: 'Solaire',
  CARBON: 'Charbon',
};

export const KITCHEN_LABELS: Record<string, string> = {
  NOT_INSTALLED: 'Non équipée',
  SEMI_EQUIPPED: 'Semi-équipée',
  INSTALLED: 'Équipée',
  USA_INSTALLED: 'Américaine équipée',
  HYPER_EQUIPPED: 'Hyper-équipée',
  USA_HYPER_EQUIPPED: 'Américaine hyper-équipée',
  USA_SEMI_EQUIPPED: 'Américaine semi-équipée',
  USA_UNINSTALLED: 'Américaine non équipée',
};

export const CONDITION_LABELS: Record<string, string> = {
  AS_NEW: 'Comme neuf',
  FIRST_TIME_USED: 'Première occupation',
  JUST_RENOVATED: 'Rénové',
  GOOD: 'Bon état',
  TO_BE_DONE_UP: 'À rafraîchir',
  TO_RENOVATE: 'À rénover',
  TO_RESTORE: 'À restaurer',
};

export const label = (labels: Record<string, string>, value: string | null | undefined): string | null =>
  value ? (labels[value] ?? value) : null;
