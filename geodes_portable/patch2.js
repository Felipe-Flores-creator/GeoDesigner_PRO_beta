const fs = require('fs');
let code = fs.readFileSync('map.js', 'utf8');

// 1. Remove velocity controllers rendering
const tsstart =             // Controladores de Velocidad (Aceleradores/Frenos);
const tsend =             function getOriginSeeds() {;
if (code.includes(tsstart) && code.includes(tsend)) {
    code = code.substring(0, code.indexOf(tsstart)) + code.substring(code.indexOf(tsend));
} else { throw new Error('CANT FIND CONTROLLERS BLOCK'); }

// 2. Rewrite fire update loop to ensure flawless origin integration!
const hook1 =             function getOriginSeeds() {;
const hook2 =             layersRef.current.fireOnMove = updateCanvas;;

if (code.includes(hook1) && code.includes(hook2)) {
    const p1 = code.indexOf(hook1);
    const p2 = code.indexOf(hook2);
    let replacement = \            function getOriginSeeds() {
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

            // --- Global fire animation state variables ---
            var polyBounds = L.polygon(polyCoords).getBounds();
            var boundsNorth = polyBounds.getNorth();
            var boundsSouth = polyBounds.getSouth();
            var boundsEast = polyBounds.getEast();
            var boundsWest = polyBounds.getWest();

            var fireAdvanceProgress = 0.0;
            var baseFireSpeed = 0.0005; 
            var resetDelay = 3000;
            var lastFullBurnTime = 0;
            var currentFireFrontDist = 0;
            var maxDist = 0;

            function calculateMaxDist(seedLat, seedLon) {
                var corners = [
                    [boundsSouth, boundsWest],
                    [boundsNorth, boundsWest],
                    [boundsNorth, boundsEast],
                    [boundsSouth, boundsEast]
                ];
                var mx = 0;
                corners.forEach(c => {
                    var dlat = c[0] - seedLat;
                    var dlon = c[1] - seedLon;
                    var dist = Math.sqrt(dlat*dlat + dlon*dlon);
                    if (dist > mx) mx = dist;
                });
                return mx;
            }

            function getSpawnPoint(origLat, origLon, isFront) {
                var target = (fireAdvanceProgress < 1.0) ? currentFireFrontDist : maxDist;
                
                // 1. Polar attempt (fast for small circles, guarantees origin accuracy)
                for (var att = 0; att < 50; att++) {
                    var angle = Math.random() * Math.PI * 2;
                    var r = isFront 
                        ? Math.max(0, target - Math.random() * maxDist * 0.05)
                        : Math.random() * target;
                        
                    var pLat = origLat + r * Math.sin(angle);
                    var pLon = origLon + r * Math.cos(angle);
                    if (isPointInPoly([pLat, pLon], polyCoords)) {
                        return {lat: pLat, lon: pLon};
                    }
                }

                // 2. Bounding Box attempt (fast for large circles spanning most of polygon)
                for (var attB = 0; attB < 150; attB++) {
                    var bbLat = boundsSouth + Math.random() * (boundsNorth - boundsSouth);
                    var bbLon = boundsWest + Math.random() * (boundsEast - boundsWest);
                    if (isPointInPoly([bbLat, bbLon], polyCoords)) {
                        var dlat = bbLat - origLat;
                        var dlon = bbLon - origLon;
                        var dist = Math.sqrt(dlat*dlat + dlon*dlon);
                        
                        if (isFront) {
                            if (dist <= target && dist > target - maxDist * 0.05) {
                                return {lat: bbLat, lon: bbLon};
                            }
                        } else {
                            if (dist <= target) {
                                return {lat: bbLat, lon: bbLon};
                            }
                        }
                    }
                }

                // 3. Inside polygon anywhere fallback (prevent clumping at origin)
                for (var attC = 0; attC < 30; attC++) {
                    var bLat = boundsSouth + Math.random() * (boundsNorth - boundsSouth);
                    var bLon = boundsWest + Math.random() * (boundsEast - boundsWest);
                    if (isPointInPoly([bLat, bLon], polyCoords)) return {lat: bLat, lon: bLon};
                }
                
                return {lat: origLat, lon: origLon};
            }

            function createParticle(pLat, pLon) {
                return {
                    lat: pLat,
                    lon: pLon,
                    r: 1.5 + Math.random() * 4,
                    life: 1.0, 
                    v: 0.00002 + Math.random() * 0.00006, 
                    offset: Math.random() * 100, 
                    isSpark: Math.random() > 0.8 
                };
            }

            var initialParticleCount = 600; 

            // Initialize exactly at the correct origin dynamically!
            var initialSeed = getOriginSeeds()[0];
            maxDist = calculateMaxDist(initialSeed.lat, initialSeed.lon);
            currentFireFrontDist = maxDist * 0.02; // Tiny initial start

            for(var i=0; i<initialParticleCount; i++) {
                var p = getSpawnPoint(initialSeed.lat, initialSeed.lon, true);
                particles.push(createParticle(p.lat, p.lon));
            }

            function updateCanvas() {
                if (!layersRef.current || !layersRef.current.fireCanvas) return;
                
                var size = map.getSize();
                var topLeft = map.containerPointToLayerPoint([0, 0]);
                L.DomUtil.setPosition(canvas, topLeft);
                if (canvas.width !== size.x || canvas.height !== size.y) {
                    canvas.width = size.x;
                    canvas.height = size.y;
                }
                var ctx = canvas.getContext('2d');
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                // DYNAMIC ORIGIN READ
                var originSeed = getOriginSeeds()[0];
                maxDist = calculateMaxDist(originSeed.lat, originSeed.lon);

                var dSpeed = typeof particleSpeed !== 'undefined' ? particleSpeed / 100 : 0.5;

                if (fireAdvanceProgress < 1.0) {
                    fireAdvanceProgress += (baseFireSpeed * dSpeed * 2);
                } else {
                    if (lastFullBurnTime === 0) {
                        lastFullBurnTime = performance.now();
                    }
                    // Reset Delay logic exactly from user snippet
                    if (performance.now() - lastFullBurnTime > resetDelay) {
                        fireAdvanceProgress = 0.0;
                        particles = []; 
                        lastFullBurnTime = 0;
                        currentFireFrontDist = maxDist * 0.02;
                        for(var i=0; i<initialParticleCount; i++) {
                            var pNew = getSpawnPoint(originSeed.lat, originSeed.lon, true);
                            particles.push(createParticle(pNew.lat, pNew.lon));
                        }
                    }
                }

                currentFireFrontDist = maxDist * fireAdvanceProgress;

                ctx.save(); // Sin clip según el snippet
                
                particles.forEach(function(p) {
                    var inPoly = isPointInPoly([p.lat, p.lon], polyCoords);

                    // Literal movement math from user: p.lat aumenta
                    p.lat += p.isSpark ? p.v * 1.5 : p.v;
                    p.life -= inPoly ? 0.006 : 0.09;

                    // OOB checks
                    var oob = p.lat > boundsNorth + 0.1 || p.lat < boundsSouth - 0.1 || 
                              p.lon > boundsEast + 0.1 || p.lon < boundsWest - 0.1;

                    // MAGIC OF THE CURTAIN: spawn exactly from the origin circle
                    if (p.life <= 0 || oob) {
                        var isFront = (fireAdvanceProgress < 1.0 && Math.random() < 0.8);
                        var newPt = getSpawnPoint(originSeed.lat, originSeed.lon, isFront);
                        Object.assign(p, createParticle(newPt.lat, newPt.lon));
                    }

                    var pos = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);
                    pos.x += Math.sin(p.life * (p.isSpark ? 15 : 5) + p.offset) * (p.isSpark ? 3 : 1.5);

                    ctx.beginPath();
                    if (p.isSpark) {
                        ctx.arc(pos.x, pos.y, p.r * 0.5, 0, Math.PI*2);
                        ctx.fillStyle = \gba(255, 255, 100, \)\;
                        ctx.shadowBlur = 10; 
                        ctx.shadowColor = 'yellow';
                    }
                    else if (p.life > 0.4) {
                        var rRender = p.r * (0.8 + p.life);
                        ctx.arc(pos.x, pos.y, rRender, 0, Math.PI*2);
                        var green = Math.floor((1.0 - p.life) * 230 + 15);
                        ctx.fillStyle = \gba(255,\,0,\)\;
                        if (inPoly) {
                            ctx.shadowBlur = 8; 
                            ctx.shadowColor = 'rgba(255, 30, 0, 0.5)';
                        }
                    }
                    else {
                        var rHumo = p.r * (1.2 + (1.0 - p.life) * 4);
                        ctx.arc(pos.x, pos.y, rHumo, 0, Math.PI*2);
                        ctx.fillStyle = \gba(60, 60, 60,\)\;
                        ctx.shadowBlur = 0;
                    }
                    ctx.fill();
                });
                
                ctx.restore();
                layersRef.current.fireAnim = requestAnimationFrame(updateCanvas);
            }

\;
    code = code.substring(0, p1) + replacement + code.substring(p2);
    fs.writeFileSync('map.js', code, 'utf8');
    console.log('Successfully written map js!');
} else { throw new Error('CANT FIND END SEGMENTS'); }

