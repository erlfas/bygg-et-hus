# TEK17 Husguide 3D — Komplett byggeguide for norsk enebolig

En interaktiv 3D-webapplikasjon som viser hvordan en moderne norsk enebolig i 1,5 etasjer bygges steg for steg i henhold til **TEK17**, **Byggforsk-serien (SINTEF)**, **Byggebransjens våtromsnorm (BVN)**, **NEK 400** og **NEK 399**.

**Live demo:** https://bygg-et-hus.netlify.app/

---

## Hovedfunksjoner

- **4 interaktive 3D-moduser:**
  - **3D Hus (16 steg):** Fullstendig byggeprosess fra utgraving og drenering til ferdigstilt hus, trykktest (Blower Door) og tilgjengelighet (Ø 1500 mm snusirkler).
  - **Bad & VVS (10 steg):** Detaljert våtromsoppbygging i kronologisk BVN-rekkefølge (fall, slukmansjett, 2-strøks membran, flislegging og sanitær).
  - **Gulvfall-sim (12 steg):** Interaktiv simulering av 1:50 og 1:100 gulvfall mot sluk med vannstrøm og kontroll.
  - **Makro (8 snitt):** 1:1 eksploderte detaljsnitt av kritiske knutepunkter (svillforankring, bjelkesko, takstol/spikerplate, vindusinnsetting m.m.).
- **Bit-for-bit bygging med animerte 3D-arbeidere:**
  - Riggede Blender-arbeidere følger en 4-stegs arbeidssyklus: *hente materiale ved stabel → bære emnet synlig inn på byggeplassen → plassere på plass → skru/spikre/mure* (L-element blokk for blokk, EPS plate for plate, stender for stender, roterende anker- og karmskruer, bjelkesko for bjelkesko, takstein, mønepanner og gulvflis for flis).
  - Vegg-sikker navigasjon hindrer arbeiderne i å gå gjennom vegger, og stillas/kjøretøy er plassert med realistiske klaringer.
- **Autentiske Blender 3D-modeller, sanntids GPU-grafikk & kuraterte PBR-teksturer:**
  - Komplett 4-akslet **betongpumpebil** (Steg 3) og 4-akslet **mobilkran** (Steg 8), rigget arbeidermodell og nordiske gran- og bjørketrær generert via headless Blender-skript.
  - Eget bibliotek med dommer-utvalgte, sømløse fototeksturer og OpenGL tangent-space normal maps (`*_normal.png`) i `public/textures/preferred/`, kombinert med 2D/3D prosedural støy, fysisk subsurface scattering (SSS), 75 000 GPU-instansierte 3D-gressstrå, koherent GPU-vertexvind, skogsdam med Gerstner-bølger, kaustikk og sanntids planare refleksjoner, GPU-partikkelinsekter, 16-bit HDR emissive bloom og tynnlinse bokeh dybdeskarphet (Depth of Field).
  - Se fullstendig teknisk dokumentasjon i **[docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md](docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md)**.
- **Interaktive verktøy & fri vandring i 3D-scenen:**
  - Gå fritt rundt i terrenget med **piltastene (`↑ ↓ ← →`, `Shift` for raskere tempo)** eller hopp rett til skogsdammen med **`Dam`-knappen (`P`)**.
  - Snittvisning (cutaway), lagkontroll (terreng, grunnmur, membraner, bindingsverk, beslag, klimaskall, teknisk, interiør), CAD-mål, «Kun nytt»-fokus, dagslys/kveldslys, klimasonevelger (snølast/frostfri dybde/U-verdikrav), TEK17-kalkulator og sjekklister.
  - Responsiv layout for både desktop og mobil.

---

## De 16 byggefasene

