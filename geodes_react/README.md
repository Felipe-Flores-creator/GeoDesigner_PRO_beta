# GeoDesigner PRO 12.5 - Versión JavaScript

Aplicación web de análisis territorial, gobernanza y evaluación ambiental convertida desde Python/Streamlit a JavaScript/React.

## 🚀 Características

- ✅ **Visualización de mapas** con Deck.gl (equivalente a PyDeck)
- ✅ **Motor normativo** completo con evaluación de reglas y alertas
- ✅ **Calculadora ambiental SEIA** con todas las funciones estadísticas
- ✅ **Medidores visuales** (gauges) de estado del proyecto
- ✅ **Interfaz moderna** con TailwindCSS y DaisyUI
- ✅ **Sin backend requerido** - funciona completamente en el navegador

## 📁 Estructura de Archivos

```
├── index.html          # Archivo principal HTML
├── app.js             # Componente principal de React
├── map.js             # Componente del mapa (Deck.gl)
├── gauges.js          # Componente de medidores
├── calculadora.js     # Componente de calculadora ambiental
├── datos_ejemplo.csv  # Datos de ejemplo para probar
└── README.md          # Este archivo
```

## 🛠️ Instalación y Uso

### Opción 1: Servidor Local Simple

```bash
# Usa Python 3
python -m http.server 8000

# O usa Node.js
npx http-server -p 8000
```

Luego abre tu navegador en: `http://localhost:8000`

### Opción 2: Live Server (VS Code)

1. Instala la extensión "Live Server" en VS Code
2. Haz clic derecho en `index.html`
3. Selecciona "Open with Live Server"

### Opción 3: Doble clic (puede tener limitaciones)

Simplemente abre `index.html` en tu navegador moderno (Chrome, Firefox, Edge)

## 📊 Cómo Usar

1. **Cargar datos**: Sube un archivo CSV con tus datos territoriales
2. **Seleccionar columnas**: Elige las columnas de latitud y longitud
3. **Configurar parámetros**: Ajusta límites, normas y alertas en el sidebar
4. **Visualizar**: El mapa mostrará los puntos coloreados según su estado
5. **Calcular índices**: Usa la calculadora ambiental para análisis estadísticos

## 🗺️ Formato de Datos CSV

Tu archivo CSV debe incluir al mínimo:
- Columna de **latitud** (coordenadas geográficas)
- Columna de **longitud** (coordenadas geográficas)

Columnas opcionales para análisis completo:
- `pendiente` - Pendiente del terreno en %
- `dist_via` - Distancia a vías en metros
- `altura` - Altura en metros
- Variables ambientales: `Temperatura`, `Biomasa`, `Water`, `Noise`, `Vibration`, etc.

Ejemplo incluido: `datos_ejemplo.csv`

## 🎨 Sistema de Colores

- 🟢 **Verde (Conforme)**: Cumple con todas las normativas
- 🟡 **Amarillo (Advertencia)**: Requiere atención
- 🔴 **Rojo (Crítico)**: Fuera de norma o excluido

## 🧮 Calculadora Ambiental

### Funciones Estadísticas
- **Mínimo/Máximo**: Valores extremos de una columna
- **Media/Mediana**: Tendencias centrales
- **Desviación Estándar**: Dispersión de datos
- **Normalizar**: Escala valores entre 0 y 1
- **Percentil 90**: Valor que excede el 90% de los datos
- **Rango**: Diferencia entre máximo y mínimo
- **Índice**: Promedio de múltiples variables seleccionadas

### Variables Ambientales Predefinidas
- 🌬️ Viento
- 🌡️ Temperatura
- 🌳 Biomasa
- 💧 Inundación
- 🔊 Ruido
- 📳 Vibración
- 👥 Ciudadanía
- ❤️ Salud
- 🌺 Flora/Fauna
- 🛡️ Áreas protegidas
- 🌍 Suelos
- 🔥 Incendio
- ⚡ Alta tensión
- 🌊 Tsunami
- Y más...

## ⚙️ Configuración

### Límites
- **Pendiente máxima**: Límite superior de pendiente permitida
- **Distancia vía mínima**: Distancia mínima permitida a vías
- **Altura máxima**: Altura máxima permitida

### Normas
- **Buffer vías**: Activar/desactivar zona de buffer
- **Buffer (m)**: Distancia del buffer en metros
- **Pendiente norma**: Límite normativo de pendiente

### Alertas
- **Advertencia**: Umbrales de advertencia
- **Crítico**: Umbrales críticos

## 🔧 Tecnologías Utilizadas

- **React 18**: Framework de UI
- **Deck.gl**: Visualización de mapas WebGL
- **TailwindCSS + DaisyUI**: Estilos y componentes
- **PapaParse**: Parser de archivos CSV
- **Bootstrap Icons**: Iconografía

## 📝 Diferencias con la Versión Python

La versión JavaScript mantiene **100% de la funcionalidad** de la versión Python:

✅ Todas las funciones de cálculo
✅ Evaluación de reglas y alertas
✅ Visualización del mapa
✅ Medidores de estado
✅ Calculadora ambiental completa

**Ventajas adicionales:**
- ✨ No requiere instalación de Python
- ✨ Funciona en cualquier navegador moderno
- ✨ Más rápido para datasets pequeños/medianos
- ✨ Fácil de compartir (solo archivos HTML/JS)

## 🐛 Solución de Problemas

### El mapa no se muestra
- Verifica que las columnas de latitud/longitud estén seleccionadas correctamente
- Asegúrate de que los valores sean coordenadas válidas (lat: -90 a 90, lon: -180 a 180)

### La calculadora no responde
- Verifica que hayas cargado un archivo CSV con datos
- Asegúrate de que las columnas que intentas usar existen en tus datos

### Errores de CORS
- Usa un servidor local (http-server o Live Server)
- No abras el archivo directamente con file:// para evitar restricciones de seguridad

## 📄 Licencia

Este proyecto es una conversión de código Python a JavaScript manteniendo toda la funcionalidad original.

## 🤝 Contribuciones

Para mejoras o reportar bugs, las contribuciones son bienvenidas.

---

**Desarrollado con ❤️ usando React + Deck.gl**
