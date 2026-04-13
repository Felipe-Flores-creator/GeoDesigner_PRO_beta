# ✅ CHECKLIST DE VERIFICACIÓN - DEPENDENCIAS
**GeoDesigner PRO 12.5 - Testing de Compatibilidad**

---

## 🧪 VERIFICACIÓN RÁPIDA (5 minutos)

### 1️⃣ Cargar Aplicación

- [ ] Ejecuta `npm start` o `electron .`
- [ ] Abre DevTools (F12)
- [ ] Busca errores en Console (debería estar limpia)
- [ ] ¿Se cargó la interfaz correctamente?
  - [ ] Menú visible
  - [ ] Mapa cargado
  - [ ] Sidebar funcional
  - [ ] Tablas visibles

**Si hay errores:** Nota el mensaje exacto → Reporta línea del error

---

### 2️⃣ Verificar Versiones de Librerías

Copia y pega en DevTools Console:

```javascript
console.log("=== VERIFICACIÓN DE DEPENDENCIAS ===");
console.log("Leaflet:", window.L?.version || "✅ Cargado");
console.log("React:", React?.version || "✅ Cargado");
console.log("Turf:", window.turf ? "✅ Cargado" : "❌ FALTA");
console.log("Proj4:", window.proj4 ? "✅ Cargado" : "❌ FALTA");
console.log("GeoRaster:", window.parseGeoraster ? "✅ Cargado" : "❌ FALTA");
console.log("GeoRasterLayer:", window.GeoRasterLayer ? "✅ Cargado" : "❌ FALTA");
console.log("GeoTIFF:", window.GeoTIFF ? "✅ Cargado" : "❌ FALTA");
console.log("ShpJS:", window.shpjs ? "✅ Cargado" : "❌ FALTA");
console.log("PapaParse:", window.Papa ? "✅ Cargado" : "❌ FALTA");
console.log("Tabulator:", window.Tabulator ? "✅ Cargado" : "❌ FALTA");
console.log("JSTS:", window.jsts ? "✅ Cargado" : "❌ FALTA");
console.log("===============================");
```

**Esperado:** Todos deben mostrar ✅ Cargado

- [ ] Todos los módulos se cargaron correctamente
- [ ] No hay errores de referencia

---

### 3️⃣ Probar Funcionalidades Básicas

#### A. Mapeo
- [ ] El mapa se muestra correctamente
- [ ] Se puede hacer zoom (rueda del mouse)
- [ ] Se puede hacer pan (click + arrastrar)
- [ ] La escala se actualiza

#### B. Capa Raster (GeoTIFF)
- [ ] Intenta cargar un archivo GeoTIFF pequeño
  - [ ] Archivo aceptado (input muestra el archivo)
  - [ ] Se muestra en el mapa
  - [ ] No está completamente gris
  - [ ] Los controles de brillo/contraste funcionan

#### C. Archivos Vectoriales
- [ ] Intenta cargar un shapefile (.shp + .dbf)
  - [ ] Archivos aceptados
  - [ ] Se renderiza en el mapa
  - [ ] Atributos se muestran en la tabla

#### D. CSV/Datos
- [ ] Carga un CSV con coordenadas
  - [ ] Se muestra en la tabla
  - [ ] Los puntos aparecen en el mapa

---

## 🔬 VERIFICACIÓN PROFUNDA (15 minutos)

### Test 1: GeoRaster Sentinel-2 (CRÍTICO)

**Archivo de prueba:** Sentinel-2 L2A B05 (UInt16)

```
Nombre: B05.tif
Tipo: GeoTIFF
Banda: UInt16 (0-65535)
Tamaño: ~1-5 MB
Compresión: Entra (LZW recomendado)
```

**Proceso:**
1. Abre la aplicación
2. En sidebar → Raster → Selecciona B05.tif
3. Espera parsing
4. Mira console (F12)

**Esperar en Console:**
```
✅ Sentinel file detected (UInt16)
📊 Statistics: P2=150, P98=8000, mean=6500
✅ Color function created
```

**Resultado esperado:**
- [ ] ✅ Archivo se carga (no error)
- [ ] ✅ Imagen se ve con contraste (NO completamente gris)
- [ ] ✅ Controles de brillo funcionan
- [ ] ✅ Se ve como en QGIS

**Si falla:**
```
📝 Nota el error exacto del console
❌ ¿Qué dice prepareSentinelStatistics()?
❌ ¿Es error de parsing o de render?
→ Reporta para revisar GeoRaster alternativas
```

---

### Test 2: Compatibilidad de Proyecciones

**Proceso:**
1. Carga un shapefile con EPSG:32719 (WGS84 Zona 19S - Chile)
2. Verifica que se muestre correctamente
3. Intenta cambiar de proyección (si existe opción)

**Esperado:**
- [ ] ✅ Se muestra sin errores
- [ ] ✅ Coordenadas correctas
- [ ] ✅ Transformación a WGS84 funciona

**Si falla:**
```
→ El problema es Proj4
→ Verifica que epsg.io esté disponible
→ De lo contrario, es problema de proyecto de usuario
```

