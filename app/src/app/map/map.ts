import { HttpClient } from '@angular/common/http';
import { AfterViewInit, Component, ElementRef, EventEmitter, Inject, Input, LOCALE_ID, OnDestroy, Output, ViewChild } from '@angular/core';
import * as L from 'leaflet';
import { firstValueFrom } from 'rxjs';
import { DestinationsService } from '../options/destinations/destinations.service';
import { Card, ListingPatch } from '../shared/card/card';
import { NearbyPanel, STOP_CHIP_CLASS, nearbyPlaces, panelOfRoute, panelPlaces, resolvePanel, stopChipContent, stopRoute, tripRoute } from '../shared/card/listing-details';
import { LISTING_STATUSES } from '../shared/constants/listing-statuses';
import { BRUSSELS_MUNICIPALITY_CENTERS, municipalityLabel } from '../shared/constants/municipalities';
import { CommunePipe } from '../shared/pipes/commune.pipe';
import { NO_TRANSIT_ROUTE, formatMinutes } from '../shared/pipes/minutes.pipe';
import { formatCompactPrice } from '../shared/pipes/price.pipe';
import { CommuteMode, Destination, Listing, ListingStatus } from '../shared/models/listing.model';
import { formatArea, formatLength, pathLength, polygonArea } from '../shared/utils/measure';
import { decodeZone, encodeZone, LatLng } from '../shared/utils/zone';

const BRUSSELS: L.LatLngTuple = [50.8466, 4.3528];
const ROUTE_URL = 'https://routing.openstreetmap.de';
const ROUTE_CLASS = 'stroke-blue-600';
const WALK_CLASS = 'stroke-gray-500';
const ZONE_CLASS = 'stroke-blue-600 fill-blue-600';
const MEASURE_CLASS = 'stroke-red-600 fill-red-600';
const MODE_ICONS = { transit: 'train-subway', bike: 'bicycle', car: 'car' } as const;

type RouteLine = { points: L.LatLngTuple[]; className?: string; color?: string; dashed?: boolean };

type MeasureMode = 'distance' | 'area';

const MEASURE_TOOLS: { mode: MeasureMode; icon: string; title: string }[] = [
  { mode: 'distance', icon: 'ruler', title: 'Mesurer une distance' },
  { mode: 'area', icon: 'draw-polygon', title: 'Mesurer une surface' },
];

const MEASURE_VERTEX = L.divIcon({ className: 'rounded-full border-2 border-red-600 bg-white cursor-move!', iconSize: [10, 10] });

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [Card, CommunePipe],
  templateUrl: './map.html',
})
export class MapView implements AfterViewInit, OnDestroy {
  @ViewChild('map') mapElement!: ElementRef<HTMLDivElement>;

  @Input({ required: true })
  set listings(value: Listing[]) {
    this._listings = value.filter((l) => l.latitude !== null && l.longitude !== null);
    this.unlocated = value.filter((l) => l.latitude === null || l.longitude === null);
    if (this.group.length) {
      const index = this.group.indexOf(this.selected!);
      this.group = this.unlocated.filter((l) => l.postalCode === this.selected!.postalCode);
      this.selected = this.group.find((l) => l.id === this.selected!.id) ?? this.group[Math.min(index, this.group.length - 1)] ?? null;
    } else if (this.selected) {
      this.selected = this._listings.find((l) => l.id === this.selected!.id) ?? null;
    }
    this.render();
  }

  @Input()
  set zone(value: string | null) {
    this._zone = value;
    this.renderZone();
  }
  get zone(): string | null {
    return this._zone;
  }

  @Input() focusId: string | null = null;
  @Input() focusRoute: string | null = null;

  @Input()
  set drawing(value: boolean) {
    this._drawing = value;
    this.applyDrawing();
  }

  @Output() zoneChange = new EventEmitter<string | null>();
  @Output() drawingChange = new EventEmitter<boolean>();
  @Output() statusChange = new EventEmitter<{ listing: Listing; status: ListingStatus }>();
  @Output() mergeRequest = new EventEmitter<Listing>();
  @Output() historyOpen = new EventEmitter<Listing>();
  @Output() listingChange = new EventEmitter<{ listing: Listing; patch: ListingPatch }>();

  selected: Listing | null = null;
  group: Listing[] = [];

