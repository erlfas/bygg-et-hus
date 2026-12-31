export type WorkerTrade =
  | 'betong'
  | 'tomrer'
  | 'snekker'
  | 'rorlegger'
  | 'elektriker'
  | 'flislegger'
  | 'kontrollor';

export type WorkerAction =
  | 'drill'
  | 'hammer'
  | 'trowel'
  | 'roller'
  | 'pipe'
  | 'measure'
  | 'inspect'
  | 'pour';

export type WorkerPose = 'stand' | 'kneel';

export interface WorkerAssignment {
  id: string;
  name: string;
  trade: WorkerTrade;
  action: WorkerAction;
  pose: WorkerPose;
  /** Waypoints the worker walks between bit-by-bit, pausing to perform work at each! */
  waypoints: [number, number, number][];
  /** Target point the worker faces while working (or auto-faces inward/movement) */
  lookAt?: [number, number, number];
  /** Live Sims-style rotating task captions */
  tasks: string[];
  isLead?: boolean; // Gets the iconic spinning Sims Plumbob!
  scale?: number; // Default 1.0 (1.76 m tall)
}

export interface TradeStyle {
  label: string;
  jacketColor: string;
  pantsColor: string;
  helmetColor: string;
  accentColor: string;
  badgeBg: string;
}

export const TRADE_STYLES: Record<WorkerTrade, TradeStyle> = {
  betong: {
    label: 'Betongarbeider',
    jacketColor: '#f97316', // Hi-vis orange
    pantsColor: '#1e293b',
    helmetColor: '#facc15',
    accentColor: '#fb923c',
    badgeBg: 'bg-orange-500/90 text-slate-950',
  },
  tomrer: {
    label: 'Tømrer',
    jacketColor: '#eab308', // Hi-vis yellow
    pantsColor: '#334155',
    helmetColor: '#f8fafc',
    accentColor: '#facc15',
    badgeBg: 'bg-yellow-400/90 text-slate-950',
  },
  snekker: {
    label: 'Snekker',
    jacketColor: '#d97706',
    pantsColor: '#292524',
    helmetColor: '#fef08a',
    accentColor: '#fbbf24',
    badgeBg: 'bg-amber-400/90 text-slate-950',
  },
  rorlegger: {
    label: 'Rørlegger',
    jacketColor: '#0284c7', // Royal VVS blue
    pantsColor: '#0f172a',
    helmetColor: '#38bdf8',
    accentColor: '#38bdf8',
    badgeBg: 'bg-sky-400/90 text-slate-950',
  },
  elektriker: {
    label: 'Elektriker',
    jacketColor: '#dc2626', // Safety red
    pantsColor: '#18181b',
    helmetColor: '#ef4444',
    accentColor: '#f87171',
    badgeBg: 'bg-rose-500/90 text-white',
  },
  flislegger: {
    label: 'Flislegger / Murer',
    jacketColor: '#e2e8f0', // Clean tiler white/grey
    pantsColor: '#1e3a5f',
    helmetColor: '#10b981',
    accentColor: '#34d399',
    badgeBg: 'bg-emerald-400/90 text-slate-950',
  },
  kontrollor: {
    label: 'Kontrollør (SAK10)',
    jacketColor: '#22c55e', // Neon inspector vest
    pantsColor: '#1e293b',
    helmetColor: '#ffffff',
    accentColor: '#4ade80',
    badgeBg: 'bg-emerald-400/90 text-slate-950',
  },
};

/**
 * Full House Mode (16 steps) — Authentic Norwegian trade crews working bit-by-bit!
 */
