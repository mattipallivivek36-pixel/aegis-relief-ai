// AEGIS-NET Main Application Controller

(function (AEGIS) {
  let state = null;
  let renderer = null;
  let running = true;
  let speedMultiplier = 1;
  let lastFrameTime = performance.now();
  let simAccumulator = 0;
  let uiAccumulator = 0;

  const dom = {
    canvas: document.getElementById('tacticalMap'),
    scenarioSelect: document.getElementById('scenarioSelect'),
    btnPlayPause: document.getElementById('btnPlayPause'),
    playPauseIcon: document.getElementById('playPauseIcon'),
    playPauseLabel: document.getElementById('playPauseLabel'),
    btnSpeed: document.getElementById('btnSpeed'),
    btnReset: document.getElementById('btnReset'),
    btnJudgeDemo: document.getElementById('btnJudgeDemo'),
    btnAutoWave: document.getElementById('btnAutoWave'),
    btnAiConfig: document.getElementById('btnAiConfig'),
    btnNewSos: document.getElementById('btnNewSos'),
    btnToggleHazardMode: document.getElementById('btnToggleHazardMode'),
    hazardBanner: document.getElementById('hazardBanner'),
    toastStack: document.getElementById('toastStack'),
    liveWeatherPill: document.getElementById('liveWeatherPill'),
    weatherRegionSelect: document.getElementById('weatherRegionSelect'),
    layerWeather: document.getElementById('layerWeather'),
    layerRoutes: document.getElementById('layerRoutes'),
    layerLabels: document.getElementById('layerLabels'),

    aiCmdForm: document.getElementById('aiCmdForm'),
    aiCmdInput: document.getElementById('aiCmdInput'),
    aiEngineBadge: document.getElementById('aiEngineBadge'),

    telemetrySparkline: document.getElementById('telemetrySparkline'),
    teleIntegrity: document.getElementById('teleIntegrity'),
    teleStorm: document.getElementById('teleStorm'),
    meshBusList: document.getElementById('meshBusList'),

    aiConfigModal: document.getElementById('aiConfigModal'),
    aiConfigForm: document.getElementById('aiConfigForm'),
    geminiKeyInput: document.getElementById('geminiKeyInput'),
    btnCloseAiConfig: document.getElementById('btnCloseAiConfig'),
    btnClearGeminiKey: document.getElementById('btnClearGeminiKey'),

    kpiOrders: document.getElementById('kpiOrders'),
    kpiDelivered: document.getElementById('kpiDelivered'),
    kpiPeople: document.getElementById('kpiPeople'),
    kpiShelters: document.getElementById('kpiShelters'),
    kpiResponseTime: document.getElementById('kpiResponseTime'),
    kpiWeather: document.getElementById('kpiWeather'),
    kpiBlockedEdges: document.getElementById('kpiBlockedEdges'),
    kpiFleet: document.getElementById('kpiFleet'),
    kpiReroutes: document.getElementById('kpiReroutes'),
    weatherTicker: document.getElementById('weatherTicker'),

    sosList: document.getElementById('sosList'),
    sosCountBadge: document.getElementById('sosCountBadge'),
    supplierList: document.getElementById('supplierList'),
    agentLogList: document.getElementById('agentLogList'),
    fleetList: document.getElementById('fleetList'),
    fleetCountBadge: document.getElementById('fleetCountBadge'),

    inspectorCard: document.getElementById('inspectorCard'),
    inspectorType: document.getElementById('inspectorType'),
    inspectorTitle: document.getElementById('inspectorTitle'),
    inspectorBody: document.getElementById('inspectorBody'),
    btnCloseInspector: document.getElementById('btnCloseInspector'),
    mapTooltip: document.getElementById('mapTooltip'),

    sosModal: document.getElementById('sosModal'),
    sosForm: document.getElementById('sosForm'),
    sosTargetNode: document.getElementById('sosTargetNode'),
    sosSupplyType: document.getElementById('sosSupplyType'),
    sosQty: document.getElementById('sosQty'),
    sosPriority: document.getElementById('sosPriority'),
    btnCloseSosModal: document.getElementById('btnCloseSosModal'),
    btnCancelSos: document.getElementById('btnCancelSos'),

    btnSimulateNegotiation: document.getElementById('btnSimulateNegotiation'),
    meshPackets: document.getElementById('meshPackets')
  };

  let autoSosEnabled = false;
  let lastAutoSosTick = 0;

  const AGENT_COORDS = {
    SENTINEL: [150, 110],
    SCOUT: [670, 110],
    COMMANDER: [410, 230],
    PATHFINDER: [150, 350],
    DISPATCH: [670, 350]
  };

  const AGENT_COLORS = {
    SENTINEL: '#fbbf24',
    SCOUT: '#22d3ee',
    COMMANDER: '#34d399',
    PATHFINDER: '#38bdf8',
    DISPATCH: '#c084fc'
  };

  function pulseAgentChip(agentName) {
    const chip = document.querySelector(`.agent-chip[data-agent="${agentName}"]`);
    if (!chip) return;
    chip.classList.add('firing');
    clearTimeout(chip._timer);
    chip._timer = setTimeout(() => chip.classList.remove('firing'), 700);
  }

  function showToast(text, variant = 'info', durationMs = 3600) {
    if (!dom.toastStack) return;
    const el = document.createElement('div');
    el.className = `tactical-toast toast-${variant}`;
    el.textContent = text;
    dom.toastStack.appendChild(el);
    while (dom.toastStack.children.length > 3) {
      dom.toastStack.firstElementChild.remove();
    }
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, durationMs);
  }

  function onAgentFire(agentName, message, busMeta) {
    pulseAgentChip(agentName);
    if (busMeta && busMeta.protocol === 'DYNAMIC_REROUTE') {
      showToast(`PATHFINDER: ${message}`, 'warn', 4000);
    } else if (busMeta && busMeta.protocol === 'POD_VERIFIED') {
      showToast(`COMMANDER: ${message}`, 'success', 3400);
    } else if (busMeta && busMeta.protocol === 'LIVE_METEO') {
      showToast(`SENTINEL: ${message}`, 'info', 3800);
    }
    if (busMeta && busMeta.from && busMeta.to && AGENT_COORDS[busMeta.from] && AGENT_COORDS[busMeta.to]) {
      const [x1, y1] = AGENT_COORDS[busMeta.from];
      const [x2, y2] = AGENT_COORDS[busMeta.to];
      const agentsTabActive = document.getElementById('view-agents')?.classList.contains('active');
      if (agentsTabActive && dom.meshPackets) {
        spawnMeshPacket(x1, y1, x2, y2, AGENT_COLORS[busMeta.from] || '#22d3ee', 550);
      }
      const stEl = document.getElementById(`mesh-status-${agentName}`);
      if (stEl && message) {
        stEl.textContent = message.length > 42 ? `${message.slice(0, 39)}...` : message;
      }
    }
  }

  function loadScenario(key) {
    state = AEGIS.createScenarioState(key);
    lastAutoSosTick = 0;
    if (dom.weatherRegionSelect) dom.weatherRegionSelect.value = 'sim';
    dom.inspectorCard.classList.add('hidden');
    if (renderer) renderer.selectedEntity = null;

    // Populate SOS target dropdown
    const targets = state.nodes.filter(n => n.type === 'hospital' || n.type === 'shelter');
    dom.sosTargetNode.innerHTML = targets
      .map(t => `<option value="${t.id}">${t.name} (${t.type.toUpperCase()})</option>`)
      .join('');

    AEGIS.pushLog(
      state,
      'SENTINEL',
      `Initialized [${state.scenario.label}]. Monitoring ${state.edges.length} road corridors and ${state.storms.length} active weather cell(s).`,
      onAgentFire
    );

    // Stagger initial SOS orders slightly so judges watch autonomous dispatch unfold
    const initial = state.scenario.initialSos || [];
    initial.forEach((sos, idx) => {
      setTimeout(() => {
        if (state && state.scenarioKey === key) {
          AEGIS.submitSosOrder(state, sos, onAgentFire);
          renderUI();
        }
      }, 450 * (idx + 1));
    });

    renderUI();
  }

  function renderUI() {
    if (!state) return;

    const activeOrders = state.orders.filter(o => o.status !== 'DELIVERED');
    const blockedEdges = state.edges.filter(e => e.blocked).length;
    const activeFleet = state.fleet.filter(v => v.status === 'EN_ROUTE').length;
    const shelterCount = state.nodes.filter(n => n.type === 'hospital' || n.type === 'shelter').length;

    dom.kpiOrders.textContent = activeOrders.length;
    dom.kpiDelivered.textContent = state.stats.delivered;
    dom.kpiPeople.textContent = state.stats.peopleAssisted.toLocaleString();
    dom.kpiShelters.textContent = shelterCount;
    dom.kpiResponseTime.textContent = `${state.stats.avgDispatchMs.toFixed(1)}s`;
    dom.kpiWeather.textContent = state.liveWeather ? state.liveWeather.badge : state.scenario.weatherLabel;
    if (dom.liveWeatherPill) {
      dom.liveWeatherPill.classList.toggle('hidden', !state.liveWeather);
    }
    dom.kpiBlockedEdges.textContent = blockedEdges;
    dom.kpiFleet.textContent = `${activeFleet} / ${state.fleet.length}`;
    dom.kpiReroutes.textContent = state.stats.reroutes;
    dom.weatherTicker.textContent = state.liveWeather
      ? `LIVE (${state.liveWeather.regionLabel}): Wind ${state.liveWeather.wind} km/h • Rain ${state.liveWeather.rain} mm/h • ${state.liveWeather.temp}°C`
      : state.scenario.weatherText;

    // SOS Queue
    dom.sosCountBadge.textContent = `${activeOrders.length} Active`;
    dom.sosList.innerHTML = state.orders
      .map(o => {
        const badgeClass =
          o.status === 'DELIVERED'
            ? 'pill-emerald'
            : o.status === 'EN_ROUTE'
              ? 'pill-cyan'
              : o.status === 'SOURCING'
                ? 'pill-amber'
                : 'pill-red';
        const pct = o.status === 'DELIVERED' ? 100 : (o.progressPct || 0);
        return `
          <div class="sos-card status-${o.status}" data-order-id="${o.id}">
            <div class="sos-top">
              <span class="sos-title">${o.id} • ${o.targetName}</span>
              <span class="pill ${badgeClass}">${o.status.replace('_', ' ')}</span>
            </div>
            <div class="sos-meta">
              <span>${o.allocatedQty || o.qty}u ${AEGIS.SUPPLY_LABELS[o.supply] || o.supply}</span>
              <span class="${o.priority === 'CRITICAL' ? 'text-red' : 'text-amber'}">${o.priority}</span>
            </div>
            ${o.vehicleId ? `<div class="sos-meta"><span>Assigned: ${o.vehicleId}</span><span>${o.etaMins ? `~${o.etaMins}m ETA • ` : ''}${o.route.length - 1} hops</span></div>` : ''}
            ${o.status === 'EN_ROUTE' ? `<div class="sos-progress-track"><div class="sos-progress-fill" style="width:${pct}%"></div></div>` : ''}
          </div>
        `;
      })
      .join('');

    // Suppliers
    const suppliers = state.nodes.filter(n => n.type === 'supplier');
    dom.supplierList.innerHTML = suppliers
      .map(sup => {
        const bars = ['medical', 'water', 'food', 'power']
          .map(k => {
            const val = sup.inventory[k] || 0;
            const pct = Math.min(100, Math.round((val / 300) * 100));
            const color = pct < 25 ? '#ef4444' : pct < 50 ? '#f59e0b' : '#06b6d4';
            return `
              <div class="stock-item">
                <div class="stock-label-row"><span>${AEGIS.SUPPLY_LABELS[k].split(' ')[0]}</span><span>${val}u</span></div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${color}"></div></div>
              </div>
            `;
          })
          .join('');
        return `
          <div class="supplier-card" data-node-id="${sup.id}">
            <div class="supplier-head">
              <span class="supplier-name">${sup.name}</span>
              <span class="pill pill-cyan">Elev ${sup.elevation}m</span>
            </div>
            <div class="stock-bars">${bars}</div>
          </div>
        `;
      })
      .join('');

    // Agent Logs
    dom.agentLogList.innerHTML = state.logs
      .slice(0, 24)
      .map(
        log => `
        <div class="agent-log-item">
          <div class="agent-log-head">
            <span class="agent-name-tag agent-${log.agent}">[${log.agent}]</span>
            <span class="agent-time">${log.time}</span>
          </div>
          <div class="agent-msg">${log.message}</div>
        </div>
      `
      )
      .join('');

    // Fleet List
    dom.fleetCountBadge.textContent = `${state.fleet.length} Units`;
    dom.fleetList.innerHTML = state.fleet
      .map(v => {
        const pillClass = v.status === 'EN_ROUTE' ? 'pill-emerald' : 'pill-cyan';
        return `
          <div class="fleet-card" data-vehicle-id="${v.id}">
            <div class="fleet-top">
              <span class="fleet-id">${v.icon} ${v.id} — ${v.callsign}</span>
              <span class="pill ${pillClass}">${v.status}</span>
            </div>
            <div class="fleet-sub">
              <span>${v.mode} • Cap ${v.capacity}u</span>
              <span>Energy ${Math.round(v.battery)}%</span>
            </div>
          </div>
        `;
      })
      .join('');

    renderTelemetrySparkline();
    renderMeshBus();
  }

  function renderTelemetrySparkline() {
    if (!dom.telemetrySparkline || !state) return;
    const intactPct = Math.round(
      ((state.edges.length - state.edges.filter(e => e.blocked).length) / state.edges.length) * 100
    );
    const stormPct = Math.round(
      state.storms.reduce((m, s) => Math.max(m, s.intensity || 0), 0) * 100
    );
    if (dom.teleIntegrity) dom.teleIntegrity.textContent = `${intactPct}% Safe`;
    if (dom.teleStorm) dom.teleStorm.textContent = `${stormPct}% Storm`;

    const ctx = dom.telemetrySparkline.getContext('2d');
    const w = dom.telemetrySparkline.width;
    const h = dom.telemetrySparkline.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle baseline grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    const hist = state.telemetryHistory || [];
    if (hist.length < 2) return;

    const drawSeries = (getter, stroke) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      hist.forEach((pt, idx) => {
        const x = (idx / Math.max(1, hist.length - 1)) * w;
        const val = Math.max(0, Math.min(100, getter(pt)));
        const y = h - 4 - (val / 100) * (h - 8);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    drawSeries(p => p.stormSeverity, '#fbbf24');
    drawSeries(p => p.routeHealth, '#34d399');
  }

  function renderMeshBus() {
    if (!dom.meshBusList || !state || !state.meshMessages) return;
    dom.meshBusList.innerHTML = state.meshMessages
      .slice(0, 12)
      .map(
        m => `
        <div class="mesh-bus-item">
          <div class="mesh-bus-top">
            <span>${m.from} → ${m.to} [${m.protocol}]</span>
            <span class="agent-time">${m.time}</span>
          </div>
          <div class="mesh-bus-msg">${m.summary}</div>
        </div>
      `
      )
      .join('');
  }

  function showInspector(hit) {
    if (!hit) {
      dom.inspectorCard.classList.add('hidden');
      return;
    }

    dom.inspectorCard.classList.remove('hidden');
    if (hit.kind === 'vehicle') {
      const v = hit.item;
      const order = state.orders.find(o => o.id === v.orderId);
      dom.inspectorType.textContent = `FLEET • ${v.mode}`;
      dom.inspectorTitle.textContent = `${v.icon} ${v.callsign} (${v.id})`;
      dom.inspectorBody.innerHTML = `
        <div class="inspector-row"><span>Status</span><strong class="text-emerald">${v.status}</strong></div>
        <div class="inspector-row"><span>Speed / Cap</span><span>${v.speed} km/h • ${v.capacity} units</span></div>
        <div class="inspector-row"><span>Energy / Fuel</span><span>${Math.round(v.battery)}%</span></div>
        <div class="inspector-row"><span>GPS Coords</span><span>${Math.round(v.x)}, ${Math.round(v.y)}</span></div>
        ${order ? `<div class="inspector-row"><span>Mission</span><span>${order.id} → ${order.targetName}</span></div>
        <div style="margin-top:4px;color:#cbd5e1;"><strong>AI Reasoning:</strong> ${order.reasoning}</div>` : '<div>Standing by at depot for autonomous dispatch.</div>'}
      `;
    } else if (hit.kind === 'node') {
      const n = hit.item;
      dom.inspectorType.textContent = n.type.toUpperCase();
      dom.inspectorTitle.textContent = n.name;
      if (n.type === 'supplier') {
        dom.inspectorBody.innerHTML = `
          <div class="inspector-row"><span>Elevation</span><span>${n.elevation}m (Flood Safe)</span></div>
          <div class="inspector-row"><span>Medical Kits</span><span>${n.inventory.medical} units</span></div>
          <div class="inspector-row"><span>Clean Water</span><span>${n.inventory.water} units</span></div>
          <div class="inspector-row"><span>Food Rations</span><span>${n.inventory.food} units</span></div>
          <div class="inspector-row"><span>Generators</span><span>${n.inventory.power} units</span></div>
        `;
      } else {
        const active = state.orders.filter(o => o.targetId === n.id && o.status !== 'DELIVERED');
        dom.inspectorBody.innerHTML = `
          <div class="inspector-row"><span>Elevation</span><span>${n.elevation}m</span></div>
          ${n.people ? `<div class="inspector-row"><span>People Sheltered</span><span>${n.people}</span></div>` : ''}
          <div class="inspector-row"><span>Active SOS</span><span>${active.length}</span></div>
          <button class="btn-primary-glow" style="margin-top:8px;" onclick="window.__openSosForNode('${n.id}')">+ Dispatch Relief Here</button>
        `;
      }
    } else if (hit.kind === 'edge') {
      const e = hit.item;
      dom.inspectorType.textContent = e.isBridge ? 'BRIDGE CORRIDOR' : 'ROAD CORRIDOR';
      dom.inspectorTitle.textContent = e.name;
      dom.inspectorBody.innerHTML = `
        <div class="inspector-row"><span>Status</span><strong class="${e.blocked ? 'text-red' : 'text-emerald'}">${e.blocked ? 'DISRUPTED / FLOODED' : 'OPERATIONAL'}</strong></div>
        <div class="inspector-row"><span>Flood Risk</span><span>${e.floodRisk}</span></div>
        <div class="inspector-row"><span>Water Saturation</span><span>${Math.round(e.floodLevel * 100)}%</span></div>
        <button class="btn-danger-outline" style="margin-top:8px;" onclick="window.__toggleEdgeById('${e.id}')">${e.blocked ? '✓ Clear Hazard' : '⚡ Inject Flood / Block'}</button>
      `;
    }
  }

  window.__openSosForNode = nodeId => {
    dom.sosTargetNode.value = nodeId;
    dom.sosModal.classList.remove('hidden');
  };

  window.__toggleEdgeById = edgeId => {
    const edge = AEGIS.toggleRoadHazard(state, edgeId, onAgentFire);
    if (edge) {
      showInspector({ kind: 'edge', id: edge.id, item: edge });
      renderUI();
    }
  };

  // View Tab Navigation
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const view = btn.dataset.view;
      document.querySelectorAll('.view-panel').forEach(v => v.classList.remove('active'));
      document.getElementById(`view-${view}`).classList.add('active');
      if (view === 'command' && renderer) {
        setTimeout(() => renderer.resize(), 40);
      }
    });
  });

  // Topbar Controls
  dom.scenarioSelect.addEventListener('change', e => loadScenario(e.target.value));

  dom.btnPlayPause.addEventListener('click', () => {
    running = !running;
    dom.playPauseIcon.textContent = running ? '❚❚' : '▶';
    dom.playPauseLabel.textContent = running ? 'Live' : 'Paused';
  });

  dom.btnSpeed.addEventListener('click', () => {
    speedMultiplier = speedMultiplier === 1 ? 2 : speedMultiplier === 2 ? 4 : 1;
    dom.btnSpeed.textContent = `${speedMultiplier}x`;
  });

  dom.btnReset.addEventListener('click', () => loadScenario(dom.scenarioSelect.value));

  dom.btnToggleHazardMode.addEventListener('click', () => {
    renderer.hazardMode = !renderer.hazardMode;
    dom.btnToggleHazardMode.classList.toggle('active', renderer.hazardMode);
    dom.hazardBanner.classList.toggle('hidden', !renderer.hazardMode);
  });

  // Layer toggles
  dom.layerWeather.addEventListener('change', e => { renderer.layers.weather = e.target.checked; });
  dom.layerRoutes.addEventListener('change', e => { renderer.layers.routes = e.target.checked; });
  dom.layerLabels.addEventListener('change', e => { renderer.layers.labels = e.target.checked; });

  dom.btnCloseInspector.addEventListener('click', () => {
    dom.inspectorCard.classList.add('hidden');
    renderer.selectedEntity = null;
  });

  // SOS Modal
  dom.btnNewSos.addEventListener('click', () => dom.sosModal.classList.remove('hidden'));
  dom.btnCloseSosModal.addEventListener('click', () => dom.sosModal.classList.add('hidden'));
  dom.btnCancelSos.addEventListener('click', () => dom.sosModal.classList.add('hidden'));

  dom.sosForm.addEventListener('submit', e => {
    e.preventDefault();
    AEGIS.submitSosOrder(
      state,
      {
        targetId: dom.sosTargetNode.value,
        supply: dom.sosSupplyType.value,
        qty: parseInt(dom.sosQty.value, 10) || 40,
        priority: dom.sosPriority.value
      },
      onAgentFire
    );
    dom.sosModal.classList.add('hidden');
    renderUI();
  });

  // Click bindings on sidebar cards
  dom.supplierList.addEventListener('click', e => {
    const card = e.target.closest('.supplier-card');
    if (!card) return;
    const node = state.nodes.find(n => n.id === card.dataset.nodeId);
    if (node) {
      renderer.selectedEntity = { kind: 'node', id: node.id };
      showInspector({ kind: 'node', id: node.id, item: node });
    }
  });

  dom.fleetList.addEventListener('click', e => {
    const card = e.target.closest('.fleet-card');
    if (!card) return;
    const veh = state.fleet.find(v => v.id === card.dataset.vehicleId);
    if (veh) {
      renderer.selectedEntity = { kind: 'vehicle', id: veh.id };
      showInspector({ kind: 'vehicle', id: veh.id, item: veh });
    }
  });

  dom.sosList.addEventListener('click', e => {
    const card = e.target.closest('.sos-card');
    if (!card) return;
    const order = state.orders.find(o => o.id === card.dataset.orderId);
    if (!order) return;
    if (order.vehicleId) {
      const veh = state.fleet.find(v => v.id === order.vehicleId);
      if (veh) {
        renderer.selectedEntity = { kind: 'vehicle', id: veh.id };
        showInspector({ kind: 'vehicle', id: veh.id, item: veh });
        return;
      }
    }
    const node = state.nodes.find(n => n.id === order.targetId);
    if (node) {
      renderer.selectedEntity = { kind: 'node', id: node.id };
      showInspector({ kind: 'node', id: node.id, item: node });
    }
  });

  // Live Weather Region Sync
  if (dom.weatherRegionSelect) {
    dom.weatherRegionSelect.addEventListener('change', async e => {
      await AEGIS.syncRegionWeather(state, e.target.value, onAgentFire);
      renderUI();
    });
  }

  // AI Commander Natural-Language Console
  if (dom.aiCmdForm) {
    dom.aiCmdForm.addEventListener('submit', async e => {
      e.preventDefault();
      const text = dom.aiCmdInput.value;
      if (!text.trim()) return;
      dom.aiCmdInput.value = '';
      await AEGIS.executeNaturalCommand(state, text, onAgentFire);
      renderUI();
    });
  }

  document.querySelectorAll('.preset-chip').forEach(btn => {
    btn.addEventListener('click', async () => {
      const cmd = btn.dataset.cmd;
      if (!cmd) return;
      await AEGIS.executeNaturalCommand(state, cmd, onAgentFire);
      renderUI();
    });
  });

  // Auto-SOS Stream Toggle
  if (dom.btnAutoWave) {
    dom.btnAutoWave.addEventListener('click', () => {
      autoSosEnabled = !autoSosEnabled;
      dom.btnAutoWave.textContent = autoSosEnabled ? '🌊 Auto-SOS: ON' : '🌊 Auto-SOS: OFF';
      dom.btnAutoWave.classList.toggle('active-wave', autoSosEnabled);
      showToast(
        autoSosEnabled
          ? 'Auto-SOS Escalation Stream enabled (periodic distress beacons).'
          : 'Auto-SOS Escalation Stream paused.',
        'info',
        2600
      );
    });
  }

  // 1-Click Automated Judge Demo Showcase
  let judgeDemoTimers = [];
  if (dom.btnJudgeDemo) {
    dom.btnJudgeDemo.addEventListener('click', () => {
      judgeDemoTimers.forEach(t => clearTimeout(t));
      judgeDemoTimers = [];

      // Switch to Command Center if on another tab
      const cmdTab = document.querySelector('.tab-btn[data-view="command"]');
      if (cmdTab && !cmdTab.classList.contains('active')) cmdTab.click();

      loadScenario('cyclone');
      running = true;
      dom.playPauseIcon.textContent = '❚❚';
      dom.playPauseLabel.textContent = 'Live';

      showToast('🎬 Demo Step 1/3: Dispatching split-order Critical Medical SOS via AI NLP...', 'info', 3000);
      judgeDemoTimers.push(
        setTimeout(async () => {
          await AEGIS.executeNaturalCommand(
            state,
            '75 units of medical kits urgently at Harborview Shelter',
            onAgentFire
          );
          renderUI();
        }, 700)
      );

      judgeDemoTimers.push(
        setTimeout(() => {
          showToast('🎬 Demo Step 2/3: Simulating flash flood on West Channel Bridge — watch PATHFINDER reroute!', 'danger', 3400);
          const openBridge = state.edges.find(e => e.id === 'E9' && !e.blocked) || state.edges.find(e => !e.blocked);
          if (openBridge) {
            AEGIS.toggleRoadHazard(state, openBridge.id, onAgentFire);
            renderUI();
          }
        }, 3200)
      );

      judgeDemoTimers.push(
        setTimeout(() => {
          showToast('🎬 Demo Step 3/3: All 5 AI agents synchronized — autonomous safe-route relief active!', 'success', 4200);
          AEGIS.triggerEscalationWave(state, onAgentFire);
          renderUI();
        }, 6200)
      );
    });
  }

  // Optional Gemini AI Config Modal
  function refreshAiBadge() {
    const hasKey = Boolean((localStorage.getItem('aegis_gemini_key') || '').trim());
    if (dom.aiEngineBadge) {
      dom.aiEngineBadge.textContent = hasKey ? 'GEMINI 2.5' : 'AI CMD';
    }
  }
  refreshAiBadge();

  if (dom.btnAiConfig) {
    dom.btnAiConfig.addEventListener('click', () => {
      dom.geminiKeyInput.value = localStorage.getItem('aegis_gemini_key') || '';
      dom.aiConfigModal.classList.remove('hidden');
    });
  }
  if (dom.btnCloseAiConfig) {
    dom.btnCloseAiConfig.addEventListener('click', () => dom.aiConfigModal.classList.add('hidden'));
  }
  if (dom.btnClearGeminiKey) {
    dom.btnClearGeminiKey.addEventListener('click', () => {
      localStorage.removeItem('aegis_gemini_key');
      dom.geminiKeyInput.value = '';
      refreshAiBadge();
      dom.aiConfigModal.classList.add('hidden');
    });
  }
  if (dom.aiConfigForm) {
    dom.aiConfigForm.addEventListener('submit', e => {
      e.preventDefault();
      const key = dom.geminiKeyInput.value.trim();
      if (key) localStorage.setItem('aegis_gemini_key', key);
      else localStorage.removeItem('aegis_gemini_key');
      refreshAiBadge();
      dom.aiConfigModal.classList.add('hidden');
    });
  }

  // AI Agent Mesh Animated Negotiation Demo
  function spawnMeshPacket(x1, y1, x2, y2, color, durationMs) {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('r', '7');
    circle.setAttribute('fill', color);
    circle.setAttribute('filter', 'url(#glowCyan)');
    dom.meshPackets.appendChild(circle);

    const start = performance.now();
    function step(now) {
      const t = Math.min(1, (now - start) / durationMs);
      circle.setAttribute('cx', x1 + (x2 - x1) * t);
      circle.setAttribute('cy', y1 + (y2 - y1) * t);
      if (t < 1) requestAnimationFrame(step);
      else circle.remove();
    }
    requestAnimationFrame(step);
  }

  dom.btnSimulateNegotiation.addEventListener('click', () => {
    const coords = {
      SENTINEL: [150, 110],
      SCOUT: [670, 110],
      COMMANDER: [410, 230],
      PATHFINDER: [150, 350],
      DISPATCH: [670, 350]
    };

    const sequence = [
      { delay: 0, from: 'SENTINEL', to: 'COMMANDER', color: '#fbbf24', status: 'SENTINEL', text: 'Detected coastal surge +3.4m' },
      { delay: 350, from: 'SENTINEL', to: 'PATHFINDER', color: '#fbbf24', status: 'PATHFINDER', text: 'Blocked 3 coastal corridors' },
      { delay: 750, from: 'COMMANDER', to: 'SCOUT', color: '#34d399', status: 'SCOUT', text: 'Querying regional medical stock' },
      { delay: 1150, from: 'SCOUT', to: 'COMMANDER', color: '#22d3ee', status: 'COMMANDER', text: 'Reserved 65u at EastPort Depot' },
      { delay: 1550, from: 'PATHFINDER', to: 'DISPATCH', color: '#38bdf8', status: 'DISPATCH', text: 'Safe bypass route locked (4 hops)' },
      { delay: 1950, from: 'DISPATCH', to: 'COMMANDER', color: '#c084fc', status: 'COMMANDER', text: 'TRK-02 dispatched • ETA 11 min' }
    ];

    sequence.forEach(step => {
      setTimeout(() => {
        const [x1, y1] = coords[step.from];
        const [x2, y2] = coords[step.to];
        spawnMeshPacket(x1, y1, x2, y2, step.color, 650);
        const stEl = document.getElementById(`mesh-status-${step.status}`);
        if (stEl) stEl.textContent = step.text;
        if (state && state.meshMessages) {
          state.meshMessages.unshift({
            id: `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
            from: step.from,
            to: step.to,
            protocol: 'DEMO_SYNC',
            summary: step.text,
            time: new Date().toTimeString().slice(0, 8)
          });
          if (state.meshMessages.length > 35) state.meshMessages.length = 35;
          renderMeshBus();
        }
      }, step.delay);
    });
  });

  // Main Animation & Simulation Loop
  function loop(now) {
    const rawDt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    if (running && state) {
      const dt = rawDt * speedMultiplier;
      simAccumulator += dt;
      while (simAccumulator >= 0.1) {
        AEGIS.stepSimulation(state, 0.1, onAgentFire);
        if (autoSosEnabled && state.tickCount - lastAutoSosTick >= 150) {
          lastAutoSosTick = state.tickCount;
          const targets = state.nodes.filter(n => n.type === 'hospital' || n.type === 'shelter');
          const supplies = ['medical', 'water', 'food', 'power'];
          const pickTarget = targets[Math.floor(Math.random() * targets.length)];
          const pickSupply = supplies[Math.floor(Math.random() * supplies.length)];
          const qty = 35 + Math.floor(Math.random() * 45);
          AEGIS.submitSosOrder(
            state,
            { targetId: pickTarget.id, supply: pickSupply, qty, priority: Math.random() > 0.45 ? 'CRITICAL' : 'HIGH' },
            onAgentFire
          );
        }
        simAccumulator -= 0.1;
      }

      uiAccumulator += rawDt;
      if (uiAccumulator >= 0.35) {
        renderUI();
        uiAccumulator = 0;
      }
    }

    if (renderer && state) {
      renderer.render(state, running ? rawDt * speedMultiplier : 0);
    }

    requestAnimationFrame(loop);
  }

  function init() {
    renderer = new AEGIS.TacticalMapRenderer(dom.canvas, {
      onHover: (hit, px, py) => {
        if (!hit) {
          dom.mapTooltip.classList.add('hidden');
          return;
        }
        let text = '';
        if (hit.kind === 'vehicle') {
          text = `${hit.item.icon} ${hit.item.callsign} (${hit.item.status})`;
        } else if (hit.kind === 'node') {
          text = `${hit.item.name} (${hit.item.type.toUpperCase()})`;
        } else if (hit.kind === 'edge') {
          text = `${hit.item.name} — ${hit.item.blocked ? 'DISRUPTED' : 'CLEAR'}${renderer.hazardMode ? ' (Click to toggle)' : ''}`;
        }
        dom.mapTooltip.textContent = text;
        dom.mapTooltip.style.left = `${px + 14}px`;
        dom.mapTooltip.style.top = `${py + 14}px`;
        dom.mapTooltip.classList.remove('hidden');
      },
      onSelect: hit => showInspector(hit),
      onToggleEdge: edgeId => {
        AEGIS.toggleRoadHazard(state, edgeId, onAgentFire);
        renderUI();
      }
    });

    renderer.setStateRef(() => state);
    renderer.resize();
    window.addEventListener('resize', () => renderer.resize());

    loadScenario('cyclone');
    requestAnimationFrame(loop);
  }

  init();
})(window.AEGIS);