  private readonly markers = L.layerGroup();
  private readonly zoneLayer = L.layerGroup();
  private trace?: L.Polyline;
  private readonly measureLayer = L.layerGroup();
  private readonly measureButtons = new Map<MeasureMode, HTMLAnchorElement>();
  private measureMode: MeasureMode | null = null;
  private measurePoints: L.LatLng[] = [];
  private _zone: string | null = null;
  private _drawing = false;

  private _listings: Listing[] = [];
  private unlocated: Listing[] = [];
  private map?: L.Map;
  private readonly routes = new Map<string, RouteLine[] | null>();
  private destinations: Destination[] = [];
  activeRoutes = new Set<string>();
  panel: NearbyPanel = 'transport';
  private fitted = false;
  private resizeObserver?: ResizeObserver;

  constructor(
    private readonly http: HttpClient,
    private readonly destinationsService: DestinationsService,
    @Inject(LOCALE_ID) private readonly locale: string,
  ) {
    void destinationsService.all().then((all) => {
      this.destinations = all;
      this.render();
    });
  }

  async ngAfterViewInit(): Promise<void> {
    this.map = L.map(this.mapElement.nativeElement, { zoomControl: false, maxZoom: 20 }).setView(BRUSSELS, 13);
    this.zoneLayer.addTo(this.map);
    this.markers.addTo(this.map);
    this.measureLayer.addTo(this.map);
    const container = this.mapElement.nativeElement;
    container.addEventListener('pointerdown', (e) => this.startTrace(e));
    container.addEventListener('pointermove', (e) => this.trace?.addLatLng(this.map!.mouseEventToLatLng(e)));
    container.addEventListener('pointerup', () => this.endTrace());
    this.map.on('click', (e) => this.onMapClick(e));
    this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
    this.resizeObserver.observe(this.mapElement.nativeElement);
    this.render();
    this.renderZone();
    this.applyDrawing();

    const { cartoApiKey } = await firstValueFrom(this.http.get<{ cartoApiKey: string | null }>('/api/config'));
    const plan = L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png${cartoApiKey ? `?key=${encodeURIComponent(cartoApiKey)}` : ''}`, {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxNativeZoom: 18,
      maxZoom: 20,
    }).addTo(this.map);
    const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri',
      maxNativeZoom: 19,
      maxZoom: 20,
    });
    L.control.layers({ Plan: plan, Satellite: satellite }, undefined, { position: 'topright' }).addTo(this.map);
    this.addMeasureControl();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }

  step(offset: number): void {
    const index = (this.group.indexOf(this.selected!) + offset + this.group.length) % this.group.length;
    this.selected = this.group[index];
    this.activeRoutes = new Set();
    this.panel = 'transport';
  }

  setPanel(panel: NearbyPanel): void {
    this.panel = panel;
    this.render();
  }

  toggleRoute(key: string): void {
    const next = new Set(this.activeRoutes);
    if (!next.delete(key)) next.add(key);
    this.activeRoutes = next;
    this.render();
  }

  private select(listing: Listing | null, group: Listing[] = []): void {
    if (listing?.id !== this.selected?.id) {
      this.activeRoutes = new Set();
      this.panel = 'transport';
    }
    this.selected = listing;
    this.group = group;
    this.render();
  }

  private render(): void {
    if (!this.map) return;
    this.markers.clearLayers();
    for (const listing of this._listings) {
      const isSelected = listing.id === this.selected?.id;
      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        html: `<div class="w-max -translate-x-1/2 -translate-y-full rounded border-2 px-1 py-px text-xs font-bold text-white shadow cursor-pointer ${listing.removedAt ? 'bg-black' : LISTING_STATUSES[listing.status].classes.pinBg} ${LISTING_STATUSES[listing.status].classes.pinBorder} ${isSelected ? 'ring-2 ring-offset-1 ring-blue-600 scale-110' : ''}">${listing.flagMain === 'under_option' ? '<i class="fas fa-handshake" title="Sous option"></i> ' : ''}${formatCompactPrice(listing.price, this.locale)}</div>`,
      });
      L.marker([listing.latitude!, listing.longitude!], { icon, zIndexOffset: isSelected ? 1000 : 0 })
        .on('click', (e) => (this.isStreetViewClick(e) ? this.openStreetView(e.latlng) : this.select(listing)))
        .addTo(this.markers);
    }
    const unlocatedByPostalCode = new Map<string | null, Listing[]>();
    for (const listing of this.unlocated) {
      unlocatedByPostalCode.set(listing.postalCode, [...(unlocatedByPostalCode.get(listing.postalCode) ?? []), listing]);
    }
    for (const [postalCode, listings] of unlocatedByPostalCode) {
      const center = postalCode && BRUSSELS_MUNICIPALITY_CENTERS[postalCode];
      if (!center) continue;
      const isSelected = this.group.length > 0 && this.selected?.postalCode === postalCode;
      const icon = L.divIcon({
        className: '',
        iconSize: [0, 0],
        html: `<div class="w-max -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-gray-500 bg-white/90 px-2 py-0.5 text-xs font-semibold text-gray-700 shadow cursor-pointer ${isSelected ? 'ring-2 ring-offset-1 ring-blue-600 scale-110' : ''}" title="Annonces sans adresse précise à ${municipalityLabel(postalCode, listings[0].locality)}"><i class="fas fa-location-dot"></i> ${listings.length} sans adresse</div>`,
      });
      L.marker(center, { icon, zIndexOffset: isSelected ? 1000 : 500 })
        .on('click', () => this.select(listings[0], listings))
        .addTo(this.markers);
    }
    const focused = this.focusId !== null && this._listings.find((l) => l.id === this.focusId);
    if (!this.fitted && focused) {
      this.fitted = true;
      this.map.setView([focused.latitude!, focused.longitude!], 14);
      this.select(focused);
      if (this.focusRoute) {
        this.panel = panelOfRoute(this.focusRoute);
        this.toggleRoute(this.focusRoute);
        void this.frameRoute(focused, this.focusRoute);
      }
      return;
    }
    this.renderStops();
    this.renderTrips();
    if (!this.fitted && this._listings.length) {
      this.map.fitBounds(L.latLngBounds(this._listings.map((l) => [l.latitude!, l.longitude!])), { padding: [40, 40] });
      this.fitted = true;
    }
  }

  private renderStops(): void {
    const listing = this.selected;
    if (!listing || listing.latitude == null || listing.longitude == null) return;
    for (const { id, label, icon, stop } of panelPlaces(listing, resolvePanel(listing, this.panel))) {
      if (stop.lat == null || stop.lon == null) continue;
      const from: L.LatLngTuple = [listing.latitude, listing.longitude];
      const to: L.LatLngTuple = [stop.lat, stop.lon];
      const route = this.activeRoutes.has(stopRoute(id)) && this.route(`foot:${from};${to}`, () => this.street('foot', from, to).then((points) => [{ points, className: ROUTE_CLASS }]), [{ points: [from, to], className: ROUTE_CLASS }]);
      if (route) this.drawRoute(route, `<i class="fas fa-person-walking"></i> ${formatMinutes(stop.walkMinutes)}`);
      const html = `<div class="${STOP_CHIP_CLASS} -translate-x-1/2 -translate-y-1/2 shadow ring-gray-300">${stopChipContent(icon, stop, false)}</div>`;
      L.marker([stop.lat, stop.lon], { icon: L.divIcon({ className: '', iconSize: [0, 0], html }), zIndexOffset: 900 })
        .bindTooltip(`${label} · ${stop.name}`, { direction: 'top', offset: [0, -12] })
        .addTo(this.markers);
    }
  }

  private async frameRoute(listing: Listing, route: string): Promise<void> {
    const destinations = await this.destinationsService.all();
    const stop = nearbyPlaces(listing).find((t) => stopRoute(t.id) === route)?.stop;
    const destination = destinations.find((d) => route.startsWith(`trip:${d.id}:`));
    const target = stop?.lat != null && stop.lon != null ? [stop.lat, stop.lon] : destination ? [destination.lat, destination.lon] : null;
    if (!target || !this.map) return;
    this.map.fitBounds(L.latLngBounds([[listing.latitude!, listing.longitude!], target as L.LatLngTuple]), { paddingTopLeft: [60, 60], paddingBottomRight: [380, 60] });
  }

  private renderTrips(): void {
    const listing = this.selected;
    if (!listing || listing.latitude == null || listing.longitude == null || resolvePanel(listing, this.panel) !== 'trips') return;
    const from: L.LatLngTuple = [listing.latitude, listing.longitude];
    for (const d of this.destinations) {
      const modes = (['transit', 'bike', 'car'] as const).filter((mode) => this.activeRoutes.has(tripRoute(d.id, mode)));
      if (!modes.length) continue;
      const to: L.LatLngTuple = [d.lat, d.lon];
      const html = `<div class="inline-flex w-max -translate-x-1/2 -translate-y-full items-center gap-1 rounded-md bg-blue-600 px-1.5 py-0.5 text-xs font-semibold text-white shadow"><i class="fas fa-location-dot"></i>${d.label}</div>`;
      L.marker(to, { icon: L.divIcon({ className: '', iconSize: [0, 0], html }), zIndexOffset: 950 }).bindTooltip(d.address, { direction: 'top', offset: [0, -24] }).addTo(this.markers);
      const commute = listing.commute?.find((c) => c.destinationId === d.id);
      for (const mode of modes) {
        const minutes = mode === 'transit' ? commute?.transitMinutes : mode === 'bike' ? commute?.bikeMinutes : commute?.carMinutes;
        const straight: RouteLine[] = [{ points: [from, to], className: ROUTE_CLASS, dashed: true }];
        const route = this.route(`${mode}:${from};${to}`, () => this.tripRoute(mode, d, from, to), straight);
        if (route) this.drawRoute(route, `<i class="fas fa-${MODE_ICONS[mode]}"></i> ${formatMinutes(minutes, mode === 'transit' && commute ? NO_TRANSIT_ROUTE : '–')}`);
      }
    }
  }

  private async tripRoute(mode: CommuteMode, d: Destination, from: L.LatLngTuple, to: L.LatLngTuple): Promise<RouteLine[]> {
    if (mode !== 'transit') return [{ points: await this.street(mode, from, to), className: ROUTE_CLASS }];
    const journey = await this.destinationsService.journey(d.id, from[0], from[1]);
    if (!journey) throw new Error('no journey');
    return journey.legs.map((leg) => (leg.ref === null ? { points: leg.points, className: WALK_CLASS, dashed: true } : leg.color ? { points: leg.points, color: `#${leg.color}` } : { points: leg.points, className: ROUTE_CLASS }));
  }

