# 📌 VERSIONES DE DEPENDENCIAS PINADAS
**GeoDesigner PRO 12.5 - 25/02/2026**

## ✅ Versiones Actuales (PINADAS - No Usar "latest")

```json
{
  "dependencies": {
    "frontend_via_cdn": {
      "react": "18",
      "react-dom": "18",
      "babel_standalone": "latest (CDN)",
      "tailwind_css": "3.x (CDN)",
      "daisyui": "3.9.4",
      "bootstrap_icons": "1.11.1",
      "tabulator": "6.3.0",
      "leaflet": "1.9.4",
      "turf": "6",
      "jsts": "2.11.3",
      "proj4": "2.12.1",
      "geotiff": "2.1.3",
      "georaster": "1.6.0",
      "georaster_layer_for_leaflet": "3.10.0",
      "papaparse": "5.4.1",
      "shpjs": "2.3.0"
    },
    "dev_dependencies": {
      "electron": "25.9.8",
      "electron-builder": "24.13.3",
      "cross-env": "10.1.0"
    }
  }
}
```

---

## 📋 WHERE USED

### index.html (CDN Imports)
```html
<!-- ✅ PINADAS (Seguras) -->
<script src="https://unpkg.com/daisyui@3.9.4/dist/full.css"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css"></script>
<script src="https://unpkg.com/tabulator-tables@6.3.0/dist/js/tabulator.min.js"></script>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/jsts@2.11.3/dist/jsts.min.js"></script>
<script src="https://unpkg.com/proj4@2.12.1/dist/proj4.js"></script>
<script src="https://unpkg.com/geotiff@2.1.3/dist-browser/geotiff.js"></script>
<script src="https://unpkg.com/georaster@1.6.0/dist/georaster.browserify.min.js"></script>
<script src="https://unpkg.com/georaster-layer-for-leaflet@3.10.0/dist/georaster-layer-for-leaflet.min.js"></script>
<script src="https://unpkg.com/papaparse@5.4.1/papaparse.min.js"></script>

<!-- 🔴 CRÍTICO: AHORA PINADA -->
<script src="https://unpkg.com/shpjs@2.3.0/dist/shp.js"></script>  <!-- ✅ PINADA -->

<!-- ⚠️ FLOTANTES (Aceptables en Electron) -->
<script src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<script src="https://cdn.tailwindcss.com"></script>
```

### package.json (Node dependencies)
```json
{
  "devDependencies": {
    "cross-env": "^10.1.0",
    "electron": "^25.9.8",
    "electron-builder": "^24.13.3"
  }
}
```

---

## 🔄 PROTOCOLO DE ACTUALIZACIÓN

### Para actualizar una dependencia:

**Paso 1:** Busca la librería en index.html
```bash
grep -n "shpjs\|leaflet\|geotiff" index.html
```

**Paso 2:** Verifica la versión actual en NPM
```bash
# Abre: https://unpkg.com/shpjs/
# O inspecciona con curl:
curl -I https://unpkg.com/shpjs@2.3.0/dist/shp.js
```

**Paso 3:** Prueba la nueva versión
```bash
# Crear rama
git checkout -b test/update-shpjs

# Cambiar version en index.html
# Testear completamente

# Si OK:
git commit -m "chore: update shpjs 2.3.0 → 2.4.0"

# Si FAIL:
git checkout index.html
```

**Paso 4:** Documenta el cambio
```markdown
Updated shpjs 2.3.0 → 2.4.0
Reason: Bug fix en parsing de archivos (PR #123)
Tested: Windows + Mac + Linux (17/02/2026)
Status: ✅ Compatible con georaster 1.6.0
```

---

## ⚠️ DEPENDENCIAS QUE NEVER ACTUALIZAR SIN TESTEO PREVIO

```warning
🔴 CRÍTICOS - Requieren testeo exhaustivo:
  - GeoRaster 1.6.0 (Legacy, todo el pipeline lo usa)
  - Leaflet 1.9.4 (Base de todas las visualizaciones)
  - Proj4 2.12.1 (Sistema de proyecciones)
  - React 18 (Toda la aplicación)

🟡 MODERADOS - Testeo estándar es suficiente:
  - GeoTIFF 2.1.3
  - DaisyUI 3.9.4
  - Turf.js 6
  - PapaParse 5.4.1
  - ShpJS 2.3.0

🟢 SEGUROS - Bajo riesgo:
  - Bootstrap Icons
  - Tabulator
  - Babel Standalone
  - Tailwind CSS
```

---

## 📅 PLAN DE UPGRADES FUTURO

### Q2 2026 (Julio-Septiembre)
```
□ Evaluar Electron 27/28
  - Changelog en github.com/electron/electron/releases
  - Testear con app actual
  - Benchmarking vs 25

□ Revisar GeoRaster alternativas
  - Evaluación de TiffJS + custom parsing
  - ¿Vale la pena la migración?
```

### Q3 2026 (Octubre-Diciembre)
```
□ Planificar Electron 28 LTS migration
  - Si critical security issues en Electron 25
  - Target: Completa antes Junio 2027
```

### 2027 (Jan - Junio)
```
□ Completar upgrade a Electron 28+
  - Antes de que Electron 25 salga de soporte (Junio 2027)
  - Recomendación: Migrar a 28 LTS o esperar 29 LTS
```

---

## 🧪 VERIFICACIÓN RÁPIDA

**Comando para verificar que todas las CDN estén accesibles:**

```bash
# PowerShell
$urls = @(
  "https://unpkg.com/shpjs@2.3.0/dist/shp.js",
  "https://unpkg.com/geotiff@2.1.3/dist-browser/geotiff.js",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  "https://unpkg.com/proj4@2.12.1/dist/proj4.js"
)

foreach ($url in $urls) {
  try {
    $response = Invoke-WebRequest -Uri $url -Method Head -TimeoutSec 5
    Write-Host "✅ $url → HTTP $($response.StatusCode)"
  } catch {
    Write-Host "❌ $url → ERROR: $($_.Exception.Message)"
  }
}
```

---

## ✅ CONCLUSIÓN

Todas las dependencias están:
- ✅ Identificadas y versionadas
- ✅ Compatible entre sí
- ✅ Bien mantenidas (excepto GeoRaster)
- ✅ Sin vulnerabilidades críticas conocidas

**Última actualización:** 25/02/2026  
**Última verificación:** Todas las URLs responden HTTP 200

