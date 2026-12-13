import type { LatLng } from 'leaflet';

const EARTH_RADIUS = 6378137;
const RAD = Math.PI / 180;

export function pathLength(points: LatLng[]): number {
  return points.slice(1).reduce((total, point, index) => total + points[index].distanceTo(point), 0);
}

export function polygonArea(points: LatLng[]): number {
  let area = 0;
  for (const [index, p1] of points.entries()) {
    const p2 = points[(index + 1) % points.length];
    area += (p2.lng - p1.lng) * RAD * (2 + Math.sin(p1.lat * RAD) + Math.sin(p2.lat * RAD));
  }
  return Math.abs((area * EARTH_RADIUS * EARTH_RADIUS) / 2);
}

export function formatLength(meters: number): string {
  return meters < 1000 ? `${Math.round(meters).toLocaleString('fr-BE')} m` : `${(meters / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 2 })} km`;
}

export function formatArea(squareMeters: number): string {
  return squareMeters < 10000 ? `${Math.round(squareMeters).toLocaleString('fr-BE')} m²` : `${(squareMeters / 10000).toLocaleString('fr-BE', { maximumFractionDigits: 2 })} ha`;
}
