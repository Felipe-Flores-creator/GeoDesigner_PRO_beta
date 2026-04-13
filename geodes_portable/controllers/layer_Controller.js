/**
 * layer_Controller.js
 * Centraliza la lógica de las capas para toda la aplicación.
 * Se adjunta a window para ser accesible globalmente sin necesidad de imports complejos en este entorno Babel.
 */
class LayerController {
    constructor() {
        this.layers = [];
        this.listeners = {};
    }

    /**
     * Agregamos una capa a la lista
     */
    addLayer(layer) {
        const newLayer = {
            id: layer.id,
            name: layer.name || 'Nueva capa',
            group: layer.group || 'Capas generales',
            visible: layer.visible !== undefined ? layer.visible : true,
            opacity: layer.opacity || 1,
            color: layer.color || '#38bdf8', // <--- SIMBOLOGÍA: Color por defecto
            layerRef: layer.layerRef || null, // Referencia al objeto Leaflet (L.layer)
            metadata: layer.metadata || {},
            createdAt: new Date(),
            updatedAt: new Date()
        };

        this.layers.push(newLayer);
        this.notify('layerAdded', newLayer);
        return newLayer;
    }

    /**
     * Alterna la visibilidad
     */
    toggleVisibility(layerId) {
        const layer = this.layers.find(l => l.id === layerId);
        if (!layer) return;

        layer.visible = !layer.visible;
        layer.updatedAt = new Date();

        // Notificamos que la visibilidad cambió
        this.notify('visibilityChanged', {
            id: layerId,
            visible: layer.visible
        });

        return layer.visible;
    }

    /**
     * Cambia la opacidad de una capa (0 a 1)
     */
    setOpacity(layerId, value) {
        const layer = this.layers.find(l => l.id === layerId);
        if (!layer) return;

        layer.opacity = value;
        layer.updatedAt = new Date();

        // Avisamos que la opacidad cambió
        this.notify('opacityChanged', {
            id: layerId,
            opacity: value
        });
    }

    /**
     * Gatilla un evento para que el mapa vuele hacia la capa.
     */
    zoomToLayer(layerId) {
        const layer = this.layers.find(l => l.id === layerId);
        if (layer) {
            this.notify('zoomRequested', layerId);
        }
    }

    /**
     * Elimina el registro de la capa y avisa a los interesados.
     */
    removeLayer(layerId) {
        const index = this.layers.findIndex(l => l.id === layerId);
        if (index !== -1) {
            this.layers.splice(index, 1);
            this.notify('layerRemoved', layerId);
        }
    }

    /**
     * Reordena las capas (Drag & Drop)
     */
    reorderLayer(draggedId, targetId) {
        if (draggedId === targetId) return;
        
        const fromIndex = this.layers.findIndex(l => l.id === draggedId);
        const toIndex = this.layers.findIndex(l => l.id === targetId);
        
        if (fromIndex !== -1 && toIndex !== -1) {
            // Sacamos la capa de su posición original
            const [movedLayer] = this.layers.splice(fromIndex, 1);
            // La insertamos en la nueva posición
            this.layers.splice(toIndex, 0, movedLayer);
            
            // Avisamos al mapa que el orden físico ha cambiado
            this.notify('layersReordered', this.layers);
        }
    }

    /**
     * Suscribirse a eventos
     */
    on(event, callback) {
        if (!this.listeners[event]) {
            this.listeners[event] = [];
        }
        this.listeners[event].push(callback);
    }

    /**
     * Eliminar suscripción a eventos
     */
    off(event, callback) {
        if (!this.listeners[event]) return;
        this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }

    /**
     * Notificar eventos
     */
    notify(event, data) {
        if (this.listeners[event]) {
            this.listeners[event].forEach(callback => callback(data));
        }
    }
}

// Lo hacemos global
window.layerController = new LayerController();
