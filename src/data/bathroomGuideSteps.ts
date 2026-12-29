import { ChecklistItem, DetailHotspot, MaterialSpec, Tek17Reference } from '../types/tek17';

export type ResponsibilityType = 'diy' | 'plumber' | 'electrician' | 'shared';

export interface BathroomStep {
  id: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  responsibility: ResponsibilityType;
  responsibilityLabel: string;
  estimatedTime: string;
  curingTime?: string;
  description: string;
  howToSteps: string[];
  tools: string[];
  keyMetrics: { label: string; value: string }[];
  tek17Refs: Tek17Reference[];
  materials: MaterialSpec[];
  commonMistakes: string[];
  checklist: ChecklistItem[];
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  hotspots: DetailHotspot[];
}

export const BATHROOM_STEPS: BathroomStep[] = [
  {
    id: 1,
    title: 'Bjelkelag (cc 300), slukfeste & avløpsrør',
    shortTitle: 'Bjelkelag & avløp',
    subtitle: 'Stivt gulv (L/600), kubbing for klemringssluk og Ø75/Ø110 avløp med fall ≥ 1:60',
    responsibility: 'shared',
    responsibilityLabel: 'Tømrer / Gjør-det-selv + Rørlegger på avløp',
    estimatedTime: '1–2 dager',
    description:
      'Et holdbart flislagt bad starter med et helt stivt underlag. Ved trebjelkelag MÅ bjelkeavstanden ned til cc 300 mm (eller avstives med 22 mm spon + min. 30 mm armert påstøp) for å hindre svikt som sprekker membran og fliser. Slukhuset må hvile på solid kubbing/slukplate slik at det aldri gir etter når man står på det.',
    howToSteps: [
      'Kontroller bjelkelaget: avstand skal være cc 300 mm (ev. legg inn ekstra bjelker mellom cc 600 bjelker).',
      'Monter 48×198 mm kubbing rundt slukplasseringen (typisk 40–45 cm fra dusjveggene) og skru fast ferdig slukplate i eksakt vater.',
      'Rørlegger legger Ø75 mm avløp fra gulvsluk, Ø110 mm til WC og Ø50 mm til servant med kontinuerlig fall minst 1:60 (16 mm per meter).',
      'Fyll bjelkelaget med 200 mm mineralull for lyd- og varmedemping, og legg 22 mm fuktbestandig gulvspon (P6) limt i både bjelker og not/fjær.',
      'Skru gulvsponplatene med 4,2×55 mm gulvsponskruer cc 150 mm langs alle kanter og cc 200 mm i feltet. Lag presist hull til slukhus.',
    ],
    tools: ['Krysslaser / vater 120 cm', 'Stikksag & hullsag', 'Skruautomat / drill', 'Fugepistol til PVAc-lim'],
    keyMetrics: [
      { label: 'Bjelkeavstand (flisbad)', value: 'cc 300 mm (maks svikt L/600)' },
      { label: 'Fall på avløpsrør', value: 'Min. 1:60 (16 mm/m)' },
      { label: 'Slukdimensjon', value: 'Ø75 mm m/integrert vannlås' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 13-15',
        title: 'Krav til sluk og underlag',
        requirement: 'Gulvsluk skal være fast forankret i konstruksjonen og tåle mekanisk fastklemming av membran uten bevegelse.',
        standard: 'BVN 31.201 · Byggforsk 541.805',
      },
      {
        code: 'TEK17 § 15-6',
        title: 'Innvendig avløpsinstallasjon',
        requirement: 'Avløpsrør skal ha tilstrekkelig selvrensende fall (≥ 1:60 for Ø75/Ø110) og være tette ved trykk-/vannprøve.',
        standard: 'Byggforsk 553.112',
      },
    ],
    materials: [
      { item: 'Bjelkelag / forsterkning', dimension: '48×223 mm C24 · cc 300 mm', fastener: 'Bjelkesko 48×160 + 4,0×40 ankerspiker', spacing: 'cc 300 mm + kubbing under sluk' },
      { item: 'Slukhus (klemringssluk)', dimension: 'Ø75 mm PP m/syrefast klemring (Joti/Purus)', fastener: 'Skrudd i 15 mm slukplate (i 100 % vater)', spacing: '450 mm fra bak- og sidevegg i dusj' },
      { item: 'Avløpsrør inne', dimension: 'Ø110 mm (WC) · Ø75 mm (sluk) · Ø50 mm (servant)', fastener: 'Rørklammer m/gummi cc 800 mm', spacing: 'Fall 1:60 mot hovedstamme' },
      { item: 'Undergulv', dimension: '22 mm gulvspon P6 (fuktbestandig)', fastener: 'PVAc D3-lim + 4,2×55 sponskrue', spacing: 'cc 150 mm kant / cc 200 mm felt' },
    ],
    commonMistakes: [
      'Montere gulvsluk skjevt (ikke i vater) — gjør at klemringen ikke klemmer jevnt og slukristen blir skjev mot flisene.',
      'Bruke 90° skarpt bend på liggende avløpsrør i stedet for to 45° bend (gir fortetting/tett avløp).',
      'Glemme å lime gulvspon mot bjelkene — knirk og mikro-bevegelser får fuger og membran til å sprekke over tid.',
    ],
    checklist: [
      { id: 'b1-1', text: 'Bjelkelag har maks cc 300 mm (eller dimensjonert betongplate uten svikt)', critical: true },
      { id: 'b1-2', text: 'Slukhuset er skrudd dønn fast i kubbing/slukplate og kontrollert med vater i begge retninger', critical: true },
      { id: 'b1-3', text: 'Alle avløpsrør har dokumentert fall ≥ 1:60 og er støttet opp med klammer før lukking', critical: true },
      { id: 'b1-4', text: '22 mm gulvspon er limt i både bjelker og skjøter, og skrudd cc 150 mm' },
    ],
    cameraPos: [3.2, 2.3, 3.2],
    cameraTarget: [0, -0.05, 0],
    hotspots: [
      {
        id: 'bhs-1-sluk',
        label: 'Slukhus & kubbing',
        shortCode: 'S1',
        position: [-0.65, -0.06, -0.65],
        cameraPos: [0.6, 0.85, 0.7],
        cameraTarget: [-0.65, -0.08, -0.65],
        category: 'structure',
        title: 'Fast forankret klemringssluk i slukplate',
        summary: 'Slukhuset skrus direkte i en stiv slukplate mellom 48×198 kubbinger slik at det ikke kan synke 1 mm under avrettingsmasse og flis.',
        specs: [
          { label: 'Plassering', value: '450×450 mm fra dusjhjørne' },
          { label: 'Utløp', value: 'Ø75 mm PP m/fall 1:60' },
          { label: 'Vaterkrav', value: '±0,5 mm i begge retninger' },
        ],
        tek17Code: 'TEK17 § 13-15',
      },
      {
        id: 'bhs-1-joist',
        label: 'Bjelkelag cc 300 mm',
        shortCode: 'B1',
        position: [0.35, -0.15, 0.7],
        cameraPos: [1.8, 0.9, 2.1],
        cameraTarget: [0.2, -0.15, 0.5],
        category: 'structure',
        title: 'Stivt bjelkelag cc 300 mm for flisbad',
        summary: 'Ved å halvere avstanden fra cc 600 til cc 300 mm oppfylles stivhetskravet (L/600) slik at membran og store 60×60 fliser aldri sprekker.',
        specs: [
          { label: 'Senteravstand', value: 'cc 300 mm' },
          { label: 'Undergulv', value: '22 mm P6 gulvspon (limt + skrudd)' },
          { label: 'Skruer', value: '4,2×55 mm cc 150 mm langs kant' },
        ],
        tek17Code: 'BVN 31.201',
      },
    ],
  },

  {
    id: 2,
    title: 'Stenderverk (cc 400), spikerslag & innebygd WC-sisterne',
    shortTitle: 'Stendere & sisterne',
    subtitle: '48×98 stendere cc 400, spikerslag til innredning/håndtak og lekkasjesikret sisterne',
    responsibility: 'shared',
    responsibilityLabel: 'Gjør-det-selv (stendere/spikerslag) + Rørlegger (sisterne)',
    estimatedTime: '1–2 dager',
    description:
      'Veggkonstruksjonen på badet bygges ekstra stiv med cc 400 mm stendere (eller cc 300 ved tunge natursteinsfliser). Nå må du planlegge nøyaktig hvor alt skal henge: dusjarmatur, dusjvegger, baderomsmøbel, speilskap og fremtidige støttehåndtak (TEK17 § 12-9) får massive spikerslag. Innebygd WC-sisterne monteres med vanntett bunnkasse som drenerer synlig ut i badet.',
    howToSteps: [
      'Sett opp 48×98 / 48×148 mm stendere med cc 400 mm (mål ut fra dusjhjørnet så skjøter treffer stender).',
      'Monter innfelte spikerslag (48×148 mm) i eksakt høyde: servantmøbel H = 800 mm, dusjblander H = 1100 mm, dusjvegg-profil vertikalt ved 900 mm fra hjørne.',
      'Monter rammen til innebygd WC-sisterne (f.eks. Geberit Duofix) boltet fast i gulv og bakvegg. Senter høyde på WC-bolter: 320–340 mm over ferdig flislagt gulv (gir sittehøyde ~430 mm).',
      'Sørg for at bunnen av sisternekassen kles med membran og får et åpent dreneringshull (slisse) ut i rommet, slik at en eventuell lekkasje fra sisternen renner synlig ut på flisgulvet!',
      'Ta nøyaktige mål og bilder med tommestokk av alle spikerslag før veggene kles.',
    ],
    tools: ['Kapp-/gjærsag', 'Laser / vater', 'Drill + 5×90 mm skruer', 'Tommestokk + mobil (bildedokumentasjon!)'],
    keyMetrics: [
      { label: 'Stenderavstand', value: 'cc 400 mm (el. cc 300)' },
      { label: 'Sittehøyde vegg-WC', value: '420–450 mm over ferdig gulv' },
      { label: 'Støttehåndtak-forsterkning', value: 'Krav rundt WC & dusj (§ 12-9)' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 12-9',
        title: 'Bad og toalett (forsterkning)',
        requirement: 'Vegger ved toalett og dusjsone skal ha tilstrekkelig skrufeste (15 mm kryssfiner / spikerslag) for ettermontering av støttehåndtak.',
      },
      {
        code: 'TEK17 § 13-15',
        title: 'Lekkasjesikring av innebygd sisterne',
        requirement: 'Innebygd sisterne skal ha vanntett bunn med drenert lekkasjeåpning ut til gulv med sluk.',
        standard: 'BVN 42.105',
      },
    ],
    materials: [
      { item: 'Veggstendere', dimension: '48×98 mm / 48×148 mm C24', fastener: '5,0×90 mm skruer / 90 mm spiker', spacing: 'cc 400 mm' },
      { item: 'Spikerslag (innfelt)', dimension: '48×148 mm konstruksjonsvirke', fastener: '2× 5,0×90 mm skruer per side', spacing: 'H = 550, 800, 1100 og 2050 mm' },
      { item: 'Innebygd WC-sisterne', dimension: 'B 500 × H 1120 × D 120 mm (SINTEF TG)', fastener: 'M10 ekspansjonsbolt/fransk skrue i gulv + toppfester', spacing: 'Min. 900 mm total fri bredde (450 mm fra vegg til senter WC)' },
    ],
    commonMistakes: [
      'Glemme å beregne tykkelsen på avrettingsmasse + flis (ca. 35–45 mm!) når man stiller inn høyden på WC-sisternen — da blir toalettet altfor lavt!',
      'Bygge helt tett rundt WC-sisternen uten lekkasjeslisse i bunn — skjult kondens/lekkasje råtner da hele veggen ubemerket.',
      'Plassere WC for tett inntil sidevegg (minst 40–45 cm fra senter WC til vegg for god plass).',
    ],
    checklist: [
      { id: 'b2-1', text: 'Alle stendere står cc ≤ 400 mm og er loddet inn 100 % rett (viktig for rette flishjørner)', critical: true },
      { id: 'b2-2', text: 'Spikerslag montert for dusjarmatur, dusjvegg, baderomsmøbel og fremtidige støttehåndtak', critical: true },
      { id: 'b2-3', text: 'WC-sisterne justert for ferdig gulvhøyde (+40 mm påstøp/flis) og utstyrt med lekkasjedrenering', critical: true },
      { id: 'b2-4', text: 'Bilder med målebånd tatt av alle åpne vegger og spikerslag for FDV-mappen' },
    ],
    cameraPos: [2.9, 1.9, 3.0],
    cameraTarget: [-0.2, 0.9, -0.2],
    hotspots: [
      {
        id: 'bhs-2-cistern',
        label: 'Innebygd sisterne + drenering',
        shortCode: 'W1',
        position: [-0.95, 0.65, 0.45],
        cameraPos: [0.9, 1.1, 1.2],
        cameraTarget: [-0.95, 0.6, 0.45],
        category: 'mep',
        title: 'Vegghengt WC-sisterne (SINTEF TG)',
        summary: 'Monteres på solid stålramme med vanntett bunn og åpent dreneringshull ut på flisgulvet slik at lekkasje alltid synes umiddelbart.',
        specs: [
          { label: 'Bredde sone', value: 'Min. 900 mm (450 mm fra vegg)' },
          { label: 'Sittehøyde', value: '420–450 mm over ferdig flis' },
          { label: 'Lekkasjesikring', value: 'Membran i bunn + synlig utløp' },
        ],
        tek17Code: 'TEK17 § 13-15 · § 12-9',
      },
      {
        id: 'bhs-2-blocking',
        label: 'Spikerslag & høydekoter',
        shortCode: 'SP',
        position: [0.35, 1.08, -1.12],
        cameraPos: [0.8, 1.4, 0.7],
        cameraTarget: [0.35, 1.05, -1.12],
        category: 'structure',
        title: 'Innfelte 48×148 mm spikerslag',
        summary: 'Gir dønn solid feste for vegghengt servantmøbel (H=800), dusjvegg og støttehåndtak — i tillegg til 15 mm konstruksjonskryssfiner.',
        specs: [
          { label: 'Dusjblander', value: 'H = 1100 mm · cc 150 mm' },
          { label: 'Servantmøbel', value: 'H = 800–850 mm' },
          { label: 'Dusjvegg-profil', value: 'Vertikalt spikerslag ved 900 mm' },
        ],
        tek17Code: 'TEK17 § 12-9',
      },
    ],
  },

  {
    id: 3,
    title: 'Rør-i-rør (VVS), veggbokser, fordelerskap & trykktest',
    shortTitle: 'Rør-i-rør & veggbokser',
    subtitle: '15 mm PEX i 25 mm varerør, cc 150 dusjbokser, vanntett skap med Ø25 overløp',
    responsibility: 'plumber',
    responsibilityLabel: 'Bør/må utføres av autorisert rørlegger (forsikring & TG)',
    estimatedTime: '1–2 dager',
    description:
      'Alle skjulte vannrør i vegg skal legges som utskiftbart rør-i-rør (SINTEF Teknisk Godkjenning). Prinsippet er enkelt: 15 mm PEX ligger inni et 25 mm vanntett varerør fra fordelerskapet ut til hver veggboks. Skulle et rør sprekke om 20 år, renner vannet tilbake inni varerøret til fordelerskapet og ut gjennom overløpsrøret til gulvet med sluk!',
    howToSteps: [
      'Monter vanntett rør-i-rør fordelerskap (sprutsikkert med bunnpanne) innfelt i vegg, og koble Ø25 mm overløpsrør med fall direkte ut til synlig utløp over badegulvet.',
      'Fest veggbokser solid i spikerslag med rustfrie skruer: Dusj = cc 150 mm i H = 1100 mm (varmt til VENSTRE, kaldt til HØYRE!). Servant = cc 100 mm i H = 550 mm.',
      'Trekk 15 mm PEX i 25 mm varerør (rød = varmt, blå = kaldt) med myke bøyer (min. bøyeradius 150 mm) og klamre varerør cc 600 mm uten å klemme dem flate.',
      'Koble alt til samlestokk i skapet med tette gummimuffer i bunnplaten, og monter sveiset/skrudd skjøteplugg i alle veggbokser.',
      'Utfør dokumentert trykktest (1,5× maks driftstrykk, typisk 10 bar i min. 30 min iht. SINTEF TG / NS-EN 806-4) og fotografer manometeret før veggene lukkes!',
    ],
    tools: ['PEX-rørkutter', 'Moment-/fastnøkler', 'Trykktestpumpe m/manometer', 'Laser for cc 150 mm dusjboks'],
    keyMetrics: [
      { label: 'Dusj veggbokser', value: 'cc 150 mm ±1 mm · H = 1100 mm' },
      { label: 'Varmt / kaldt vann', value: 'Varmt = VENSTRE · Kaldt = HØYRE' },
      { label: 'Trykktest før lukking', value: '10 bar i 30 min (dokumentert)' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 15-5',
        title: 'Lekkasjesikring & utskiftbarhet',
        requirement: 'Skjulte vannrør skal være utskiftbare (rør-i-rør) og lekkasjer skal ledes til sluk eller rom med vannstoppventil uten å skade konstruksjonen.',
        standard: 'BVN 43.101 · SINTEF TG',
      },
    ],
    materials: [
      { item: 'Rør-i-rør fordelerskap', dimension: 'Vanntett 550×550×110 mm m/samlestokk', fastener: 'Skrudd i stendere + Ø25 overløp til bad', spacing: 'Tilgjengelig inspeksjonsluke' },
      { item: 'PEX i varerør', dimension: '15×2,5 mm PEX i 25 mm korrugert varerør', fastener: 'Rørklammer cc 600 mm (myk bøyeradius ≥ 150 mm)', spacing: 'Aldri skjøter inne i vegg!' },
      { item: 'Veggbokser (Sanipex / Uponor)', dimension: 'Komplett boks m/pakning & byggplugg', fastener: '4× rustfri skrue i spikerslag', spacing: 'Dusj: cc 150 mm · Servant: cc 100 mm' },
    ],
    commonMistakes: [
      'Bytte om varmt og kaldt vann på dusjboksen (varmt SKAL være til venstre — termostatbatteriet virker ikke hvis det er feil!).',
      'Bøye varerørene for skarpt (< 150 mm radius) — da blir det umulig å trekke ut PEX-røret senere, som bryter TEK17-kravet om utskiftbarhet.',
      'Skru veggboksen for langt inn eller ut i forhold til ferdig plate- + flistykkelse (følg produsentens monteringsmal nøyaktig!).',
    ],
    checklist: [
      { id: 'b3-1', text: 'Varmtvann er koblet til VENSTRE og kaldtvann til HØYRE på både dusj og servant', critical: true },
      { id: 'b3-2', text: 'Dusjbokser målt til eksakt cc 150 mm i 100 % vater og korrekt utstikk for plate + flis', critical: true },
      { id: 'b3-3', text: 'Fordelerskap har vanntette gummimuffer på alle varerør og Ø25 mm overløp til gulv med sluk', critical: true },
      { id: 'b3-4', text: 'Anlegget er trykktestet (10 bar) uten trykkfall og dokumentert med bilde', critical: true },
    ],
    cameraPos: [2.7, 1.8, 2.8],
    cameraTarget: [-0.3, 1.0, -0.5],
    hotspots: [
      {
        id: 'bhs-3-showerbox',
        label: 'Dusj veggbokser (cc 150)',
        shortCode: 'D1',
        position: [-0.65, 1.1, -1.12],
        cameraPos: [-0.5, 1.25, 0.35],
        cameraTarget: [-0.65, 1.1, -1.12],
        category: 'mep',
        title: 'Veggbokser dusjblander — cc 150 mm',
        summary: 'Montert dønn i vater på boksbrakett i høyde 1100 mm over ferdig gulv. Rød (varmt) alltid til venstre, blå (kaldt) til høyre.',
        specs: [
          { label: 'Senteravstand', value: 'cc 150 mm ±1 mm' },
          { label: 'Høyde over flis', value: '1100 mm (standard)' },
          { label: 'Rørtype', value: '15 mm PEX i 25 mm varerør' },
        ],
        tek17Code: 'TEK17 § 15-5',
      },
      {
        id: 'bhs-3-cabinet',
        label: 'Fordelerskap & overløp',
        shortCode: 'F1',
        position: [0.96, 1.84, -1.12],
        cameraPos: [0.96, 1.75, 0.65],
        cameraTarget: [0.96, 1.8, -1.12],
        category: 'mep',
        title: 'Vanntett fordelerskap m/Ø25 overløp',
        summary: 'Samler samtlige kurser til dusj, servant og WC. Ø25 mm blått overløpsrør i bunnen leder eventuell skjult lekkasje synlig ut over gulvet.',
        specs: [
          { label: 'Overløp', value: 'Ø25 mm med fall til rom m/sluk' },
          { label: 'Trykktest', value: '10 bar i 30 min før lukking' },
          { label: 'Dokumentasjon', value: 'Rørleggers samsvarserklæring' },
        ],
        tek17Code: 'TEK17 § 15-5',
      },
    ],
  },

  {
    id: 4,
    title: '15 mm kryssfiner, våtromsplater & dampsperreregel',
    shortTitle: 'Kryssfiner & våtromsplater',
    subtitle: '15 mm konstruksjonskryssfiner + 12,5 mm våtromsgips / XPS-plate (aldri dobbel dampsperre!)',
    responsibility: 'diy',
    responsibilityLabel: 'Gjør-det-selv OK (nøyaktig platelegging)',
    estimatedTime: '1–2 dager',
    description:
      'Veggene kles i to lag: først 15 mm konstruksjonskryssfiner (gir suverent skrufeste overalt + stive flisvegger og oppfyller TEK17 § 12-9!), og deretter 12,5 mm grønn våtromsgips eller 12 mm ferdig damptett XPS-våtromsplate (Litex/Wedi/Tetti). NB: På yttervegger må du ALDRI ha både PE-dampsperre bak platene OG damptett membran/XPS foran — da fanges fukt mellom to tette sjikt og gir mugg!',
    howToSteps: [
      'Sjekk yttervegg-regelen: Dersom badet ligger mot kald yttervegg og får damptett membran/XPS på innsiden, fjern/sløyf PE-dampsperrefolien i våtsonen på den veggen (unngå dobbel dampsperre!).',
      'Skru opp 15 mm konstruksjonskryssfiner horisontalt/vertikalt med 4,2×45 mm skruer cc 200 mm, med 2–3 mm ekspansjonsfuge mellom platene og 10 mm klaring fra gulvet.',
      'Skru opp 12,5 mm våtromsgips (forskutte skjøter fra kryssfineren!) med rustfrie/C4 plateskruer 3,9×41 mm cc 200 mm (ved XPS-plater brukes spesielle 36 mm rondellskiver cc 300 mm).',
      'Lag presise hull med hullsag rundt hver veggboks og WC-gjennomføring (maks 2 mm klaring rundt boksflens så rørmansjetten tetter perfekt).',
      'Kle inn WC-sisternen med dobbelt lag plate (eller 15 mm kryssfiner + våtromsplate) og la lekkasjeslissen i bunn stå åpen!',
    ],
    tools: ['Sirkelsag / gipskniv', 'Hullsagsett (Ø32–115 mm)', 'Drill m/gipsskrue-bits', 'Støvsuger'],
    keyMetrics: [
      { label: 'Bakplate (skrufeste)', value: '15 mm konstruksjonskryssfiner' },
      { label: 'Våtromsplate', value: '12,5 mm våtromsgips / 12 mm XPS' },
      { label: 'Klaring over gulv', value: '10 mm (unngår kapillær fukt)' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 13-9',
        title: 'Unngå innestengt fukt (dobbel dampsperre)',
        requirement: 'Yttervegg i våtrom skal ikke ha to damptette sjikt med organisk trevirke imellom. Membranen fungerer som ytterveggens dampsperre i våtsonen.',
        standard: 'BVN 32.100',
      },
      {
        code: 'TEK17 § 12-9',
        title: 'Skrufeste i baderomsvegg',
        requirement: '15 mm kryssfiner bak våtromsplaten sikrer solid forankring av støttehåndtak og tunge møbler.',
      },
    ],
    materials: [
      { item: 'Konstruksjonskryssfiner', dimension: '15×1200×2400 mm gran (P30)', fastener: '4,2×45 mm skruer', spacing: 'cc 200 mm · 3 mm fuge mellom plater' },
      { item: 'Våtromsgips / XPS-plate', dimension: '12,5 mm grønn våtromsgips (el. 12 mm Litex)', fastener: '3,9×41 rustfri skrue (el. skive for XPS)', spacing: 'cc 200 mm · 10 mm over gulv' },
      { item: 'Skjøteforsterkning', dimension: 'Glassfiberremse / butylbånd (ved XPS)', fastener: 'Innklemt i membran / våtromssparkel', spacing: 'Alle plateskjøter og hjørner' },
    ],
    commonMistakes: [
      'Legge PE-dampsperre bak 15 mm kryssfiner på yttervegg + damptett membran utenpå — skaper garantert råte/mugg i kryssfineren!',
      'Skru gipsskruer for dypt slik at pappen brytes — svekker bæreevnen for tunge veggfliser dramatisk.',
      'Sette våtromsgips helt ned i gulvet uten 10 mm klaring (suger vann fra avrettingsmassen).',
    ],
    checklist: [
      { id: 'b4-1', text: 'Ingen dobbel dampsperre på kalde yttervegger (PE-folie fjernet bak membran i våtsone)', critical: true },
      { id: 'b4-2', text: '15 mm kryssfiner montert med 3 mm glippe mellom plater + forskutte skjøter mot våtromsplaten' },
      { id: 'b4-3', text: 'Alle skruehoder er i plan med platen uten å bryte pappen, og platene har 10 mm klaring til gulv', critical: true },
      { id: 'b4-4', text: 'Hull rundt alle veggbokser er rene og nøyaktig tilpasset for mansjetter' },
    ],
    cameraPos: [2.8, 1.85, 2.9],
    cameraTarget: [-0.2, 1.0, -0.3],
    hotspots: [
      {
        id: 'bhs-4-boards',
        label: '15 mm kryssfiner + våtromsplate',
        shortCode: 'P1',
        position: [-1.08, 1.65, -0.25],
        cameraPos: [0.6, 1.75, 0.9],
        cameraTarget: [-1.08, 1.6, -0.25],
        category: 'structure',
        title: 'Dobbelt platelag: Kryssfiner + Våtromsplate',
        summary: '15 mm konstruksjonskryssfiner bak 12,5 mm grønn våtromsgips gir full frihet for tunge baderomsmøbler, dusjvegger og fremtidige støttehåndtak.',
        specs: [
          { label: 'Lag 1', value: '15 mm konstruksjonskryssfiner' },
          { label: 'Lag 2', value: '12,5 mm våtromsgips (forskutt skjøt)' },
          { label: 'Yttervegg-regel', value: 'ALDRI dobbel dampsperre!' },
        ],
        tek17Code: 'TEK17 § 12-9 · BVN 32.100',
      },
    ],
  },

  {
    id: 5,
    title: 'Primer, varmekabel (NEK 400) & støping av fall (1:50)',
    shortTitle: 'Varmekabel & fallstøp',
    subtitle: 'Elektrisk varmekabel (elektriker), føler i K-rør og fiberarmert fall 1:50 / 1:100',
    responsibility: 'electrician',
    responsibilityLabel: 'LOVPÅLAGT ELEKTRIKER på varmekabel + Gjør-det-selv/murer på støp',
    estimatedTime: '1–2 dager',
    curingTime: '24–72 t tørk før membran (se datablad)',
    description:
      'Nå støpes selve fallet som styrer alt vann trygt til sluket! Først primes gulvsponet og det legges tynt stål-/armeringsnett. Registrert elektriker legger varmekabel (100–130 W/m²) og termostatføler i eget K-rør, måler isolasjonsmotstand (megging) og dokumenterer. Deretter støpes fiberarmert avrettingsmasse med dokumentert fall: minst 1:50 i dusjen, 1:100 ellers og minst 25 mm høydeforskjell opp til dørterskelen.',
    howToSteps: [
      'Støvsug gulvet grundig, påfør godkjent gulvprimer (f.eks. Hey’di KZ / Mapei Primer G) og legg kantbånd (skumlist) rundt alle vegger.',
      'Legg ut stål-/armeringsnett (stiftest til sponet) og sett på forhøyningsring på sluket hvis nødvendig til ferdig støpehøyde.',
      'ELEKTRIKER legger varmekabel (cc ~100 mm, min. 50 mm unna sluk og brennbare vegger), legger gulvføler i tett 16 mm K-rør midt mellom to sløyfer, og utfører megging FØR og ETTER støp.',
      'Sett ut nivåpinner med krysslaser: 0 mm ved sluk → +16–20 mm ved 80 cm (fall 1:50 i dusj) → +25–30 mm ved dørterskel og vegger!',
      'Bland fiberarmert avrettingsmasse (fast/sparkelbar masse i dusjfall!) og trekk av presist mot nivåpinnene med rettholt. Kontroller fallet med vater når massen har satt seg.',
    ],
    tools: ['Krysslaser + nivåpinner', 'Blandedrill + visp + 60 L bøtter', 'Rettholt 100 & 180 cm', 'Stålsparkel & piggrulle'],
    keyMetrics: [
      { label: 'Fall i dusjsone (80 cm)', value: 'Min. 1:50 (20 mm/m)' },
      { label: 'Fall øvrig gulv', value: 'Min. 1:100 (10 mm/m)' },
      { label: 'Høyde topp sluk → dør', value: 'Min. 25 mm (TEK17 § 13-15)' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 13-15',
        title: 'Krav til fall mot sluk',
        requirement: 'Gulv i dusjsone skal ha fall min. 1:50 (80 cm rundt sluk), og hele gulvet skal ha fall min. 1:100 (alternativt 25 mm oppkant ved dør og 1:50 i hele dusjen).',
        standard: 'BVN 31.201 · Byggforsk 541.805',
      },
      {
        code: 'NEK 400-701',
        title: 'Varmekabel på bad (FEK)',
        requirement: 'Fast installasjon av varmekabel er lovpålagt å utføres av registrert elektroinstallatør med 30 mA jordfeilvern og samsvarserklæring.',
      },
    ],
    materials: [
      { item: 'Primer & kantbånd', dimension: 'Akrylprimer + 8 mm ekspansjonsbånd', fastener: 'Påføres med kost/rulle', spacing: 'Langs alle veggkanter' },
      { item: 'Varmekabel + føler', dimension: '10–17 W/m (totalt 100–130 W/m²) + 16 mm K-rør', fastener: 'Stripset til armeringsnett (elektriker)', spacing: 'cc 100 mm · ≥ 50 mm fra sluk' },
      { item: 'Fiberarmert avrettingsmasse', dimension: 'Min. 15–20 mm over kabel (ca. 35 mm v/dør)', fastener: 'Sementbasert fallmasse (f.eks. Hey’di Best Flyt / Rett på Gulvet)', spacing: '~1,7 kg per mm tykkelse per m²' },
    ],
    commonMistakes: [
      'Legge varmekabel uten å måle motstand (ohm) og isolasjonsmotstand (megging) både før og etter støp — en skadet kabel under fliser er ekstremt dyr å rette.',
      'Glemme å sette gulvføleren i et tett K-rør — hvis føleren ryker om 5 år kan den ikke trekkes ut og byttes!',
      'Bruke for tyntflytende selvutjevnende masse i dusjsonen — da renner massen flatt og du mister 1:50-fallet!',
    ],
    checklist: [
      { id: 'b5-1', text: 'Elektriker har lagt varmekabel, gulvføler i tett K-rør og dokumentert måleverdier', critical: true },
      { id: 'b5-2', text: 'Fall kontrollert med rettholt og vater: ≥ 1:50 i dusjsone og ≥ 1:100 på øvrig gulv', critical: true },
      { id: 'b5-3', text: 'Høydeforskjell mellom topp slukrist og topp vanntett membran ved dørterskel er minst 25 mm (TEK17 § 13-15)', critical: true },
      { id: 'b5-4', text: 'Massen har herdet til anbefalt restfuktighet før membranen påføres' },
    ],
    cameraPos: [2.7, 2.0, 2.7],
    cameraTarget: [-0.2, 0.1, -0.2],
    hotspots: [
      {
        id: 'bhs-5-cable',
        label: 'Varmekabel & føler i K-rør',
        shortCode: 'E1',
        position: [0.35, 0.08, 0.35],
        cameraPos: [1.5, 1.15, 1.5],
        cameraTarget: [0.3, 0.05, 0.3],
        category: 'mep',
        title: 'Varmekabel (NEK 400) & utskiftbar gulvføler',
        summary: 'Legges av registrert elektriker med cc 100 mm og minst 50 mm avstand til sluk. Føleren legges i eget 16 mm K-rør så den enkelt kan skiftes ut.',
        specs: [
          { label: 'Effekt', value: '100–130 W/m² (30 mA jordfeilvern)' },
          { label: 'Overdekning', value: 'Min. 15–20 mm fiberarmert masse' },
          { label: 'Krav', value: 'Kun godkjent elektriker (FEK)' },
        ],
        tek17Code: 'NEK 400-701',
      },
      {
        id: 'bhs-5-slope',
        label: 'Fall 1:50 dusj + 25 mm dør',
        shortCode: 'F2',
        position: [-0.55, 0.08, -0.55],
        cameraPos: [0.85, 1.0, 0.85],
        cameraTarget: [-0.55, 0.05, -0.55],
        category: 'tek17',
        title: 'Dokumentert fall 1:50 mot sluk',
        summary: '20 mm fall per meter i dusjsonen (80 cm rundt sluk) og 10 mm/m på øvrig gulv sørger for at vannet aldri samler seg i dammer.',
        specs: [
          { label: 'Dusjsone', value: 'Min. 1:50 (20 mm/m)' },
          { label: 'Øvrig gulv', value: 'Min. 1:100 (10 mm/m)' },
          { label: 'Terskelhøyde', value: 'Min. 25 mm over topp sluk' },
        ],
        tek17Code: 'TEK17 § 13-15',
      },
    ],
  },

  {
    id: 6,
    title: 'Membran, slukmansjett, rørmansjetter & 25 mm oppkant',
    shortTitle: 'Membran & mansjetter',
    subtitle: 'SINTEF-godkjent membransystem, syrefast klemring, hjørnebånd og 25 mm terskeloppkant',
    responsibility: 'diy',
    responsibilityLabel: 'Gjør-det-selv mulig — men KRITISK (krever 100 % nøyaktighet & bilder!)',
    estimatedTime: '2 dager',
    curingTime: '4–12 t mellom strøk · 24 t før flis',
    description:
      'Dette er badets viktigste barriere mot vannskader! Bruk ALLTID et komplett, systemtestet membransystem fra ÉN produsent (primer + mansjetter + bånd + smøre-/banemembran med SINTEF Teknisk Godkjenning). Følg forbruket (kg/m²) nøye — for tynt strøk er den hyppigste årsaken til feil på uavhengig kontroll!',
    howToSteps: [
      'Støvsug alt støv og påfør systemprimer på gulv og våtsonevegger. La tørke helt.',
      'Lim/smør fast fiberremse og ferdige innvendige/utvendige hjørnebånd i ALLE overganger gulv/vegg og vertikale hjørner i våtsonen.',
      'Monter selvklebende rørmansjetter tett rundt samtlige veggbokser (dusj, servant, WC-rør) og trykk ut alle luftbobler i membranen.',
      'Lim slukmansjetten ned i slukskålen, skjær ut presist hull med produsentens slukmal/kniv (aldri større enn anvist!), og press ned den syrefaste klemringen til den sitter bom fast.',
      'Form/monter en vanntett oppkant ved dørterskelen (min. 25 mm over topp sluk) og før membranen helt opp til toppen av terskelkanten!',
      'Påfør minst 2–3 kryssende strøk smøremembran til spesifisert forbruk (~1,5 kg/m² = min. 1,0 mm tørr filmtykkelse). Ta nærbilder av sluk, mansjetter, terskel og tomt membran-spann som dokumentasjon!',
    ],
    tools: ['Langhåret malerull + pensel', 'Slukkniv / utskjæringsmal', 'Gummiskrape (til mansjetter)', 'Vekt / kontroll på kg/m²'],
    keyMetrics: [
      { label: 'Tørr filmtykkelse', value: 'Min. 1,0 mm (~1,5 kg/m²)' },
      { label: 'Terskeloppkant', value: 'Min. 25 mm over topp sluk' },
      { label: 'Systemkrav', value: '100 % samme produsent (SINTEF TG)' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 13-15',
        title: 'Vanntett sjikt (membran)',
        requirement: 'Gulv og vegger i våtsone skal ha vanntett sjikt med dokumenterte mansjetter i sluk og gjennomføringer. Alle gjennomføringer skal være tette.',
        standard: 'BVN 32.200 · SINTEF TG',
      },
      {
        code: 'SAK10 § 14-2',
        title: 'Uavhengig kontroll av våtrom',
        requirement: 'Ved nybygg (tiltaksklasse 1) er uavhengig kontroll av membran, slukmansjett og fall obligatorisk før flislegging!',
      },
    ],
    materials: [
      { item: 'Smøremembran (eller banemembran)', dimension: 'SINTEF TG (f.eks. Hey’di K10 / Litex / Protan)', fastener: '2–3 kryssende strøk (våt-i-tørr)', spacing: 'Hele gulv + alle våtsoner (min. 100 cm ut fra dusj)' },
      { item: 'Slukmansjett + klemring', dimension: '400×400 mm butyl/elastomer + syrefast ring', fastener: 'Fastklemt mekanisk i slukhus', spacing: '1 stk per sluk (skjæres med mal)' },
      { item: 'Rørmansjetter & hjørnebånd', dimension: 'Elastiske mansjetter Ø15–110 + 120 mm bånd', fastener: 'Mettes vått-i-vått i membran', spacing: 'Alle hjørner, skjøter og rør' },
    ],
    commonMistakes: [
      'Blande membran fra én produsent og slukmansjett fra en annen — mister SINTEF Teknisk Godkjenning umiddelbart.',
      'Skjære for stort hull i slukmansjetten slik at klemringen ikke får tak i gummien rundt hele kanten.',
      'For tynt strøk membran (mange bruker bare 0,6 kg/m² i stedet for 1,5 kg/m² — vei spannet før og etter!).',
    ],
    checklist: [
      { id: 'b6-1', text: 'Alle komponenter (primer, bånd, mansjetter, membran) er fra samme SINTEF-godkjente system', critical: true },
      { id: 'b6-2', text: 'Slukmansjett sitter helt glatt uten folder og er fastklemt med syrefast klemring', critical: true },
      { id: 'b6-3', text: 'Rørmansjetter sitter 100 % tett rundt samtlige veggbokser og avløpsrør', critical: true },
      { id: 'b6-4', text: 'Vanntett oppkant ved dør er ≥ 25 mm over topp sluk, og uavhengig kontroll/bilder er sikret', critical: true },
    ],
    cameraPos: [2.5, 1.9, 2.5],
    cameraTarget: [-0.3, 0.4, -0.3],
    hotspots: [
      {
        id: 'bhs-6-drain',
        label: 'Klemring & slukmansjett',
        shortCode: 'M1',
        position: [-0.65, 0.08, -0.65],
        cameraPos: [0.35, 0.75, 0.35],
        cameraTarget: [-0.65, 0.06, -0.65],
        category: 'membrane',
        title: 'Slukmansjett låst med syrefast klemring',
        summary: 'Skjæres ut med spesiell mal slik at mansjetten følger ned langs veggen i slukskålen og klemmes 100 % vanntett av klemringen.',
        specs: [
          { label: 'Forbruk membran', value: '≥ 1,5 kg/m² (min. 1,0 mm tørr)' },
          { label: 'Klemring', value: 'Syrefast stål (må klikke/skrus fast)' },
          { label: 'Krav', value: 'Fotograferes før flislegging!' },
        ],
        tek17Code: 'TEK17 § 13-15 · SAK10',
      },
      {
        id: 'bhs-6-pipes',
        label: 'Rørmansjetter på veggbokser',
        shortCode: 'M2',
        position: [-0.65, 1.1, -1.04],
        cameraPos: [-0.35, 1.2, 0.25],
        cameraTarget: [-0.65, 1.1, -1.04],
        category: 'membrane',
        title: 'Tette rørmansjetter (dusj & servant)',
        summary: 'Elastiske mansjetter bakes vått-i-vått inn i membranen og tetter den mest utsatte sonen i hele dusjen — der vann treffer dusjarmaturet.',
        specs: [
          { label: 'Montering', value: 'Vått-i-vått i første membranstrøk' },
          { label: 'Dekning', value: 'Overmales med 2 ekstra strøk' },
          { label: 'Regel', value: 'Null luftbobler eller rynker' },
        ],
        tek17Code: 'BVN 32.200',
      },
      {
        id: 'bhs-6-curb',
        label: '25 mm vanntett oppkant ved dør',
        shortCode: 'M3',
        position: [0.25, 0.1, 1.12],
        cameraPos: [1.1, 0.85, 2.2],
        cameraTarget: [0.25, 0.08, 1.12],
        category: 'tek17',
        title: '25 mm oppkant ved baderomsdør',
        summary: 'Membranen brettes helt opp på baksiden av terskelen til minst 25 mm over sluknivået, så badet fungerer som et tett basseng ved tett sluk.',
        specs: [
          { label: 'Minimum høyde', value: '≥ 25 mm over topp sluk' },
          { label: 'Utførelse', value: 'Hjørnebånd + membran til topp terskel' },
        ],
        tek17Code: 'TEK17 § 13-15',
      },
    ],
  },

  {
    id: 7,
    title: 'Flislegging gulv & vegg — limkam, 100 % dekning & fug',
    shortTitle: 'Flislegging & fuging',
    subtitle: 'C2TE S1 fleksibelt lim, mosaikk/kuvertkutt i 1:50 dusjfall, 60×60 veggflis og sementfug',
    responsibility: 'diy',
    responsibilityLabel: 'Gjør-det-selv OK (krever tålmodighet & krysslaser)',
    estimatedTime: '3–4 dager',
    curingTime: '24 t etter liming · 24 t etter fuging',
    description:
      'Nå tar badet form! Bruk fleksibelt sementbasert flislim klasse C2TE S1. På store fliser (> 30×30) og ALLTID i dusjsonen skal du dobbeltlime (smøre tynt lag på flisens bakside i tillegg til limkam på underlaget) for å oppnå 100 % limdekning uten hulrom som samler vann. I selve dusjfallet (1:50) bruker du enten mosaikk (5×5 / 10×10) eller kuvertkappede diagonal-fliser slik at fallet følges uten skarpe kanter.',
    howToSteps: [
      'Planlegg flisinndelingen med laser så du unngår smale flisstriper (< 1/3 flisbredde) i hjørner, ved dør eller opp mot tak.',
      'Start på vegg på 2. flisrad (hviler på en rett aluminiums-rettholt skrudd MIDLERTIDIG utenfor våtsone / støttet på klosser — aldri skru gjennom membran i dusj!).',
      'Påfør C2TE S1 lim med 8–10 mm tannsparkel i rette parallelle spor + tynn baksidesmøring på store fliser. Bruk 2 mm fliskryss og nivelleringskiler.',
      'Legg gulvflis (sklisikker klasse R10) med 10–12 mm tannsparkel og 100 % limdekning. Legg 5×5 / 10×10 mosaikk (eller kuvertkappede fliser) i dusjsonen rundt slukrammen.',
      'Legg nederste veggflisrad til slutt tilpasset fallet på gulvet (la 3–4 mm åpen fuge mot gulv til silikon!).',
      'Fug alle flate fuger med vannavvisende fugemasse (CG2WA) etter 24 t. La ALLE innvendige hjørner og gulv/vegg-overgangen stå ÅPNE og rene for silikon i steg 8!',
    ],
    tools: ['Fliskutter 70 cm + vinkelsliper m/diamantblad', 'Tannsparkel 8 mm & 10 mm', 'Nivelleringssystem + 2 mm kryss', 'Fugebrett + vaskesvamp'],
    keyMetrics: [
      { label: 'Flislim kvalitet', value: 'C2TE S1 (fleksibelt)' },
      { label: 'Limdekning dusj/gulv', value: '100 % (dobbeltliming!)' },
      { label: 'Sklisikkerhet gulvflis', value: 'Klasse R10 / B i våtsone' },
    ],
    tek17Refs: [
      {
        code: 'BVN 44.100',
        title: 'Flislegging i våtrom',
        requirement: 'I våtsone og på gulv skal det være 100 % limdekning (ingen luftlommer under flis som kan samle vann og gi frost-/kalkutslag).',
      },
      {
        code: 'TEK17 § 12-1 / § 13-15',
        title: 'Gulv og overflater (sklisikkerhet)',
        requirement: 'Gulv i dusjsone skal ha tilstrekkelig sklisikker overflate i våt tilstand (anbefalt DIN 51097 klasse B / R10 eller små fliser med mye fug).',
        standard: 'BVN 44.100',
      },
    ],
    materials: [
      { item: 'Fleksibelt flislim', dimension: 'C2TE S1 (støvredusert, fiberforsterket)', fastener: '8–10 mm vegg · 10–12 mm gulv + dobbeltlim', spacing: '100 % dekning på gulv og dusj' },
      { item: 'Keramiske fliser (Porcellanato)', dimension: '60×60 cm vegg · 30×30 / 10×10 dusj (R10)', fastener: 'Nivelleringskiler + 2 mm fliskryss', spacing: '2–3 mm fug · 4 mm bevegelsesfuge i hjørner' },
      { item: 'Sementbasert fugemasse', dimension: 'CG2WA (vann- og smussavvisende)', fastener: 'Påføres diagonalt med gummifugebrett', spacing: 'Kun i flate fuger — IKKE i hjørner!' },
    ],
    commonMistakes: [
      'Skru anleggslist/rettholt gjennom membranen i dusjen for å støtte første flisrad — punkterer membranen!',
      'Fuge med hard sementfug i overgangen mellom gulv og vegg og i hjørnene — sprekker garantert første vinter.',
      'Prøve å legge stive 60×60 fliser direkte over 1:50 skålfall rundt sluk uten å kuvertkappe — gir farlige skarpe fliskanter («tannkanter»).',
    ],
    checklist: [
      { id: 'b7-1', text: 'Prøveløftet en gulvflis underveis for å verifisere 100 % limdekning (dobbeltliming)', critical: true },
      { id: 'b7-2', text: 'Slukrammen sitter i perfekt plan med dusjflisene (1–2 mm under flistopp så vann renner rett ned)', critical: true },
      { id: 'b7-3', text: 'Alle innvendige hjørner og overgang gulv/vegg er skrapet helt rene for lim og sementfug før silikon', critical: true },
      { id: 'b7-4', text: 'Rette linjer og jevne 2 mm fuger over alle flater' },
    ],
    cameraPos: [2.6, 1.9, 2.6],
    cameraTarget: [-0.2, 0.7, -0.2],
    hotspots: [
      {
        id: 'bhs-7-mosaic',
        label: 'Mosaikk / kuvertkutt i 1:50 fall',
        shortCode: 'T1',
        position: [-0.65, 0.14, -0.65],
        cameraPos: [0.55, 0.9, 0.55],
        cameraTarget: [-0.65, 0.12, -0.65],
        category: 'structure',
        title: '10×10 dusjflis / mosaikk i 1:50 fall',
        summary: 'Små fliser (eller diagonalt kuvertkappede fliser) følger 1:50-fallet sømløst inn mot den syrefaste slukristen, samtidig som flere fuger gir bedre sklisikkerhet.',
        specs: [
          { label: 'Lim', value: 'C2TE S1 · 100 % dobbeltliming' },
          { label: 'Sklisikkerhet', value: 'R10 / sklisikker overflate' },
          { label: 'Fug', value: '2 mm CG2WA vannavvisende' },
        ],
        tek17Code: 'BVN 44.100 · § 12-1',
      },
    ],
  },

  {
    id: 8,
    title: 'Våtromssilikon, slukrist, våtromshimling & avtrekk',
    shortTitle: 'Silikon & våtromshimling',
    subtitle: 'Elastisk silikon i alle hjørner, BVN våtromsmaling i tak og Ø125 avtrekksventil (≥ 54 m³/t)',
    responsibility: 'diy',
    responsibilityLabel: 'Gjør-det-selv OK (nøyaktig fugearbeid)',
    estimatedTime: '1 dag',
    curingTime: '24 t herding på silikon før dusjing',
    description:
      'Alle bevegelsesfuger — det vil si alle hjørner vegg/vegg og hele overgangen gulv/vegg — fuges nå med muggresistent våtromssilikon i samme farge som sementfugen. Taket (våtromsgips) sparkles med våtromssparkel og males med et godkjent våtromsmalingssystem (glans ≥ 20), og ventilasjonsventilen i taket kobles til balansert avtrekk (min. 54 m³/t forsert på bad).',
    howToSteps: [
      'Støvsug og vask alle hjørnefuger med rødsprit/silikonrens så fugen er 100 % støv- og fettfri.',
      'Legg maskeringstape på begge sider ved behov, legg en jevn streng muggresistent våtromssilikon (f.eks. Mapei Mapesil AC / Casco) som fyller hele fugen.',
      'Spray forsiktig med mildt såpevann (eller glattemiddel) og dra av med en 6–8 mm silikon-fugekloss i én jevn bevegelse for sylskarp fuge.',
      'Klikk/skru på den syrefaste slukristen i flisrammen.',
      'Sparkle himling med våtromssparkel + papirremse, påfør våtromsgrunning og 2 strøk våtromsmaling (glans 20–25).',
      'Monter Ø125 mm justerbar avtrekksventil i himlingen (ikke rett over dusjhodet — plasser den slik at fuktig luft trekkes over hele rommet fra luftspalten under døren!).',
    ],
    tools: ['Fugepistol (god utveksling)', 'Silikon-glatteklosser (6/8 mm)', 'Sprayflaske m/såpevann', 'Malerull (himling)'],
    keyMetrics: [
      { label: 'Bevegelsesfuger', value: '100 % muggresistent våtromssilikon' },
      { label: 'Avtrekk bad (TEK17)', value: '≥ 54 m³/t forsert · ≥ 36 m³/t grunn' },
      { label: 'Våtromsmaling tak', value: 'BVN-system · glans ≥ 20' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 13-2',
        title: 'Ventilasjon på bad',
        requirement: 'Bad skal ha mekanisk avtrekk med grunnventilasjon ≥ 36 m³/t og forsert avtrekk ≥ 54 m³/t, samt luftspalte (10–15 mm) under baderomsdøren for tilluft.',
      },
      {
        code: 'BVN 44.100',
        title: 'Elastiske fuger',
        requirement: 'Alle overganger mellom ulike bygningsdeler (gulv/vegg, hjørner, rundt rør/terskel) skal fuges elastisk med sanitærsilikon.',
      },
    ],
    materials: [
      { item: 'Muggresistent våtromssilikon', dimension: '310 ml patron (matchende farge til fug)', fastener: 'Fugekloss 6–8 mm', spacing: 'Alle hjørner, gulv/vegg & terskel' },
      { item: 'Våtromsmaling himling', dimension: 'Våtromssparkel + grunning + 2× maling glans 20', fastener: 'Korthåret rull', spacing: 'Hele baderomshimlingen' },
      { item: 'Avtrekksventil tak', dimension: 'Ø125 mm lakkert stål (innregulerbar)', fastener: 'Bajonett/fjærfeste i kanaltilkobling', spacing: 'Koblet til balansert ventilasjon' },
    ],
    commonMistakes: [
      'Bruke akrylfugemasse i stedet for våtromssilikon — akryl løser seg opp i vann og mugner i løpet av måneder!',
      'Tette igjen med dørterskel uten luftspalte under døren — da klarer ikke avtrekksventilen å suge ut dusjdampen.',
      'Bruke vanlig matt takmaling (glans 02) på bad — flasser av ved høy dampbelastning.',
    ],
    checklist: [
      { id: 'b8-1', text: 'Samtlige hjørner og gulv/vegg-overganger er fuget med muggresistent våtromssilikon (null sprekker)', critical: true },
      { id: 'b8-2', text: 'Himling er malt med komplett BVN-godkjent våtromsmalingssystem' },
      { id: 'b8-3', text: 'Avtrekksventil Ø125 mm er montert og innregulert til ≥ 54 m³/t forsert avtrekk', critical: true },
    ],
    cameraPos: [2.6, 1.9, 2.7],
    cameraTarget: [-0.2, 0.9, -0.2],
    hotspots: [
      {
        id: 'bhs-8-silicone',
        label: 'Elastisk silikonfuge i hjørne',
        shortCode: 'SI',
        position: [-1.02, 0.5, -1.02],
        cameraPos: [0.35, 0.8, 0.35],
        cameraTarget: [-1.02, 0.5, -1.02],
        category: 'membrane',
        title: 'Muggresistent våtromssilikon (BVN)',
        summary: 'Tar opp naturlige bevegelser mellom gulv og vegg uten å sprekke. Bruk aldri hard sementfug eller akryl i hjørnene!',
        specs: [
          { label: 'Type', value: 'Sanitærsilikon m/sopphemmer' },
          { label: 'Bredde', value: '6–8 mm jevn profil' },
          { label: 'Herdetid', value: 'Min. 24 t før første dusj' },
        ],
        tek17Code: 'BVN 44.100',
      },
      {
        id: 'bhs-8-vent',
        label: 'Avtrekksventil (≥ 54 m³/t)',
        shortCode: 'AV',
        position: [0.0, 2.28, -0.35],
        cameraPos: [1.5, 1.85, 1.5],
        cameraTarget: [0.0, 2.25, -0.35],
        category: 'mep',
        title: 'Balansert avtrekksventil Ø125 mm',
        summary: 'Trekker fuktig luft raskt ut av badet. Krever 10–15 mm luftspalte under baderomsdøren for fri luftgjennomstrømning.',
        specs: [
          { label: 'Forsert avtrekk', value: 'Min. 54 m³/t (15 l/s)' },
          { label: 'Grunnventilasjon', value: 'Min. 36 m³/t (10 l/s)' },
          { label: 'Tilluftspalte dør', value: '10–15 mm under dørblad' },
        ],
        tek17Code: 'TEK17 § 13-2',
      },
    ],
  },

  {
    id: 9,
    title: 'Dusj, vegghengt WC, servant & IP44 elektro',
    shortTitle: 'Sanitær & IP44 elektro',
    subtitle: 'Tetting av hvert skruehull i membran, armaturer, sikkerhetsglass og NEK 400 sonekrav',
    responsibility: 'shared',
    responsibilityLabel: 'Rørlegger (armatur/WC) + Elektriker (IP44) + Gjør-det-selv (møbel)',
    estimatedTime: '1–2 dager',
    description:
      'Nå monteres dusjarmatur, herdet dusjvegg, vegghengt toalett, baderomsmøbel og IP44-belysning. Den gyldne regelen når du skal bore i ferdig flislagt våtsone: Fyll ALLTID hvert borehull rikelig med MS-polymer / våtromssilikon både FØR du trykker inn pluggen og FØR du skrur inn den rustfrie skruen — da forsegles membranen på nytt!',
    howToSteps: [
      'Rørlegger kutter veggboks-niplene til eksakt lengde, monterer tette pyntekragene m/silikon mot flis og skrur fast termostatisk dusjarmatur (cc 150 mm) + regndusj.',
      'Skal du bore for dusjvegg-profil (8 mm herdet sikkerhetsglass): Bor uten slagfunksjon med diamant-/flisbor, støvsug hullet, fyll helt opp med våtromssilikon/MS-polymer, dytt inn plugg, mer silikon, og skru fast med rustfri A4-skrue!',
      'Monter vegghengt WC på gjengestengene med lydisolerende skummatte bak skålen, trekk til med riktig moment, monter trykkplate og silikonér rundt (la 2 cm åpning i bunnen som lekkasjeindikator).',
      'Heng opp baderomsmøbel rett i 15 mm kryssfiner + spikerslag, koble servantarmatur og vannlås til Ø50 avløp.',
      'ELEKTRIKER monterer termostat (utenfor sone 2!), IP44 LED-speil/downlights, IP44 stikkontakt m/lokk (min. 60 cm utenfor dusj = utenfor sone 2) og tester 30 mA jordfeilautomat.',
    ],
    tools: ['Diamant flisbor (uten slag!)', 'Skiftenøkkel m/beskyttelseskjeft', 'Silikonpistol (MS-polymer)', 'Vater 60 cm'],
    keyMetrics: [
      { label: 'Skruehull i våtsone', value: 'Fylles m/silikon + rustfri A4-skrue' },
      { label: 'Dusjglass', value: 'Min. 6–8 mm herdet sikkerhetsglass' },
      { label: 'Stikkontakt avstand dusj', value: 'Min. 60 cm (utenfor sone 2 · IP44)' },
    ],
    tek17Refs: [
      {
        code: 'NEK 400-701',
        title: 'Elektriske soner på bad (Sone 0, 1, 2)',
        requirement: 'Sone 1 (dusj til 2,25 m): maks 12V SELV / IPX4. Sone 2 (60 cm utenfor dusj): IP44, ingen vanlig 230V stikkontakt! Alle kurser skal ha 30 mA jordfeilvern.',
      },
      {
        code: 'BVN 43.204',
        title: 'Hulltaking i ferdig våtrom',
        requirement: 'Unngå hull i våtsone der det er mulig (bruk limte profiler!). Hvis det må bores, skal skrue festes i treverk og forsegles med silikon/MS-polymer.',
      },
    ],
    materials: [
      { item: 'Dusjarmatur & dusjvegg', dimension: 'Termostat cc 150 + 8 mm herdet glass (90×200 cm)', fastener: 'Limt profil eller A4-skrue forseglet m/MS-polymer', spacing: 'H = 1100 mm armatur' },
      { item: 'Vegghengt WC + sete', dimension: 'Rimless porselen + lyddempingsmatte', fastener: '2× M12 gjengestang i sisterne', spacing: 'Sittehøyde 420–450 mm' },
      { item: 'Servantmøbel & speil', dimension: 'B 80–100 cm fuktbestandig + IP44 LED-speil', fastener: 'Rustfrie franske skruer i 15 mm kryssfiner', spacing: 'Servantkant H = 850 mm' },
    ],
    commonMistakes: [
      'Bruke slagfunksjon på boremaskinen i porselensflis — knuser flisen umiddelbart!',
      'Bore hull til dusjvegg eller såpehylle uten å fylle med våtromssilikon — vann trekker rett inn bak membranen ved hver dusj.',
      'Plassere 230V stikkontakt eller termostat nærmere enn 60 cm fra dusjsonen (ulovlig etter NEK 400).',
    ],
    checklist: [
      { id: 'b9-1', text: 'Alle skruehull i våtsone er forseglet med våtromssilikon/MS-polymer og rustfrie A4-skruer', critical: true },
      { id: 'b9-2', text: 'Alle vannkoblinger (dusj, servant, WC) sjekket for dråpelekkasje med tørkepapir under fullt trykk', critical: true },
      { id: 'b9-3', text: 'Alle 230V stikkontakter og brytere ligger utenfor NEK 400 Sone 1 og 2 (min. 60 cm fra dusj)', critical: true },
      { id: 'b9-4', text: 'Vegghengt WC har åpen lekkasjeindikator i bunn av kasse og bak skål' },
    ],
    cameraPos: [2.5, 1.8, 2.5],
    cameraTarget: [-0.2, 0.9, -0.2],
    hotspots: [
      {
        id: 'bhs-9-shower',
        label: 'Dusjarmatur & sikkerhetsglass',
        shortCode: 'DU',
        position: [-0.65, 1.15, -0.95],
        cameraPos: [0.55, 1.3, 0.55],
        cameraTarget: [-0.65, 1.15, -0.95],
        category: 'bolt',
        title: 'Dusjarmatur & 8 mm herdet dusjvegg',
        summary: 'Skruer som må gjennom flis i våtsone fylles alltid rikelig med MS-polymer/våtromssilikon før plugg og rustfri A4-skrue settes inn.',
        specs: [
          { label: 'Armatur', value: 'Termostat cc 150 mm · H = 1100 mm' },
          { label: 'Glass', value: '8 mm herdet sikkerhetsglass (NS-EN 12150)' },
          { label: 'Forsegling', value: 'MS-polymer i alle borehull' },
        ],
        tek17Code: 'BVN 43.204 · § 12-17',
      },
      {
        id: 'bhs-9-vanity',
        label: 'Servant & IP44 el-sone',
        shortCode: 'EL',
        position: [0.64, 1.25, -0.98],
        cameraPos: [1.3, 1.45, 0.85],
        cameraTarget: [0.55, 1.2, -0.98],
        category: 'mep',
        title: 'Baderomsmøbel & IP44 belysning (NEK 400)',
        summary: 'LED-speil og stikkontakt ved servant holder trygg avstand (≥ 60 cm fra dusj = utenfor sone 2) og er sikret med 30 mA jordfeilautomat.',
        specs: [
          { label: 'Sone 2 grense', value: '60 cm utenfor dusjsone' },
          { label: 'Kapslingsgrad', value: 'Min. IP44 i våtsone/nær vann' },
          { label: 'Jordfeilvern', value: '30 mA på alle baderomskurser' },
        ],
        tek17Code: 'NEK 400-701',
      },
    ],
  },

  {
    id: 10,
    title: 'Sluttkontroll, vannprøve, tilgjengelighet & FDV-perm',
    shortTitle: 'Vannprøve & FDV',
    subtitle: '5 L vannprøve på fall, Ø 1500 mm snusirkel (§ 12-9), luftspalte under dør og dokumentasjon',
    responsibility: 'shared',
    responsibilityLabel: 'Sluttkontroll + Uavhengig kontroll (SAK10) & Samsvarserklæringer',
    estimatedTime: '2–3 timer',
    description:
      'Gratulerer — badet er ferdig! Før du tar det i bruk skal du gjennomføre en systematisk sluttkontroll og samle all dokumentasjon i Boligmappa / FDV-permen. Dokumentasjonen er gull verdt både ved kommunal ferdigattest, forsikringssaker og fremtidig boligsalg!',
    howToSteps: [
      'Utfør vannprøve: Hell en 5-liters bøtte vann i dusjsonen og rundt på gulvet — sjekk at alt renner jevnt til sluket uten stående vanndammer (maks 2 mm avvik).',
      'Test overløpet i fordelerskapet: Hell 1 dl vann i bunnpannen på rør-i-rør-skapet og bekreft at det renner raskt og synlig ut på badegulvet!',
      'Verifiser TEK17 § 12-9 & § 12-13 tilgjengelighet: Mål at det finnes Ø 1500 mm fri snusirkel på gulvet, 900 mm plass ved WC og fri døråpning ≥ 800 mm (M9-dør).',
      'Sjekk ventilasjon: Hold et stykke toalettpapir inntil avtrekksventilen (skal suges tydelig fast!) og mål 10–15 mm luftspalte under lukket baderomsdør.',
      'Samle komplett FDV-mappe: Bildeserie av stendere/rør/membran/sluk, datablad på membran/flislim, rørleggers samsvarserklæring, elektrikerens NEK 400 samsvarserklæring og signert uavhengig kontroll (SAK10).',
    ],
    tools: ['5 L bøtte med vann', 'Rettholt / klinkekule (falltest)', 'Tommestokk (1500 mm snusirkel)', 'Boligmappa.no / FDV-perm'],
    keyMetrics: [
      { label: 'Snusirkel hovedbad', value: 'Ø 1500 mm fri gulvflate (§ 12-9)' },
      { label: 'Luftspalte under dør', value: '10–15 mm (for avtrekk ≥ 54 m³/t)' },
      { label: 'Dokumentasjon', value: 'Bilder + El-samsvar + VVS + SAK10' },
    ],
    tek17Refs: [
      {
        code: 'TEK17 § 12-9',
        title: 'Tilgjengelig bad på inngangsplan',
        requirement: 'Minst 1500 mm fri snusirkel, trinnfri tilgang (maks 25 mm terskel), og sideplass ved toalett.',
      },
      {
        code: 'TEK17 § 4-1 & SAK10',
        title: 'FDV & uavhengig kontroll',
        requirement: 'Komplett dokumentasjon for forvaltning, drift og vedlikehold (inkl. produktdatablad på membran og samsvarserklæringer) skal overleveres.',
      },
    ],
    materials: [
      { item: 'FDV-dokumentasjon', dimension: 'Bildedokumentasjon + datablad (membran/sluk/rør)', fastener: 'Lagres i Boligmappa.no', spacing: 'Krav ved ferdigattest og salg' },
      { item: 'Samsvarserklæringer', dimension: 'Elektro (NEK 400) + Rørlegger + Uavh. kontroll', fastener: 'Signert av ansvarlig foretak', spacing: 'Arkiveres permanent' },
    ],
    commonMistakes: [
      'Glemme å ta bilder av slukmansjett og membran FØR flislegging — ved boligsalg kan takstmann gi TG2/TG3 bare på grunn av manglende dokumentasjon!',
      'Glemme å rengjøre slukets vannlås årlig i FDV-rutinen (tett hårsil er hovedårsaken til overfylt dusj).',
    ],
    checklist: [
      { id: 'b10-1', text: '5 L vannprøve bestått: alt vann renner raskt til sluk uten stående dammer', critical: true },
      { id: 'b10-2', text: 'Overløp fra rør-i-rør fordelerskap testet med vann og renner synlig ut til gulv med sluk', critical: true },
      { id: 'b10-3', text: 'Ø 1500 mm snusirkel (§ 12-9) og 10–15 mm luftspalte under dør verifisert' },
      { id: 'b10-4', text: 'Komplett FDV-dokumentasjon (bilder, datablad, el- & VVS-samsvar, SAK10) arkivert', critical: true },
    ],
    cameraPos: [2.9, 2.35, 2.9],
    cameraTarget: [-0.1, 0.6, -0.1],
    hotspots: [
      {
        id: 'bhs-10-circle',
        label: 'Ø 1500 mm snusirkel (§ 12-9)',
        shortCode: 'HC',
        position: [0.3, 0.16, 0.3],
        cameraPos: [2.1, 2.2, 2.1],
        cameraTarget: [0.25, 0.15, 0.25],
        category: 'tek17',
        title: 'Tilgjengelig bad — Ø 1500 mm snusirkel',
        summary: 'Med dusjvegg som kan foldes inn mot vegg oppnås enkelt minst 1500 mm fri snuplass på et kompakt 2,40 × 2,40 m bad!',
        specs: [
          { label: 'Snusirkel', value: 'Ø 1500 mm fri gulvflate' },
          { label: 'Terskel', value: 'Maks 25 mm høyde (trinnfri)' },
          { label: 'Luftspalte dør', value: '10–15 mm for balansert avtrekk' },
        ],
        tek17Code: 'TEK17 § 12-9 · § 13-2',
      },
    ],
  },
];
