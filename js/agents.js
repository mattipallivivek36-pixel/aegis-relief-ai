// AEGIS-NET Collaborative 5-Agent Autonomous Coordination Engine

window.AEGIS = window.AEGIS || {};

(function (AEGIS) {
  function nowStamp() {
    const d = new Date();
    return d.toTimeString().slice(0, 8);
  }

  function pushLog(state, agent, message, onAgentFire, busMeta) {
    const time = nowStamp();
    state.logs.unshift({
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      agent,
      message,
      time
    });
    if (state.logs.length > 70) state.logs.length = 70;

    if (busMeta && state.meshMessages) {
      state.meshMessages.unshift({
        id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        from: busMeta.from || agent,
        to: busMeta.to || 'COMMANDER',
        protocol: busMeta.protocol || 'EVENT',
        summary: message,
        time
      });
      if (state.meshMessages.length > 35) state.meshMessages.length = 35;
    }

    if (onAgentFire) onAgentFire(agent, message, busMeta);
  }

  function getNode(state, id) {
    return state.nodes.find(n => n.id === id);
  }

  function getEdgeBetween(state, aId, bId) {
    return state.edges.find(
      e => (e.from === aId && e.to === bId) || (e.from === bId && e.to === aId)
    );
  }

  function submitSosOrder(state, { targetId, supply, qty, priority, parentOrderId, splitDepth }, onAgentFire) {
    const target = getNode(state, targetId);
    if (!target) return null;

    let orderId;
    if (parentOrderId) {
      orderId = `${parentOrderId}-B`;
    } else {
      state.orderCounter += 1;
      orderId = `SOS-${state.orderCounter}`;
    }

    const order = {
      id: orderId,
      targetId,
      targetName: target.name,
      supply,
      qty,
      requestedQty: qty,
      priority: priority || 'HIGH',
      status: 'PENDING',
      supplierId: null,
      vehicleId: null,
      route: [],
      reasoning: '',
      createdAt: state.tickCount,
      splitDepth: splitDepth || 0
    };

    state.orders.unshift(order);

    const supplyName = AEGIS.SUPPLY_LABELS[supply] || supply;
    pushLog(
      state,
      'COMMANDER',
      `Triage [${order.priority}] ${order.id}: ${qty}u ${supplyName} requested at ${target.name}. Requesting supplier & route bids.`,
      onAgentFire,
      { from: 'COMMANDER', to: 'SCOUT', protocol: 'BID_REQUEST' }
    );

    coordinateOrder(state, order, onAgentFire);
    return order;
  }

  function coordinateOrder(state, order, onAgentFire) {
    const suppliers = state.nodes.filter(n => n.type === 'supplier');
    const idleVehicles = state.fleet.filter(v => v.status === 'IDLE');

    if (idleVehicles.length === 0) {
      order.status = 'QUEUED';
      order.reasoning = 'All fleet units currently deployed; queued for next available unit.';
      pushLog(state, 'DISPATCH', `${order.id} queued — all 6 fleet units actively deployed.`, onAgentFire);
      return false;
    }

    // Evaluate (supplier, vehicle) combinations using SCOUT + PATHFINDER + DISPATCH
    let bestPlan = null;

    for (const sup of suppliers) {
      const available = sup.inventory[order.supply] || 0;
      if (available < Math.min(order.qty, 15)) continue;

      for (const veh of idleVehicles) {
        // Leg 1: vehicle current position -> supplier (if not already there)
        const leg1 = AEGIS.findSafeRoute(state, veh.currentNode, sup.id, veh.mode);
        if (!leg1) continue;

        // Leg 2: supplier -> target
        const leg2 = AEGIS.findSafeRoute(state, sup.id, order.targetId, veh.mode);
        if (!leg2) continue;

        const totalDist = leg1.distance + leg2.distance;
        const etaFactor = totalDist / veh.speed;
        const stockCoverage = Math.min(1, available / order.qty);
        const score = etaFactor * 10 - stockCoverage * 25 + (veh.mode === 'DRONE' && order.qty > veh.capacity ? 18 : 0);

        if (!bestPlan || score < bestPlan.score) {
          bestPlan = {
            score,
            supplier: sup,
            vehicle: veh,
            leg1,
            leg2,
            totalDist
          };
        }
      }
    }

    if (!bestPlan) {
      order.status = 'SOURCING';
      order.reasoning = 'No unblocked corridor found for available idle vehicles. Monitoring hazards.';
      pushLog(
        state,
        'PATHFINDER',
        `Alert on ${order.id}: Ground corridors to ${order.targetName} obstructed. Holding for drone/amphibious window.`,
        onAgentFire
      );
      return false;
    }

    const { supplier, vehicle, leg1, leg2, totalDist } = bestPlan;
    const allocatedQty = Math.min(order.qty, supplier.inventory[order.supply], vehicle.capacity);
    supplier.inventory[order.supply] = Math.max(0, supplier.inventory[order.supply] - allocatedQty);

    // Combine leg1 + leg2 into full mission path
    const combinedPath =
      leg1.path.length > 1
        ? [...leg1.path, ...leg2.path.slice(1)]
        : [...leg2.path];

    order.status = 'EN_ROUTE';
    order.supplierId = supplier.id;
    order.vehicleId = vehicle.id;
    order.allocatedQty = allocatedQty;
    order.route = combinedPath;
    order.totalDist = totalDist;
    order.reasoning = `Sourced ${allocatedQty}u from ${supplier.name} via ${vehicle.callsign} (${vehicle.mode}), avoiding ${leg2.avoidedHazards} disrupted corridors.`;

    vehicle.status = 'EN_ROUTE';
    vehicle.orderId = order.id;
    vehicle.route = combinedPath;
    vehicle.routeIndex = 0;
    vehicle.progress = 0;
    vehicle.pickupNodeId = supplier.id;
    vehicle.targetNodeId = order.targetId;
    vehicle.pickedUp = vehicle.currentNode === supplier.id;

    const etaMins = Math.max(2, Math.round((totalDist / vehicle.speed) * 4.2));
    order.etaMins = etaMins;

    pushLog(
      state,
      'SCOUT',
      `Reserved ${allocatedQty}u ${AEGIS.SUPPLY_LABELS[order.supply]} at ${supplier.name} (${supplier.inventory[order.supply]}u remaining).`,
      onAgentFire,
      { from: 'SCOUT', to: 'COMMANDER', protocol: 'STOCK_LOCK' }
    );

    pushLog(
      state,
      'PATHFINDER',
      `Safe ${vehicle.mode} corridor locked (${combinedPath.length - 1} hops, ${totalDist} km-eq, ${leg2.avoidedHazards} hazards bypassed).`,
      onAgentFire,
      { from: 'PATHFINDER', to: 'DISPATCH', protocol: 'ROUTE_PLAN' }
    );

    pushLog(
      state,
      'DISPATCH',
      `${vehicle.id} (${vehicle.callsign}) dispatched for ${order.id} • ETA ~${etaMins} min.`,
      onAgentFire,
      { from: 'DISPATCH', to: 'COMMANDER', protocol: 'CONVOY_COMMIT' }
    );

    // Split-Order Autonomous Coordination if vehicle/depot capacity < requested quantity
    const remaining = order.qty - allocatedQty;
    if (remaining >= 10 && (order.splitDepth || 0) < 2) {
      pushLog(
        state,
        'COMMANDER',
        `Split-Order Coordination: ${order.id} allocated ${allocatedQty}u; dispatching secondary unit for remaining ${remaining}u.`,
        onAgentFire,
        { from: 'COMMANDER', to: 'SCOUT', protocol: 'SPLIT_ORDER' }
      );
      submitSosOrder(
        state,
        {
          targetId: order.targetId,
          supply: order.supply,
          qty: remaining,
          priority: order.priority,
          parentOrderId: order.id,
          splitDepth: (order.splitDepth || 0) + 1
        },
        onAgentFire
      );
    }

    return true;
  }

  function rerouteActiveFleet(state, reason, onAgentFire) {
    let rerouteCount = 0;

    for (const veh of state.fleet) {
      if (veh.status !== 'EN_ROUTE' || veh.mode === 'DRONE') continue;
      if (!veh.route || veh.routeIndex >= veh.route.length - 1) continue;

      // Check if any remaining edge in route is now blocked
      let needsReroute = false;
      for (let i = veh.routeIndex; i < veh.route.length - 1; i++) {
        const edge = getEdgeBetween(state, veh.route[i], veh.route[i + 1]);
        if (edge) {
          const unsafe =
            veh.mode === 'AMPHIBIOUS'
              ? edge.structuralFailure || edge.floodLevel >= 0.96
              : edge.blocked || edge.structuralFailure;
          if (unsafe) {
            needsReroute = true;
            break;
          }
        }
      }

      if (!needsReroute) continue;

      // Reroute from the next waypoint (or current waypoint if progress < 0.2)
      const anchorNodeId = veh.progress < 0.2 ? veh.route[veh.routeIndex] : veh.route[veh.routeIndex + 1];
      const finalGoal = veh.pickedUp ? veh.targetNodeId : veh.pickupNodeId;
      const legA = AEGIS.findSafeRoute(state, anchorNodeId, finalGoal, veh.mode);
      let newTail = null;

      if (legA && !veh.pickedUp && veh.pickupNodeId !== veh.targetNodeId) {
        const legB = AEGIS.findSafeRoute(state, veh.pickupNodeId, veh.targetNodeId, veh.mode);
        if (legB) {
          newTail = [...legA.path, ...legB.path.slice(1)];
        }
      } else if (legA) {
        newTail = legA.path;
      }

      if (newTail && newTail.length >= 2) {
        const prefix = veh.progress < 0.2 ? [] : [veh.route[veh.routeIndex]];
        veh.route = [...prefix, ...newTail];
        veh.routeIndex = 0;
        if (veh.progress < 0.2) veh.progress = 0;

        const order = state.orders.find(o => o.id === veh.orderId);
        if (order) order.route = veh.route;

        state.stats.reroutes += 1;
        rerouteCount += 1;

        pushLog(
          state,
          'PATHFINDER',
          `LIVE REROUTE: ${veh.id} diverted onto safe bypass (${newTail.length - 1} hops) due to ${reason}.`,
          onAgentFire,
          { from: 'PATHFINDER', to: 'DISPATCH', protocol: 'DYNAMIC_REROUTE' }
        );
      } else {
        pushLog(
          state,
          'DISPATCH',
          `WARNING: ${veh.id} corridor severed by ${reason}. Holding position for safe bypass or drone handoff.`,
          onAgentFire,
          { from: 'DISPATCH', to: 'COMMANDER', protocol: 'CORRIDOR_HOLD' }
        );
      }
    }

    return rerouteCount;
  }

  function toggleRoadHazard(state, edgeId, onAgentFire) {
    const edge = state.edges.find(e => e.id === edgeId);
    if (!edge) return null;

    if (edge.blocked) {
      edge.manualBlocked = false;
      edge.scenarioBlocked = false;
      edge.structuralFailure = false;
      AEGIS.recomputeEdgeHazards(state);
      pushLog(
        state,
        'SENTINEL',
        `Corridor cleared: ${edge.name} reopened to relief convoys.`,
        onAgentFire
      );
    } else {
      edge.manualBlocked = true;
      edge.blocked = true;
      edge.floodLevel = 0.94;
      pushLog(
        state,
        'SENTINEL',
        `HAZARD DETECTED: ${edge.name} flooded/impassable! Broadcasting route invalidation.`,
        onAgentFire
      );
      rerouteActiveFleet(state, edge.name, onAgentFire);
    }
    return edge;
  }

  function stepSimulation(state, dt, onAgentFire) {
    state.tickCount += 1;

    // 1. Move weather storm cells gently within bounds
    for (const storm of state.storms) {
      storm.x += storm.vx * dt;
      storm.y += storm.vy * dt;
      if (storm.x < 140 || storm.x > 860) storm.vx *= -1;
      if (storm.y < 100 || storm.y > 540) storm.vy *= -1;
    }

    // Track newly flooded edges from moving storm cells
    const previouslyBlocked = new Set(state.edges.filter(e => e.blocked).map(e => e.id));
    AEGIS.recomputeEdgeHazards(state);
    const newlyBlocked = state.edges.filter(e => e.blocked && !previouslyBlocked.has(e.id));

    if (newlyBlocked.length > 0) {
      const names = newlyBlocked.map(e => e.name).join(', ');
      pushLog(state, 'SENTINEL', `Storm surge flooded corridor(s): ${names}. Updating hazard graph.`, onAgentFire);
      rerouteActiveFleet(state, 'storm surge', onAgentFire);
    }

    // 2. Retry queued or sourcing orders
    for (const order of state.orders) {
      if (order.status === 'QUEUED' || order.status === 'SOURCING') {
        if (state.tickCount % 12 === 0) {
          coordinateOrder(state, order, onAgentFire);
        }
      }
    }

    // 3. Advance active fleet vehicles
    for (const veh of state.fleet) {
      if (veh.status !== 'EN_ROUTE') {
        // Recharge battery/fuel while idle at base
        veh.battery = Math.min(100, veh.battery + dt * 2.5);
        continue;
      }

      if (!veh.route || veh.routeIndex >= veh.route.length - 1) continue;

      const fromNode = getNode(state, veh.route[veh.routeIndex]);
      const toNode = getNode(state, veh.route[veh.routeIndex + 1]);
      if (!fromNode || !toNode) continue;

      const segDist = Math.max(1, Math.hypot(toNode.x - fromNode.x, toNode.y - fromNode.y));
      const edge = getEdgeBetween(state, fromNode.id, toNode.id);

      // Slow slightly in wet conditions
      const speedMod = edge ? Math.max(0.55, 1 - edge.floodLevel * 0.35) : 1;
      const stepDist = veh.speed * speedMod * dt * 1.1;
      veh.progress += stepDist / segDist;
      veh.battery = Math.max(15, veh.battery - dt * 0.45);
      veh.heading = Math.atan2(toNode.y - fromNode.y, toNode.x - fromNode.x);

      if (veh.progress >= 1) {
        veh.progress = 0;
        veh.routeIndex += 1;
        veh.currentNode = toNode.id;
        veh.x = toNode.x;
        veh.y = toNode.y;

        if (!veh.pickedUp && toNode.id === veh.pickupNodeId) {
          veh.pickedUp = true;
          const order = state.orders.find(o => o.id === veh.orderId);
          if (order) {
            pushLog(
              state,
              'DISPATCH',
              `Cargo loaded: ${veh.id} secured ${order.allocatedQty || order.qty}u at ${toNode.name}; proceeding to ${order.targetName}.`,
              onAgentFire,
              { from: 'DISPATCH', to: 'SCOUT', protocol: 'CARGO_PICKUP' }
            );
          }
        }

        // Reached destination
        if (veh.routeIndex >= veh.route.length - 1) {
          const order = state.orders.find(o => o.id === veh.orderId);
          if (order) {
            order.status = 'DELIVERED';
            order.progressPct = 100;
            state.stats.delivered += 1;
            const assisted = Math.round((order.allocatedQty || order.qty) * 4.5);
            state.stats.peopleAssisted += assisted;

            pushLog(
              state,
              'COMMANDER',
              `DELIVERED ${order.id}: ${veh.callsign} unloaded ${order.allocatedQty || order.qty}u at ${order.targetName}. (+${assisted} citizens assisted)`,
              onAgentFire,
              { from: 'DISPATCH', to: 'COMMANDER', protocol: 'POD_VERIFIED' }
            );
          }
          veh.status = 'IDLE';
          veh.orderId = null;
          veh.route = [];
          veh.routeIndex = 0;
        }
      } else {
        veh.x = fromNode.x + (toNode.x - fromNode.x) * veh.progress;
        veh.y = fromNode.y + (toNode.y - fromNode.y) * veh.progress;
        const order = state.orders.find(o => o.id === veh.orderId);
        if (order && veh.route.length > 1) {
          const totalSegs = veh.route.length - 1;
          order.progressPct = Math.min(99, Math.round(((veh.routeIndex + veh.progress) / totalSegs) * 100));
        }
      }
    }

    // 4. Record live telemetry snapshot every 5 ticks for sparkline chart
    if (state.tickCount % 5 === 0 && state.telemetryHistory) {
      const intactPct = Math.round(
        ((state.edges.length - state.edges.filter(e => e.blocked).length) / state.edges.length) * 100
      );
      const maxStorm = state.storms.reduce((m, s) => Math.max(m, s.intensity || 0), 0);
      state.telemetryHistory.push({
        tick: state.tickCount,
        routeHealth: intactPct,
        stormSeverity: Math.round(maxStorm * 100)
      });
      if (state.telemetryHistory.length > 36) state.telemetryHistory.shift();
    }

    // 5. Periodic supplier restock trickle & autonomous health heartbeat
    if (state.tickCount % 65 === 0) {
      for (const sup of state.nodes.filter(n => n.type === 'supplier')) {
        for (const key of Object.keys(sup.inventory)) {
          sup.inventory[key] = Math.min(320, sup.inventory[key] + 8);
        }
      }
      pushLog(
        state,
        'SCOUT',
        `Regional supply sync complete: depots replenished & cold-chain telemetry nominal.`,
        onAgentFire,
        { from: 'SCOUT', to: 'COMMANDER', protocol: 'STOCK_SYNC' }
      );
    }
  }

  AEGIS.pushLog = pushLog;
  AEGIS.submitSosOrder = submitSosOrder;
  AEGIS.toggleRoadHazard = toggleRoadHazard;
  AEGIS.stepSimulation = stepSimulation;
})(window.AEGIS);
