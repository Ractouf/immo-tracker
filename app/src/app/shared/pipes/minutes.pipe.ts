import { Pipe, PipeTransform } from '@angular/core';

export const NO_TRANSIT_ROUTE = '> 2 h';

export function formatMinutes(minutes: number | null | undefined, missing = '–'): string {
  return minutes == null ? missing : `${minutes} min`;
}

@Pipe({ name: 'minutes' })
export class MinutesPipe implements PipeTransform {
  transform(minutes: number | null | undefined, missing?: string): string {
    return formatMinutes(minutes, missing);
  }
}
