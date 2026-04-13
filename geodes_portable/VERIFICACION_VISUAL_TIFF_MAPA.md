# ✅ VERIFICACIÓN VISUAL - RENDERIZADO DE TIFF EN MAPA

**GeoDesigner PRO 12.5 - Testing de Visualización**

---

## 🔍 VERIFICACIÓN RÁPIDA (Antes de cargar un TIFF)

### Paso 1: Abrir DevTools (F12)
```
Presiona: F12
Debería abrir: Console, Elements, Network tabs
Limpia mensajes previos: cls o console.clear()
```

### Paso 2: Verificar que las librerías estén cargadas
En DevTools Console, ejecuta:

```javascript
console.log("=== VERIFICACIÓN PRE-CARGA ===");
console.log("Leaflet:", window.L?.version || "✅ Cargado");
console.log("Proj4:", window.proj4 ? "✅ Cargado" : "❌ NO CARGADO");
console.log("GeoRasterLayer:", typeof window.GeoRasterLayer === 'function' ? "✅ Disponible" : "❌ NO DISPONIBLE");
console.log("GeoTIFF:", window.GeoTIFF ? "✅ Cargado" : "❌ NO CARGADO");
console.log("parseGeoraster:", typeof window.parseGeoraster === 'function' ? "✅ Disponible" : "❌ NO DISPONIBLE");
console.log("===========================");
```

**Resultado esperado:**
```
✅ Leaflet: 1.9.4
✅ Proj4: ✅ Cargado
✅ GeoRasterLayer: ✅ Disponible
✅ GeoTIFF: ✅ Cargado
✅ parseGeoraster: ✅ Disponible
```

Si algo muestra ❌, hay problema de carga de librerías → No subirá TIFF correctamente.

---

## 📥 CARGA DE ARCHIVO TIFF

### Paso 3: Seleccionar archivo TIFF
1. En sidebar izquierdo, busca botón **"SUBIR RASTER(S) (TIFF/JPG/PNG)"**
2. Haz clic
3. Selecciona un archivo TIFF de prueba

**Archivos recomendados para prueba:**
- Pequeño (< 5MB) preferiblemente
- GeoTIFF estándar (WGS84 o UTM)
- Si tienes Sentinel-2: Pérf descender en el archivo final

---

## 🔍 MONITOREO EN CONSOLE (DURANTE CARGA)

Mientras se carga, debes ver estos mensajes en orden:

```
1️⃣ 📂 Cargando GeoTIFF: [filename].tif (X.XX MB)
   → Significa: El archivo se seleccionó, comenzó lectura

2️⃣ ✅ ArrayBuffer leído (X.XX MB)
   → Significa: Archivo cargado en memoria exitosamente

3️⃣ ✅ Metadatos leídos: {epsg, boundsWgs84, width, height}
   → Significa: Se extrajeron EPSG y límites geográficos

4️⃣ ✅ GeoRaster parseado: {width, height, numberOfRasters, ...}
   → Significa: GeoRaster leyó los datos de píxeles correctamente

5️⃣ 🔬 Calculando estadísticas Sentinel-2...
   → Significa: Comenzó cálculo de percentiles

6️⃣ ✅ Banda 0: TypedArray (Uint16Array) de X píxeles
   → Significa: Se detectó el tipo de datos correctamente

7️⃣ ✅ Estadísticas finales: {rawPercentile2, rawPercentile98, scaleFactor, ...}
   → Significa: Calculo de stats completado exitosamente

8️⃣ 🎨 createSentinelColorFn: visualMin=X, visualMax=Y, scaleFactor=Z
   → Significa: Se configuró el pipeline de colores

9️⃣ ✅ newRasterLayer creado con sentinelStats
   → Significa: Estado React actualizado, listo para renderizar

🔟 ✅ Raster cargado: [filename].tif (EPSG:XXXX)
   → Significa: ¡ÉXITO TOTAL! El raster está en el mapa
```

**Si ves ❌ en cualquier paso:**
```
❌ Error al parsear GeoTIFF → Problema de formato o GeoRaster
❌ NO se calcularon estadísticas → Problema con datos sin valores
❌ sentinelStats es null → No se calcularon percentiles
```

---

## 👁️ VERIFICACIÓN VISUAL EN EL MAPA

### Paso 4: El raster debe aparecer en el mapa

