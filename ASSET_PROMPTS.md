# TEK17 Husguide 3D — Prompts for Fotorealistiske 3D-arbeidere & Teksturer

Denne guiden gir deg ferdige **copy-paste-prompts** for å generere referansebilder i **Gemini** (Imagen / Gemini bildegenerering på nett), konvertere arbeiderne til ekte riggede 3D-modeller i **Tripo3D.ai**, og lage sømløse teksturer til 3D-huset og badet.

---

## Del 1: Anbefalt arbeidsflyt (Gemini → Tripo3D.ai → Appen)

### Hvorfor denne arbeidsflyten fungerer så bra
- **Tripo3D.ai (Image-to-3D)** gir langt høyere kvalitet når det får et rent, skarpt referansebilde i **A-pose rett forfra** enn når du bare skriver tekst.
- **Viktigste gullregler for referansebildet fra Gemini:**
  1. **A-pose** (armene ca. 35–45° ut fra kroppen, bena lett fra hverandre, rett forfra).
  2. **Tomme hender!** Ikke ta med drill, hammer eller bøtte i bildet — ellers smelter verktøyet fast i låret/kroppen i 3D og ødelegger skjelett-riggingen. Verktøy fester vi i koden etterpå!
  3. **Ensfarget lys grå/hvit bakgrunn** uten skygger på gulvet og uten andre objekter.
  4. **Jevnt studiolys** (ingen dramatiske slagskygger — lyset beregnes live i Three.js).

### Eksportinnstillinger i Tripo3D.ai
1. Last opp referansebildet fra Gemini i **Tripo3D → Image to 3D**.
2. Velg **PBR Texture: ON** (gir både Albedo, Normal og Roughness innebygd i `.glb`-filen!).
3. Kjør **Auto-Rigging** i Tripo3D (velg humanoid/biped rig) — og legg gjerne på animasjoner (`Walk`, `Idle`, og ev. `Work`/`Kneel`), eller last opp u-animert rigget `.glb`/`.fbx` til **Adobe Mixamo** (gratis) for å legge på ekte motion-capture-animasjoner.
4. Eksporter som **`.glb`**:
   - **Polygoner:** `15 000 – 30 000` (holder glatt 60 FPS i nettleseren selv med 2–3 arbeidere samtidig).
   - **Tekstur oppløsning:** `1024×1024` eller `2048×2048`.
5. Legg filene i `public/models/` og oppdater `public/models/manifest.json`:

```json
{
  "models": {
    "tomrer": "tomrer.glb",
    "snekker": "tomrer.glb",
    "betong": "betong.glb",
    "rorlegger": "rorlegger.glb",
    "elektriker": "elektriker.glb",
    "flislegger": "flislegger.glb",
    "kontrollor": "kontrollor.glb"
  }
}
```
> **Tips:** Appen har allerede ferdig `.glb`-laster (`GlbWorkerModel.tsx`) som automatisk plukker opp filene du legger i `public/models/manifest.json`!

---

## Del 2: Gemini-prompts for alle 6 norske fagarbeidere

*(Promptene er skrevet på engelsk fordi bildegeneratoren gir betydelig renere A-pose, anatomi og skandinavisk arbeidstøy på engelsk.)*

### 1. Tømrer / Snekker — `tomrer.glb` (Lars & Eirik)
```text
Full-body 3D character turnaround reference sheet, single front view only, standing in a clean symmetrical A-pose with arms slightly raised at 40 degrees away from body, empty open hands wearing work gloves, feet slightly apart, facing straight forward toward camera. A realistic friendly Norwegian male carpenter in his 30s with short beard, wearing a white construction safety hardhat with orange Peltor ear defenders clipped to the sides, clear protective safety glasses, a modern hi-vis yellow Scandinavian work jacket with silver reflective stripes, dark charcoal Snickers-style carpenter work trousers with holster nail pockets and reinforced black knee pads, rugged dark leather safety boots. Stylized realism like The Sims 4 meets high-end architectural visualization. Solid plain light neutral gray studio background, completely flat even softbox lighting, no cast shadows, no props, no tools in hands, sharp full-body framing from helmet top to boot soles, 8k detail.
```

### 2. Betongarbeider — `betong.glb` (Sindre)
```text
Full-body 3D character reference, single front view only, standing in a symmetrical A-pose with arms 40 degrees away from torso, empty hands wearing sturdy work gloves, facing straight forward. A realistic Norwegian male concrete worker in his late 30s, wearing a yellow construction safety helmet with black ear defenders, clear safety glasses, a hi-vis orange heavy-duty Scandinavian work jacket with silver reflective bands, dark navy reinforced waterproof work trousers with knee pads, heavy-duty dark safety boots with light concrete dust on soles. Clean stylized realism suitable for 3D game asset conversion. Solid plain light neutral gray background, flat even studio lighting, no ground shadows, no props, no tools held, full body head-to-toe clearly visible, orthographic-like front camera.
```