| Fase | Steg | Innhold & standarder |
|---|---|---|
| **1. Grunn** | 1 | Utgraving, salingsbukker, fiberduk, Ø110 drenering, sandfangkum, bakkekran, jordingsring og 200 mm pukk (TEK17 § 13-11 / Byggforsk 514.221) |
| | 2 | 28 L-element-blokker, knotteplast m/topplist, 250 mm EPS + frostsikringsvinger, radonbrønn og 0,40 mm HDPE radonsperre (TEK17 § 13-5 / Byggforsk 520.706) |
| | 3 | Ø12 kantbjelkearmering m/bøyler, K131 armeringsnett på stoler, 17 PEX-gulvvarmesløyfer m/6-bar trykktest og B30 betongstøp med betongpumpebil (TEK17 § 10-2) |
| **2. Råbygg** | 4 | EPDM svillmembran + dobbel lufttetting, impregnert 48×198 bunnsvill og 38 M12×180 ekspansjonsbolter (Byggforsk 523.251) |
| | 5 | Bindingsverk 1. etasje cc 600, utvekslinger, innervegger m/EPDM lydpakning og spikerslag i bad (Byggforsk 524.215) |
| | 6 | HUP 100×100 stålsøyler, HEB 200 stålbjelke m/treinnlegg & M12-bolter, 48×223 bjelkelag, bjelkesko, vindforankringsbånd og 22 mm gulvspon (Byggforsk 522.351) |
| | 7 | Midlertidig HMS-trapperekkverk (Arbeidstilsynet § 17-10), knevegger 2. etasje og 34° gavltrekant m/rømningsvindu |
| | 8 | 17 W-takstoler heist med komplett mobilkran, vinkelbeslag, hanebjelkeavstivning, gavlutstikk og kryssavstivning (Byggforsk 525.106) |
| **3. Klimaskall** | 9 | Diffusjonsåpent undertak, sløyfer, lekter, dobbelkrum betongtakstein, mønepanner, takrenner, snøfangere (sør & nord), takstige m/feiebro-rekkverk og EN 795-fester (TEK17 § 10-3 / Byggforsk 544.103) |
| | 10 | GU-X vindsperre m/skjøte-, hjørne- og gavlteip, musebånd, krysslekting, stående kledning, hjørnekasser og nedløp m/løvutskiller (Byggforsk 542.101) |
| | 11 | Vinduer (bæreklosser → karm → 4 karmskruer → dytteull → vind-/dampsperreteip → 15° vannbrett & gerikter) og ytterdør m/HC-terskel (Byggforsk 523.701) |
| | 12 | 200+350 mm mineralull, lufttett PE-dampsperre, 48×48 installasjonssjikt og hevet kaldlofts-gangbro (TEK17 § 14-3 / Byggforsk 525.106) |
| **4. Teknisk & Innredning** | 13 | Balansert ventilasjon m/kondensavløp, 200 L bereder m/sikkerhetsventil, ekspansjonskar, Waterguard, radonvifte på kaldloft, dampsperremansjetter, varmepumpe m/snøskjerm, sikringsskap, NEK 399-tilknytningsskap og EL-anlegg (NEK 400 / NEK 399) |
| | 14 | Komplett våtrom/bad i BVN-kronologi: våtromsgips, fallstøp, slukmansjett, 2-strøks membran, vegg- og 16 gulvfliser, silikonfuger, limt dusjvegg-bunnlist, flislister og sanitær (BVN 41.201) |
| | 15 | 1-stavs eikeparkett, gipsplater, R30 søyleinnkassing, elementpipe m/pipehatt og feieluker, vedovn, komfyrvakt, lekkasjebakke, 6 kg brannslukningsapparat, loftslukekarm og trapp m/kontrast-trappeneser (TEK17 § 11-4, § 11-16, § 12-14) |
| | 16 | Tilbakefylling m/fall, HC-rampe 1:15, baldakin m/forkantrenne, øst-terrasse m/rekkverk, brannstiger på begge gavler, Blower Door-test og Ø 1500 mm tilgjengelighetssirkler |

---

## Teknologistakk

- **Frontend:** React 18, TypeScript 5, Vite 5, Tailwind CSS 3, Lucide Icons
- **3D-motor:** Three.js, `@react-three/fiber`, `@react-three/drei`
- **3D-assets & teksturer:** Blender 5.3 (headless Python-pipeline til `.glb`) + kuratert PBR-teksturbibliotek

---

## Prosjektstruktur