export function getHouseWorkersForStep(step: number): WorkerAssignment[] {
  switch (step) {
    case 1:
      return [
        {
          id: 'h1-1',
          name: 'Sindre',
          trade: 'betong',
          action: 'measure',
          pose: 'stand',
          waypoints: [
            [4.55, -0.45, 3.3],
            [4.55, -0.45, 0.8],
            [4.55, -0.45, -1.8],
          ],
          lookAt: [4.6, -0.5, 0],
          tasks: ['Sjekker fall 1:100 på Ø110 drensrør', 'Måler laserhøyde på pukk 16–22 mm'],
          isLead: true,
        },
        {
          id: 'h1-2',
          name: 'Jonas',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [
            [-2.2, -0.45, -1.6],
            [-2.6, -0.45, -3.2],
          ],
          lookAt: [-2.4, -0.5, -2.5],
          tasks: ['Kobler bunnledning Ø110 avløp', 'Legger Ø32 PEL vanninntak i grøft'],
        },
      ];
    case 2:
      return [
        {
          id: 'h2-1',
          name: 'Sindre',
          trade: 'betong',
          action: 'measure',
          pose: 'kneel',
          waypoints: [
            [4.2, -0.13, 3.4],
            [1.6, -0.13, 3.4],
            [-1.8, -0.13, 3.4],
          ],
          lookAt: [1.0, -0.15, 3.9],
          tasks: ['Låser L-element ringmur', 'Kontrollerer 250 mm EPS i forband'],
          isLead: true,
        },
        {
          id: 'h2-2',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [
            [-0.4, -0.13, -1.2],
            [-1.2, -0.13, -1.9],
          ],
          lookAt: [-0.8, -0.1, -1.6],
          tasks: ['Tetter radonmansjett rundt Ø110 rør', 'Teiper 0,40 mm radonsperre (§ 13-5)'],
        },
      ];
    case 3:
      return [
        {
          id: 'h3-1',
          name: 'Sindre',
          trade: 'betong',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [3.2, 0.0, 2.5],
            [1.4, 0.0, 2.5],
            [1.4, 0.0, 0.5],
            [3.2, 0.0, 0.5],
          ],
          lookAt: [2.2, 0.0, 1.5],
          tasks: ['Stålglatter B30 betongplate', 'Vibrerer armert kantbjelke (2×Ø12)'],
          isLead: true,
        },
        {
          id: 'h3-2',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [
            [-1.8, 0.0, 1.2],
            [-3.2, 0.0, 1.2],
          ],
          lookAt: [-2.4, 0.0, 0.5],
          tasks: ['Stripser PEX gulvvarme cc 200 mm', 'Trykktester gulvvarme (6 bar)'],
        },
      ];
    case 4:
      return [
        {
          id: 'h4-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [4.55, 0.0, 3.25],
            [3.95, 0.0, 3.25],
            [3.05, 0.0, 3.25],
            [2.15, 0.0, 3.25],
            [1.25, 0.0, 3.25],
            [0.35, 0.0, 3.25],
          ],
          lookAt: [3.5, 0.05, 3.8],
          tasks: ['Borer Ø12×110 mm ned i B30-betong', 'Drar til M12×180 bolt m/50×50 skive (45 Nm)'],
          isLead: true,
        },
        {
          id: 'h4-2',
          name: 'Eirik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'kneel',
          waypoints: [
            [-3.7, 0.0, 3.25],
            [-2.8, 0.0, 3.25],
            [-1.85, 0.0, 3.25],
          ],
          lookAt: [-2.8, 0.05, 3.8],
          tasks: ['Ruller ut EPDM svillmembran & skumlist', 'Retter inn impregnert 48×198 bunnsvill'],
        },
      ];
    case 5:
      return [
        {
          id: 'h5-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [3.4, 0.0, 3.1],
            [1.6, 0.0, 3.1],
            [0.2, 0.0, 3.1],
          ],
          lookAt: [1.8, 1.8, 3.8],
          tasks: ['Spikrer 48×198 stendere cc 600 mm', 'Monterer overdekning over stuevinduer'],
          isLead: true,
        },
        {
          id: 'h5-2',
          name: 'Eirik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [4.0, 0.0, 2.2],
            [4.0, 0.0, -0.5],
          ],
          lookAt: [4.7, 1.3, 1.0],
          tasks: ['Reiser østvegg-stendere cc 600', 'Monterer overdekning østvindu'],
        },
        {
          id: 'h5-3',
          name: 'Henrik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [1.0, 0.0, -3.36],
            [-2.0, 0.0, -3.36],
          ],
          lookAt: [0.0, 1.3, -3.8],
          tasks: ['Reiser bakvegg-stendere cc 600', 'Monterer karmstendere & losholter bak'],
        },
        {
          id: 'h5-4',
          name: 'Oskar',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-4.26, 0.0, -1.0],
            [-4.26, 0.0, 2.0],
          ],
          lookAt: [-4.7, 1.3, 0.5],
          tasks: ['Reiser vestvegg-stendere cc 600', 'Spikrer dobbel toppsvill vest'],
        },
      ];
    case 6:
      return [
        {
          id: 'h6-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [2.4, 2.8, -2.45],
            [0.4, 2.8, -2.45],
          ],
          lookAt: [0.4, 2.8, -1.85],
          tasks: ['Fullspikrer bjelkesko m/4,0×40 ankerspiker', 'Skrur 22 mm limt gulvspon cc 150 mm'],
          isLead: true,
        },
        {
          id: 'h6-2',
          name: 'Eirik',
          trade: 'tomrer',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [-2.8, 2.8, -2.45],
            [-1.6, 2.8, -2.45],
          ],
          lookAt: [-2.8, 2.8, -1.85],
          tasks: ['Sjekker bjelkeinnlegg i HEB 200 stålbjelke', 'Skrur 22 mm gulvspon på nordre dekke'],
        },
        {
          id: 'h6-3',
          name: 'Henrik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-2.4, 0.0, 1.4],
            [-2.4, 2.8, 2.85],
          ],
          lookAt: [-2.4, 2.66, 1.4],
          tasks: ['Bygger utveksling & stikkbjelker rundt trapp', 'Monterer midlertidig trappehullsikring (HMS)'],
        },
        {
          id: 'h6-4',
          name: 'Oskar',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-2.4, 0.0, -1.9],
            [-2.8, 2.8, -1.6],
          ],
          lookAt: [-2.4, 2.66, -1.9],
          tasks: ['Spikrer kubbinger cc 600 i bjelkelaget', 'Legger og skrur 22 mm gulvspon vest'],
        },
      ];
    case 7:
      return [
        {
          id: 'h7-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [3.9, 2.8, 0.6],
            [3.9, 2.8, -0.6],
          ],
          lookAt: [4.7, 4.1, 0.0],
          tasks: ['Bygger gavlvegg i 34° takvinkel', 'Måler rømningsvindu B+H ≥ 1,50 m (§ 11-13)'],
          isLead: true,
        },
        {
          id: 'h7-2',
          name: 'Eirik',
          trade: 'tomrer',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [1.0, 2.8, 3.1],
            [-2.0, 2.8, 3.1],
          ],
          lookAt: [-0.5, 3.6, 3.8],
          tasks: ['Forankrer knevegg 1,40 m til bjelkelag', 'Lodder toppsvill for takstolopplegg'],
        },
        {
          id: 'h7-3',
          name: 'Henrik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [1.6, 2.8, -3.1],
            [-3.9, 2.8, -1.2],
          ],
          lookAt: [0.0, 3.6, -3.8],
          tasks: ['Reiser bakre knevegg & skjøter toppsvill', 'Bygger nordre 34° A-ramme i vestgavl'],
        },
        {
          id: 'h7-4',
          name: 'Oskar',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-3.9, 2.8, 1.2],
            [-2.4, 2.8, 3.1],
          ],
          lookAt: [-4.7, 4.1, 0.0],
          tasks: ['Reiser vestre svill, L-hjørne & knevegg', 'Bygger søndre 34° gavlramme & utveksling'],
        },
      ];
    case 8:
      return [
        {
          id: 'h8-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [3.2, 2.8, 3.15],
            [1.4, 2.8, 3.15],
            [-0.4, 2.8, 3.15],
          ],
          lookAt: [1.5, 4.25, 3.8],
          tasks: ['Skrur 90×90×65 vinkelbeslag m/5×40 CSA', 'Forankrer W-takstoler mot vindløft'],
          isLead: true,
        },
        {
          id: 'h8-2',
          name: 'Eirik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-2.4, 2.8, -3.15],
            [0.6, 2.8, -3.15],
          ],
          lookAt: [-0.8, 4.25, -3.8],
          tasks: ['Monterer vindavstivende skråbånd', 'Kontrollerer cc 600 mm på 17 takstoler'],
        },
        {
          id: 'h8-3',
          name: 'Henrik',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-1.8, 2.8, -3.15],
            [-3.9, 2.8, -1.8],
          ],
          lookAt: [-2.4, 5.2, -1.2],
          tasks: ['Spikrer hanebjelkeavstivning mot knekking', 'Bygger nordvestre gavlutstikk & vindskibjelke'],
        },
        {
          id: 'h8-4',
          name: 'Oskar',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-2.4, 2.8, 3.15],
            [-3.9, 2.8, 1.8],
          ],
          lookAt: [-4.7, 4.8, 1.6],
          tasks: ['Bygger sørvestre gavlutstikk (48×148 stikk)', 'Spikrer 25×110 lengdeavstivning under sperrer'],
        },
      ];
    case 9:
      return [
        {
          id: 'h9-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [-2.4, 4.03, 5.1],
            [-0.4, 4.03, 5.1],
            [1.4, 4.03, 5.1],
          ],
          lookAt: [-0.6, 4.6, 3.85],
          tasks: ['Forankrer snøfangere ned i takstol (§ 10-3)', 'Fester randstein m/stormklips'],
          isLead: true,
        },
        {
          id: 'h9-2',
          name: 'Eirik',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [4.5, 2.13, 5.1],
            [2.6, 2.13, 5.1],
          ],
          lookAt: [3.5, 4.0, 4.35],
          tasks: ['Kontrollerer 3 mm/m fall på takrenne', 'Monterer Ø90 mm nedløpsrør'],
        },
      ];
    case 10:
      return [
        {
          id: 'h10-1',
          name: 'Eirik',
          trade: 'snekker',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [3.6, 0.0, 4.55],
            [1.6, 0.0, 4.55],
            [-0.2, 0.0, 4.55],
          ],
          lookAt: [1.8, 0.25, 3.94],
          tasks: ['Skrur perforert musebånd nederst i spalte', 'Kontrollerer ≥ 300 mm kledning over mark'],
          isLead: true,
        },
        {
          id: 'h10-2',
          name: 'Lars',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [5.22, -0.45, 2.2],
            [5.22, -0.45, -1.2],
          ],
          lookAt: [4.85, 1.8, 0.5],
          tasks: ['Teiper skjøter i 9 mm GU-X vindsperre øst', 'Monterer 19×148 stående dobbeltfals øst'],
        },
        {
          id: 'h10-3',
          name: 'Henrik',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [1.5, -0.45, -4.38],
            [-2.0, -0.45, -4.38],
          ],
          lookAt: [0.0, 1.6, -3.94],
          tasks: ['Monterer vindsperre & musebånd bakvegg', 'Kler bakvegg med 19×148 dobbeltfals'],
        },
        {
          id: 'h10-4',
          name: 'Oskar',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-5.22, -0.45, 1.5],
            [-5.22, -0.45, -1.5],
          ],
          lookAt: [-4.85, 1.6, 0.0],
          tasks: ['Monterer vindsperre & luftelekter vestgavl', 'Monterer kledning, vannbord & gavlventil vest'],
        },
      ];
    case 11:
      return [
        {
          id: 'h11-1',
          name: 'Eirik',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [1.6, 0.0, 4.55],
            [3.4, 0.0, 4.55],
          ],
          lookAt: [2.5, 1.3, 3.9],
          tasks: ['Justerer 7,5×112 karmskruer m/hylse', 'Monterer alu vannbrettbeslag (15° fall)'],
          isLead: true,
        },
        {
          id: 'h11-2',
          name: 'Lars',
          trade: 'tomrer',
          action: 'measure',
          pose: 'kneel',
          waypoints: [
            [-1.2, -0.45, 4.38],
          ],
          lookAt: [-1.2, 0.2, 3.9],
          tasks: ['Sjekker HC-terskel ≤ 25 mm (§ 12-4)', 'Utfører 3-trinns fuge rundt ytterdør'],
        },
        {
          id: 'h11-3',
          name: 'Henrik',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [4.22, 2.8, 0.0],
            [-4.22, 2.8, 0.0],
          ],
          lookAt: [4.78, 4.09, 0.0],
          tasks: ['Monterer 2. etg rømningsvinduer (§ 11-13)', 'Utfører 3-trinns fuge & beslag 2. etg'],
        },
      ];
    case 12:
      return [
        {
          id: 'h12-1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'roller',
          pose: 'stand',
          waypoints: [
            [3.8, 0.0, 2.4],
            [3.8, 0.0, 0.4],
            [3.8, 0.0, -1.8],
          ],
          lookAt: [4.55, 1.4, 0.5],
          tasks: ['Teiper 0,15 mm PE-dampsperre lufttett', 'Monterer 48×48 installasjonssjikt + 50 mm ull'],
          isLead: true,
        },
        {
          id: 'h12-2',
          name: 'Eirik',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [-3.95, 0.0, 2.0],
            [-3.95, 0.0, 0.4],
          ],
          lookAt: [-4.55, 1.4, 1.0],
          tasks: ['Fyller 200 mm mineralull kuldebrofritt', 'Monterer 48×48 sjikt + 50 mm kryssull'],
        },
        {
          id: 'h12-3',
          name: 'Henrik',
          trade: 'tomrer',
          action: 'trowel',
          pose: 'stand',
          waypoints: [
            [1.6, 2.8, -2.8],
            [-1.6, 2.8, 2.8],
          ],
          lookAt: [0.0, 4.6, -3.5],
          tasks: ['Isolerer knevegger, skråtak & 350 mm loft', 'Monterer vindavledere & 2. etg PE-dampsperre'],
        },
        {
          id: 'h12-4',
          name: 'Oskar',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [-1.8, 2.8, -2.6],
            [-3.8, 2.8, -1.2],
          ],
          lookAt: [-2.4, 4.8, -2.0],
          tasks: ['Skrur 48×48 himlings- og kneveggslekter vest', 'Tetter dampsperre rundt 2. etg gavlvegg'],
        },
      ];
    case 13:
      return [
        {
          id: 'h13-1',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'stand',
          waypoints: [
            [-1.4, 0.0, -2.5],
            [-1.1, 0.0, -2.4],
          ],
          lookAt: [-2.05, 1.3, -2.5],
          tasks: ['Kobler rør-i-rør fordelerskap (§ 15-5)', 'Innregulerer balansert ventilasjon (≥80 %)'],
          isLead: true,
        },
        {
          id: 'h13-2',
          name: 'Maja',
          trade: 'elektriker',
          action: 'measure',
          pose: 'stand',
          waypoints: [
            [-0.35, 0.0, -2.85],
            [0.6, 0.0, -2.85],
          ],
          lookAt: [-0.35, 1.45, -3.55],
          tasks: ['Kobler sikringsskap m/jordfeilautomater', 'Trekker K-rør i 48 mm sjikt (intakt folie!)'],
        },
      ];
    case 14:
      return [
        {
          id: 'h14-1',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'roller',
          pose: 'kneel',
          waypoints: [
            [-2.8, 0.06, -2.2],
            [-3.6, 0.06, -2.6],
            [-3.2, 0.06, -1.9],
          ],
          lookAt: [-3.2, 0.05, -2.4],
          tasks: ['Ruller smøremembran ≥ 1,5 kg/m²', 'Klemmer slukmansjett m/syrefast klemring'],
          isLead: true,
        },
        {
          id: 'h14-2',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'stand',
          waypoints: [
            [-3.8, 0.06, -1.6],
          ],
          lookAt: [-4.2, 0.5, -1.6],
          tasks: ['Kontrollerer fall 1:50 & 25 mm oppkant', 'Trykktester veggbokser i bad'],
        },
        {
          id: 'h14-3',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [-3.1, 0.02, -2.2],
            [-2.6, 0.02, -0.68],
          ],
          lookAt: [-3.2, 1.2, -3.55],
          tasks: ['Skrur 15 mm konstruksjonskryssfiner bak våtromsplater', 'Monterer HC eiketerskel & servantskap i eik'],
        },
      ];
    case 15:
      return [
        {
          id: 'h15-1',
          name: 'Eirik',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [-1.3, 0.02, 2.35],
            [-2.5, 0.02, 2.35],
          ],
          lookAt: [-2.2, 1.2, 1.5],
          tasks: ['Monterer barnesikrede spiler ≤ 100 mm', 'Fester håndløper på begge sider (§ 12-14)'],
          isLead: true,
        },
        {
          id: 'h15-2',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'measure',
          pose: 'kneel',
          waypoints: [
            [2.05, 0.02, -0.6],
          ],
          lookAt: [1.5, 0.6, -0.6],
          tasks: ['Murer brannmur & elementpipe (§ 11-8)', 'Kobler friskluft & gnistplate til vedovn'],
        },
        {
          id: 'h15-3',
          name: 'Henrik',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [1.8, 2.81, -1.2],
            [-2.2, 2.81, -1.2],
          ],
          lookAt: [2.4, 3.4, -2.0],
          tasks: ['Legger 2. etg eikeparkett & 34° skrågips', 'Bygger soveromsvegg, dør & loftstue'],
        },
        {
          id: 'h15-4',
          name: 'Lars',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'kneel',
          waypoints: [
            [-1.2, 0.02, 1.2],
            [-2.2, 0.02, 0.42],
          ],
          lookAt: [-1.8, 0.8, 0.9],
          tasks: ['Legger eikeparkett bord for bord, dører & lister', 'Monterer barnesikringslister & nordre trappespiler'],
        },
      ];
    default:
      // Step 16: Blower Door & Independent Inspection (SAK10)
      return [
        {
          id: 'h16-1',
          name: 'Kari',
          trade: 'kontrollor',
          action: 'inspect',
          pose: 'stand',
          waypoints: [
            [-1.2, 0.0, 4.9],
            [-0.72, 0.0, 4.82],
          ],
          lookAt: [-1.2, 1.0, 3.92],
          tasks: ['Kjører Blower Door trykktest (50 Pa)', 'Målt 0,48 h⁻¹ ≤ 0,60 — GODKJENT!'],
          isLead: true,
        },
        {
          id: 'h16-2',
          name: 'Sindre',
          trade: 'kontrollor',
          action: 'measure',
          pose: 'stand',
          waypoints: [
            [-0.2, 0.03, 2.15],
            [-1.9, 0.03, 2.15],
          ],
          lookAt: [-1.2, 0.05, 2.15],
          tasks: ['Verifiserer Ø 1500 mm snusirkel (§ 12-2)', 'Signerer uavhengig kontroll & FDV'],
        },
        {
          id: 'h16-3',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [5.6, -0.04, 1.4],
            [5.6, -0.04, -1.2],
          ],
          lookAt: [6.18, 0.2, 0.0],
          tasks: ['Bygger øst-terrasse (28×120) & rekkverk', 'Ferdigstiller terrassetrapp & vedskjul'],
        },
        {
          id: 'h16-4',
          name: 'Eirik',
          trade: 'snekker',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [-4.95, -0.86, 6.95],
            [-5.92, -0.38, 0.55],
          ],
          lookAt: [-5.35, 0.4, 0.55],
          tasks: ['Bygger spilekledd søppelskur & postkassestolpe', 'Bygger vedskjul og stabler bjørkeved kubbe for kubbe'],
        },
      ];
  }
}

