// ========================================================================
// VECTOR GIS ENGINE + TOOLKIT UI (Professional Sidebar / Tool Controller)
// ========================================================================
(function () {
    const { useMemo } = React;

    // --------------------------------------------------------------------
    // Core helpers
    // --------------------------------------------------------------------
    const GEO_UNITS = ['meters', 'kilometers', 'miles'];
    const DEFAULT_CRS = 'EPSG:4326';
    const jstsReady = typeof window.jsts !== 'undefined';
    const geoReader = jstsReady ? new window.jsts.io.GeoJSONReader() : null;
    const geoWriter = jstsReady ? new window.jsts.io.GeoJSONWriter() : null;

    const clone = (value) => JSON.parse(JSON.stringify(value));
    const genId = (prefix = 'id') => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const toFeatureCollection = (input) => {
        if (!input) return { type: 'FeatureCollection', features: [] };
        if (input.type === 'FeatureCollection') return clone(input);
        if (input.type === 'Feature') return { type: 'FeatureCollection', features: [clone(input)] };
        if (input.type && input.coordinates) {
            return { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: clone(input), properties: {} }] };
        }
        return { type: 'FeatureCollection', features: [] };
    };

    const safeFlatten = (featureCollection) => {
        const out = [];
        const source = toFeatureCollection(featureCollection);
        source.features.forEach((feature) => {
            if (!feature || !feature.geometry) return;
            try {
                turf.flattenEach(feature, (flatFeature) => out.push(clone(flatFeature)));
            } catch (err) {
                out.push(clone(feature));
            }
        });
        return { type: 'FeatureCollection', features: out };
    };

    const ensureFeatureIds = (featureCollection, prefix = 'fid') => {
        const fc = toFeatureCollection(featureCollection);
        fc.features = fc.features.map((feature, index) => {
            if (!feature.properties) feature.properties = {};
            if (!feature.properties.__fid) {
                feature.properties.__fid = `${prefix}_${index}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            }
            return feature;
        });
        return fc;
    };

    const normalizeLayer = (rawLayer) => {
        const layer = clone(rawLayer || {});
        layer.id = layer.id || genId('layer');
        layer.name = layer.name || `Layer ${layer.id.slice(-4)}`;
        layer.crs = layer.crs || DEFAULT_CRS;
        layer.editable = layer.editable !== false;
        layer.selectedFeatureIds = Array.isArray(layer.selectedFeatureIds) ? layer.selectedFeatureIds : [];
        layer.geojsonData = ensureFeatureIds(layer.geojsonData || { type: 'FeatureCollection', features: [] }, layer.id);
        layer.data = layer.geojsonData.features.map((f) => clone(f.properties || {}));
        layer.geometryType = layer.geometryType || detectGeometryType(layer.geojsonData);
        return layer;
    };

    const detectGeometryType = (geojson) => {
        const fc = toFeatureCollection(geojson);
        const first = fc.features[0];
        const gType = first?.geometry?.type || '';
        if (gType.includes('Point')) return 'point';
        if (gType.includes('Line')) return 'line';
        if (gType.includes('Polygon')) return 'polygon';
        return 'point';
    };

    const bboxIntersects = (a, b) => {
        try {
            const bbA = turf.bbox(a);
            const bbB = turf.bbox(b);
            return !(bbA[0] > bbB[2] || bbA[2] < bbB[0] || bbA[1] > bbB[3] || bbA[3] < bbB[1]);
        } catch (err) {
            return true;
        }
    };

    const jstsRead = (geometryOrFeature) => {
        if (!jstsReady || !geometryOrFeature) return null;
        const raw = geometryOrFeature.type === 'Feature' ? geometryOrFeature.geometry : geometryOrFeature;
        if (!raw) return null;
        return geoReader.read(clone(raw));
    };

    const jstsWrite = (geometry) => {
        if (!geometry || !jstsReady) return null;
        return geoWriter.write(geometry);
    };

    const mergeProperties = (a = {}, b = {}) => ({ ...a, ...b });
    const toMetersTolerance = (meters) => Math.max(0.1, Number(meters) || 15);
    const sanitizeUnit = (unit) => (GEO_UNITS.includes(unit) ? unit : 'meters');

    const splitPolygonWithLine = (polygonFeature, splitterFeature) => {
        if (!jstsReady) return [];
        try {
            const polygonGeom = jstsRead(polygonFeature);
            const splitterGeom = jstsRead(splitterFeature);
            if (!polygonGeom || !splitterGeom) return [];
            const lineGeom = splitterGeom.getGeometryType().includes('Line')
                ? splitterGeom
                : splitterGeom.getBoundary();

            const nodedLinework = polygonGeom.getBoundary().union(lineGeom);
            const polygonizer = new window.jsts.operation.polygonize.Polygonizer();
            polygonizer.add(nodedLinework);
            const pieces = [];
            const polys = polygonizer.getPolygons();
            const iterator = polys.iterator();
            while (iterator.hasNext()) {
                const part = iterator.next();
                const interior = part.getInteriorPoint();
                if (polygonGeom.contains(interior) || polygonGeom.covers(interior)) {
                    pieces.push(jstsWrite(part));
                }
            }
            return pieces;
        } catch (err) {
            return [];
        }
    };

    const featureIntersection = (featureA, featureB) => {
        if (!featureA?.geometry || !featureB?.geometry) return null;
        if (!bboxIntersects(featureA, featureB)) return null;

        if (jstsReady) {
            try {
                const geomA = jstsRead(featureA);
                const geomB = jstsRead(featureB);
                if (!geomA || !geomB) return null;
                const out = geomA.intersection(geomB);
                if (!out || out.isEmpty()) return null;
                return {
                    type: 'Feature',
                    geometry: jstsWrite(out),
                    properties: mergeProperties(featureA.properties, featureB.properties)
                };
            } catch (err) {
                return null;
            }
        }

        try {
            const intersects = turf.booleanIntersects(featureA, featureB);
            if (!intersects) return null;
            const out = turf.intersect(turf.featureCollection([featureA, featureB]));
            if (!out) return null;
            out.properties = mergeProperties(featureA.properties, featureB.properties);
            return out;
        } catch (err) {
            return null;
        }
    };

    const featureUnion = (featureA, featureB) => {
        if (!featureA?.geometry || !featureB?.geometry) return null;
        if (jstsReady) {
            try {
                const geomA = jstsRead(featureA);
                const geomB = jstsRead(featureB);
                const out = geomA.union(geomB);
                if (!out || out.isEmpty()) return null;
                return {
                    type: 'Feature',
                    geometry: jstsWrite(out),
                    properties: mergeProperties(featureA.properties, featureB.properties)
                };
            } catch (err) {
                return null;
            }
        }
        try {
            const out = turf.union(turf.featureCollection([featureA, featureB]));
            if (!out) return null;
            out.properties = mergeProperties(featureA.properties, featureB.properties);
            return out;
        } catch (err) {
            return null;
        }
    };

    const runSpatialPredicate = (a, b, predicate = 'intersects') => {
        try {
            if (predicate === 'contains') return turf.booleanContains(a, b);
            if (predicate === 'within') return turf.booleanWithin(a, b);
            if (predicate === 'touches' && turf.booleanTouches) return turf.booleanTouches(a, b);
            return turf.booleanIntersects(a, b);
        } catch (err) {
            return false;
        }
    };

    const forEachVertex = (geometry, callback) => {
        if (!geometry) return;
        const type = geometry.type;
        const coords = geometry.coordinates;
        if (type === 'Point') {
            callback(coords, { type: 'point', index: 0, ring: null, part: 0 });
            return;
        }
        if (type === 'LineString') {
            coords.forEach((coord, idx) => callback(coord, { type: 'line', index: idx, ring: null, part: 0 }));
            return;
        }
        if (type === 'Polygon') {
            coords.forEach((ring, ringIdx) => ring.forEach((coord, idx) => callback(coord, { type: 'polygon', index: idx, ring: ringIdx, part: 0 })));
            return;
        }
        if (type === 'MultiLineString') {
            coords.forEach((part, partIdx) => part.forEach((coord, idx) => callback(coord, { type: 'multiline', index: idx, ring: null, part: partIdx })));
            return;
        }
        if (type === 'MultiPolygon') {
            coords.forEach((poly, partIdx) => poly.forEach((ring, ringIdx) => ring.forEach((coord, idx) => callback(coord, { type: 'multipolygon', index: idx, ring: ringIdx, part: partIdx }))));
        }
    };

    const updateVertexByPath = (geometry, vertexRef, newCoord) => {
        const g = clone(geometry);
        if (!g) return null;

        const syncPolygonClosure = (ring) => {
            if (ring.length < 2) return;
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) {
                ring[ring.length - 1] = clone(first);
            }
        };

        if (g.type === 'Point') {
            g.coordinates = clone(newCoord);
            return g;
        }
        if (g.type === 'LineString') {
            if (g.coordinates[vertexRef.index]) g.coordinates[vertexRef.index] = clone(newCoord);
            return g;
        }
        if (g.type === 'Polygon') {
            const ring = g.coordinates[vertexRef.ring];
            if (!ring || !ring[vertexRef.index]) return g;
            ring[vertexRef.index] = clone(newCoord);
            if (vertexRef.index === 0) ring[ring.length - 1] = clone(newCoord);
            if (vertexRef.index === ring.length - 1) ring[0] = clone(newCoord);
            syncPolygonClosure(ring);
            return g;
        }
        if (g.type === 'MultiLineString') {
            const part = g.coordinates[vertexRef.part];
            if (part?.[vertexRef.index]) part[vertexRef.index] = clone(newCoord);
            return g;
        }
        if (g.type === 'MultiPolygon') {
            const ring = g.coordinates?.[vertexRef.part]?.[vertexRef.ring];
            if (!ring || !ring[vertexRef.index]) return g;
            ring[vertexRef.index] = clone(newCoord);
            if (vertexRef.index === 0) ring[ring.length - 1] = clone(newCoord);
            if (vertexRef.index === ring.length - 1) ring[0] = clone(newCoord);
            syncPolygonClosure(ring);
            return g;
        }
        return g;
    };

    const GisEngine = {
        normalizeLayer,
        detectGeometryType,
        ensureFeatureIds,
        toFeatureCollection,
        flatten: safeFlatten,
        clone,

        getFieldNames(layer) {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            const set = new Set();
            fc.features.forEach((f) => {
                Object.keys(f.properties || {}).forEach((k) => {
                    if (k !== '__fid') set.add(k);
                });
            });
            return Array.from(set);
        },

        validateTopology(layer) {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            const issues = [];
            fc.features.forEach((feature) => {
                if (!feature.geometry) return;
                const fid = feature.properties?.__fid || 'unknown';
                const gType = feature.geometry.type || 'Unknown';

                if (jstsReady) {
                    try {
                        const geom = jstsRead(feature);
                        if (geom && !geom.isValid()) {
                            issues.push({ fid, type: 'invalid_geometry', message: `Invalid ${gType}` });
                        }
                    } catch (err) {
                        issues.push({ fid, type: 'validation_error', message: `Validation failed for ${gType}` });
                    }
                }

                if (gType.includes('Polygon')) {
                    try {
                        const kinks = turf.kinks(feature);
                        if (kinks.features.length > 0) {
                            issues.push({ fid, type: 'self_intersection', message: `${kinks.features.length} self intersections` });
                        }
                    } catch (err) {
                        issues.push({ fid, type: 'kinks_error', message: 'Unable to compute polygon self intersections' });
                    }
                }
            });
            return { valid: issues.length === 0, issues };
        },

        snapCoordinate(coord, candidateLayers, config = {}) {
            if (!config.enabled) return coord;
            const toleranceMeters = toMetersTolerance(config.toleranceMeters);
            const point = turf.point(coord);
            let best = null;

            (candidateLayers || []).forEach((layer) => {
                const fc = toFeatureCollection(layer?.geojsonData || layer);
                fc.features.forEach((feature) => {
                    forEachVertex(feature.geometry, (vertex) => {
                        const vertexPoint = turf.point(vertex);
                        const dMeters = turf.distance(point, vertexPoint, { units: 'kilometers' }) * 1000;
                        if (dMeters <= toleranceMeters && (!best || dMeters < best.distance)) {
                            best = { coord: clone(vertex), distance: dMeters };
                        }
                    });
                });
            });

            return best ? best.coord : coord;
        },

        findNearestVertex(layer, coord, toleranceMeters = 12) {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            const point = turf.point(coord);
            let nearest = null;

            fc.features.forEach((feature) => {
                forEachVertex(feature.geometry, (vertex, vertexRef) => {
                    const dMeters = turf.distance(point, turf.point(vertex), { units: 'kilometers' }) * 1000;
                    if (dMeters <= toleranceMeters && (!nearest || dMeters < nearest.distance)) {
                        nearest = {
                            featureId: feature.properties?.__fid,
                            vertexRef,
                            distance: dMeters,
                            coord: clone(vertex)
                        };
                    }
                });
            });

            return nearest;
        },

        updateVertex(layer, featureId, vertexRef, newCoord) {
            const normalized = normalizeLayer(layer);
            const fc = toFeatureCollection(normalized.geojsonData);
            fc.features = fc.features.map((feature) => {
                if (feature.properties?.__fid !== featureId) return feature;
                return { ...feature, geometry: updateVertexByPath(feature.geometry, vertexRef, newCoord) };
            });
            return ensureFeatureIds(fc, normalized.id);
        },

        createFeatureFromSketch(type, coords) {
            if (type === 'create_point') {
                if (!coords[0]) return null;
                return turf.point(coords[0], { created_at: new Date().toISOString() });
            }
            if (type === 'create_line') {
                if (!coords || coords.length < 2) return null;
                return turf.lineString(coords, { created_at: new Date().toISOString() });
            }
            if (type === 'create_polygon') {
                if (!coords || coords.length < 3) return null;
                const ring = clone(coords);
                const first = ring[0];
                const last = ring[ring.length - 1];
                if (first[0] !== last[0] || first[1] !== last[1]) ring.push(clone(first));
                return turf.polygon([ring], { created_at: new Date().toISOString() });
            }
            return null;
        },

        bufferLayer(layer, distance, units = 'meters') {
            const fc = safeFlatten(layer?.geojsonData || layer);
            const out = turf.buffer(fc, Number(distance) || 0, { units: sanitizeUnit(units) });
            return ensureFeatureIds(out, layer?.id || 'buffer');
        },

        clipLayer(inputLayer, clipLayer) {
            const input = safeFlatten(inputLayer?.geojsonData || inputLayer);
            const clip = safeFlatten(clipLayer?.geojsonData || clipLayer);
            if (clip.features.length === 0) return ensureFeatureIds({ type: 'FeatureCollection', features: [] }, inputLayer?.id || 'clip');

            let clipMask = clip.features[0];
            for (let i = 1; i < clip.features.length; i += 1) {
                const union = featureUnion(clipMask, clip.features[i]);
                if (union) clipMask = union;
            }

            const out = [];
            input.features.forEach((feature) => {
                const inter = featureIntersection(feature, clipMask);
                if (inter?.geometry) {
                    inter.properties = { ...(feature.properties || {}) };
                    out.push(inter);
                }
            });
            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, inputLayer?.id || 'clip');
        },

        intersectLayers(layerA, layerB) {
            const fcA = safeFlatten(layerA?.geojsonData || layerA);
            const fcB = safeFlatten(layerB?.geojsonData || layerB);
            const out = [];
            fcA.features.forEach((a) => {
                fcB.features.forEach((b) => {
                    const inter = featureIntersection(a, b);
                    if (inter?.geometry) out.push(inter);
                });
            });
            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, layerA?.id || 'intersect');
        },

        unionLayers(layerA, layerB) {
            const combined = safeFlatten({
                type: 'FeatureCollection',
                features: [
                    ...(toFeatureCollection(layerA?.geojsonData || layerA).features || []),
                    ...(toFeatureCollection(layerB?.geojsonData || layerB).features || [])
                ]
            });
            if (combined.features.length === 0) {
                return ensureFeatureIds({ type: 'FeatureCollection', features: [] }, layerA?.id || 'union');
            }

            let current = clone(combined.features[0]);
            for (let i = 1; i < combined.features.length; i += 1) {
                const union = featureUnion(current, combined.features[i]);
                if (union) current = union;
            }

            return ensureFeatureIds({ type: 'FeatureCollection', features: [current] }, layerA?.id || 'union');
        },

        dissolveLayer(layer, field) {
            const fc = safeFlatten(layer?.geojsonData || layer);
            const groups = {};
            fc.features.forEach((feature) => {
                const key = field ? String(feature.properties?.[field] ?? '__null__') : '__all__';
                if (!groups[key]) groups[key] = [];
                groups[key].push(feature);
            });

            const out = [];
            Object.entries(groups).forEach(([key, features]) => {
                let current = clone(features[0]);
                for (let i = 1; i < features.length; i += 1) {
                    const union = featureUnion(current, features[i]);
                    if (union) current = union;
                }
                current.properties = {
                    ...(current.properties || {}),
                    dissolved_by: field || '__all__',
                    dissolved_value: key,
                    dissolved_count: features.length
                };
                out.push(current);
            });

            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, layer?.id || 'dissolve');
        },

        spatialJoin(targetLayer, joinLayer, options = {}) {
            const target = safeFlatten(targetLayer?.geojsonData || targetLayer);
            const join = safeFlatten(joinLayer?.geojsonData || joinLayer);
            const predicate = options.predicate || 'intersects';
            const joinPrefix = options.prefix || 'sj_';
            const strategy = options.strategy || 'count';

            const out = target.features.map((feature) => {
                const matches = join.features.filter((joinFeature) => runSpatialPredicate(feature, joinFeature, predicate));
                const properties = { ...(feature.properties || {}) };
                properties[`${joinPrefix}count`] = matches.length;

                if (strategy === 'first' && matches[0]) {
                    Object.entries(matches[0].properties || {}).forEach(([k, v]) => {
                        properties[`${joinPrefix}${k}`] = v;
                    });
                }

                return { ...feature, properties };
            });

            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, targetLayer?.id || 'spjoin');
        },

        centroidLayer(layer) {
            const fc = safeFlatten(layer?.geojsonData || layer);
            const out = fc.features.map((feature) => {
                const center = turf.centroid(feature);
                center.properties = { ...(feature.properties || {}), source_fid: feature.properties?.__fid };
                return center;
            });
            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, layer?.id || 'centroid');
        },

        multipartToSinglepart(layer) {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            const out = [];
            fc.features.forEach((feature) => {
                try {
                    let partIndex = 0;
                    turf.flattenEach(feature, (flat) => {
                        flat.properties = { ...(feature.properties || {}), part_index: partIndex };
                        partIndex += 1;
                        out.push(flat);
                    });
                } catch (err) {
                    out.push(feature);
                }
            });
            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, layer?.id || 'singlepart');
        },

        simplifyLayer(layer, tolerance, highQuality = false) {
            const fc = safeFlatten(layer?.geojsonData || layer);
            const out = fc.features.map((feature) => turf.simplify(feature, {
                tolerance: Number(tolerance) || 0.001,
                highQuality: Boolean(highQuality),
                mutate: false
            }));
            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, layer?.id || 'simplify');
        },

        repairLayer(layer) {
            const fc = safeFlatten(layer?.geojsonData || layer);
            const out = [];
            fc.features.forEach((feature) => {
                const gType = feature.geometry?.type || '';
                if (!gType.includes('Polygon')) {
                    out.push(feature);
                    return;
                }

                let repairedFeatures = [clone(feature)];
                try {
                    const kinked = turf.kinks(feature);
                    if (kinked.features.length > 0 && turf.unkinkPolygon) {
                        const unkink = turf.unkinkPolygon(feature);
                        repairedFeatures = unkink.features.map((part) => ({
                            ...part,
                            properties: { ...(feature.properties || {}), repaired: true }
                        }));
                    }
                } catch (err) {
                    repairedFeatures = [clone(feature)];
                }

                if (jstsReady) {
                    repairedFeatures = repairedFeatures.map((part) => {
                        try {
                            const fixed = jstsRead(part).buffer(0);
                            return { ...part, geometry: jstsWrite(fixed) };
                        } catch (err) {
                            return part;
                        }
                    });
                }

                repairedFeatures.forEach((f) => out.push(f));
            });

            return ensureFeatureIds({ type: 'FeatureCollection', features: out }, layer?.id || 'repair');
        },

        splitFeature(layer, featureId, splitterFeature) {
            const normalized = normalizeLayer(layer);
            const fc = toFeatureCollection(normalized.geojsonData);
            const target = fc.features.find((f) => f.properties?.__fid === featureId);
            if (!target || !splitterFeature) {
                return { success: false, message: 'Feature or splitter not found' };
            }

            const gType = target.geometry?.type || '';
            let pieces = [];

            if (gType.includes('Line')) {
                try {
                    const split = turf.lineSplit(target, splitterFeature);
                    pieces = split.features || [];
                } catch (err) {
                    pieces = [];
                }
            } else if (gType.includes('Polygon')) {
                const polygonPieces = splitPolygonWithLine(target, splitterFeature);
                pieces = polygonPieces.map((geom, idx) => ({
                    type: 'Feature',
                    geometry: geom,
                    properties: { ...(target.properties || {}), split_part: idx + 1 }
                }));
            } else {
                return { success: false, message: `Split not supported for ${gType}` };
            }

            if (!pieces || pieces.length <= 1) {
                return { success: false, message: 'Splitter did not divide the feature' };
            }

            pieces = pieces.map((piece, idx) => ({
                ...piece,
                properties: { ...(target.properties || {}), split_part: idx + 1, __fid: genId(`${normalized.id}_split`) }
            }));

            const replaced = fc.features.filter((f) => f.properties?.__fid !== featureId);
            const result = ensureFeatureIds({ type: 'FeatureCollection', features: [...replaced, ...pieces] }, normalized.id);
            return { success: true, geojson: result, message: `${pieces.length} parts created` };
        },

        mergeSelected(layer, featureIds) {
            const normalized = normalizeLayer(layer);
            const fc = safeFlatten(normalized.geojsonData);
            const selectedSet = new Set(featureIds || []);
            const selected = fc.features.filter((f) => selectedSet.has(f.properties?.__fid));
            const rest = fc.features.filter((f) => !selectedSet.has(f.properties?.__fid));
            if (selected.length < 2) {
                return { success: false, message: 'Select at least two features to merge' };
            }

            let merged = clone(selected[0]);
            for (let i = 1; i < selected.length; i += 1) {
                const union = featureUnion(merged, selected[i]);
                if (union) merged = union;
            }

            merged.properties = {
                ...(merged.properties || {}),
                merged_count: selected.length,
                __fid: genId(`${normalized.id}_merged`)
            };

            const result = ensureFeatureIds({ type: 'FeatureCollection', features: [...rest, merged] }, normalized.id);
            return { success: true, geojson: result, message: `Merged ${selected.length} features` };
        },

        deleteSelected(layer, featureIds) {
            const normalized = normalizeLayer(layer);
            const selectedSet = new Set(featureIds || []);
            const fc = toFeatureCollection(normalized.geojsonData);
            const result = {
                type: 'FeatureCollection',
                features: fc.features.filter((f) => !selectedSet.has(f.properties?.__fid))
            };
            return ensureFeatureIds(result, normalized.id);
        },

        selectionByAttribute(layer, query) {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            const field = query.field;
            const op = query.operator || '=';
            const rawValue = query.value;
            const value = query.caseSensitive ? rawValue : String(rawValue ?? '').toLowerCase();
            const result = [];

            fc.features.forEach((feature) => {
                const propVal = feature.properties?.[field];
                let left = propVal;
                let right = rawValue;

                if (!query.caseSensitive && typeof left === 'string') {
                    left = left.toLowerCase();
                    right = value;
                }

                let match = false;
                if (op === '=') match = left == right;
                if (op === '!=') match = left != right;
                if (op === '>') match = Number(left) > Number(right);
                if (op === '<') match = Number(left) < Number(right);
                if (op === '>=') match = Number(left) >= Number(right);
                if (op === '<=') match = Number(left) <= Number(right);
                if (op === 'contains') match = String(left ?? '').includes(String(right ?? ''));
                if (op === 'starts_with') match = String(left ?? '').startsWith(String(right ?? ''));

                if (match) result.push(feature.properties?.__fid);
            });

            return result.filter(Boolean);
        },

        selectionByGeometry(layer, geometryFeature, predicate = 'intersects') {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            if (!geometryFeature) return [];
            return fc.features
                .filter((feature) => runSpatialPredicate(feature, geometryFeature, predicate))
                .map((feature) => feature.properties?.__fid)
                .filter(Boolean);
        },

        selectionBySpatial(layer, sourceLayer, predicate = 'intersects') {
            const fc = toFeatureCollection(layer?.geojsonData || layer);
            const source = toFeatureCollection(sourceLayer?.geojsonData || sourceLayer);
            return fc.features
                .filter((feature) => source.features.some((src) => runSpatialPredicate(feature, src, predicate)))
                .map((feature) => feature.properties?.__fid)
                .filter(Boolean);
        }
    };

    // --------------------------------------------------------------------
    // Tool catalog + defaults
    // --------------------------------------------------------------------
    const VectorToolCatalog = [
        {
            id: 'editing',
            label: 'Edicion',
            icon: 'bi-vector-pen',
            tools: [
                { id: 'select_feature', name: 'Seleccionar entidad', icon: 'bi-cursor-fill', tooltip: 'Selecciona una o varias entidades', cursor: 'pointer' },
                { id: 'split_feature', name: 'Cortar (Split)', icon: 'bi-scissors', tooltip: 'Divide una entidad con una linea', cursor: 'crosshair' },
                { id: 'merge_features', name: 'Combinar (Merge)', icon: 'bi-intersect', tooltip: 'Fusiona entidades seleccionadas', cursor: 'default' },
                { id: 'edit_vertices', name: 'Editar vertices', icon: 'bi-bezier2', tooltip: 'Mueve vertices de la entidad activa', cursor: 'move' },
                { id: 'create_point', name: 'Crear punto', icon: 'bi-geo-alt-fill', tooltip: 'Dibuja un nuevo punto', cursor: 'crosshair' },
                { id: 'create_line', name: 'Crear linea', icon: 'bi-reception-4', tooltip: 'Dibuja una nueva linea', cursor: 'crosshair' },
                { id: 'create_polygon', name: 'Crear poligono', icon: 'bi-hexagon-fill', tooltip: 'Dibuja un nuevo poligono', cursor: 'crosshair' },
                { id: 'delete_feature', name: 'Eliminar entidad', icon: 'bi-trash3-fill', tooltip: 'Elimina entidades seleccionadas', cursor: 'not-allowed' }
            ]
        },
        {
            id: 'geoprocessing',
            label: 'Geoprocesamiento',
            icon: 'bi-gear-wide-connected',
            tools: [
                {
                    id: 'buffer',
                    name: 'Buffer',
                    icon: 'bi-bounding-box-circles',
                    tooltip: 'Genera buffers reales por distancia',
                    cursor: 'crosshair',
                    params: [
                        { key: 'distance', label: 'Distancia', type: 'number', min: 0.1, step: 0.1, defaultValue: 100 },
                        { key: 'units', label: 'Unidades', type: 'select', options: ['meters', 'kilometers', 'miles'], defaultValue: 'meters' },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                },
                {
                    id: 'clip',
                    name: 'Clip',
                    icon: 'bi-crop',
                    tooltip: 'Recorta la capa activa con capa mascara',
                    cursor: 'crosshair',
                    params: [
                        { key: 'overlayLayerId', label: 'Capa mascara', type: 'layer_select', defaultValue: '' },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                },
                {
                    id: 'intersect',
                    name: 'Intersect',
                    icon: 'bi-front',
                    tooltip: 'Interseccion espacial entre dos capas',
                    cursor: 'crosshair',
                    params: [
                        { key: 'overlayLayerId', label: 'Capa de interseccion', type: 'layer_select', defaultValue: '' },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                },
                {
                    id: 'union',
                    name: 'Union',
                    icon: 'bi-union',
                    tooltip: 'Union topologica entre capas',
                    cursor: 'crosshair',
                    params: [
                        { key: 'overlayLayerId', label: 'Capa secundaria', type: 'layer_select', defaultValue: '' },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                },
                {
                    id: 'dissolve',
                    name: 'Dissolve',
                    icon: 'bi-diagram-3-fill',
                    tooltip: 'Disolver entidades por atributo',
                    cursor: 'default',
                    params: [
                        { key: 'field', label: 'Campo', type: 'field_select', defaultValue: '' },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                },
                {
                    id: 'spatial_join',
                    name: 'Spatial Join',
                    icon: 'bi-diagram-2-fill',
                    tooltip: 'Join espacial por predicado',
                    cursor: 'default',
                    params: [
                        { key: 'joinLayerId', label: 'Capa join', type: 'layer_select', defaultValue: '' },
                        { key: 'predicate', label: 'Predicado', type: 'select', options: ['intersects', 'contains', 'within'], defaultValue: 'intersects' },
                        { key: 'prefix', label: 'Prefijo de campos', type: 'text', defaultValue: 'sj_' },
                        { key: 'strategy', label: 'Estrategia', type: 'select', options: ['count', 'first'], defaultValue: 'count' },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                }
            ]
        },
        {
            id: 'geometry',
            label: 'Geometria',
            icon: 'bi-bounding-box',
            tools: [
                {
                    id: 'centroid',
                    name: 'Centroid',
                    icon: 'bi-bullseye',
                    tooltip: 'Calcula centroides de entidades',
                    cursor: 'default',
                    params: [{ key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }]
                },
                {
                    id: 'multipart_to_singlepart',
                    name: 'Multipart to Singlepart',
                    icon: 'bi-distribute-horizontal',
                    tooltip: 'Convierte multi-partes en entidades simples',
                    cursor: 'default',
                    params: [{ key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }]
                },
                {
                    id: 'simplify_geometry',
                    name: 'Simplify Geometry',
                    icon: 'bi-bezier',
                    tooltip: 'Simplifica geometrias por tolerancia',
                    cursor: 'default',
                    params: [
                        { key: 'tolerance', label: 'Tolerancia', type: 'number', min: 0.00001, step: 0.0001, defaultValue: 0.001 },
                        { key: 'highQuality', label: 'Alta calidad', type: 'checkbox', defaultValue: false },
                        { key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }
                    ]
                },
                {
                    id: 'repair_geometry',
                    name: 'Repair Geometry',
                    icon: 'bi-wrench-adjustable-circle-fill',
                    tooltip: 'Repara problemas topologicos basicos',
                    cursor: 'default',
                    params: [{ key: 'createOutputLayer', label: 'Crear capa resultado', type: 'checkbox', defaultValue: true }]
                }
            ]
        },
        {
            id: 'selection',
            label: 'Seleccion',
            icon: 'bi-filter-square',
            tools: [
                {
                    id: 'select_by_attribute',
                    name: 'Seleccion por atributo',
                    icon: 'bi-funnel-fill',
                    tooltip: 'Filtra entidades por expresion de atributos',
                    cursor: 'default',
                    params: [
                        { key: 'field', label: 'Campo', type: 'field_select', defaultValue: '' },
                        { key: 'operator', label: 'Operador', type: 'select', options: ['=', '!=', '>', '<', '>=', '<=', 'contains', 'starts_with'], defaultValue: '=' },
                        { key: 'value', label: 'Valor', type: 'text', defaultValue: '' },
                        { key: 'caseSensitive', label: 'Case sensitive', type: 'checkbox', defaultValue: false }
                    ]
                },
                {
                    id: 'select_spatial',
                    name: 'Seleccion espacial',
                    icon: 'bi-intersect',
                    tooltip: 'Selecciona por relacion espacial con otra capa',
                    cursor: 'default',
                    params: [
                        { key: 'sourceLayerId', label: 'Capa fuente', type: 'layer_select', defaultValue: '' },
                        { key: 'predicate', label: 'Predicado', type: 'select', options: ['intersects', 'contains', 'within'], defaultValue: 'intersects' }
                    ]
                },
                {
                    id: 'select_draw',
                    name: 'Seleccion por dibujo',
                    icon: 'bi-pencil-square',
                    tooltip: 'Selecciona entidades dibujando sobre el mapa',
                    cursor: 'crosshair',
                    params: [
                        { key: 'predicate', label: 'Predicado', type: 'select', options: ['intersects', 'contains'], defaultValue: 'intersects' },
                        { key: 'drawMode', label: 'Geometria de seleccion', type: 'select', options: ['polygon', 'line'], defaultValue: 'polygon' }
                    ]
                }
            ]
        }
    ];

    const flattenTools = () => VectorToolCatalog.flatMap((category) => category.tools.map((tool) => ({ ...tool, categoryId: category.id })));
    const toolList = flattenTools();

    const getToolDefinition = (toolId) => toolList.find((tool) => tool.id === toolId) || null;
    const isMapInteractiveTool = (toolId) => ['select_feature', 'split_feature', 'edit_vertices', 'create_point', 'create_line', 'create_polygon', 'select_draw'].includes(toolId);

    const createDefaultToolParams = () => {
        const defaults = {};
        toolList.forEach((tool) => {
            defaults[tool.id] = {};
            (tool.params || []).forEach((param) => {
                defaults[tool.id][param.key] = param.defaultValue;
            });
        });
        return defaults;
    };

    class ToolController {
        constructor(handlers) {
            this.handlers = handlers || {};
            this.activeToolId = null;
        }

        activate(toolId, payload = {}) {
            this.activeToolId = toolId;
            if (this.handlers.onActivate) return this.handlers.onActivate(toolId, payload);
            return null;
        }

        preview(context = {}) {
            if (!this.activeToolId || !this.handlers.onPreview) return null;
            return this.handlers.onPreview(this.activeToolId, context);
        }

        execute(context = {}) {
            if (!this.activeToolId || !this.handlers.onExecute) return null;
            return this.handlers.onExecute(this.activeToolId, context);
        }

        commit(context = {}) {
            if (!this.activeToolId || !this.handlers.onCommit) return null;
            return this.handlers.onCommit(this.activeToolId, context);
        }
    }

    // --------------------------------------------------------------------
    // Sidebar UI
    // --------------------------------------------------------------------
    const formatFieldLabel = (label) => label || '';

    const renderParamField = ({
        field,
        value,
        onChange,
        layers,
        activeLayer,
        fieldOptions
    }) => {
        const baseInputClass = 'input input-xs w-full bg-slate-950 border-slate-700 text-slate-300 text-[10px]';
        const baseSelectClass = 'select select-xs w-full bg-slate-950 border-slate-700 text-slate-300 text-[10px]';

        if (field.type === 'checkbox') {
            return (
                <label className="flex items-center justify-between text-[10px] text-slate-300 font-bold uppercase tracking-widest">
                    <span>{formatFieldLabel(field.label)}</span>
                    <input
                        type="checkbox"
                        className="toggle toggle-xs toggle-info"
                        checked={Boolean(value)}
                        onChange={(e) => onChange(field.key, e.target.checked)}
                    />
                </label>
            );
        }

        if (field.type === 'select') {
            return (
                <div className="space-y-1">
                    <label className="text-[9px] text-slate-500 uppercase font-black tracking-widest">{formatFieldLabel(field.label)}</label>
                    <select className={baseSelectClass} value={value ?? ''} onChange={(e) => onChange(field.key, e.target.value)}>
                        {(field.options || []).map((option) => (
                            <option key={option} value={option}>{option}</option>
                        ))}
                    </select>
                </div>
            );
        }

        if (field.type === 'layer_select') {
            return (
                <div className="space-y-1">
                    <label className="text-[9px] text-slate-500 uppercase font-black tracking-widest">{formatFieldLabel(field.label)}</label>
                    <select className={baseSelectClass} value={value ?? ''} onChange={(e) => onChange(field.key, e.target.value)}>
                        <option value="">-- Seleccionar capa --</option>
                        {(layers || [])
                            .filter((layer) => layer.id !== activeLayer?.id)
                            .map((layer) => (
                                <option key={layer.id} value={layer.id}>{layer.name}</option>
                            ))}
                    </select>
                </div>
            );
        }

        if (field.type === 'field_select') {
            return (
                <div className="space-y-1">
                    <label className="text-[9px] text-slate-500 uppercase font-black tracking-widest">{formatFieldLabel(field.label)}</label>
                    <select className={baseSelectClass} value={value ?? ''} onChange={(e) => onChange(field.key, e.target.value)}>
                        <option value="">-- Campo --</option>
                        {(fieldOptions || []).map((fName) => (
                            <option key={fName} value={fName}>{fName}</option>
                        ))}
                    </select>
                </div>
            );
        }

        if (field.type === 'number') {
            return (
                <div className="space-y-1">
                    <label className="text-[9px] text-slate-500 uppercase font-black tracking-widest">{formatFieldLabel(field.label)}</label>
                    <input
                        type="number"
                        className={baseInputClass}
                        value={value ?? ''}
                        min={field.min}
                        max={field.max}
                        step={field.step || 1}
                        onChange={(e) => onChange(field.key, e.target.value === '' ? '' : Number(e.target.value))}
                    />
                </div>
            );
        }

        return (
            <div className="space-y-1">
                <label className="text-[9px] text-slate-500 uppercase font-black tracking-widest">{formatFieldLabel(field.label)}</label>
                <input
                    type="text"
                    className={baseInputClass}
                    value={value ?? ''}
                    onChange={(e) => onChange(field.key, e.target.value)}
                />
            </div>
        );
    };

    window.VectorToolsSidebar = React.memo(function VectorToolsSidebar(props) {
        const {
            isOpen,
            onToggleOpen,
            categories,
            activeToolId,
            onActivateTool,
            params,
            onParamChange,
            onPreview,
            onExecute,
            onCommit,
            onResetDraft,
            activeLayerId,
            layers,
            onSelectActiveLayer,
            canApply,
            hasPreview,
            progress,
            onUndo,
            onRedo,
            canUndo,
            canRedo,
            message,
            snapping,
            onSnappingChange,
            selectedCount,
            layout = 'sidebar'
        } = props;

        const activeTool = useMemo(() => getToolDefinition(activeToolId), [activeToolId]);
        const activeLayer = useMemo(() => (layers || []).find((layer) => layer.id === activeLayerId) || null, [layers, activeLayerId]);
        const fieldOptions = useMemo(() => GisEngine.getFieldNames(activeLayer), [activeLayer]);

        if (layout === 'ribbon') {
            return (
                <div className={`flex items-stretch gap-6 h-[220px] p-4 ${isOpen ? '' : 'hidden'}`}>
                    {/* Grupo 1: Capa y Snapping */}
                    <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[150px]">
                        <div className="flex-1 space-y-3">
                            <div>
                                <label className="text-[8px] uppercase tracking-widest font-black text-slate-500 mb-1 block">Capa Activa</label>
                                <select
                                    className="select select-xs w-full bg-slate-950 border-slate-700 text-[9px]"
                                    value={activeLayerId || ''}
                                    onChange={(e) => onSelectActiveLayer(e.target.value)}
                                >
                                    <option value="">-- Sin capa --</option>
                                    {(layers || []).map((layer) => (
                                        <option key={layer.id} value={layer.id}>{layer.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-[8px] uppercase font-black text-slate-500">Snap</span>
                                <input
                                    type="checkbox"
                                    className="toggle toggle-xs toggle-info h-3 w-6"
                                    checked={Boolean(snapping?.enabled)}
                                    onChange={(e) => onSnappingChange({ ...snapping, enabled: e.target.checked })}
                                />
                            </div>
                        </div>
                        <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Configuracin</div>
                    </div>

                    {/* Grupo 2..N: Categoras de Herramientas */}
                    {(categories || []).map((category) => (
                        <div key={category.id} className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0">
                            <div className="flex-1 grid grid-flow-col grid-rows-3 gap-1.5 min-w-[120px]">
                                {category.tools.map((tool) => (
                                    <button
                                        key={tool.id}
                                        title={tool.tooltip}
                                        className={`btn btn-xs justify-start gap-2 px-3 h-7 normal-case text-[9px] ${activeToolId === tool.id ? 'btn-info text-white' : 'btn-outline border-slate-800/40 text-slate-400 hover:border-slate-600'}`}
                                        onClick={() => onActivateTool(tool.id)}
                                    >
                                        <i className={`bi ${tool.icon} text-xs`}></i>
                                        <span className="truncate max-w-[80px]">{tool.name}</span>
                                    </button>
                                ))}
                            </div>
                            <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">{category.label}</div>
                        </div>
                    ))}

                    {/* Grupo Final: Ejecucin y Parmetros */}
                    {activeTool && (
                        <div className="flex flex-col border-r border-slate-800/50 pr-6 shrink-0 min-w-[200px]">
                            <div className="flex-1 space-y-2">
                                <div className="text-[8px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-2">
                                    <i className={`bi ${activeTool.icon}`}></i> {activeTool.name}
                                </div>
                                <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                                    {(activeTool.params || []).slice(0, 2).map((field) => (
                                        <div key={field.key} className="shrink-0 w-24">
                                            {renderParamField({
                                                field,
                                                value: params?.[activeTool.id]?.[field.key],
                                                onChange: (key, value) => onParamChange(activeTool.id, key, value),
                                                layers,
                                                activeLayer,
                                                fieldOptions
                                            })}
                                        </div>
                                    ))}
                                </div>
                                <div className="flex gap-1">
                                    <button className="btn btn-[8px] h-6 min-h-0 bg-blue-600 border-none text-white hover:bg-blue-500 px-2" onClick={onPreview} title="Previsualizar">
                                        <i className="bi bi-eye"></i>
                                    </button>
                                    <button className="btn btn-[8px] h-6 min-h-0 bg-indigo-600 border-none text-white hover:bg-indigo-500 px-2" onClick={onExecute} title="Ejecutar">
                                        <i className="bi bi-play-fill text-xs"></i>
                                    </button>
                                    <button className="btn btn-[8px] h-6 min-h-0 btn-success text-white px-2" onClick={onCommit} disabled={!canApply} title="Aplicar">
                                        <i className="bi bi-check2"></i> OK
                                    </button>
                                    <button className="btn btn-[8px] h-6 min-h-0 btn-outline border-slate-700 px-2" onClick={onResetDraft} disabled={!hasPreview}>
                                        <i className="bi bi-x"></i>
                                    </button>
                                </div>
                            </div>
                            <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Ejecucin</div>
                        </div>
                    )}

                    {/* Grupo Historial */}
                    <div className="flex flex-col pr-6 shrink-0">
                        <div className="flex-1 flex flex-col justify-center gap-1.5">
                            <button className="btn btn-xs btn-outline border-slate-800/40 text-slate-500 h-7" onClick={onUndo} disabled={!canUndo}>
                                <i className="bi bi-arrow-counterclockwise"></i> Undo
                            </button>
                            <button className="btn btn-xs btn-outline border-slate-800/40 text-slate-500 h-7" onClick={onRedo} disabled={!canRedo}>
                                <i className="bi bi-arrow-clockwise"></i> Redo
                            </button>
                        </div>
                        <div className="mt-2 text-[8px] font-black text-slate-600 uppercase tracking-widest text-center">Historial</div>
                    </div>
                </div>
            );
        }

        return (
            <>
                <div className={`vector-sidebar ${isOpen ? '' : 'collapsed'}`}>
                    <div className="vector-sidebar-header">
                        <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-700 flex items-center justify-center shadow-xl shadow-cyan-700/20">
                                <i className="bi bi-bezier2 text-white text-xl"></i>
                            </div>
                            <div>
                                <h3 className="text-[10px] uppercase tracking-[0.35em] font-black text-cyan-400">Vector Lab</h3>
                                <p className="text-lg font-black tracking-tight text-white leading-tight">GIS Tools</p>
                            </div>
                        </div>
                        <button className="btn btn-xs btn-ghost" onClick={onToggleOpen}>
                            <i className={`bi bi-chevron-${isOpen ? 'right' : 'left'}`}></i>
                        </button>
                    </div>

                    <div className="card border-slate-800/70 bg-slate-900/40 mb-4">
                        <label className="text-[9px] uppercase tracking-widest font-black text-slate-500 mb-2 block">Capa activa</label>
                        <select
                            className="select select-xs w-full bg-slate-950 border-slate-700 text-[10px]"
                            value={activeLayerId || ''}
                            onChange={(e) => onSelectActiveLayer(e.target.value)}
                        >
                            <option value="">-- Sin capa activa --</option>
                            {(layers || []).map((layer) => (
                                <option key={layer.id} value={layer.id}>{layer.name}</option>
                            ))}
                        </select>
                        <div className="mt-3 text-[9px] text-slate-500 uppercase tracking-widest font-black flex justify-between">
                            <span>Seleccion</span>
                            <span>{selectedCount}</span>
                        </div>
                    </div>

                    <div className="card border-slate-800/70 bg-slate-900/40 mb-4">
                        <div className="flex justify-between items-center mb-2">
                            <span className="text-[9px] uppercase tracking-widest font-black text-slate-500">Snapping</span>
                            <input
                                type="checkbox"
                                className="toggle toggle-xs toggle-info"
                                checked={Boolean(snapping?.enabled)}
                                onChange={(e) => onSnappingChange({ ...snapping, enabled: e.target.checked })}
                            />
                        </div>
                        <label className="text-[9px] text-slate-500 uppercase tracking-widest font-black">Tolerancia (m)</label>
                        <input
                            type="number"
                            className="input input-xs w-full bg-slate-950 border-slate-700 text-[10px]"
                            value={snapping?.toleranceMeters ?? 12}
                            min={1}
                            step={1}
                            onChange={(e) => onSnappingChange({ ...snapping, toleranceMeters: Number(e.target.value) || 1 })}
                        />
                        <label className="text-[9px] text-slate-500 uppercase tracking-widest font-black mt-2 block">Ambito</label>
                        <select
                            className="select select-xs w-full bg-slate-950 border-slate-700 text-[10px]"
                            value={snapping?.scope || 'active'}
                            onChange={(e) => onSnappingChange({ ...snapping, scope: e.target.value })}
                        >
                            <option value="active">Capa activa</option>
                            <option value="all">Todas las capas</option>
                        </select>
                    </div>

                    <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                        {(categories || []).map((category) => (
                            <div key={category.id} className="card border-slate-800/70 bg-slate-900/40">
                                <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-cyan-400 mb-3 flex items-center gap-2">
                                    <i className={`bi ${category.icon}`}></i> {category.label}
                                </h4>
                                <div className="grid grid-cols-2 gap-2">
                                    {category.tools.map((tool) => (
                                        <button
                                            key={tool.id}
                                            title={tool.tooltip}
                                            className={`btn btn-xs justify-start gap-2 px-2 normal-case text-[9px] ${activeToolId === tool.id ? 'btn-info text-white' : 'btn-outline border-slate-700 text-slate-300'}`}
                                            onClick={() => onActivateTool(tool.id)}
                                        >
                                            <i className={`bi ${tool.icon}`}></i>
                                            <span className="truncate">{tool.name}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
                        <div className="card border-slate-800/70 bg-slate-900/40">
                            <h4 className="text-[10px] uppercase tracking-[0.2em] font-black text-cyan-400 mb-3 flex items-center gap-2">
                                <i className="bi bi-arrow-repeat"></i> Historial
                            </h4>
                            <div className="grid grid-cols-2 gap-2">
                                <button className="btn btn-xs btn-outline border-slate-700" onClick={onUndo} disabled={!canUndo}>
                                    <i className="bi bi-arrow-counterclockwise"></i> Undo
                                </button>
                                <button className="btn btn-xs btn-outline border-slate-700" onClick={onRedo} disabled={!canRedo}>
                                    <i className="bi bi-arrow-clockwise"></i> Redo
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="pt-4 border-t border-slate-800/60 mt-4">
                        {activeTool && (
                            <div className="card border-cyan-700/20 bg-cyan-900/10 mb-3">
                                <h4 className="text-[10px] uppercase font-black tracking-[0.2em] text-cyan-300 mb-3 flex items-center gap-2">
                                    <i className={`bi ${activeTool.icon}`}></i> {activeTool.name}
                                </h4>

                                <div className="space-y-2">
                                    {(activeTool.params || []).map((field) => (
                                        <div key={field.key}>
                                            {renderParamField({
                                                field,
                                                value: params?.[activeTool.id]?.[field.key],
                                                onChange: (key, value) => onParamChange(activeTool.id, key, value),
                                                layers,
                                                activeLayer,
                                                fieldOptions
                                            })}
                                        </div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-2 gap-2 mt-4">
                                    <button className="btn btn-xs btn-outline border-cyan-700" onClick={onPreview}>
                                        <i className="bi bi-eye-fill"></i> Preview
                                    </button>
                                    <button className="btn btn-xs btn-info text-white" onClick={onExecute}>
                                        <i className="bi bi-play-fill"></i> Execute
                                    </button>
                                    <button className="btn btn-xs btn-success text-white" onClick={onCommit} disabled={!canApply}>
                                        <i className="bi bi-check2-circle"></i> Apply
                                    </button>
                                    <button className="btn btn-xs btn-outline border-slate-700" onClick={onResetDraft} disabled={!hasPreview}>
                                        <i className="bi bi-x-circle"></i> Reset
                                    </button>
                                </div>
                            </div>
                        )}

                        {progress && (
                            <div className="mb-2">
                                <div className="text-[9px] uppercase tracking-widest font-black text-slate-500 mb-1">{progress.label || 'Processing'}</div>
                                <progress className="progress progress-info w-full h-1" value={progress.value || 0} max="100"></progress>
                            </div>
                        )}

                        <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest min-h-[14px]">
                            {message || (activeTool ? activeTool.tooltip : 'Seleccione una herramienta vectorial')}
                        </p>
                    </div>
                </div>

            </>
        );
    });

    // --------------------------------------------------------------------
    // Public API
    // --------------------------------------------------------------------
    window.GisEngine = GisEngine;
    window.VectorToolCatalog = VectorToolCatalog;
    window.ToolController = ToolController;
    window.getVectorToolDefinition = getToolDefinition;
    window.getDefaultVectorToolParams = createDefaultToolParams;
    window.isMapInteractiveVectorTool = isMapInteractiveTool;

    // --------------------------------------------------------------------
    // Styles
    // --------------------------------------------------------------------
    const style = document.createElement('style');
    style.innerHTML = `
        .vector-sidebar {
            background: #020617;
            border-left: 1px solid #1e293b;
            padding: 1.6rem 1.2rem;
            height: 100vh;
            position: fixed;
            right: 0;
            top: 0;
            width: 360px;
            transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1);
            z-index: 80;
            overflow-y: auto;
            box-shadow: -20px 0 50px rgba(0, 0, 0, 0.35);
            display: flex;
            flex-direction: column;
        }
        .vector-sidebar.collapsed {
            transform: translateX(360px);
        }
        .vector-sidebar-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 1rem;
            padding-bottom: 1rem;
            border-bottom: 1px solid rgba(30, 41, 59, 0.7);
        }
        .ui-theme-light .vector-sidebar {
            background: #ffffff;
            border-left-color: #cbd5e1;
            box-shadow: -20px 0 50px rgba(0,0,0,0.05);
        }
        .vector-sidebar .card {
            border-radius: 1rem;
            padding: 0.9rem;
            margin-bottom: 0;
        }
    `;
    document.head.appendChild(style);
})();
