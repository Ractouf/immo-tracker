import { Injectable } from '@nestjs/common';
import axios from 'axios';
import type { PublicSale } from '../listings/listing.model';

export const FINAL_SALE_STATUSES = ['ENDED', 'SOLD', 'WITHDRAWN'];

@Injectable()
export class BidditService {
  async fetchSale(url: string): Promise<Omit<PublicSale, 'url'> | null> {
    const lotId = url.match(/biddit\.be\/.*\/detail\/(\d+)/)?.[1];
    if (!lotId) return null;
    try {
      const { data } = await axios.get(`https://www.biddit.be/api/eco/biddit-bff/lot/${lotId}`, { headers: { Accept: 'application/json' }, timeout: 15000 });
      const status: string | null = data.publicSaleStatus ?? null;
      const sold = (status === 'ENDED' || status === 'SOLD') && data.hasBids;
      return {
        status,
        startAt: data.biddingStartDateTime ?? null,
        endAt: data.biddingEndDateTime ?? null,
        currentPrice: data.currentPrice ?? null,
        finalPrice: sold ? (data.sellingPrice ?? data.currentPrice ?? null) : null,
      };
    } catch {
      return null;
    }
  }
}