---

### Test 3: Tabla de Atributos (Tabulator)

**Proceso:**
1. Carga archivo con muchos atributos (>50 columnas idealmente)
2. Intenta:
   - [ ] Scroll horizontal
   - [ ] Scroll vertical
   - [ ] Filtro de búsqueda
   - [ ] Ordenamiento por columna
   - [ ] Exportar CSV

**Esperado:** Todo debe ser instantáneo, sin crashes

**Si lento:**
```
⚠️ Performance issue en Tabulator
→ Pero no es problema de compatibilidad
→ Es problema de datos muy grandes
```

---

## 🐛 TROUBLESHOOTING

### Síntoma 1: "undefined is not a function" en console

**Causa probable:**
```javascript
// Error típico de carga en orden incorrecto
window.shpjs is undefined  // ShpJS no cargó

// O:
Tabulator is not defined  // Tabulator no disponible
```

**Fix:**
```html
<!-- Verifica en index.html que el orden sea:
1. React + Babel
2. Tailwind + DaisyUI
3. Leaflet
4. GeoTIFF datos
5. ¡ShpJS!
6. Tu código (app.js, etc)
-->
```

---

### Síntoma 2: "image is completely gray"

**Causas posibles:**
```
🔴 Crítica:
  ❌ GeoRaster no leyó datos correctamente
  ❌ prepareSentinelStatistics() devolvió bandStats vacío

🟡 Alta:
  ⚠️ Brillo al mínimo (ajusta slider)
  ⚠️ Normalization incorrecto
  ⚠️ Banda no existe en archivo

🟢 Baja:
  ✅ Archivo es legitimamente gris (blanca barda desierto)
```

**Debugeo rápido:**

Copia en DevTools:
```javascript
// Abre la solicitud de archivo en app.js
// Ve a handleRasterUpload (línea ~1461)
// Añade después de prepareSentinelStatistics():

console.log("Raw GeoRaster values:", georaster.values);
console.log("Statistics object:", sentinelStats);
console.log("Min value:", Math.min(...georaster.values.flat()));
console.log("Max value:", Math.max(...georaster.values.flat()));
console.log("Mean value:", 
  georaster.values.flat().reduce((a,b)=>a+b)/georaster.values.flat().length
);
```

Si `sentinelStats` es undefined → PROBLEMA CRÍTICO (GeoRaster)  
Si valores son solo 0 o 65535 → Archivo corrupto  
Si valores son reales pero imagen gris → Problema de normalización

---

### Síntoma 3: "ERR_ELECTRON_PROTOCOL"

**Causa:** Electron protocol handler fallido

**Fix:**
```javascript
// En main.js, verifica que app:// esté registrado correctamente
// Si vuelve a ocurrir: Reinstala con
npm install electron@25.9.8 --save-dev
```

---

## 📊 MATRIZ DE TESTING

| Test | Criticidad | Tiempo | Frecuencia |
|------|-----------|--------|-----------|
| Carga básica | 🔴 Crítico | 1 min | Cada startup |
| Verificación CDN | 🟡 Media | 2 min | 1x por semana |
| Test Sentinel-2 | 🔴 Crítico | 5 min | 1x por archivo |
| Test Shapefile | 🟡 Media | 3 min | 1x por formato nuevo |
| Performance Tabulator | 🟢 Baja | 2 min | 1x por mes |

---

## ✅ CHECKLIST FINAL DE COMPATIBILIDAD

- [ ] Aplicación inicia sin errores
- [ ] Todas las 11 librerías se cargan correctamente
- [ ] Capa Raster (TIFF) funciona
- [ ] Archivos Vectoriales (SHP) funciona
- [ ] CSV parsing funciona
- [ ] Tabla de atributos muestra datos
- [ ] Controles de mapa funcionan
- [ ] Controles de brillo/contraste funcionan
- [ ] Sin memory leaks (DevTools Task Manager)
- [ ] Sin CPU spike constante

**Si TODO ✅:**
Software está **100% compatible y listo para producción**

**Si ALGUNO ❌:**
1. Nota exactamente cuál falla
2. Reporta con steps para reproducir
3. Incluye screenshot del console

---

## 📌 NOTA IMPORTANTE

**GeoRaster 1.6.0 es el componente de mayor riesgo.**

Si ves errores relacionados con:
```
- "TypeError: values.flat is not a function"
- "Cannot read property 'flat' of undefined"
- "GeoRaster parsing failed"
- Sentinel-2 apareciendo gris
```

Es problema de GeoRaster. Tu código en `prepareSentinelStatistics()` ya lo maneja, pero el monitoreo es importante.

---

## 🔗 RECURSOS RÁPIDOS

si necesitas debuguear:
- GeoRaster: https://github.com/GeoTIFF/geotiff.js/issues
- Leaflet: https://leafletjs.com/reference.html
- Proj4: https://proj4js.org/
- ShpJS: https://github.com/calvinmetcalf/shapefile

---

**Última actualización:** 25/02/2026  
**Versión de checklist:** 1.0

