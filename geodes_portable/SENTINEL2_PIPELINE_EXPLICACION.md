# Pipeline de Colorización Sentinel-2 - Explicación Técnica

## El Problema Original

### ¿Por qué Sentinel-2 RAW aparecía completamente gris?

**Caso Real - Banda B05 Sentinel-2 L2A (UInt16):**
- Rango teórico: 0 – 65535
- Datos reales: 0 – ~13000
- Media: ~6500
- Reflectancia real: DN / 10000 (= 0.65 o 65%)

**Bug de Visualización Anterior:**

```javascript
// INCORRECTO (pintaba todo gris)
normalized = (value) / 65535  // 6500 / 65535 = 0.099 (10% del rango visible!)
byte = normalized * 255 = 25  // Muito oscuro (gris muy oscuro)
```

Cuando normalizas contra 65535 pero los datos reales están en 0-13000, comprimes todo a los valores bajos del rango (0-25%). Resultado: imagen completamente gris oscuro.

---

## La Solución Implementada

### 1. **Función `prepareSentinelStatistics()`** (app.js)

**¿Qué hace?**
- Lee los valores del raster UNA SOLA VEZ al cargar
- NO en cada píxel (eso sería ineficiente)
- Calcula percentiles reales: P2 (2%) y P98 (98%)
- Ignora valores extremos y saturaciones

**Pseudocódigo:**
```javascript
function prepareSentinelStatistics(georaster) {
  1. Leer array plano de valores: [0, 150, 2100, 6500, 8000, 13000]
  2. Filtrar válidos (excluir NoData, infinitos, NaN)
  3. Ordenar: [0, 150, 2100, 6500, 8000, 13000]
  4. P2 = valores[0.02 * length] = 150
  5. P98 = valores[0.98 * length] = 8000
  6. Detectar Sentinel-2 RAW (si max > 10000 y <= 65535)
  7. Retornar: {min: 150, max: 8000, scaleFactor: 0.0001}
}
```

**Importancia:**
- Calcula NIL UNA VEZ al cargar
- Los píxeles individuales usan estos valores precalculados
- Se ignoran outliers (saturación, ruido)

---

### 2. **Función `createSentinelColorFn()`** (map.js)

**¿Qué hace?**
- Lee correctamente valores de banda única (UInt16)
- Aplica scaleFactor (DN → Reflectancia)
- Normaliza contra percentiles precalculados (NO 0-65535)
- Aplica brightness/contrast/gamma del usuario
- Retorna RGBA correctamente

**Pipeline Completo por Píxel:**

```javascript
ENTRADA: rawValue = 6500 (DN)

PASO 1: Aplicar scaleFactor Sentinel-2
  scaledValue = 6500 * 0.0001 = 0.65 (reflectancia real)

PASO 2: Normalizar contra percentiles precalculados
  min = 150 (P2), max = 8000 (P98)
  range = 8000 - 150 = 7850
  normalized = (0.65 - 0.015) / 0.785
  normalized ≈ 0.83 (SÍ! Ahora está en el 83% del rango visible!)

PASO 3: Auto-Levels (elevar detalles oscuros)
  boosted = pow(0.83, 0.4) * 1.25 = 1.05 (clampead a 1.0)

PASO 4: Aplicar controles manuales
  brightness = 1.0, contrast = 1.0, gamma = 1.0
  (sin cambios si usuario no activa)

PASO 5: De-clamp y convertir a byte
  byte = 15 + (1.0 * 240) = 255

SALIDA: rgba(255, 255, 255, 0.9)  ✅ IMAGEN CLARA Y VISIBLE!
```

---

## Comparación: Antes vs Después

### ANTES (Incorrecto)
| Aspecto | Valor |
|---------|-------|
| Rango usado | 0 - 65535 |
| Normalización | 6500 / 65535 = 0.099 |
| Byte final | 25 (gris muy oscuro) |
| Resultado | Imagen completamente gris |

