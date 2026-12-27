# Egne 3D-bygningsarbeidere (.glb)

Appen har innebygd støtte for egne riggede `.glb`-karakterer fra f.eks. **Meshy.ai**, **Tripo3D**, **Rodin** eller **Adobe Mixamo**.

## Slik legger du inn egne 3D-arbeidere:
1. Legg `.glb`-filen i denne mappen (`public/models/`), for eksempel `tomrer.glb` eller `elektriker.glb`.
2. Oppdater `manifest.json` i denne mappen:
```json
{
  "models": {
    "tomrer": "tomrer.glb",
    "elektriker": "elektriker.glb",
    "rorlegger": "rorlegger.glb",
    "flislegger": "flislegger.glb",
    "betong": "betong.glb",
    "kontrollor": "kontrollor.glb"
  }
}
```
3. Du kan også sette `"default": "worker.glb"` for å bruke én felles modell for alle faggrupper.
4. Last inn nettleseren på nytt — appen laster automatisk `.glb`-modellen og spiller av `Walk`/`Kneel`/`Work`/`Idle`-animasjoner hvis de finnes i filen!
