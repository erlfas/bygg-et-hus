export interface StepMicroPhase {
  label: string;
  trade: string;
  start: number; // 0..1
  end: number; // 0..1
}

/**
 * Exact physical construction sequence across all 16 house steps.
 * Aligned 1:1 with the hand-laid, zero-shortcut woodwork & trade choreography!
 */
export const HOUSE_STEP_MICRO_PHASES: Record<number, StepMicroPhase[]> = {
  1: [
    { label: '1. Salingsbukker (20 deler) & snor', trade: 'Grunn', start: 0.0, end: 0.14 },
    { label: '2. Fiberduk (rull for rull)', trade: 'Grunn', start: 0.14, end: 0.54 },
    { label: '3. Drensrør Ø110 & inntak', trade: 'Rørlegger', start: 0.54, end: 0.76 },
    { label: '4. 200 mm pukk 16–22 mm', trade: 'Grunn', start: 0.76, end: 1.0 },
  ],
  2: [
    { label: '1. 28 L-elementer & knotteplast', trade: 'Betong', start: 0.0, end: 0.34 },
    { label: '2. 44 plater hvit EPS & XPS frostvinger', trade: 'Betong', start: 0.34, end: 0.74 },
    { label: '3. Radonbrønn & Ø110 avtrekksrør', trade: 'Rørlegger', start: 0.74, end: 0.78 },
    { label: '4. Blå radonsperre, 8 mansjetter & topp-EPS', trade: 'Rørlegger', start: 0.78, end: 1.0 },
  ],
  3: [
    { label: '1. Ø12 kantbjelke-armering', trade: 'Betong', start: 0.0, end: 0.2 },
    { label: '2. K131 armeringsnett', trade: 'Betong', start: 0.2, end: 0.4 },
    { label: '3. PEX gulvvarme, trestolpe & trykktest', trade: 'Rørlegger', start: 0.4, end: 0.78 },
    { label: '4. B30 betongstøp & glatting', trade: 'Betong', start: 0.78, end: 1.0 },
  ],
  4: [
    { label: '1. EPDM svillmembran & skumlist', trade: 'Tømrer', start: 0.0, end: 0.24 },
    { label: '2. Skjøtte bunnsviller 48×198 (≤ 4,8 m)', trade: 'Tømrer', start: 0.24, end: 0.48 },
    { label: '3. 43 stk M12×180 bolter + 50×50 skive', trade: 'Tømrer', start: 0.48, end: 1.0 },
  ],
  5: [
    { label: '1. L-hjørner & skråstøtter (16 deler)', trade: 'Tømrer', start: 0.0, end: 0.14 },
    { label: '2. Skjøtte 1. toppsviller & stendere cc 600', trade: 'Tømrer', start: 0.14, end: 0.52 },
    { label: '3. Utvekslinger, stumper & 2. toppsvill', trade: 'Tømrer', start: 0.52, end: 0.82 },
    { label: '4. Innervegger, skråband & våtroms-spikerslag', trade: 'Tømrer', start: 0.82, end: 1.0 },
  ],
  6: [
    { label: '1. Stålsøyler, HEB 200 & skjøtte treinnlegg', trade: 'Tømrer', start: 0.0, end: 0.22 },
    { label: '2. 29 enkeltvise gulvbjelker 48×223 cc 600', trade: 'Tømrer', start: 0.22, end: 0.52 },
    { label: '3. Kantbjelker, utvekslinger, 28 kubbinger & sko', trade: 'Tømrer', start: 0.52, end: 0.78 },
    { label: '4. 26 plater gulvspon & HMS trappehullsikring', trade: 'Tømrer', start: 0.78, end: 1.0 },
  ],
  7: [
    { label: '1. 8 skjøtte bunnsviller 2. etasje', trade: 'Tømrer', start: 0.0, end: 0.14 },
    { label: '2. L-hjørner, knevegger cc 600 & 2× toppsvill', trade: 'Tømrer', start: 0.14, end: 0.58 },
    { label: '3. 34° A-ramme, gavlstendere & rømningsvindu', trade: 'Tømrer', start: 0.58, end: 1.0 },
  ],
  8: [
    { label: '1. 17 kranløftede W-takstoler', trade: 'Tømrer', start: 0.0, end: 0.68 },
    { label: '2. 34 stk 90×90×65 vinkelbeslag', trade: 'Tømrer', start: 0.68, end: 0.8 },
    { label: '3. Pipeutveksling, hanebjelkeløpere & gavlutstikk', trade: 'Tømrer', start: 0.8, end: 0.94 },
    { label: '4. Skjøtt lengdeavstivning & stålvindbånd', trade: 'Tømrer', start: 0.94, end: 1.0 },
  ],
  9: [
    { label: '1. Diffusjonsåpent undertak & tape', trade: 'Tømrer', start: 0.0, end: 0.1 },
    { label: '2. 68 sløyfer, 3-delt takfotkasse & takrenner', trade: 'Tømrer', start: 0.1, end: 0.26 },
    { label: '3. 90 skjøtte taklekter m/355 mm lektemål', trade: 'Tømrer', start: 0.26, end: 0.4 },
    { label: '4. 600 takstein (stein for stein) & møne', trade: 'Tømrer', start: 0.4, end: 0.84 },
    { label: '5. Delte vindskier, snøfangere & takstige', trade: 'Snekker', start: 0.84, end: 1.0 },
  ],
  10: [
    { label: '1. 9 mm GU-X vindsperre (plate for plate) & tape', trade: 'Tømrer', start: 0.0, end: 0.46 },
    { label: '2. Perforert musebånd i stål', trade: 'Snekker', start: 0.46, end: 0.56 },
    { label: '3. 122 delte 23×48 sløyfer & spikerlekter', trade: 'Snekker', start: 0.56, end: 0.72 },
    { label: '4. 19×148 stående kledning bord for bord', trade: 'Snekker', start: 0.72, end: 0.92 },
    { label: '5. 16-bords hjørnekasser, vannbord & nedløp', trade: 'Snekker', start: 0.92, end: 1.0 },
  ],
  11: [
    { label: '1. Klossing, 3-lags vinduer & karmskruer', trade: 'Snekker', start: 0.0, end: 0.44 },
    { label: '2. 3-trinns fuge (dytteull & tape)', trade: 'Snekker', start: 0.44, end: 0.64 },
    { label: '3. Trinnfri hovedinngangsdør (HC)', trade: 'Tømrer', start: 0.64, end: 0.8 },
    { label: '4. Vannbrett, bord-for-bord omramming & beslag', trade: 'Snekker', start: 0.8, end: 1.0 },
  ],
  12: [
    { label: '1. Mineralull matte for matte & gangbro loft', trade: 'Tømrer', start: 0.0, end: 0.48 },
    { label: '2. PE-dampsperre, mansjetter & 9 klemlister', trade: 'Tømrer', start: 0.48, end: 0.74 },
    { label: '3. 60 stk 48×48 påforingslekter & 50 mm kryssull', trade: 'Snekker', start: 0.74, end: 1.0 },
  ],
  13: [
    { label: '1. Aggregat, fordelerskap & el-skap', trade: 'Rørlegger/El', start: 0.0, end: 0.3 },
    { label: '2. Spirokanaler (tilluft/avtrekk)', trade: 'Rørlegger', start: 0.3, end: 0.65 },
    { label: '3. Rør-i-rør PEX, K-rør & varslere', trade: 'Rørlegger/El', start: 0.65, end: 1.0 },
  ],
  14: [
    { label: '1. 15 mm kryssfiner, våtromsplater & 1:50 fallstøp', trade: 'Tømrer/Flis', start: 0.0, end: 0.22 },
    { label: '2. Slukmansjett, hjørnebånd & 2× membran', trade: 'Flislegger', start: 0.22, end: 0.48 },
    { label: '3. Fliser, HC-eiketerskel & våtromssilikon', trade: 'Flis/Tømrer', start: 0.48, end: 0.76 },
    { label: '4. Eik servantskap (skrog/skuffer), WC & dusj', trade: 'Tømrer/VVS', start: 0.76, end: 1.0 },
  ],
  15: [
    { label: '1. 48×98 skillevegg & gips plate for plate', trade: 'Snekker', start: 0.0, end: 0.14 },
    { label: '2. Ullpapp & eikeparkett bord for bord', trade: 'Snekker', start: 0.14, end: 0.28 },
    { label: '3. Dører, utforinger, gerikter & fotlister', trade: 'Snekker', start: 0.28, end: 0.42 },
    { label: '4. 5-skrogs kjøkken, eikemøbler, pipe & vedovn', trade: 'Snekker/Murer', start: 0.42, end: 0.56 },
    { label: '5. 2 eikevanger, 15 eiketrinn & 15 barnelister', trade: 'Snekker', start: 0.56, end: 0.74 },
    { label: '6. 131 spiler, loftsluke & 5 eikehåndløpere', trade: 'Snekker', start: 0.74, end: 1.0 },
  ],
  16: [
    { label: '1. 48×148 terrassebjelker, dekke, søppelskur & ved', trade: 'Tømrer', start: 0.0, end: 0.44 },
    { label: '2. Blower Door trykktest (50 Pa)', trade: 'Kontrollør', start: 0.44, end: 0.72 },
    { label: '3. Ø 1500 mm snusirkler & ferdigattest', trade: 'Kontrollør', start: 0.72, end: 1.0 },
  ],
};