### 3. Rørlegger (VVS) — `rorlegger.glb` (Håkon)
```text
Full-body 3D character reference, single front view only, standing in a symmetrical A-pose with arms 40 degrees away from torso, empty open hands wearing slim nitrile work gloves, facing straight forward. A realistic Norwegian male plumber (VVS technician) in his 30s, wearing a sky-blue safety hardhat, clear protective glasses, a crisp royal-blue Scandinavian craftsman jacket with subtle reflective piping, dark navy work pants with holster tool pockets and knee pads, dark work boots. Clean semi-realistic 3D character style like The Sims 4 / Construction Simulator. Plain solid light gray studio background, completely even diffuse studio lighting, zero cast shadows, no props or tools, entire body framed from head to toe.
```

### 4. Elektriker (NEK 400) — `elektriker.glb` (Maja)
```text
Full-body 3D character reference, single front view only, standing in a symmetrical A-pose with arms 40 degrees away from torso, empty open hands wearing insulated electrician gloves, facing straight forward. A realistic Norwegian female electrician in her early 30s with brown hair tied in a neat low ponytail visible behind the helmet, wearing a red safety hardhat, clear protective safety glasses, a modern red and charcoal Scandinavian electrician work jacket with silver reflective bands, black fitted craftsman work trousers with utility pockets and knee pads, black safety boots. Clean stylized realistic 3D game character look. Solid plain light gray background, flat even soft studio lighting, no shadows, no tools in hands, full body head-to-toe.
```

### 5. Flislegger / Murer (Våtrom) — `flislegger.glb` (Ingrid)
```text
Full-body 3D character reference, single front view only, standing in a symmetrical A-pose with arms 40 degrees away from torso, empty hands wearing protective work gloves, facing straight forward. A realistic Norwegian female tiler and wetroom specialist in her 30s with tied-back hair, wearing a green safety hardhat with ear defenders, clear safety glasses, a clean light-gray and white Scandinavian craftsman work shirt with reflective chest detail, dark navy work trousers with thick ergonomic gel knee pads, sturdy work shoes. Clean stylized realism for 3D modeling. Plain solid light gray background, flat even diffuse lighting, no cast shadows, no tools or props, full body completely visible from top of helmet to bottom of shoes.
```

### 6. Uavhengig Kontrollør / Byggeleder (SAK10) — `kontrollor.glb` (Kari)
```text
Full-body 3D character reference, single front view only, standing in a symmetrical A-pose with arms 40 degrees away from torso, empty open hands, facing straight forward. A realistic Norwegian female building inspector and structural engineer in her 40s, wearing a crisp white engineer safety hardhat, safety glasses, a neon-green hi-vis reflective safety vest worn neatly over a dark charcoal technical softshell jacket, dark slate outdoor work trousers, clean waterproof hiking-style safety boots. Modern architectural visualization / The Sims 4 realism. Plain solid light neutral gray background, flat even studio lighting, no cast shadows, no clipboard or props in hands, full body head-to-toe.
```

---

## Del 3: Bonus-prompts for realistiske 3D-rekvisitter (Gemini → Tripo3D)

Hvis du vil bytte ut noen av byggeplass-rekvisittene med fotorealistiske `.glb`-modeller også (lagres i `public/models/props/`):

### Kapp-/gjærsag på sammenleggbart sagbord
```text
Product photography of a modern blue and black sliding compound miter saw mounted on a folding steel sawhorse workbench stand, three-quarter angle view, isolated on a pure solid white background, crisp studio lighting, no shadows, sharp mechanical details, circular steel saw blade visible, ideal for 3D model generation.
```

### 360° Grønn Krysslaser på gult trefotstativ
```text
Product photography of a professional black and green 360-degree cross-line construction laser level mounted on a yellow aluminum surveyor tripod stand, isolated on a pure solid white background, clean even studio lighting, no shadows, crisp industrial product design for 3D asset generation.
```

### Batteridrevet slagtrekker / drill (18V)
```text
Clean studio product shot of a modern yellow and black 18V cordless impact driver drill with metal hex chuck and lithium battery pack, side three-quarter angle, isolated on a pure white background, even soft lighting, no cast shadows, crisp realistic details for Image-to-3D.
```

---

## Del 4: Gemini-prompts for sømløse 2K-teksturer (`public/textures/`)

> **Viktig:** Alle tekstur-prompts under er laget for å bli **sømløse (`seamless tileable`), sett 90° rett ovenfra (`orthographic top-down`), og uten retningsbestemte skygger (`flat diffuse lighting`)**.
>
> Legg bildene du liker i `public/textures/` (f.eks. `cladding.jpg`, `spruce.jpg`, `concrete.jpg`, `rooftile.jpg`, `bathtile.jpg`) — så kobler jeg dem rett inn i `materials.ts` og genererer matchende bump-/roughness-kart!

### 1. Norsk stående dobbeltfals-kledning (varm hvit/grå gran) — `cladding.jpg`
```text
Seamless tileable PBR albedo texture, strict 90-degree front orthographic view, classic Norwegian vertical double-rebated wooden exterior house cladding (dobbeltfals kledning) painted in warm Nordic off-white / light greige, subtle natural spruce wood grain showing through matte exterior paint, crisp vertical shadow grooves evenly spaced, flat overcast diffuse lighting, zero directional shadows, no perspective distortion, ultra sharp 4K architectural texture.
```

