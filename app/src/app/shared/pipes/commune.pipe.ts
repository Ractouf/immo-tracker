import { Pipe, PipeTransform } from '@angular/core';
import { municipalityLabel } from '../constants/municipalities';

@Pipe({ name: 'commune' })
export class CommunePipe implements PipeTransform {
  transform(listing: { postalCode: string | null; locality: string | null }): string {
    return municipalityLabel(listing.postalCode, listing.locality);
  }
}