```text
├── docs/
│   └── GRAPHICS_AND_SIMULATION_TECHNIQUES.md  # Detaljert teknisk referanse for alle 3D-shadere, post-prosessering & fysikk
├── public/
│   ├── models/                    # Eksporterte Blender GLB-modeller (arbeider, gran, bjørk, mobilkran, betongpumpebil)
│   └── textures/
│       └── preferred/             # Dommer-valgte PBR-fototeksturer + *_normal.png + manifest.json
├── scripts/
│   ├── run-tests.mjs              # esbuild + Node test-runner for alle 15 testsuiter
│   └── blender/
│       ├── generate_assets.py     # Genererer worker_rigged.glb, nordic_spruce.glb og nordic_birch.glb
│       ├── generate_crane.py      # Genererer mobile_crane.glb og concrete_pump_truck.glb
│       └── generate_normal_maps.py # Baker OpenGL tangent-space normal maps
├── tests/                         # 16 automatiserte testsuiter (60 enhets-, GLSL-, fysikk- og regresjonstester)
└── src/
    ├── components/
    │   ├── three/
    │   │   ├── steps/             # FoundationSteps, FramingSteps, EnvelopeSteps, SystemsAndInteriorSteps
    │   │   ├── DepthOfFieldPass.ts
    │   │   ├── EmissiveBloomPostProcessing.tsx
    │   │   ├── GpuInsects3D.tsx
    │   │   ├── InstancedGrass3D.tsx
    │   │   ├── NordicAtmosphericSky.tsx
    │   │   ├── NordicGardenPond3D.tsx
    │   │   ├── NordicSiteEnvironment.tsx
    │   │   ├── proceduralNoise.ts
    │   │   ├── subsurfaceScattering.ts
    │   │   ├── vertexWind.ts
    │   │   ├── keyboardWalkNavigation.ts
    │   │   ├── BuildSequencePrimitives.tsx
    │   │   ├── ConstructionWorker3D.tsx
    │   │   ├── GlbWorkerModel.tsx
    │   │   ├── HouseModel.tsx
    │   │   ├── SiteProps3D.tsx
    │   │   ├── materials.ts
    │   │   └── workerNavigation.ts
    │   └── ui/                    # Sidebar, InspectorPanel, BottomTimeline, ViewportControls, kalkulator
    ├── data/                      # tek17Steps, stepMicroPhases, materialDepots, workerBuildTracks, climateZones
    └── types/                     # TypeScript-typer for TEK17-data og lagvisning
```

---

## Kom i gang lokalt

### Forutsetninger
- Node.js 18+ og npm
- *(Valgfritt)* Blender 5.x dersom du ønsker å regenerere `.glb`-modellene fra Python-skriptene

### Installasjon og kjøring

```bash
# 1. Installer avhengigheter
npm install

# 2. Start lokal utviklingsserver (http://localhost:5173)
npm run dev

# 3. Kjør hele anti-regresjonspakken (16 suiter / 60 tester: GLSL-validering, shadere, fysikk, kollisjon, GLB-assets & dokumentasjonssynk)
npm test

# 4. Dyp kollisjons-stresstest (> 325 000 simulerte rammer over alle 16 steg) + full typesjekk
npm run test:deep
npm run typecheck

# 5. TypeScript-sjekk og produksjonsbygg
npm run build

# 6. Forhåndsvis produksjonsbygget lokalt
npm run preview
```

### Regenerere 3D-modeller i Blender (valgfritt)

```powershell
# Arbeider, nordisk gran og bjørk
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender/generate_assets.py -- --out public/models

# Komplett mobilkran og betongpumpebil
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender/generate_crane.py -- --out public/models
```

---

## Beskyttelse mot regresjoner (Testing & Dokumentasjon)

Alle 3D-grafikk-, shader-, post-prosesserings-, navigasjons- og TEK17-teknikker er låst mot utilsiktede regresjoner gjennom både automatiserte tester (`tests/`) og levende dokumentasjon (`docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md`):

- **Statisk GLSL- og ShaderChunk-validering (`tests/pipelineIntegrationGuards.test.ts`):** Kompilerer og ekspanderer alle 18 egendefinerte og sammensatte (`onBeforeCompile`) vertex- og fragment-shadere mot Three.js `ShaderChunk`, verifiserer balanserte klammer/parenteser, sjekker mot dupliserte `uniform`/`varying`-deklarasjoner og håndhever nøyaktig lineær HDR post-prosesseringsrekkefølge (`4× MSAA Depth Capture → Soft-Knee Bloom → Vogel-Disk Bokeh DoF → ACES OutputPass`).
- **CPU/GPU-speilede fysikk- og optikktester:** Verifiserer periodisk 2D/3D støy, Scharr normal maps, Subsurface Scattering, 75 000 instansierte gressstrå, vertexvind + 4K skyggesynk, Gerstner-bølger, kaustikk-avgrensning, planare refleksjoner med Lengyel skrått klippeplan, 640 GPU-partikkelinsekter, piltast-vandring i terrenget og null vegg-/arbeiderkollisjoner.
- **Levende dokumentasjonsvakt:** `npm test` feiler automatisk dersom en teknikk fjernes fra `docs/GRAPHICS_AND_SIMULATION_TECHNIQUES.md`, dersom en filsti i dokumentasjonen blir utdatert, eller dersom en ny testsuite legges til uten å dokumenteres.

---

## Deploy

Prosjektet er konfigurert for statisk produksjonsbygg med Vite (`dist/`) og deployer automatisk fra `main` til **Netlify** (`npm run build`, publish directory: `dist`).