### 2. Konstruksjonsvirke C24 gran (stendere & takstoler) — `spruce.jpg`
```text
Seamless tileable PBR albedo texture, strict top-down orthographic view of planed Norwegian C24 construction spruce timber (gran konstruksjonsvirke), natural warm pale honey-blonde wood color, fine vertical wood grain fibers and occasional small tight knots, flat even diffuse studio lighting, no gloss glare, no perspective, crisp architectural material texture.
```

### 3. Trykkimpregnert bunnsvill (klasse AB) — `impregnated_wood.jpg`
```text
Seamless tileable PBR albedo texture, strict top-down orthographic view of Scandinavian pressure-treated pine timber (trykkimpregnert treverk klasse AB), authentic muted olive-greenish-brown wood tint, fine natural pine grain and subtle surface fibers, completely flat diffuse lighting, zero cast shadows, 4K realistic wood texture.
```

### 4. Stålglattet B30-betong (grunnmur & gulvplate) — `concrete.jpg`
```text
Seamless tileable PBR albedo texture, strict top-down orthographic view of smooth steel-troweled Nordic B30 structural concrete floor slab, natural medium cool gray concrete with subtle mottled trowel variations and tiny micro-pores, completely flat even lighting, no harsh shadows, no cracks, photorealistic architectural PBR base color.
```

### 5. Kapillærbrytende pukk 16–22 mm — `gravel.jpg`
```text
Seamless tileable PBR albedo texture, strict top-down orthographic view of washed Norwegian crushed granite gravel (pukk 16-22 mm), angular dark gray and blue-gray crushed stone fragments with clean void spaces and zero fine dust or sand, completely flat overcast diffuse lighting, no harsh shadows, ultra-detailed geological texture.
```

### 6. Dobbeltkrummet antrasitt betongtakstein — `rooftile.jpg`
```text
Seamless tileable PBR albedo texture, strict 90-degree top-down orthographic view of dark charcoal anthracite Norwegian double-curved concrete roof tiles (dobbeltkrummet betongtakstein) laid in neat overlapping rows, subtle matte granular concrete finish, even overcast diffuse daylight, zero strong directional shadows, crisp repeating architectural roof texture.
```

### 7. Mineralull / Glassull-isolasjon (Glava-stil) — `insulation.jpg`
```text
Seamless tileable PBR albedo texture, strict top-down orthographic view of dense yellow-gold fiberglass mineral wool thermal insulation batt (Norwegian Glava mineralull), fine intertwined fibrous woolly texture, completely flat even lighting, no shadows, realistic building material texture.
```

### 8. Nordisk 60×60 baderomsflis (matt porcellanato) — `bathtile.jpg`
```text
Seamless tileable PBR albedo texture, strict 90-degree top-down orthographic view of modern Scandinavian 60x60 cm matte light warm-gray stone-look porcelain bathroom tiles arranged in a precise 3x3 grid with thin 2 mm matching gray grout lines, subtle natural limestone veining, flat even studio lighting, no specular glare, photorealistic interior design texture.
```

### 9. 10×10 sklisikker dusjmosaikk — `shower_mosaic.jpg`
```text
Seamless tileable PBR albedo texture, strict 90-degree top-down orthographic view of matte slate-gray 10x10 cm anti-slip R10 porcelain shower floor mosaic tiles in a clean uniform grid with crisp 2 mm light gray grout lines, subtle stone grain, flat diffuse lighting, zero reflections, architectural bathroom texture.
```

### 10. Børstet varmforsinket stål (bolter, bjelkesko & beslag) — `galvanized_steel.jpg`
```text
Seamless tileable PBR albedo texture, strict top-down orthographic view of authentic hot-dip galvanized structural steel (varmforsinket stål Z275) with subtle crystalline zinc spangle pattern, light silver-gray metallic tone, completely flat even diffuse lighting, zero hot spots or glare, realistic metal material map.
```

---

## Del 5: Tips — Enda raskere fotorealisme for teksturer (Gratis CC0)
Hvis du vil ha **komplette 4-karts PBR-pakker** (Albedo + Normal + Roughness + Ambient Occlusion ferdig generert fra ekte foto-skanninger!) uten å måtte konvertere noe, er disse 100 % gratis uten konto:
- **AmbientCG.com** — søk f.eks. `Concrete034`, `Wood066`, `RoofingTiles010`, `Gravel023`, `Tiles074`, `Metal032` (last ned `1K-JPG` eller `2K-JPG`).
- **PolyHaven.com/textures** — utrolig realistisk treverk, betong og fliser.

Når du har lagt `.glb`-filer i `public/models/` og/eller teksturer i `public/textures/`, er det bare å gi meg beskjed — så kobler jeg dem rett inn i `materials.ts` og finjusterer skala, skygger og animasjoner for deg!
