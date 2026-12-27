export type TradeRole = 'plumber' | 'electrician' | 'mason' | 'tiler' | 'inspect';

export interface FloorSimStage {
  id: number; // 1..12
  trade: TradeRole;
  tradeLabel: string;
  tradeColor: string;
  title: string;
  shortTitle: string;
  durationSec: number; // playback duration for this stage
  narration: string;
  proTips: string[];
  instrumentTitle: string;
  instrumentReadings: { label: string; value: string; status?: 'ok' | 'warn' | 'info' }[];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const FLOOR_SIM_STAGES: FloorSimStage[] = [
  {
    id: 1,
    trade: 'plumber',
    tradeLabel: 'Rørlegger',
    tradeColor: '#38bdf8',
    title: 'Slukhus i 100 % vater & Ø75 avløp (1:60)',
    shortTitle: 'Sluk i vater',
    durationSec: 4.0,
    narration:
      'Rørleggeren starter alltid! Slukhuset skrus dønn fast i en stiv slukplate mellom 48×198 kubbinger (cc 300 bjelkelag). Sluket må stå i 100 % vater i begge retninger, ellers vil klemringen klemme skjevt og slukristen stikke opp av flisene.',
    proTips: [
      'Plasser senter sluk ca. 40–45 cm fra dusjveggene (eller 5–10 cm ved designsluk/slukrenne langs vegg).',
      'Avløpsrøret Ø75 mm legges med kontinuerlig fall min. 1:60 (16 mm/m) og klamres godt.',
      'Sett på beskyttelseslokk på sluket så støp og støv ikke tetter vannlåsen!',
    ],
    instrumentTitle: 'Rørlegger — Slukkontroll',
    instrumentReadings: [
      { label: 'Sluk vater (X / Z)', value: '0,0° / 0,0°', status: 'ok' },
      { label: 'Avløp fall Ø75', value: '1:60 (16 mm/m)', status: 'ok' },
      { label: 'Bjelkelag stivhet', value: 'cc 300 mm (L/600)', status: 'ok' },
    ],
    cameraPos: [2.3, 1.55, 2.3],
    cameraTarget: [-0.55, -0.05, -0.55],
  },
  {
    id: 2,
    trade: 'mason',
    tradeLabel: 'Murer / Grunnarbeid',
    tradeColor: '#f59e0b',
    title: 'Primer på gulvspon & 8 mm kantbånd langs vegg',
    shortTitle: 'Primer & kantbånd',
    durationSec: 3.5,
    narration:
      'Gulvsponet (22 mm P6) støvsuges helt rent og rulles med heftprimer (f.eks. Hey’di KZ / Mapei Primer G) så avrettingsmassen binder uten å miste vann ned i treverket. Langs alle vegger limes 8 mm skum-kantbånd for å ta opp varmeutvidelse og hindre trinnlyd.',
    proTips: [
      'Bruk ufortynnet primer på tre/gulvspon (følg databladet nøye — la den bli klebrig/tørr før støp).',
      'Kantbåndet skal gå høyere enn ferdig påstøp og skjæres rent først når støpen har herdet.',
    ],
    instrumentTitle: 'Underlag — Forbehandling',
    instrumentReadings: [
      { label: 'Primer forbruk', value: '~0,20 L/m² (jevn film)', status: 'ok' },
      { label: 'Kantbånd tykkelse', value: '8 mm PE-skum', status: 'ok' },
      { label: 'Tørketid primer', value: '1–3 timer', status: 'info' },
    ],
    cameraPos: [2.7, 1.9, 2.7],
    cameraTarget: [0, 0, 0],
  },
  {
    id: 3,
    trade: 'mason',
    tradeLabel: 'Murer / Armering',
    tradeColor: '#f59e0b',
    title: 'Armeringsnett (3 mm stålnett) festet til undergulv',
    shortTitle: 'Armeringsnett',
    durationSec: 3.5,
    narration:
      'På trebjelkelag legges 3 mm sveiset stålnett (rute 50×50 eller 100×100 mm) stiftet til gulvsponet med 2 ruter overlapp. Nettet armerer avrettingsmassen mot svinnriss og gir samtidig et perfekt rutenett for elektrikeren å stripse varmekabelen til!',
    proTips: [
      'Klipp nettet rent med minst 50 mm klaring rundt slukhuset — ingen skarpe ståltråder mot sluket.',
      'Koble potensialutjevning (gul/grønn jordleder) til stålnettet dersom elektrikeren krever det (NEK 400).',
    ],
    instrumentTitle: 'Armering — Gulvplate',
    instrumentReadings: [
      { label: 'Nettdimensjon', value: 'Ø3 mm · 100×100 mm', status: 'ok' },
      { label: 'Overlapp skjøt', value: 'Min. 2 ruter (200 mm)', status: 'ok' },
      { label: 'Klaring til sluk', value: '≥ 50 mm', status: 'ok' },
    ],
    cameraPos: [2.6, 2.0, 2.6],
    cameraTarget: [0, 0, 0],
  },
  {
    id: 4,
    trade: 'electrician',
    tradeLabel: 'Elektriker (FEK)',
    tradeColor: '#f43f5e',
    title: 'Varmekabel (cc 100 mm) stripset med kald sone ved sluk',
    shortTitle: 'Varmekabel',
    durationSec: 5.5,
    narration:
      'Registrert elektriker legger nå varmekabelen (10–17 W/m, totalt ~110–130 W/m² på bad). Se hvordan den svarte kaldkabelen går over i rød varmekabel ved skjøtemuffen (som SKAL ligge i støpen!), og sløyfene stripses cc 100 mm samtidig som kabelen styrer minst 50 mm utenom sluket og aldri krysser seg selv.',
    proTips: [
      'Aldri legg varmekabel nærmere enn 50 mm fra sluk, avløpsrør eller brennbare vegger (overoppheting!).',
      'Ikke legg varmekabel under faste gulvstående skap/badekar med tett sokkel (kan gi varmeskade).',
      'Strips hver 25 cm og klipp av overflødige strips-haler så de ikke stikker opp i membranen!',
    ],
    instrumentTitle: 'Elektriker — Varmekabeldata',
    instrumentReadings: [
      { label: 'Effekt (5,76 m² bad)', value: '650 W (113 W/m²)', status: 'ok' },
      { label: 'Sløyfeavstand (cc)', value: '100 mm · Aldri kryss!', status: 'ok' },
      { label: 'Sikkerhetsavstand sluk', value: '≥ 50 mm fri sone', status: 'ok' },
    ],
    cameraPos: [2.4, 2.1, 2.4],
    cameraTarget: [0.0, 0.02, 0.0],
  },
  {
    id: 5,
    trade: 'electrician',
    tradeLabel: 'Elektriker (FEK)',
    tradeColor: '#f43f5e',
    title: 'Gulvføler i 16 mm K-rør & Megging #1 (før støp)',
    shortTitle: 'Føler & megging',
    durationSec: 4.5,
    narration:
      'Elektrikeren legger et eget 16 mm K-rør med tett endepropp ca. 50–70 cm ut på gulvet, nøyaktig midt mellom to varmekabelsløyfer. Slik kan gulvføleren enkelt trekkes ut og byttes hvis den feiler om 10 år! Til slutt måles både ohm-motstand og isolasjonsmotstand (megging) før støping.',
    proTips: [
      'Teip/tett enden på K-røret 100 % — renner det flytsparkel inn i røret låses føleren fast for alltid.',
      'Ta bilde av hele varmekabel-opplegget med tommestokk + måleverdiene på Megger-instrumentet!',
    ],
    instrumentTitle: 'Megger / Multimeter (Før støp)',
    instrumentReadings: [
      { label: 'Isolasjonsmotstand (500V)', value: '> 500 MΩ (Krav ≥ 1 MΩ)', status: 'ok' },
      { label: 'Kabelmotstand (Ohm)', value: '81,4 Ω (innenfor ±5 %)', status: 'ok' },
      { label: 'Følerplassering', value: 'I tett 16 mm K-rør (cc 50 mm)', status: 'ok' },
    ],
    cameraPos: [2.1, 1.5, 2.1],
    cameraTarget: [0.4, 0.05, -0.15],
  },
  {
    id: 6,
    trade: 'mason',
    tradeLabel: 'Murer / Støping',
    tradeColor: '#f59e0b',
    title: 'Krysslaser & nivåpinner for eksakt 1:50 / 1:100 fall',
    shortTitle: 'Laser & nivåpinner',
    durationSec: 5.0,
    narration:
      'Hemmeligheten bak perfekt fall! Sett opp en 360° grønn krysslaser og lim selvklebende nivåpinner utover gulvet. Mål fra laserlinjen og klipp pinnene på eksakt millimeter: 0 mm ved sluk → +16 mm ved dusjkanten (80 cm ut = 1:50!) → +26 til +30 mm ved vegger og dørterskel (1:100 + garantert ≥ 25 mm høydeforskjell til dør!).',
    proTips: [
      'Formel: Fall 1:50 = 20 mm per meter (16 mm på 80 cm). Fall 1:100 = 10 mm per meter.',
      'Sjekk at du har minst 15–20 mm støp OVER varmekabelen selv på det laveste punktet ved sluket!',
      'Sett en midlertidig skumlist/stengelist langs dusjsonen hvis du støper ytre gulv med flytmasse først.',
    ],
    instrumentTitle: '360° Krysslaser — Koteplan',
    instrumentReadings: [
      { label: 'Kote ved sluk (r = 0 cm)', value: '±0 mm (lavpunkt)', status: 'ok' },
      { label: 'Kote dusjkant (r = 80 cm)', value: '+16 mm (Fall 1:50)', status: 'ok' },
      { label: 'Kote ved dørterskel', value: '+28 mm (Krav ≥ 25 mm)', status: 'ok' },
    ],
    cameraPos: [2.5, 1.45, 2.5],
    cameraTarget: [-0.25, 0.06, -0.25],
  },
  {
    id: 7,
    trade: 'mason',
    tradeLabel: 'Murer / Støping',
    tradeColor: '#f59e0b',
    title: 'Støping & trekking av 1:50 skålfall med rettholt',
    shortTitle: 'Støping av fall',
    durationSec: 5.5,
    narration:
      'Først støpes ytre gulv med fiberarmert fallmasse (1:100) etter nivåpinnene. Deretter legges en litt fastere, formbar sparkel-/fallmasse i dusjsonen, og rettholten roteres i vifteform rundt sluket for å forme et jevnt 1:50 skålfall! Når støpen har satt seg, megger elektrikeren varmekabelen på nytt (Megging #2).',
    proTips: [
      'Bruk ALDRI for mye vann i avrettingsmassen — for tynn masse siges flat i dusjen og blir svak på toppen.',
      'Skrap av små rygger med en stålsparkel mens massen er «ostehard» (etter ca. 2–4 timer) — mye lettere enn å slipe dagen etter!',
      'Husk Megging #2 av varmekabel rett etter støping før membranen legges!',
    ],
    instrumentTitle: 'Fallkontroll & Megging #2',
    instrumentReadings: [
      { label: 'Målt fall dusjsone', value: '1:48 (21 mm/m — OK)', status: 'ok' },
      { label: 'Overdekning varmekabel', value: '18–32 mm fiberarmert', status: 'ok' },
      { label: 'Megging #2 etter støp', value: '> 500 MΩ — GODKJENT', status: 'ok' },
    ],
    cameraPos: [2.35, 1.5, 2.35],
    cameraTarget: [-0.45, 0.06, -0.45],
  },
  {
    id: 8,
    trade: 'tiler',
    tradeLabel: 'Flislegger / Membran',
    tradeColor: '#10b981',
    title: 'Primer, hjørnebånd & 25 mm vanntett terskeloppkant',
    shortTitle: 'Hjørnebånd & oppkant',
    durationSec: 4.5,
    narration:
      'Når støpen er herdet og tørr (sjekk datablad, typisk 24–72 t), primes gulv og vegger. Elastiske fiberbånd og ferdige hjørnestykker bakes vått-i-vått ned i alle overganger mellom gulv og vegg og i vertikale hjørner. Ved døråpningen formes den lovpålagte 25 mm vanntette oppkanten!',
    proTips: [
      'Press ut ALL luft under hjørnebåndene med en plastsparkel — luftlommer blir svake punkter.',
      'Overlapp mellom skjøtebånd skal være minst 50 mm og mettes godt med membran mellom lagene.',
    ],
    instrumentTitle: 'BVN Membran — Forsegling',
    instrumentReadings: [
      { label: 'Hjørnebånd bredde', value: '120 mm elastomer', status: 'ok' },
      { label: 'Oppkant ved dørterskel', value: '28 mm over sluk (≥ 25)', status: 'ok' },
      { label: 'Systemkrav', value: '100 % én produsent (TG)', status: 'ok' },
    ],
    cameraPos: [2.4, 1.45, 2.5],
    cameraTarget: [0.0, 0.1, 0.3],
  },
  {
    id: 9,
    trade: 'tiler',
    tradeLabel: 'Flislegger / Membran',
    tradeColor: '#10b981',
    title: 'Slukmansjett, presis utskjæring & syrefast klemring',
    shortTitle: 'Slukmansjett & ring',
    durationSec: 5.0,
    narration:
      'Badets aller mest kritiske punkt! Den selvklebende 400×400 mm slukmansjetten legges glatt over sluket, masseres stramt ned i slukskålen uten en eneste rynke, skjæres ut med produsentens slukmal/kniv, og låses mekanisk fast med den syrefaste klemringen. Samtidig monteres rørmansjetter på alle veggbokser.',
    proTips: [
      'Bruk produsentens egen utskjæringskniv/mal — skjærer du 5 mm for stort hull, mister klemringen grepet!',
      'Ta skarpe nærbilder av slukmansjetten + klemringen FØR neste membranstrøk (uavhengig kontroll SAK10!).',
    ],
    instrumentTitle: 'Slukdetalj — Klemringkontroll',
    instrumentReadings: [
      { label: 'Slukmansjett', value: '400×400 mm (null folder)', status: 'ok' },
      { label: 'Klemring feste', value: 'Låst 360° i slukspor', status: 'ok' },
      { label: 'Rørmansjetter vegg', value: '4/4 stk montert tett', status: 'ok' },
    ],
    cameraPos: [1.3, 1.15, 1.3],
    cameraTarget: [-0.65, 0.06, -0.65],
  },
  {
    id: 10,
    trade: 'tiler',
    tradeLabel: 'Flislegger / Membran',
    tradeColor: '#10b981',
    title: '2–3 kryssende strøk smøremembran (≥ 1,5 kg/m²)',
    shortTitle: 'Smøremembran',
    durationSec: 5.0,
    narration:
      'Nå rulles smøremembranen på i minst 2–3 kryssende strøk over hele gulvet, opp over terskeloppkanten og på alle våtsonevegger. Se rullen jobbe kryssvis til full dekkende filmtykkelse: minst 1,0 mm tørr film (ca. 1,5 kg/m² forbruk — bruk gjerne to ulike fargenyanser på strøk 1 og 2 så du ser full dekning!).',
    proTips: [
      'Vei spannet! På et 5,8 m² gulv + 12 m² våtsonevegger skal det gå med minst ~26–28 kg membran totalt.',
      'La hvert strøk tørke etter datablad (ofte 4–12 t) — og vent min. 24 t før flislegging.',
    ],
    instrumentTitle: 'Membranforbruk & Tykkelse',
    instrumentReadings: [
      { label: 'Strøk 1 + Strøk 2 (+3)', value: '1,6 kg/m² (Krav ≥ 1,5)', status: 'ok' },
      { label: 'Tørr filmtykkelse', value: '1,15 mm (Krav ≥ 1,0 mm)', status: 'ok' },
      { label: 'Tørketid før flis', value: 'Min. 24 timer', status: 'info' },
    ],
    cameraPos: [2.5, 1.75, 2.5],
    cameraTarget: [-0.2, 0.15, -0.2],
  },
  {
    id: 11,
    trade: 'tiler',
    tradeLabel: 'Flislegger',
    tradeColor: '#10b981',
    title: 'Dobbeltliming (C2TE S1), dusjmosaikk, slukrist & silikon',
    shortTitle: 'Flis & silikon',
    durationSec: 5.0,
    narration:
      'Fleksibelt C2TE S1 flislim kammes ut med 10 mm tannsparkel + tynn baksidesmøring (dobbeltliming = 100 % limdekning i våtsone!). I 1:50-skålfallet legges 10×10 dusjmosaikk (eller kuvertkappede fliser) som følger fallet sømløst ned mot slukristen (1 mm under flistopp). Alle hjørner og gulv/vegg fuges elastisk med muggresistent våtromssilikon!',
    proTips: [
      'Slukrammen skal ligge 1–2 mm LAVERE enn fliskanten rundt, så vann aldri bremses av metallkanten.',
      'Bruk alltid sanitærsilikon — aldri hard sementfug — i overgangen gulv/vegg og i alle hjørner!',
    ],
    instrumentTitle: 'Flislegging — Kvalitetskrav',
    instrumentReadings: [
      { label: 'Limdekning i dusj', value: '100 % (C2TE S1 dobbeltlim)', status: 'ok' },
      { label: 'Slukrist høyde', value: '-1,5 mm under fliskant', status: 'ok' },
      { label: 'Hjørnefuger', value: 'Sanitærsilikon (elastisk)', status: 'ok' },
    ],
    cameraPos: [2.4, 1.65, 2.4],
    cameraTarget: [-0.25, 0.12, -0.25],
  },
  {
    id: 12,
    trade: 'inspect',
    tradeLabel: 'Sluttkontroll — Vannprøve',
    tradeColor: '#06b6d4',
    title: 'Live 5-liters vannprøve — verifiser avrenning til sluk!',
    shortTitle: '5 L Vannprøve',
    durationSec: 8.0,
    narration:
      'Den ultimate testen! Se 3D-vanndråpene strømme nedover det støpte 1:50-fallet i dusjsonen og 1:100-fallet fra resten av gulvet rett ned i slukristen uten en eneste stående vanndam. Prøv gjerne «Simuler motfall-feil»-knappen for å se hva som skjer hvis gulvet har en 6 mm svanke utenfor sluket!',
    proTips: [
      'Hell 5 liter vann spredt i dusjen og 2 liter ute på gulvet — alt skal renne kontrollert mot sluket.',
      'Prøv «Simuler motfall-feil» i verktøylinjen for å se hvordan dårlig støping skaper stående dammer!',
    ],
    instrumentTitle: 'Live 3D Vannprøve (TEK17 § 13-15)',
    instrumentReadings: [
      { label: 'Avrenning dusjsone', value: 'Rask (1:50 skålfall)', status: 'ok' },
      { label: 'Stående dammer (> 2 mm)', value: '0 stk (BESTÅTT)', status: 'ok' },
      { label: 'Overløp dørterskel', value: 'Sikret (+28 mm oppkant)', status: 'ok' },
    ],
    cameraPos: [2.25, 1.75, 2.25],
    cameraTarget: [-0.35, 0.08, -0.35],
  },
];
