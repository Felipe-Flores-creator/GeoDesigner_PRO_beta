const fs = require("fs");
let code = fs.readFileSync("map.js", "utf8");

const startTokens = "            function buildControllerHash() {";
const endTokens = "                layersRef.current.fireOnMove = updateCanvas;";

if (code.includes(startTokens) && code.includes(endTokens)) {
    const p1 = code.indexOf(startTokens);
    const p2 = code.indexOf(endTokens);
    if (p1 > -1 && p2 > -1) {
        const replacement = `            function getOriginSeeds() {
                var ts = window.threatSimulation || {};
                var ocs = (ts.originControllers && ts.originControllers.length > 0)
                    ? ts.originControllers
                    : null;
                if (!ocs) return [{ lat: centerLat, lon: centerLon }];
                
                var seeds = [];
                for (var oi = 0; oi < ocs.length; oi++) {
                    var oc = ocs[oi];
                    if (oc.type === "point" && oc.coord) {
                        seeds.push({ lat: oc.coord[0], lon: oc.coord[1] });
                    }
                }
                return seeds.length > 0 ? seeds : [{ lat: centerLat, lon: centerLon }];
            }

            // Global fire animation state variables
            var bounds = L.polygon(polyCoords).getBounds();
            var polyBoundsSouth = bounds.getSouth();
            var polyBoundsNorth = bounds.getNorth();
            var polyBoundsWest = bounds.getWest();
            var polyBoundsEast = bounds.getEast();

            var originSeed = getOriginSeeds()[0];

            // Calculate max distance from origin to bounding box to cover the entire shape radially
            var corners = [
                [polyBoundsSouth, polyBoundsWest],
                [polyBoundsNorth, polyBoundsWest],
                [polyBoundsNorth, polyBoundsEast],
                [polyBoundsSouth, polyBoundsEast]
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

            // Func helper to get random point in radial distance
            function getRadialSpawnPoint(frontDist, isFront) {
                var attempts = 0;
                var newLat, newLon;
                while (attempts < 10) {
                    var angle = Math.random() * Math.PI * 2;
                    var r;
                    if (isFront) {
                        r = Math.max(0, frontDist + (Math.random() - 0.5) * maxDist * 0.05);
                    } else {
                        var effMaxDist = (fireAdvanceProgress < 1.0) ? frontDist : maxDist;
                        r = Math.random() * effMaxDist;
                    }
                    newLat = originSeed.lat + r * Math.sin(angle);
                    newLon = originSeed.lon + r * Math.cos(angle);
                    if (isPointInPoly([newLat, newLon], polyCoords)) {
                        return {lat: newLat, lon: newLon};
                    }
                    attempts++;
                }
                // Fallback inside poly bounds
                return {
                    lat: polyBoundsSouth + Math.random() * (polyBoundsNorth - polyBoundsSouth),
                    lon: polyBoundsWest + Math.random() * (polyBoundsEast - polyBoundsWest)
                };
            }

            // Initial fill front
            for(var i=0; i<initialParticleCount; i++) {
                var initP = getRadialSpawnPoint(maxDist * 0.01, true);
                particles.push(createParticle(initP.lat, initP.lon));
            }

            function updateCanvas() {
                if (!layersRef.current || !layersRef.current.fireCanvas) return;
                
                var dSpeed = typeof particleSpeed !== "undefined" ? particleSpeed / 100 : 0.5;
                var fireAdvanceSpeed = baseFireSpeed * (dSpeed * 2);

                originSeed = getOriginSeeds()[0]; // dynamic origin update

                var size = map.getSize();
                var topLeft = map.containerPointToLayerPoint([0, 0]);
                L.DomUtil.setPosition(canvas, topLeft);
                if (canvas.width !== size.x || canvas.height !== size.y) {
                    canvas.width = size.x;
                    canvas.height = size.y;
                }
                var ctx = canvas.getContext("2d");
                ctx.clearRect(0, 0, canvas.width, canvas.height);

                if (fireAdvanceProgress < 1.0) {
                    fireAdvanceProgress += fireAdvanceSpeed;
                } else {
                    if (lastFullBurnTime === 0) {
                        lastFullBurnTime = performance.now();
                    }
                    if (performance.now() - lastFullBurnTime > resetDelay) {
                        fireAdvanceProgress = 0.0;
                        particles = []; 
                        lastFullBurnTime = 0;
                        for(var i=0; i<initialParticleCount; i++) {
                            var initP = getRadialSpawnPoint(maxDist * 0.01, true);
                            particles.push(createParticle(initP.lat, initP.lon));
                        }
                    }
                }

                var currentFireFrontDist = maxDist * fireAdvanceProgress;

                particles.forEach(function(p, i) {
                    var inPoly = isPointInPoly([p.lat, p.lon], polyCoords);

                    p.lat += p.isSpark ? p.v * 1.5 : p.v;
                    p.life -= inPoly ? 0.006 : 0.09;

                    var isOOB = p.lat > polyBoundsNorth + 0.1 || p.lat < polyBoundsSouth - 0.1 || 
                                p.lon > polyBoundsEast + 0.1 || p.lon < polyBoundsWest - 0.1;

                    if (p.life <= 0 || isOOB) {
                        var spawnIsFront = (fireAdvanceProgress < 1.0 && Math.random() < 0.8);
                        var newP = getRadialSpawnPoint(currentFireFrontDist, spawnIsFront);
                        Object.assign(p, createParticle(newP.lat, newP.lon));
                    }

                    var pos = map.latLngToLayerPoint([p.lat, p.lon]).subtract(topLeft);
                    pos.x += Math.sin(p.life * (p.isSpark ? 15 : 5) + p.offset) * (p.isSpark ? 3 : 1.5);

                    ctx.beginPath();
                    if (p.isSpark) {
                        ctx.arc(pos.x, pos.y, p.r * 0.5, 0, Math.PI*2);
                        ctx.fillStyle = "rgba(255, 255, 100, " + p.life + ")";
                        ctx.shadowBlur = 10; 
                        ctx.shadowColor = "yellow";
                    }
                    else if (p.life > 0.4) {
                        var rRender = p.r * (0.8 + p.life);
                        ctx.arc(pos.x, pos.y, rRender, 0, Math.PI*2);
                        var green = Math.floor((1.0 - p.life) * 230 + 15);
                        ctx.fillStyle = "rgba(255," + green + ",0," + (p.life * (inPoly ? 0.8 : 0.2)) + ")";
                        if (inPoly) {
                            ctx.shadowBlur = 8; 
                            ctx.shadowColor = "rgba(255, 30, 0, 0.5)";
                        }
                    }
                    else {
                        var rHumo = p.r * (1.2 + (1.0 - p.life) * 4);
                        ctx.arc(pos.x, pos.y, rHumo, 0, Math.PI*2);
                        ctx.fillStyle = "rgba(60, 60, 60," + (p.life * (inPoly ? 0.4 : 0.05)) + ")";
                        ctx.shadowBlur = 0;
                    }
                    ctx.fill();
                });

                layersRef.current.fireAnim = requestAnimationFrame(updateCanvas);
            }

`;
        code = code.substring(0, p1) + replacement + code.substring(p2);
        fs.writeFileSync("map.js", code, "utf8");
        console.log("Success");
    } else {
        console.log("Not found indexes");
    }
} else {
    console.log("Tokens not found");
}