  private drawRoute(lines: RouteLine[], label: string): void {
    for (const line of lines) {
      L.polyline(line.points, { color: line.color, className: line.className, weight: 4, opacity: 0.8, dashArray: line.dashed ? '4 8' : undefined, interactive: false }).addTo(this.markers);
    }
    const points = lines.flatMap((line) => line.points);
    L.tooltip({ permanent: true, direction: 'right', offset: [6, 0], className: 'font-semibold' })
      .setLatLng(points[Math.floor(points.length / 2)])
      .setContent(label)
      .addTo(this.markers);
  }

  private route(key: string, load: () => Promise<RouteLine[]>, fallback: RouteLine[]): RouteLine[] | null {
    if (this.routes.has(key)) return this.routes.get(key)!;
    this.routes.set(key, null);
    load()
      .then((lines) => this.routes.set(key, lines))
      .catch(() => this.routes.set(key, fallback))
      .finally(() => this.render());
    return null;
  }

  private async street(profile: 'foot' | 'bike' | 'car', from: L.LatLngTuple, to: L.LatLngTuple): Promise<L.LatLngTuple[]> {
    const response = await firstValueFrom(
      this.http.get<{ routes?: { geometry: { coordinates: [number, number][] } }[] }>(`${ROUTE_URL}/routed-${profile}/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}`, {
        params: { overview: 'full', geometries: 'geojson' },
      }),
    );
    const coordinates = response.routes?.[0]?.geometry.coordinates;
    if (!coordinates) throw new Error('no route');
    return [from, ...coordinates.map(([lon, lat]): L.LatLngTuple => [lat, lon]), to];
  }

