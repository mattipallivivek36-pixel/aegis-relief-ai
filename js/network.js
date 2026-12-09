// AEGIS-NET Regional GIS Graph, Disaster Scenarios & Hazard-Aware A* Pathfinder

window.AEGIS = window.AEGIS || {};

(function (AEGIS) {
  const SUPPLY_LABELS = {
    medical: 'Medical Kits',
    water: 'Clean Water',
    food: 'Food Rations',
    power: 'Generators'
  };

  function createBaseNodes() {
    return [
      // Regional Suppliers
      { id: 'SUP_NORTH', name: 'NorthRidge Pharma & Depot', type: 'supplier', x: 145, y: 110, elevation: 92,
        inventory: { medical: 180, water: 220, food: 160, power: 90 } },
      { id: 'SUP_WEST', name: 'WestGate Logistics Hub', type: 'supplier', x: 115, y: 455, elevation: 68,
        inventory: { medical: 95, water: 300, food: 280, power: 110 } },
      { id: 'SUP_EAST', name: 'EastPort Cold-Chain', type: 'supplier', x: 855, y: 140, elevation: 54,
        inventory: { medical: 210, water: 150, food: 120, power: 75 } },
      { id: 'SUP_SOUTH', name: 'SouthValley Reserve', type: 'supplier', x: 810, y: 535, elevation: 72,
        inventory: { medical: 110, water: 240, food: 260, power: 130 } },

      // Hospitals & Critical Facilities
      { id: 'HOSP_CENTRAL', name: 'Metro General Hospital', type: 'hospital', x: 475, y: 270, elevation: 34, people: 640 },
      { id: 'HOSP_DELTA', name: 'Delta Bay Trauma Center', type: 'hospital', x: 650, y: 430, elevation: 18, people: 420 },

      // Relief Shelters
      { id: 'SHL_HARBOR', name: 'Harborview Flood Shelter', type: 'shelter', x: 350, y: 495, elevation: 14, people: 1150 },
      { id: 'SHL_RIVER', name: 'Riverbend Community Hall', type: 'shelter', x: 545, y: 145, elevation: 42, people: 880 },
      { id: 'SHL_OAK', name: 'Oakwood High Relief Camp', type: 'shelter', x: 745, y: 280, elevation: 48, people: 960 },
      { id: 'SHL_CREEK', name: 'Cedar Creek Evacuation Zone', type: 'shelter', x: 265, y: 260, elevation: 29, people: 720 },

      // Tactical Road Junctions & Bridges
      { id: 'J_NORTH_PASS', name: 'North Ridge Interchange', type: 'junction', x: 340, y: 125, elevation: 78 },
      { id: 'J_BRIDGE_W', name: 'West Channel Bridge', type: 'junction', x: 325, y: 365, elevation: 16 },
      { id: 'J_BRIDGE_C', name: 'Central River Span', type: 'junction', x: 560, y: 345, elevation: 15 },
      { id: 'J_EAST_RIDGE', name: 'East Highland Bypass', type: 'junction', x: 695, y: 160, elevation: 66 },
      { id: 'J_SOUTH_GATE', name: 'South Causeway Junction', type: 'junction', x: 525, y: 515, elevation: 21 }
    ];
  }

  function createBaseEdges(nodes) {
    const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
    const specs = [
      ['E1', 'SUP_NORTH', 'J_NORTH_PASS', 'Ridge Expressway N', false, 'LOW'],
      ['E2', 'SUP_NORTH', 'SHL_CREEK', 'Foothill Corridor', false, 'LOW'],
      ['E3', 'J_NORTH_PASS', 'SHL_RIVER', 'Upper River Hwy', false, 'MEDIUM'],
      ['E4', 'J_NORTH_PASS', 'SHL_CREEK', 'Creekside Link', false, 'MEDIUM'],
      ['E5', 'SHL_CREEK', 'HOSP_CENTRAL', 'Midtown Arterial', false, 'MEDIUM'],
      ['E6', 'SHL_CREEK', 'J_BRIDGE_W', 'West Bank Approach', false, 'HIGH'],
      ['E7', 'SUP_WEST', 'J_BRIDGE_W', 'WestGate Freight Rd', false, 'MEDIUM'],
      ['E8', 'SUP_WEST', 'SHL_HARBOR', 'Coastal Beltway W', false, 'HIGH'],
      ['E9', 'J_BRIDGE_W', 'HOSP_CENTRAL', 'West Channel Bridge', true, 'HIGH'],
      ['E10', 'J_BRIDGE_W', 'SHL_HARBOR', 'Harbor Causeway', false, 'HIGH'],
      ['E11', 'SHL_HARBOR', 'J_SOUTH_GATE', 'South Basin Road', false, 'HIGH'],
      ['E12', 'HOSP_CENTRAL', 'SHL_RIVER', 'University Viaduct', false, 'LOW'],
      ['E13', 'HOSP_CENTRAL', 'J_BRIDGE_C', 'Central River Span', true, 'HIGH'],
      ['E14', 'SHL_RIVER', 'J_EAST_RIDGE', 'Highland Overpass', false, 'LOW'],
      ['E15', 'J_EAST_RIDGE', 'SUP_EAST', 'EastPort Connector', false, 'LOW'],
      ['E16', 'J_EAST_RIDGE', 'SHL_OAK', 'Oakwood Ridge Rd', false, 'LOW'],
      ['E17', 'SUP_EAST', 'SHL_OAK', 'Port Industrial Blvd', false, 'MEDIUM'],
      ['E18', 'HOSP_CENTRAL', 'SHL_OAK', 'Metro East Bypass', false, 'MEDIUM'],
      ['E19', 'J_BRIDGE_C', 'HOSP_DELTA', 'Delta Access Bridge', true, 'HIGH'],
      ['E20', 'SHL_OAK', 'HOSP_DELTA', 'East Delta Parkway', false, 'MEDIUM'],
      ['E21', 'J_BRIDGE_C', 'J_SOUTH_GATE', 'Lower Levee Road', false, 'HIGH'],
      ['E22', 'J_SOUTH_GATE', 'HOSP_DELTA', 'Bayshore Link', false, 'MEDIUM'],
      ['E23', 'HOSP_DELTA', 'SUP_SOUTH', 'SouthValley Arterial', false, 'LOW'],
      ['E24', 'J_SOUTH_GATE', 'SUP_SOUTH', 'Southern Freight Corridor', false, 'LOW'],
      ['E25', 'SUP_EAST', 'SUP_SOUTH', 'Outer Coastal Ring', false, 'MEDIUM']
    ];

    return specs.map(([id, from, to, name, isBridge, floodRisk]) => {
      const a = byId[from];
      const b = byId[to];
      const length = Math.hypot(a.x - b.x, a.y - b.y);
      return {
        id,
        from,
        to,
        name,
        isBridge,
        floodRisk,
        length,
        blocked: false,
        structuralFailure: false,
        floodLevel: 0
      };
    });
  }

  const SCENARIOS = {
    cyclone: {
      id: 'cyclone',
      label: 'Cyclone Surge & Coastal Flood',
      weatherText: 'Wind 78 km/h NE • Surge +3.4m • Heavy Rain 54 mm/hr',
      weatherLabel: 'CAT-3 CYCLONE',
      blockedEdges: ['E8', 'E10', 'E13'],
      structuralEdges: [],
      storms: [
        { id: 'ST1', x: 430, y: 455, radius: 118, vx: 7, vy: -4, intensity: 0.85, label: 'Storm Surge Cell Alpha' },
        { id: 'ST2', x: 675, y: 375, radius: 92, vx: -5, vy: 5, intensity: 0.7, label: 'Squall Line Bravo' }
      ],
      initialSos: [
        { targetId: 'SHL_HARBOR', supply: 'water', qty: 65, priority: 'CRITICAL' },
        { targetId: 'HOSP_DELTA', supply: 'medical', qty: 45, priority: 'CRITICAL' },
        { targetId: 'HOSP_CENTRAL', supply: 'power', qty: 30, priority: 'HIGH' }
      ]
    },
    river: {
      id: 'river',
      label: 'River Basin Flash Flood',
      weatherText: 'River Gauge +4.8m • Flash Flood Warning • Rain 68 mm/hr',
      weatherLabel: 'FLASH FLOOD',
      blockedEdges: ['E6', 'E9', 'E19', 'E21'],
      structuralEdges: ['E9'],
      storms: [
        { id: 'ST1', x: 440, y: 295, radius: 130, vx: 4, vy: 3, intensity: 0.9, label: 'Basin Deluge Core' }
      ],
      initialSos: [
        { targetId: 'SHL_CREEK', supply: 'food', qty: 80, priority: 'CRITICAL' },
        { targetId: 'HOSP_CENTRAL', supply: 'medical', qty: 55, priority: 'CRITICAL' },
        { targetId: 'SHL_RIVER', supply: 'water', qty: 70, priority: 'HIGH' }
      ]
    },
    quake: {
      id: 'quake',
      label: 'Bridge Collapse & Grid Disruption',
      weatherText: 'Aftershock Advisory • 2 Bridges Compromised • Wind 28 km/h',
      weatherLabel: 'GRID DISRUPTED',
      blockedEdges: ['E9', 'E13', 'E19'],
      structuralEdges: ['E9', 'E13'],
      storms: [
        { id: 'ST1', x: 615, y: 270, radius: 85, vx: 3, vy: 4, intensity: 0.5, label: 'Dust & Rain Band' }
      ],
      initialSos: [
        { targetId: 'HOSP_CENTRAL', supply: 'medical', qty: 70, priority: 'CRITICAL' },
        { targetId: 'SHL_OAK', supply: 'power', qty: 40, priority: 'CRITICAL' },
        { targetId: 'SHL_HARBOR', supply: 'food', qty: 60, priority: 'HIGH' }
      ]
    }
  };

  function createInitialFleet() {
    return [
      { id: 'TRK-01', callsign: 'Atlas Heavy 01', mode: 'TRUCK', icon: '🚚', homeNode: 'SUP_NORTH', currentNode: 'SUP_NORTH', x: 145, y: 110, speed: 68, capacity: 120, battery: 94, status: 'IDLE', route: [], routeIndex: 0, progress: 0, orderId: null, heading: 0 },
      { id: 'TRK-02', callsign: 'Titan Cargo 02', mode: 'TRUCK', icon: '🚚', homeNode: 'SUP_EAST', currentNode: 'SUP_EAST', x: 855, y: 140, speed: 66, capacity: 120, battery: 89, status: 'IDLE', route: [], routeIndex: 0, progress: 0, orderId: null, heading: 0 },
      { id: 'TRK-03', callsign: 'Vanguard Rig 03', mode: 'TRUCK', icon: '🚚', homeNode: 'SUP_SOUTH', currentNode: 'SUP_SOUTH', x: 810, y: 535, speed: 70, capacity: 140, battery: 96, status: 'IDLE', route: [], routeIndex: 0, progress: 0, orderId: null, heading: 0 },
      { id: 'AMP-04', callsign: 'Hydra Amphib 04', mode: 'AMPHIBIOUS', icon: '🚤', homeNode: 'SUP_WEST', currentNode: 'SUP_WEST', x: 115, y: 455, speed: 52, capacity: 90, battery: 91, status: 'IDLE', route: [], routeIndex: 0, progress: 0, orderId: null, heading: 0 },
      { id: 'DRN-05', callsign: 'SkyMed Drone 05', mode: 'DRONE', icon: '🛸', homeNode: 'SUP_NORTH', currentNode: 'SUP_NORTH', x: 145, y: 110, speed: 115, capacity: 55, battery: 98, status: 'IDLE', route: [], routeIndex: 0, progress: 0, orderId: null, heading: 0 },
      { id: 'DRN-06', callsign: 'AeroLift Drone 06', mode: 'DRONE', icon: '🛸', homeNode: 'SUP_EAST', currentNode: 'SUP_EAST', x: 855, y: 140, speed: 118, capacity: 55, battery: 95, status: 'IDLE', route: [], routeIndex: 0, progress: 0, orderId: null, heading: 0 }
    ];
  }

  function pointToSegmentDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function recomputeEdgeHazards(state) {
    const byId = Object.fromEntries(state.nodes.map(n => [n.id, n]));
    for (const edge of state.edges) {
      const a = byId[edge.from];
      const b = byId[edge.to];
      let stormImpact = 0;
      for (const storm of state.storms) {
        const d = pointToSegmentDist(storm.x, storm.y, a.x, a.y, b.x, b.y);
        if (d < storm.radius) {
          const factor = (1 - d / storm.radius) * storm.intensity;
          stormImpact = Math.max(stormImpact, factor);
        }
      }
      // Manual or scenario-locked flood level stays >= 0.75 if blocked
      if (edge.manualBlocked) {
        edge.floodLevel = 0.92;
        edge.blocked = true;
      } else if (edge.scenarioBlocked) {
        edge.floodLevel = edge.structuralFailure ? 1.0 : 0.82;
        edge.blocked = true;
      } else {
        const riskBoost = edge.floodRisk === 'HIGH' ? 0.3 : edge.floodRisk === 'MEDIUM' ? 0.14 : 0.04;
        edge.floodLevel = Math.min(1, stormImpact * (0.55 + riskBoost));
        edge.blocked = edge.floodLevel >= 0.68;
      }
    }
  }

  // Real Hazard-Aware A* Pathfinding
  function findSafeRoute(state, startId, goalId, mode) {
    const byId = Object.fromEntries(state.nodes.map(n => [n.id, n]));
    const start = byId[startId];
    const goal = byId[goalId];
    if (!start || !goal) return null;

    if (startId === goalId) {
      return { path: [startId], cost: 0, distance: 0, avoidedHazards: 0 };
    }

    // Drones can fly direct or via waypoint hops bypassing ground closures
    if (mode === 'DRONE') {
      const dist = Math.hypot(goal.x - start.x, goal.y - start.y);
      let stormPenalty = 1;
      for (const storm of state.storms) {
        const d = pointToSegmentDist(storm.x, storm.y, start.x, start.y, goal.x, goal.y);
        if (d < storm.radius) stormPenalty += 0.25 * storm.intensity;
      }
      return {
        path: [startId, goalId],
        cost: dist * stormPenalty,
        distance: Math.round(dist),
        avoidedHazards: state.edges.filter(e => e.blocked).length
      };
    }

    // Build adjacency list
    const adj = new Map();
    for (const n of state.nodes) adj.set(n.id, []);
    let blockedCount = 0;

    for (const edge of state.edges) {
      if (edge.blocked) blockedCount++;
      const traversable =
        mode === 'AMPHIBIOUS'
          ? !edge.structuralFailure && edge.floodLevel < 0.96
          : !edge.blocked && !edge.structuralFailure;

      if (!traversable) continue;

      const penalty =
        mode === 'AMPHIBIOUS'
          ? 1 + edge.floodLevel * 0.45
          : 1 + edge.floodLevel * 1.6 + (edge.floodRisk === 'HIGH' ? 0.15 : 0);

      const weight = edge.length * penalty;
      adj.get(edge.from).push({ to: edge.to, weight, length: edge.length, edgeId: edge.id });
      adj.get(edge.to).push({ to: edge.from, weight, length: edge.length, edgeId: edge.id });
    }

    const openSet = new Set([startId]);
    const cameFrom = new Map();
    const gScore = new Map([[startId, 0]]);
    const fScore = new Map([[startId, Math.hypot(goal.x - start.x, goal.y - start.y)]]);
    const distMap = new Map([[startId, 0]]);

    while (openSet.size > 0) {
      let current = null;
      let bestF = Infinity;
      for (const id of openSet) {
        const f = fScore.get(id) ?? Infinity;
        if (f < bestF) {
          bestF = f;
          current = id;
        }
      }

      if (current === goalId) {
        const path = [current];
        while (cameFrom.has(current)) {
          current = cameFrom.get(current);
          path.unshift(current);
        }
        return {
          path,
          cost: Math.round(gScore.get(goalId)),
          distance: Math.round(distMap.get(goalId)),
          avoidedHazards: blockedCount
        };
      }

      openSet.delete(current);
      const neighbors = adj.get(current) || [];
      for (const nb of neighbors) {
        const tentativeG = (gScore.get(current) ?? Infinity) + nb.weight;
        if (tentativeG < (gScore.get(nb.to) ?? Infinity)) {
          cameFrom.set(nb.to, current);
          gScore.set(nb.to, tentativeG);
          distMap.set(nb.to, (distMap.get(current) ?? 0) + nb.length);
          const nNode = byId[nb.to];
          const h = Math.hypot(goal.x - nNode.x, goal.y - nNode.y);
          fScore.set(nb.to, tentativeG + h);
          openSet.add(nb.to);
        }
      }
    }

    return null; // No safe ground path available
  }

  function createScenarioState(scenarioKey) {
    const scenario = SCENARIOS[scenarioKey] || SCENARIOS.cyclone;
    const nodes = createBaseNodes();
    const edges = createBaseEdges(nodes);

    for (const edge of edges) {
      if (scenario.blockedEdges.includes(edge.id)) {
        edge.scenarioBlocked = true;
        edge.blocked = true;
      }
      if (scenario.structuralEdges.includes(edge.id)) {
        edge.structuralFailure = true;
      }
    }

    const state = {
      scenarioKey: scenario.id,
      scenario,
      nodes,
      edges,
      storms: scenario.storms.map(s => ({ ...s })),
      fleet: createInitialFleet(),
      orders: [],
      logs: [],
      meshMessages: [],
      telemetryHistory: [],
      liveWeather: null,
      stats: {
        delivered: 0,
        peopleAssisted: 0,
        reroutes: 0,
        avgDispatchMs: 1.6
      },
      tickCount: 0,
      orderCounter: 100
    };

    recomputeEdgeHazards(state);
    return state;
  }

  AEGIS.SUPPLY_LABELS = SUPPLY_LABELS;
  AEGIS.SCENARIOS = SCENARIOS;
  AEGIS.createScenarioState = createScenarioState;
  AEGIS.recomputeEdgeHazards = recomputeEdgeHazards;
  AEGIS.findSafeRoute = findSafeRoute;
  AEGIS.pointToSegmentDist = pointToSegmentDist;
})(window.AEGIS);
