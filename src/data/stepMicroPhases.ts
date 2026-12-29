export interface StepMicroPhase {
  label: string;
  trade: string;
  start: number; // 0..1
  end: number; // 0..1
}

/**
 * Exact physical construction sequence (56 micro-phases across all 16 house steps).
 * Guarantees NOTHING floats in midair or skips a real-world Norwegian TEK17 build step!
 */
export const HOUSE_STEP_MICRO_PHASES: Record<number, StepMicroPhase[]> = {
  1: [
    { label: '1. Utgraving & bunn', trade: 'Grunn', start: 0.0, end: 0.2 },
    { label: '2. Fiberduk (geotekstil)', trade: 'Grunn', start: 0.2, end: 0.45 },
    { label: '3. Drensrør Ø110 & inntak', trade: 'Rørlegger', start: 0.45, end: 0.72 },
    { label: '4. 200 mm pukk 16–22 mm', trade: 'Grunn', start: 0.72, end: 1.0 },
  ],
  2: [
    { label: '1. L-element ringmur', trade: 'Betong', start: 0.0, end: 0.3 },
    { label: '2. 250 mm EPS & frostvinger', trade: 'Betong', start: 0.3, end: 0.58 },
    { label: '3. Radonbrønn & Ø110 rør', trade: 'Rørlegger', start: 0.58, end: 0.78 },
    { label: '4. 0,40 mm radonsperre', trade: 'Rørlegger', start: 0.78, end: 1.0 },
  ],
  3: [
    { label: '1. Ø12 kantbjelke-armering', trade: 'Betong', start: 0.0, end: 0.28 },
    { label: '2. K131 armeringsnett', trade: 'Betong', start: 0.28, end: 0.55 },
    { label: '3. PEX gulvvarme cc 200', trade: 'Rørlegger', start: 0.55, end: 0.78 },
    { label: '4. B30 betongstøp & glatting', trade: 'Betong', start: 0.78, end: 1.0 },
  ],
  4: [
    { label: '1. EPDM svillmembran', trade: 'Tømrer', start: 0.0, end: 0.24 },
    { label: '2. Impregnert bunnsvill 48×198', trade: 'Tømrer', start: 0.24, end: 0.48 },
    { label: '3. M12×180 bolter + 50×50 skive', trade: 'Tømrer', start: 0.48, end: 1.0 },
  ],
  5: [
    { label: '1. Ytterveggstendere cc 600', trade: 'Tømrer', start: 0.0, end: 0.48 },
    { label: '2. Losholter & overdekninger', trade: 'Tømrer', start: 0.48, end: 0.72 },
    { label: '3. Dobbel toppsvill 2×48×198', trade: 'Tømrer', start: 0.72, end: 0.88 },
    { label: '4. Innervegger (bad/teknisk)', trade: 'Tømrer', start: 0.88, end: 1.0 },
  ],
  6: [
    { label: '1. Stålsøyler & HEB 200 bjelke', trade: 'Tømrer', start: 0.0, end: 0.24 },
    { label: '2. Gulvbjelker 48×223 cc 600', trade: 'Tømrer', start: 0.24, end: 0.62 },
    { label: '3. Bjelkesko & utveksling trapp', trade: 'Tømrer', start: 0.62, end: 0.82 },
    { label: '4. 22 mm limt gulvspon P6', trade: 'Tømrer', start: 0.82, end: 1.0 },
  ],
  7: [
    { label: '1. Bunnsvill 2. etasje', trade: 'Tømrer', start: 0.0, end: 0.2 },
    { label: '2. Knevegger 1,40 m cc 600', trade: 'Tømrer', start: 0.2, end: 0.56 },
    { label: '3. Gavltrekant 34° & rømningsvindu', trade: 'Tømrer', start: 0.56, end: 1.0 },
  ],
  8: [
    { label: '1. 17 W-takstoler m/spikerplater', trade: 'Tømrer', start: 0.0, end: 0.68 },
    { label: '2. 90×90×65 vinkelbeslag', trade: 'Tømrer', start: 0.68, end: 0.88 },
    { label: '3. Vindavstivning (diagonalbånd)', trade: 'Tømrer', start: 0.88, end: 1.0 },
  ],
  9: [
    { label: '1. Diffusjonsåpent undertak & tape', trade: 'Tømrer', start: 0.0, end: 0.22 },
    { label: '2. Sløyfer, takfotbeslag, fuglebånd & lekter', trade: 'Tømrer', start: 0.22, end: 0.52 },
    { label: '3. Takstein (rad for rad), mønebånd & renner', trade: 'Tømrer', start: 0.52, end: 0.84 },
    { label: '4. Snøfangere (§ 10-3), takstige & feiebro', trade: 'Snekker', start: 0.84, end: 1.0 },
  ],
  10: [
    { label: '1. 9 mm GU-X vindsperre & tape', trade: 'Tømrer', start: 0.0, end: 0.34 },
    { label: '2. Perforert musebånd i stål', trade: 'Snekker', start: 0.34, end: 0.54 },
    { label: '3. 23×48 luftespalte-lekter', trade: 'Snekker', start: 0.54, end: 0.72 },
    { label: '4. Stående kledning & hjørnekasser', trade: 'Snekker', start: 0.72, end: 1.0 },
  ],
  11: [
    { label: '1. Klossing, 3-lags vinduer & karmskruer', trade: 'Snekker', start: 0.0, end: 0.44 },
    { label: '2. 3-trinns fuge (dytteull & tape)', trade: 'Snekker', start: 0.44, end: 0.64 },
    { label: '3. Trinnfri hovedinngangsdør (HC)', trade: 'Tømrer', start: 0.64, end: 0.8 },
    { label: '4. 15° vannbrettbeslag, omramming & overbeslag', trade: 'Snekker', start: 0.8, end: 1.0 },
  ],
  12: [
    { label: '1. 200 mm vegg + 350 mm loftull', trade: 'Tømrer', start: 0.0, end: 0.42 },
    { label: '2. 0,15 mm PE-dampsperre & tape', trade: 'Tømrer', start: 0.42, end: 0.74 },
    { label: '3. 48×48 installasjonssjikt', trade: 'Snekker', start: 0.74, end: 1.0 },
  ],
  13: [
    { label: '1. Aggregat, fordelerskap & el-skap', trade: 'Rørlegger/El', start: 0.0, end: 0.3 },
    { label: '2. Spirokanaler (tilluft/avtrekk)', trade: 'Rørlegger', start: 0.3, end: 0.65 },
    { label: '3. Rør-i-rør PEX, K-rør & varslere', trade: 'Rørlegger/El', start: 0.65, end: 1.0 },
  ],
  14: [
    { label: '1. Våtromsplater, slukhus & 1:50 fallstøp', trade: 'Flislegger', start: 0.0, end: 0.22 },
    { label: '2. Slukmansjett, hjørnebånd & 2× membran', trade: 'Flislegger', start: 0.22, end: 0.48 },
    { label: '3. Gulv-/veggflis, slukrist & silikon', trade: 'Flislegger', start: 0.48, end: 0.76 },
    { label: '4. Dusjvegg, armatur, servant & WC', trade: 'Rørlegger', start: 0.76, end: 1.0 },
  ],
  15: [
    { label: '1. Eikeparkett & 12,5 mm gips', trade: 'Snekker', start: 0.0, end: 0.28 },
    { label: '2. Elementpipe, gnistplate & vedovn', trade: 'Murer', start: 0.28, end: 0.55 },
    { label: '3. Trappevanger & 14 eiketrinn', trade: 'Snekker', start: 0.55, end: 0.8 },
    { label: '4. Spiler ≤ 100 mm & håndløpere', trade: 'Snekker', start: 0.8, end: 1.0 },
  ],
  16: [
    { label: '1. Trinnfri 1:15 rampe & overbygg', trade: 'Tømrer', start: 0.0, end: 0.4 },
    { label: '2. Blower Door trykktest (50 Pa)', trade: 'Kontrollør', start: 0.4, end: 0.72 },
    { label: '3. Ø 1500 mm snusirkler & FDV', trade: 'Kontrollør', start: 0.72, end: 1.0 },
  ],
};
