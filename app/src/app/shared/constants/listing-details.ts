export const HEATING_LABELS: Record<string, string> = {
  GAS: 'Gaz',
  ELECTRIC: 'Électrique',
  FUELOIL: 'Mazout',
  PELLET: 'Pellets',
  WOOD: 'Bois',
  SOLAR: 'Solaire',
  CARBON: 'Charbon',
};

export const label = (labels: Record<string, string>, value: string | null | undefined): string | null =>
  value ? (labels[value] ?? value) : null;
