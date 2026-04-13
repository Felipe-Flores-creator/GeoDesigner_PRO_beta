# GeoDesigner PRO v12.7 | Advanced GIS Platform

![GitHub License](https://img.shields.io/badge/license-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-12.7.2--stable-green.svg)
![Build](https://img.shields.io/badge/build-passing-brightgreen.svg)

**GeoDesigner PRO** es una plataforma de análisis geoespacial avanzada diseñada para ingenieros, analistas SIG y gestores de infraestructura. Proporciona herramientas de visualización 2D/3D, análisis espectral de imágenes satelitales y simulación de riesgos en tiempo real.

## 🚀 Características Principales

- **Motor GIS de Alta Fidelidad:** Basado en Leaflet y MapLibre GL para renderizado 2D/3D híbrido.
- **Análisis Espectral:** Algoritmos nativos para procesamiento en el lado del cliente (NDVI, NDWI, NDBR) sobre imágenes TIFF/GEOTIFF.
- **Simulación de Riesgos:** Simulación cinemática de incendios, vientos dinámicos e inundaciones.
- **Logistics Lab:** Seguimiento de activos y optimización de rutas con segmentación de velocidad en tiempo real.
- **Auto-Report Engine:** Generación automática de informes técnicos en formato PDF con mapas embebidos.
- **Visual Identity Core:** Simbología avanzada con micro-animaciones (glow sync, ripple effects, cinematic floating).

## 🛠️ Stack Tecnológico

- **Core:** JavaScript (ES6+), React 18, Babel.
- **GIS:** Leaflet 1.9, Turf.js, GeoRaster, Proj4, ShpJS.
- **Styling:** Vanilla CSS, TailwindCSS, DaisyUI.
- **Visuals:** MapLibre GL, Chart.js, Bootstrap Icons.

## 📦 Despliegue en GitHub Pages

1. Sube el contenido de la carpeta `/geodes_portable` a la raíz de tu repositorio de GitHub.
2. Ve a **Settings > Pages**.
3. Selecciona la rama `main` y la carpeta `/root` como origen.
4. Tu aplicación será accesible en `https://[tu-usuario].github.io/[nombre-repo]/`.

## 📌 Requisitos de Desarrollo Local

Si prefieres ejecutarlo localmente:
- Requiere un servidor web estático (ej: `python -m http.server` o VS Code Live Server).
- No requiere base de datos (funciona íntegramente del lado del cliente).

---
**Desarrollado por el equipo de Advanced Agentic Coding de Deepmind.**
