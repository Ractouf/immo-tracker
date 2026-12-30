import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { text } from '../common/api.helper.ts';
import { getCostSettings, saveCostSettings } from './costs.service.ts';

const COST_FIELDS = {
  gasPricePerKwh: 'Gas price, €/kWh',
  electricityPricePerKwh: 'Electricity price, €/kWh',
  electricityPerMonth: 'Electricity apart from heating, €/month',
  waterPerMonth: 'Water, €/month',
  internetPerMonth: 'Internet, €/month',
  chargesWhenUnknown: "Charges when the listing doesn't give them, €/month",
  usageFactor: 'Share of the PEB energy use really consumed, 0.8 = 80 %',
  surfaceWhenUnknown: 'Surface when unknown, m²',
};

export function registerCostsTools(server: McpServer): void {
  server.registerTool(
    'get_cost_settings',
    {
      description: 'The settings behind the true cost (Coût réel) of every home: energy prices, monthly bills and the guesses used when a listing leaves something out, with their default values.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const { settings, defaults } = await getCostSettings();
      return text(Object.entries(COST_FIELDS).map(([key, meaning]) => ({ key, meaning, value: settings[key as keyof typeof COST_FIELDS], default: defaults[key as keyof typeof COST_FIELDS] })));
    },
  );

  server.registerTool(
    'save_cost_settings',
    {
      description: 'Change some of the true cost (Coût réel) settings; the others keep their value. Every home is updated at once.',
      inputSchema: Object.fromEntries(Object.entries(COST_FIELDS).map(([key, meaning]) => [key, z.number().min(0).optional().describe(meaning)])),
    },
    async (change) => {
      const { settings } = await getCostSettings();
      return text(await saveCostSettings({ ...settings, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) }));
    },
  );
}
