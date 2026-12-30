import { computeAgencyStats as computeStats } from '@common/agency-stats.helper';
import { UNKNOWN_AGENCY } from '../shared/constants/agencies';
import { communeName } from '../shared/constants/municipalities';
import { Listing } from '../shared/models/listing.model';

export { communeCounts } from '@common/agency-stats.helper';

export const computeAgencyStats = (listings: Listing[]) => computeStats(listings, UNKNOWN_AGENCY, (l) => communeName(l.postalCode, l.locality) || 'Inconnue');