**Indicadores de ÉXITO:**
- ✅ La imagen aparece en el centro del mapa
- ✅ NO está completamente gris (si es datos normales)
- ✅ Se ve con contraste/detalle
- ✅ Los límites coinciden con la georeferencia

**Indicadores de PROBLEMAS:**
- ❌ Imagen completamente gris → Problema de normalización
- ❌ Imagen no aparece → Problema de bounds o visibilidad
- ❌ Mapa no hace zoom → Problema con getBounds()
- ❌ Colores invertidos/extraños → Problema de escala

**Test de Zooming:**
```
Zoom in/out con la rueda del mouse
La imagen debe:
- Mantenerse visible
- NO desaparecer
- Actualizarse con resolución correcta
```

---

## 🎚️ VERIFICAR CONTROLES DE BRILLO/CONTRASTE

### Paso 5: Probar sliders
En sidebar RASTER, busca:
- **Brillo** (0.1 - 2.0)
- **Contraste** (0.1 - 3.0)
- **Gamma** (0.3 - 3.0)

**Pruebas:**

```
1. Ajusta Brillo a 0.5
   ↓
   Resultado esperado: Imagen más oscura

2. Ajusta Brillo a 2.0
   ↓
   Resultado esperado: Imagen más clara

3. Ajusta Contraste a 3.0
   ↓
   Resultado esperado: Colores más para (más diferencia entre claro/oscuro)

4. Ajusta Gamma a 0.3
   ↓
   Resultado esperado: Imagen mucho más clara (detalles oscuros elevados)

5. Ajusta Gamma a 3.0
   ↓
   Resultado esperado: Imagen oscurece en valores bajos

6. Haz clic "Restaurar Valores"
   ↓
   Resultado esperado: Todos vuelven a 1.0
```

**Si los controles NO funcionan:**
```
❌ Los valores en los sliders se actualizan pero no hay cambio visual
   → Problema: useEffect no se dispara en map.js
   → Verificar: Dependencias [rasterLayers, activeRasterLayerId]

❌ Los valores no se actualizan en los sliders
   → Problema: handleRasterControlChange no está conectado
   → Verificar: onRasterControlChange prop en RasterSidebar
```

**Verificación en Console durante Slider:**
```javascript
// Cuando ajustas un slider, deberías ver en console:
// (Si agregaste logging)
console.log("Brightness changed:", newValue);
// Y la imagen debe actualizarse en menos de 100ms
```

---

## 🔴 VERIFICACIÓN DE SENTINEL-2 ESPECÍFICA

Si tienes un archivo Sentinel-2 UInt16:

### Paso 6: Monitorear sentinelStats
En Console:

```javascript
// Ver si se calcularon estadísticas
console.log(window.lastRasterStats);  // Si lo agregaste
// O ver en log:
// ✅ Banda 0: isRawSentinel=true, scaleFactor=0.0001, rawMin=X, rawMax=Y, P2=150, P98=8000
```

**Esperado para Sentinel-2:**
```
isRawSentinel: true
scaleFactor: 0.0001
rawPercentile2: ~150-200
rawPercentile98: ~6000-8000 (depende de contenido)
```

**Si aparece gris:**
```
Probable causa: rawPercentile98 está usando 65535 en lugar de percentil real
Verificar en console si P98 está between 150-8000, no 65535
```

---

## 🧪 CASOS DE PRUEBA ESPECÍFICOS

### Test 1: GeoTIFF Pequeño RGB
```
Archivo: test.tif (RGB, 512x512, WGS84)
Esperado: Imagen colorida en el map, zoom automático funciona
```

### Test 2: GeoTIFF Sentinel-2 UInt16
```
Archivo: B05.tif (UInt16, 1250x1213)
Esperado: Imagen en escala de grises con contraste, NO completamente gris
Console: "isRawSentinel=true, scaleFactor=0.0001"
```

### Test 3: GeoTIFF con Proyección UTM
```
Archivo: datos_utm.tif (EPSG:32719)
Esperado: Mapa hace zoom al área UTM correctamente
Console: "EPSG:32719" y transformación Proj4 aplicada
```

### Test 4: Imagen Fallback
```
Archivo: chart.tif (no GeoTIFF válido)
Esperado: Se renderiza como PNG fallback sin errores
Console: "GeoTIFF parse fallback to image overlay"
```

---

## 📊 RENDIMIENTO & MEMORY

### Paso 7: Monitorear rendimiento
Abre DevTools → Performance tab