### DESPUÉS (Correcto)
| Aspecto | Valor |
|---------|-------|
| Rango usado | 150 - 8000 (percentiles) |
| Normalización | (0.65 - 0.015) / 0.785 = 0.83 |
| Byte final | 255 (blanco visible) |
| Resultado: | Imagen clara con contraste real |

---

## ¿Por qué Sentinel-2 RAW es especial?

**Sentinel-2 L2A BOA (Bottom of Atmosphere):**
- Valores brutos: DN (Digital Number) 0-10000
- Reflectancia: DN / 10000 = 0.0 - 1.0
- Radiométricamente preciso

**Problema de visualizción:**
- Los valores reales están comprimidos en 0-65535
- Casi todos entre 3000-10000
- Usar 0-65535 como rango = mega-compresión visual

**Solución:**
- Usar percentiles 2-98%
- Ignorar saturación y ruido
- Visualizar el rango dinámico real del terreno

---

## Integración en App

### En `app.js`:

```javascript
// Al cargar GeoTIFF
const sentinelStats = prepareSentinelStatistics(georaster);

// Guardar en el state de la capa
const newRasterLayer = {
  ...props,
  sentinelStats: sentinelStats  // ⭐ Nueva propiedad
};
```

### En `map.js`:

```javascript
const createGeoRasterColorFn = (rasterLayer) => {
  // ⭐ NUEVO: Detectar y usar pipeline Sentinel-2
  if (rasterLayer?.sentinelStats) {
    return createSentinelColorFn(rasterLayer.sentinelStats, rasterLayer);
  }
  
  // Fallback al sistema antiguo para otros rasters
  // ... código anterior ...
};
```

---

## Características Avanzadas

### 1. **Auto-Levels (Stretch automático tipo QGIS)**

Similar a "Contrast Stretch" en QGIS:

```javascript
// Power transform para elevar detalles oscuros sin saturar claros
const boosted = Math.pow(normalized, 0.4) * 1.25;
```

Esto es equivalente a "Contast Stretch To Min-Max" en QGIS.

### 2. **Controles Manuales Persistentes**

Sliders de Brightness/Contrast/Gamma se aplican DESPUÉS del normalization:

```javascript
// Brightness (multiplicador)
boosted = boosted * brightness;  // 0.1 - 2.0

// Contrast (estiramiento)
boosted = (boosted - 0.5) * contrast + 0.5;  // 0.1 - 3.0

// Gamma (corrección no-lineal)
boosted = pow(boosted, 1/gamma);  // 0.3 - 3.0
```

### 3. **Cálculo Una Sola Vez**

```javascript
// prepareSentinelStatistics() se llama 1 VEZ al cargar
// createSentinelColorFn() se llama por CADA PÍXEL
// Pero usa valores precalculados - muy rápido
```

Esto es eficiente: O(n) para cargar, O(1) por píxel.

---

## Casos Soportados

✅ **Sentinel-2 L2A (UInt16, 0-10000)**
- Detecta automáticamente
- Aplica scaleFactor 0.0001

✅ **Sentinel-2 RAW scalado (UInt16, 0-65535)**
- Detecta automáticamente
- Convierte DN → Reflectancia

✅ **Otros GeoTIFF multiespectrales**
- Usa sistema antiguo si no hay sentinelStats
- Compatible hacia atrás

---

## Conclusión

**El bug:** Normalizar 6500 contra 65535 = 10% del rango visible = gris

**La solución:** Normalizar 6500 contra 8000 (P98) = 83% del rango visible = blanco claro

**Resultado:** Imagen Sentinel-2 clara, con contraste real, sin saturación, igual a QGIS ✅

---

## Referencias

- **QGIS Contrast Stretch:** https://docs.qgis.org/latest/en/docs/user_manual/working_with_raster/raster_properties.html
- **Sentinel-2 L2A Format:** https://sentinels.copernicus.eu/web/sentinel/user-guides/document-library/-/asset_publisher/xlslt4evvsEd/content/sentinel-2-level-2a-format-specification
- **Percentile-based Stretch:** https://www.harrisgeospatial.com/docs/PercentContractNormalization.html

