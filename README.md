# ImpulsoClaro

Planificador inteligente anti-fricción para mentes con TDAH, rutinas flexibles, acompañamiento emocional diario, galleta de la fortuna y enrutamiento inteligente con Gemini API (`@google/genai`), preparado para web, PWA, Android e iOS con Capacitor.

## Estructura del proyecto

- `src/`: Aplicación web en TypeScript + Vanilla CSS (`todayView`, `agendaView`, `routinesView`, `wellbeingView`, `focusModal`, `settingsModal`).
- `server/`: Backend opcional en Express (`POST /api/gemini/test`, `POST /api/gemini/route`, `GET/PUT /api/sync/:workspaceId`). En móvil autónomo con Capacitor, la app llama directamente a `https://generativelanguage.googleapis.com/v1/interactions` con la API Key guardada en el dispositivo.
- `android/` y `ios/`: Proyectos nativos generados con Capacitor 9 (`com.impulsoclaro.app`).
- `.github/workflows/build-mobile.yml`: Workflow de GitHub Actions que ejecuta pruebas y genera instaladores de Android e iOS en cada push a `main`.

## Desarrollo local

```bash
npm install
npm test
npm run dev
```

Para compilar la versión de producción y sincronizar con Capacitor:

```bash
npm run cap:sync
```

Si despliegas un backend remoto para sincronización entre dispositivos, define `VITE_API_BASE_URL=https://tu-servidor.com` antes de `npm run build`.

## Descargar en Android desde GitHub Actions

1. Abre la pestaña **Actions** de este repositorio en GitHub.
2. Entra en la ejecución más reciente de **Compilar ImpulsoClaro (Android e iOS)**.
3. En la sección **Artifacts**, descarga **ImpulsoClaro-Android-APK-Debug**.
4. Descomprime el archivo y abre `app-debug.apk` en tu teléfono Android (aceptando instalar aplicaciones de este origen).

Para generar también un APK firmado en release, agrega en **Settings → Secrets and variables → Actions** los secretos `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`.

## Instalar en iPhone / iPad (iOS)

Apple exige firma criptográfica para instalar en iOS:
- **Con Mac y Xcode**: clona el repo, ejecuta `npm install && npm run cap:ios && npx cap open ios`, elige tu equipo en *Signing & Capabilities* y ejecuta en tu iPhone o sube a TestFlight.
- **Desde el artefacto de CI**: descarga `ImpulsoClaro-iOS-Unsigned` (`.ipa` sin firma) para firmarlo con tu certificado en AltStore, Sideloadly o Apple Developer.

## Seguridad

Nunca subas tu `GEMINI_API_KEY`, archivos `.env` ni keystores (`.keystore`, `.jks`) al repositorio. La clave ingresada dentro de la app se almacena únicamente de forma local en el dispositivo y no se exporta en los respaldos JSON.