/**
 * Dedicated 10-Step Bathroom & VVS Guide Workers (inside 2,40 × 2,40 m room!)
 */
export function getBathroomWorkersForStep(step: number): WorkerAssignment[] {
  switch (step) {
    case 1:
      return [
        {
          id: 'b1-w1',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [
            [0.24, 0.0, -0.35],
            [0.24, 0.0, 0.32],
          ],
          lookAt: [-0.65, -0.06, -0.65],
          tasks: ['Fester slukhus i 100 % vater', 'Måler fall 1:60 på Ø75 avløpsrør'],
          isLead: true,
        },
        {
          id: 'b1-w2',
          name: 'Lars',
          trade: 'tomrer',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [0.65, 0.0, 0.65],
            [0.2, 0.0, 0.75],
          ],
          lookAt: [0.35, -0.02, 0.4],
          tasks: ['Forsterker bjelkelag til cc 300 mm', 'Limer & skrur 22 mm P6 gulvspon'],
        },
      ];
    case 2:
      return [
        {
          id: 'b2-w1',
          name: 'Lars',
          trade: 'tomrer',
          action: 'hammer',
          pose: 'stand',
          waypoints: [
            [0.35, 0.0, -0.45],
            [-0.45, 0.0, -0.45],
          ],
          lookAt: [0.0, 1.1, -1.15],
          tasks: ['Setter stendere cc 400 mm', 'Feller inn 48×148 spikerslag (§ 12-9)'],
          isLead: true,
        },
        {
          id: 'b2-w2',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'drill',
          pose: 'kneel',
          waypoints: [
            [-0.35, 0.0, 0.45],
          ],
          lookAt: [-0.98, 0.55, 0.45],
          tasks: ['Bolter innebygd WC-sisterne (+40 mm høyde)', 'Sikrer bunnkasse m/dreneringsslisse'],
        },
      ];
    case 3:
      return [
        {
          id: 'b3-w1',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'stand',
          waypoints: [
            [-0.55, 0.0, -0.45],
            [0.42, 0.0, -0.45],
            [0.75, 0.0, -0.45],
          ],
          lookAt: [0.1, 1.1, -1.12],
          tasks: ['Trekker 15 mm PEX i 25 mm varerør', 'Monterer dusjboks cc 150 (varmt VENSTRE!)', 'Trykktester rør-i-rør (10 bar)'],
          isLead: true,
        },
      ];
    case 4:
      return [
        {
          id: 'b4-w1',
          name: 'Eirik',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [-0.45, 0.0, -0.4],
            [0.45, 0.0, -0.4],
            [-0.45, 0.0, 0.35],
          ],
          lookAt: [-0.6, 1.2, -1.08],
          tasks: ['Skrur 15 mm konstruksjonskryssfiner', 'Monterer 12,5 mm våtromsgips (10 mm fra gulv)'],
          isLead: true,
        },
      ];
    case 5:
      return [
        {
          id: 'b5-w1',
          name: 'Maja',
          trade: 'elektriker',
          action: 'measure',
          pose: 'kneel',
          waypoints: [
            [0.55, 0.04, 0.45],
            [0.15, 0.04, 0.15],
          ],
          lookAt: [0.2, 0.02, -0.15],
          tasks: ['Stripser varmekabel cc 100 (≥50 mm fra sluk)', 'Legger føler i 16 mm K-rør & megger (>500 MΩ)'],
          isLead: true,
        },
        {
          id: 'b5-w2',
          name: 'Sindre',
          trade: 'betong',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [-0.15, 0.04, -0.2],
            [-0.35, 0.04, 0.1],
          ],
          lookAt: [-0.65, 0.02, -0.65],
          tasks: ['Trekker 1:50 fall i dusjsone', 'Kontrollerer ≥ 25 mm høydeforskjell til dør'],
        },
      ];
    case 6:
      return [
        {
          id: 'b6-w1',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'roller',
          pose: 'kneel',
          waypoints: [
            [-0.15, 0.06, -0.25],
            [0.25, 0.06, 0.55],
            [-0.25, 0.06, 0.15],
          ],
          lookAt: [-0.65, 0.08, -0.65],
          tasks: ['Klemmer slukmansjett m/syrefast klemring', 'Ruller smøremembran ≥ 1,5 kg/m² (1,0 mm)', 'Forsegler 25 mm oppkant ved dør'],
          isLead: true,
        },
      ];
    case 7:
      return [
        {
          id: 'b7-w1',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [-0.15, 0.08, -0.2],
            [0.45, 0.08, 0.35],
            [-0.2, 0.08, 0.4],
          ],
          lookAt: [-0.65, 0.08, -0.65],
          tasks: ['Dobbeltlimer C2TE S1 (100 % limdekning)', 'Legger 10×10 dusjmosaikk i 1:50-fall'],
          isLead: true,
        },
      ];
    case 8:
      return [
        {
          id: 'b8-w1',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [-0.55, 0.08, -0.55],
            [0.25, 0.08, -0.55],
          ],
          lookAt: [-0.8, 0.15, -1.04],
          tasks: ['Fuger alle hjørner med våtromssilikon', 'Setter syrefast slukrist i plan (-1,5 mm)'],
          isLead: true,
        },
        {
          id: 'b8-w2',
          name: 'Eirik',
          trade: 'snekker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [0.25, 0.08, 0.62],
          ],
          lookAt: [0.25, 0.12, 1.14],
          tasks: ['Monterer eiketerskel over 25 mm oppkant', 'Fester fuktbestandig himling & Ø125 ventil'],
        },
      ];
    case 9:
      return [
        {
          id: 'b9-w1',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'stand',
          waypoints: [
            [-0.55, 0.08, -0.35],
            [-0.1, 0.08, 0.45],
          ],
          lookAt: [-0.65, 1.1, -1.0],
          tasks: ['Monterer termostatdusj cc 150 mm', 'Fyller skruehull m/MS-polymer før plugg'],
          isLead: true,
        },
        {
          id: 'b9-w2',
          name: 'Maja',
          trade: 'elektriker',
          action: 'drill',
          pose: 'stand',
          waypoints: [
            [0.75, 0.08, -0.35],
          ],
          lookAt: [0.85, 1.35, -1.03],
          tasks: ['Kobler IP44 LED-speil & stikk utenfor sone 2', 'Tester 30 mA jordfeilautomat (NEK 400)'],
        },
      ];
    default:
      return [
        {
          id: 'b10-w1',
          name: 'Kari',
          trade: 'kontrollor',
          action: 'inspect',
          pose: 'stand',
          waypoints: [
            [0.45, 0.08, 0.55],
            [-0.1, 0.08, 0.1],
          ],
          lookAt: [-0.55, 0.08, -0.55],
          tasks: ['Utfører 5 L vannprøve — 0 dammer!', 'Verifiserer Ø 1500 mm snusirkel & FDV'],
          isLead: true,
        },
      ];
  }
}