  private onMapClick(e: L.LeafletMouseEvent): void {
    if (this.measureMode) {
      this.measurePoints.push(e.latlng);
      this.renderMeasure();
    } else if (this.isStreetViewClick(e)) {
      this.openStreetView(e.latlng);
    } else {
      this.select(null);
    }
  }

  private addMeasureControl(): void {
    const control = new L.Control({ position: 'topright' });
    control.onAdd = () => {
      const bar = L.DomUtil.create('div', 'leaflet-bar');
      for (const { mode, icon, title } of MEASURE_TOOLS) {
        const button = L.DomUtil.create('a', 'cursor-pointer', bar);
        button.title = title;
        button.innerHTML = `<i class="fas fa-${icon}"></i>`;
        L.DomEvent.on(button, 'click', (e) => {
          L.DomEvent.stop(e);
          this.toggleMeasure(mode);
        });
        this.measureButtons.set(mode, button);
      }
      L.DomEvent.disableClickPropagation(bar);
      return bar;
    };
    control.addTo(this.map!);
  }

  private toggleMeasure(mode: MeasureMode): void {
    this.measureMode = this.measureMode === mode ? null : mode;
    this.measurePoints = [];
    this.renderMeasure();
    for (const [buttonMode, button] of this.measureButtons) {
      button.classList.toggle('bg-blue-100!', buttonMode === this.measureMode);
      button.classList.toggle('text-blue-600!', buttonMode === this.measureMode);
    }
    if (this.measureMode) this.map!.doubleClickZoom.disable();
    else this.map!.doubleClickZoom.enable();
    this.mapElement.nativeElement.style.cursor = this.measureMode ? 'crosshair' : '';
  }

