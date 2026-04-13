const fs = require('fs');
let code = fs.readFileSync('map.js', 'utf8');

const anchor1 = '            function buildControllerHash() {';
const anchor2 = '            layersRef.current.fireOnMove = updateCanvas;';

if (code.includes(anchor1) && code.includes(anchor2)) {
    const p1 = code.indexOf(anchor1);
    const p2 = code.indexOf(anchor2);
    if (p1 > -1 && p2 > -1) {
        let replacement = `            function getOriginSeeds() {
                var ts = window.threatSimulation || {};
                var ocs = (ts.originControllers && ts.originControllers.length > 0)
                    ? ts.originControllers
                    : null;
                if (!ocs) {
                    return [{ lat: centerLat, lon: centerLon }];
                }
                var seeds = [];
                for (var oi = 0; oi < ocs.length; oi++) {
                    var oc = ocs[oi];
                    if (oc.type === 'point' && oc.coord) {
                        seeds.push({ lat: oc.coord[0], lon: oc.coord[1] });
                    }
                }
                return seeds.length > 0 ? seeds : [{ lat: centerLat, lon: centerLon }];
            }

            // --- NEW: Global fire animation state variables ---
            var originSeed = getOriginSeeds()[0];
            
            var polyBounds = L.polygon(polyCoords).getBounds();
            var boundsNorth = polyBounds.getNorth();
            var boundsSouth = polyBounds.getSouth();
            var boundsEast = polyBounds.getEast();
            var boundsWest = polyBounds.getWest();

            var corners = [
                [boundsSouth, boundsWest],
                [boundsNorth, boundsWest],
                [boundsNorth, boundsEast],
                [boundsSouth, boundsEast]
            ];
            var maxDist = 0;
            corners.forEach(c => {
                var dlat = c[0] - originSeed.lat;
                var dlon = c[1] - originSeed.lon;
                var dist = Math.sqrt(dlat*dlat + dlon*dlon);
                if (dist > maxDist) maxDist = dist;
            });

            var fireAdvanceProgress = 0.0;
            var baseFireSpeed = 0.0005; 
            var resetDelay = 3000;
            var lastFullBurnTime = 0;

            function createParticle(initialLat, initialLon) {
                return {
                    lat: initialLat,
                    lon: initialLon,
                    r: 1.5 + Math.random() * 4,
                    life: 1.0, 
                    v: 0.00002 + Math.random() * 0.00006, 
                    offset: Math.random() * 100, 
                    isSpark: Math.random() > 0.8 
                };
            }

            var initialParticleCount = 600; 

            // Initial fill front
            for(var i=0; i<initialParticleCount; i++) {
                var attempts = 0;
                while (attempts < 10) {
                    var angle = Math.random() * Math.PI * 2;
                    var r = Math.random() * maxDist * 0.1;
                    var pLat = originSeed.lat + r * Math.sin(angle);
                    var pLon = originSeed.lon + r * Math.cos(angle);
                    if (isPointInPoly([pLat, pLon], polyCoords)) {
                        particles.push(createParticle(pLat, pLon));
                        break;
                    }
                    attempts++;
                }
            }

            function updateCanvas() {
                if (!layersRef.current || !layersRef.current.fireCanvas) return;
                
                var dSpeed = typeof particleSpeed !== 'undefined' ? particleSpeed / 100 : 0.5;
                originSeed = getOriginSeeds()[0];

                var size = map.getSize();
                var topLeft = map.containerPointToLayerPoint([0, 0]);
                L.DomUtil.setPosition(canvas, topLeft);
                if (canvas.width !== size.x || canvas.height !== size.y) {
                    canvas.width = size.x;
                    canvas.height = size.y;
                }
                var ctx = canvas.getContext('2d');
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                if (fireAdvanceProgress < 1.0) {
                    fireAdvanceProgress += (baseFireSpeed * dSpeed * 2);
                } else {
                    if (lastFullBurnTime === 0) {
                        lastFullBurnTime = performance.now();
                    }
                    if (performance.now() - lastFullBurnTime > resetDelay) {
                        fireAdvanceProgress = 0.0;
                        particles = []; 
                        lastFullBurnTime = 0;
                        for(var i=0; i<initialParticleCount; i++) {
                            var attempts = 0;
                            while (attempts < 10) {
                                var angle = Math.random() * Math.PI * 2;
                                var r = Math.random() * maxDist * 0.1;
                                var pLat = originSeed.lat + r * Math.sin(angle);
                                var pLon = originSeed.lon + r * Math.cos(angle);
                                if (isPointInPoly([pLat, pLon], polyCoords)) {
                                    particles.push(createParticle(pLat, pLon));
                                    break;
                                }
                                attempts++;
                            }
                        }
                    }
                }

                var currentFireFrontDist = maxDist * fireAdvanceProgress;

                particles.forEach(function(p, i) {
                    var inPoly = isPointInPoly([p.lat, p.lon], polyCoords);

                    p.lat += p.isSpark ? p.v * 1.5 : p.v;
                    p.life -= inPoly ? 0.006 : 0.09;

                    var oob = p.lat > boundsNorth + 0.1 || p.lat < boundsSouth - 0.1 || 
                              p.lon > boundsEast + 0.1 || p.lon < boundsWest - 0.1;

                    if (p.life <= 0 || oob) {
                        var newLat, newLon;

                        if (fireAdvanceProgress < 1.0 && Math.random() < 0.8) {
                            var angle = Math.random() * Math.PI * 2;
                            var r = currentFireFrontDist + (Math.random() - 0.5) * maxDist * 0.05; 
                            if (r < 0) r = 0;
                            newLat = originSeed.lat + r * Math.sin(angle);
                            newLon = originSeed.lon + r * Math.cos(angle);
                        } else {
                            var effMaxDist = (fireAdvanceProgress < 1.0) ? currentFireFrontDist : maxDist; 
                            var angle = Math.random() * Math.PI * 2;
                            var r = Math.random() * effMaxDist; 
                            newLat = originSeed.lat + r * Math.sin(angle);
                            newLon = originSeed.lon + r * Math.cos(angle);
                        }

                        var attempts = 0;
                        while (!isPointInPoly([newLat, newLon], polyCoords) && attempts < 10) {
                            if (fireAdvanceProgress < 1.0 && Math.random() < 0.8) {
                                var angle2 = Math.random() * Math.PI * 2;
                                var r2 = currentFireFrontDist + (Math.random() - 0.5) * maxDist * 0.05;
                                if (r2 < 0) r2 = 0;
                                newLat = originSeed.lat + r2 * Math.sin(angle2);
                                newLon = originSeed.lon + r2 * Math.cos(angle2);
                            } else {
                                var effMaxDist2 = (fireAdvanceProgress < 1.0) ? currentFireFrontDist : maxDist;
                                var angle3 = Math.random() * Math.PI * 2;
                                var r3 = Math.random() * effMaxDist2;
                                newLat = originSeed.lat + r3 * Math.sin(angle3);
                                newLon = originSeed.lon + r3 * Math.cos(angle3);
                            }
                            attempts++;
                        }
                        
                        if (!isPointInPoly([newLat, newLon], polyCoords)) {
                            newLat = originSeed.lat + (Math.random() - 0.5) * maxDist * 0.1;
                            newLon = originSeed.lon + (Math.random() - 0.5) * maxDist * 0.1;
                        }

                        Object.assign(p, createParticle(newLat, newLon));
                    }

                    var pos = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);
                    pos.x += Math.sin(p.life * (p.isSpark ? 15 : 5) + p.offset) * (p.isSpark ? 3 : 1.5);

                    ctx.beginPath();
                    if (p.isSpark) {
                        ctx.arc(pos.x, pos.y, p.r * 0.5, 0, Math.PI*2);
                        ctx.fillStyle = \`rgba(255, 255, 100, \${p.life})\`;
                        ctx.shadowBlur = 10; 
                        ctx.shadowColor = 'yellow';
                    }
                    else if (p.life > 0.4) {
                        var rRender = p.r * (0.8 + p.life);
                        ctx.arc(pos.x, pos.y, rRender, 0, Math.PI*2);
                        var green = Math.floor((1.0 - p.life) * 230 + 15);
                        ctx.fillStyle = \`rgba(255,\${green},0,\${p.life * (inPoly ? 0.8 : 0.2)})\`;
                        if (inPoly) {
                            ctx.shadowBlur = 8; 
                            ctx.shadowColor = 'rgba(255, 30, 0, 0.5)';
                        }
                    }
                    else {
                        var rHumo = p.r * (1.2 + (1.0 - p.life) * 4);
                        ctx.arc(pos.x, pos.y, rHumo, 0, Math.PI*2);
                        ctx.fillStyle = \`rgba(60, 60, 60,\${p.life * (inPoly ? 0.4 : 0.05)})\`;
                        ctx.shadowBlur = 0;
                    }
                    ctx.fill();
                });
                
                layersRef.current.fireAnim = requestAnimationFrame(updateCanvas);
            }

`;
        code = code.substring(0, p1) + replacement + code.substring(p2);
        fs.writeFileSync('map.js', code, 'utf8');
        console.log('Successfully patched map.js!');
    } else { console.log('not found anchors'); }
} else { console.log('Anchors missing'); }