/**
 * 12-Stage Animated Floor-Pour, Heating Cable & Membrane Simulator Worker!
 */
export function getFloorSimWorkersForStage(stage: number): WorkerAssignment[] {
  switch (stage) {
    case 1:
      return [
        {
          id: 's1-w',
          name: 'Håkon',
          trade: 'rorlegger',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [[-0.18, 0.0, -0.22]],
          lookAt: [-0.65, -0.02, -0.65],
          tasks: ['Skrur fast slukhus i 100 % vater', 'Kontrollerer Ø75 avløp fall 1:60'],
          isLead: true,
        },
      ];
    case 2:
      return [
        {
          id: 's2-w',
          name: 'Sindre',
          trade: 'betong',
          action: 'roller',
          pose: 'stand',
          waypoints: [
            [0.5, 0.0, 0.5],
            [-0.3, 0.0, 0.5],
          ],
          lookAt: [0, 0, -0.4],
          tasks: ['Ruller heftprimer på gulvspon', 'Limer 8 mm PE-kantbånd langs vegger'],
          isLead: true,
        },
      ];
    case 3:
      return [
        {
          id: 's3-w',
          name: 'Sindre',
          trade: 'betong',
          action: 'hammer',
          pose: 'kneel',
          waypoints: [
            [0.35, 0.01, 0.35],
            [-0.15, 0.01, 0.45],
          ],
          lookAt: [0, 0, 0],
          tasks: ['Stifter 3 mm stålnett (2 ruter overlapp)', 'Klipper rent ≥ 50 mm rundt sluk'],
          isLead: true,
        },
      ];
    case 4:
      return [
        {
          id: 's4-w',
          name: 'Maja',
          trade: 'elektriker',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [
            [0.55, 0.02, -0.55],
            [0.15, 0.02, 0.15],
            [0.55, 0.02, 0.65],
          ],
          lookAt: [-0.15, 0.02, -0.15],
          tasks: ['Stripser varmekabel cc 100 mm', 'Holder ≥ 50 mm kald avstand til sluk'],
          isLead: true,
        },
      ];
    case 5:
      return [
        {
          id: 's5-w',
          name: 'Maja',
          trade: 'elektriker',
          action: 'measure',
          pose: 'kneel',
          waypoints: [[0.72, 0.02, 0.05]],
          lookAt: [0.52, 0.02, -0.25],
          tasks: ['Legger føler i tett 16 mm K-rør', 'Megging #1: > 500 MΩ · 81,4 Ω OK!'],
          isLead: true,
        },
      ];
    case 6:
      return [
        {
          id: 's6-w',
          name: 'Sindre',
          trade: 'betong',
          action: 'measure',
          pose: 'kneel',
          waypoints: [
            [0.45, 0.02, -0.35],
            [0.45, 0.02, 0.65],
          ],
          lookAt: [-0.35, 0.05, -0.35],
          tasks: ['Stiller 360° grønn krysslaser', 'Klipper nivåpinner: 0 / +16 / +28 mm'],
          isLead: true,
        },
      ];
    case 7:
      return [
        {
          id: 's7-w',
          name: 'Sindre',
          trade: 'betong',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [0.2, 0.08, 0.2],
            [0.35, 0.08, -0.15],
          ],
          lookAt: [-0.65, 0.05, -0.65],
          tasks: ['Trekker 1:50 skålfall med rettholt', 'Sjekker ≥ 18 mm overdekning på kabel'],
          isLead: true,
        },
      ];
    case 8:
      return [
        {
          id: 's8-w',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [0.25, 0.09, 0.62],
            [-0.45, 0.08, -0.55],
          ],
          lookAt: [0.25, 0.1, 1.13],
          tasks: ['Bakter 120 mm hjørnebånd vått-i-vått', 'Formgir 25 mm vanntett oppkant ved dør'],
          isLead: true,
        },
      ];
    case 9:
      return [
        {
          id: 's9-w',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'pipe',
          pose: 'kneel',
          waypoints: [[-0.12, 0.08, -0.18]],
          lookAt: [-0.65, 0.06, -0.65],
          tasks: ['Skjærer slukmansjett med presis mal', 'Låser syrefast klemring 360° i sluk'],
          isLead: true,
        },
      ];
    case 10:
      return [
        {
          id: 's10-w',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'roller',
          pose: 'stand',
          waypoints: [
            [0.45, 0.1, 0.45],
            [-0.25, 0.09, 0.45],
            [0.45, 0.1, -0.25],
          ],
          lookAt: [-0.3, 0.08, -0.3],
          tasks: ['Ruller strøk 2 smøremembran kryssvis', 'Sikrer ≥ 1,5 kg/m² (1,15 mm tørr film)'],
          isLead: true,
        },
      ];
    case 11:
      return [
        {
          id: 's11-w',
          name: 'Ingrid',
          trade: 'flislegger',
          action: 'trowel',
          pose: 'kneel',
          waypoints: [
            [0.1, 0.1, 0.15],
            [0.5, 0.11, -0.3],
          ],
          lookAt: [-0.65, 0.08, -0.65],
          tasks: ['Dobbeltlimer C2TE S1 (100 % dekning)', 'Fuger alle hjørner med våtromssilikon'],
          isLead: true,
        },
      ];
    default:
      return [
        {
          id: 's12-w',
          name: 'Kari',
          trade: 'kontrollor',
          action: 'pour',
          pose: 'stand',
          waypoints: [[0.55, 0.11, 0.55]],
          lookAt: [-0.45, 0.08, -0.45],
          tasks: ['Heller 5 L vannprøve — tester 1:50 fall!', 'Verifiserer 0 dammer & tett terskel'],
          isLead: true,
        },
      ];
  }
}