**Antes de cargar:**
```
Abre: DevTools → Memory
Anota: Heap size inicial (ej: 45 MB)
```

**Después de cargar TIFF:**
```
Espera 2-3 segundos
Anota: Nuevo heap size (debería ser +10-50 MB depende tamaño)
```

**Rango aceptable:**
```
Archivo pequeño (1-5 MB) → Heap +10-30 MB ✅
Archivo mediano (5-20 MB) → Heap +20-100 MB ✅
Archivo grande (>20 MB) → Heap +100-300 MB ⚠️ Considerar reducir
```

**Test de memory leak:**
```
1. Carga un TIFF
2. Espera 2 seg
3. Descarga el TIFF (botón X en sidebar)
4. Espera 2 seg
5. Haz garbage collection manual en DevTools:
   - DevTools → GC (basura icon) o:
   - Chrome DevTools → Shift+Opt+E en Mac / Shift+Alt+E en Windows
6. Anota heap size
   - Debería volver a tamaño base (+5-10 MB máximo)
   - Si no → hay memory leak
```

---

## 🚨 ERROR COMMON & FIXES

### Error: "GeoRasterLayer is not defined"
```
Causa: window.GeoRasterLayer no cargó
Fix: Verificar que index.html tiene:
<script src="https://unpkg.com/georaster-layer-for-leaflet@3.10.0/..."></script>
```

### Error: ".flat() is not a function"
```
Causa: Código intenta usar .flat() en TypedArray
Fix: YA ESTÁ ARREGLADO en prepareSentinelStatistics()
Verificar que hayas actualizado app.js línea 1067-1200
```

### Error: "createGeoRasterColorFn is not defined"
```
Causa: Función no está en scope del useEffect
Fix: Verificar que está definida EN EL COMPONENTE MapView (map.js línea 248+)
```

### Imagen gris (Sentinel-2)
```
Causas posibles:
1. rawPercentile98 = 65535 en lugar de ~8000
2. scaleFactor no aplicado correctamente
3. normalizacion usa 0-65535 en lugar de P2-P98

Fix: Verificar console log "createSentinelColorFn: visualMin=X, visualMax=Y"
Si visualMax está cerca de 65535 → BUG
Si visualMax está entre 5000-9000 → CORRECTO
```

### Controles de brillo NO funcionan
```
Causas:
1. handleRasterControlChange no es función
2. Dependencias del useEffect incompletas

Fix:
- app.js línea 1665: Verificar que handleRasterControlChange existe
- map.js línea 816: Verificar que tiene [rasterLayers, activeRasterLayerId]
- app.js línea 2878: Verificar que se pasa onRasterControlChange={handleRasterControlChange}
```

---

## ✅ CHECKLIST FINAL DE VERIFICACIÓN

- [ ] DevTools muestra todas librerías cargadas (✅)
- [ ] Archivo TIFF se selecciona sin errores
- [ ] Console muestra 10 mensajes de progreso en orden
- [ ] Imagen aparece en el mapa (NO gris)
- [ ] Mapa hace zoom automático a los límites
- [ ] Slider de brillo funciona (imagen se oscurece/aclara)
- [ ] Slider de contraste funciona (colores se intensifican)
- [ ] Slider de gamma funciona (detalles oscuros cambian)
- [ ] Botón "Restaurar Valores" vuelve los mínimos a 1.0
- [ ] No hay errores en console después de cargar
- [ ] Heap memory se libera cuando se descarga el raster
- [ ] Selector de capa raster en sidebar funciona
- [ ] Preview thumbnail aparece en la lista de rasters

---

## 🎯 SI FALLA ALGO, REPORTA:

```
Incluye en el reporte:
1. Archivo TIFF usado (nombre, tipo, tamaño)
2. Pantalla completa de DevTools Console (F12)
3. Mensajes de error exactos
4. Pasos para reproducir
5. Sistema operativo (Windows/Mac/Linux)
6. Navegador (Chrome/Firefox/Electron)

Ejemplo de reporte:
---
Problema: Imagen aparececompletamente gris
Archivo: B05.tif (2.63 MB, Sentinel-2 UInt16)
Error en console: "createSentinelColorFn: rawPercentile98=65535"
Pasos: Cargar B05.tif → Esperar → Imagen gris
SO: Windows 11
---
```

---

**Última actualización:** 25/02/2026