  private renderMeasure(): void {
    this.measureLayer.clearLayers();
    const points = this.measurePoints;
    if (!points.length) return;
    const style = { className: MEASURE_CLASS, weight: 2, interactive: false };
    const isArea = this.measureMode === 'area';
    const shape = (isArea ? L.polygon(points, { ...style, fillOpacity: 0.15 }) : L.polyline(points, style)).addTo(this.measureLayer);
    const label = points.length >= (isArea ? 3 : 2)
      ? L.tooltip({ permanent: true, direction: 'top', offset: [0, -6] }).setLatLng(points.at(-1)!).addTo(this.measureLayer)
      : null;
    const update = () => {
      shape.setLatLngs(points);
      label?.setLatLng(points.at(-1)!).setContent(isArea ? formatArea(polygonArea(points)) : formatLength(pathLength(points)));
    };
    points.forEach((point, index) => {
      L.marker(point, { icon: MEASURE_VERTEX, draggable: true })
        .on('drag', (e) => {
          points[index] = (e.target as L.Marker).getLatLng();
          update();
        })
        .addTo(this.measureLayer);
    });
    update();
  }

  private startTrace(e: PointerEvent): void {
    if (!this._drawing || !this.map) return;
    this.mapElement.nativeElement.setPointerCapture(e.pointerId);
    this.trace = L.polyline([this.map.mouseEventToLatLng(e)], { className: ROUTE_CLASS, weight: 3 }).addTo(this.map);
  }

  private endTrace(): void {
    if (!this.trace || !this.map) return;
    const map = this.map;
    const points = L.LineUtil.simplify((this.trace.getLatLngs() as L.LatLng[]).map((latlng) => map.latLngToLayerPoint(latlng)), 3)
      .map((point) => map.layerPointToLatLng(point))
      .map(({ lat, lng }): LatLng => [lat, lng]);
    this.trace.remove();
    this.trace = undefined;
    this.drawingChange.emit(false);
    if (points.length >= 3) this.zoneChange.emit(encodeZone(points));
  }

  private applyDrawing(): void {
    if (!this.map) return;
    if (!this._drawing) {
      this.trace?.remove();
      this.trace = undefined;
    }
    if (this._drawing) this.map.dragging.disable();
    else this.map.dragging.enable();
    this.mapElement.nativeElement.style.cursor = this._drawing ? 'crosshair' : '';
  }

  private renderZone(): void {
    this.zoneLayer.clearLayers();
    if (this._zone) L.polygon(decodeZone(this._zone), { className: ZONE_CLASS, weight: 2, fillOpacity: 0.08, interactive: false }).addTo(this.zoneLayer);
  }

  private isStreetViewClick(e: L.LeafletMouseEvent): boolean {
    return e.originalEvent.metaKey || e.originalEvent.ctrlKey;
  }

  private openStreetView({ lat, lng }: L.LatLng): void {
    window.open(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`, '_blank', 'noopener');
  }
}
