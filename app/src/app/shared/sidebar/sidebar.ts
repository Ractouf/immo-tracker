import { NgClass } from '@angular/common';
import { Component } from '@angular/core';
import { PATHS } from '../constants/paths';

@Component({
  selector: 'app-sidebar',
  imports: [NgClass],
  templateUrl: './sidebar.html',
  host: { class: 'flex h-full w-64 min-w-64 flex-col border-r border-gray-200 bg-white' },
})
export class Sidebar {
  readonly items = [
    { path: PATHS.listings, label: 'Annonces', icon: 'house' },
    { path: PATHS.visits, label: 'Visites', icon: 'calendar-check' },
    { path: PATHS.compare, label: 'Comparer', icon: 'scale-balanced' },
    { path: PATHS.duplicates, label: 'Doublons', icon: 'clone' },
    { path: PATHS.agencies, label: 'Agences', icon: 'building' },
    { path: PATHS.map, label: 'Carte', icon: 'map-location-dot' },
    { path: PATHS.options, label: 'Options', icon: 'gear' },
  ];

  readonly activePath = this.items.find((item) => window.location.pathname.startsWith(item.path))?.path ?? PATHS.listings;
}
