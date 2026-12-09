// AEGIS-NET AI Commander Natural-Language Dispatch Console (Local Multi-Entity NLP + Optional Gemini API)

window.AEGIS = window.AEGIS || {};

(function (AEGIS) {
  const SUPPLY_KEYWORDS = [
    { type: 'medical', words: ['medical', 'medicine', 'insulin', 'kit', 'kits', 'trauma', 'blood', 'pharma', 'doctor', 'hospital'] },
    { type: 'water', words: ['water', 'drinking', 'potable', 'hydration', 'aqua'] },
    { type: 'food', words: ['food', 'ration', 'rations', 'meal', 'meals', 'rice', 'grain'] },
    { type: 'power', words: ['generator', 'generators', 'power', 'fuel', 'diesel', 'battery', 'electricity'] }
  ];

  function detectTargetNode(state, lower) {
    const candidates = state.nodes.filter(n => n.type === 'hospital' || n.type === 'shelter');
    for (const node of candidates) {
      const tokens = node.name.toLowerCase().split(/\s+/).filter(w => w.length > 3);
      if (tokens.some(t => lower.includes(t))) return node;
    }
    if (lower.includes('trauma') || lower.includes('delta')) {
      return candidates.find(n => n.id === 'HOSP_DELTA') || candidates[0];
    }
    if (lower.includes('hospital') || lower.includes('metro') || lower.includes('icu')) {
      return candidates.find(n => n.id === 'HOSP_CENTRAL') || candidates[0];
    }
    if (lower.includes('harbor') || lower.includes('port')) {
      return candidates.find(n => n.id === 'SHL_HARBOR') || candidates[0];
    }
    if (lower.includes('river')) {
      return candidates.find(n => n.id === 'SHL_RIVER') || candidates[0];
    }
    if (lower.includes('oak')) {
      return candidates.find(n => n.id === 'SHL_OAK') || candidates[0];
    }
    if (lower.includes('creek') || lower.includes('cedar')) {
      return candidates.find(n => n.id === 'SHL_CREEK') || candidates[0];
    }
    return candidates[0];
  }

  function detectEdge(state, lower) {
    for (const edge of state.edges) {
      const tokens = edge.name.toLowerCase().split(/\s+/).filter(w => w.length > 3);
      if (tokens.filter(t => lower.includes(t)).length >= 2 || lower.includes(edge.name.toLowerCase())) {
        return edge;
      }
    }
    if (lower.includes('central') || lower.includes('span')) {
      return state.edges.find(e => e.id === 'E13') || state.edges[0];
    }
    if (lower.includes('west') && lower.includes('bridge')) {
      return state.edges.find(e => e.id === 'E9') || state.edges[0];
    }
    if (lower.includes('delta') && lower.includes('bridge')) {
      return state.edges.find(e => e.id === 'E19') || state.edges[0];
    }
    if (lower.includes('harbor') || lower.includes('causeway')) {
      return state.edges.find(e => e.id === 'E10') || state.edges[0];
    }
    return null;
  }

  function localParseCommand(state, text) {
    const lower = text.toLowerCase();

    // 1. Check for road disruption / clearing intent
    const isHazard = /\b(flood|flooded|block|blocked|collapse|collapsed|disrupt|sever|impassable)\b/.test(lower);
    const isClear = /\b(clear|cleared|reopen|reopened|safe|restore)\b/.test(lower);
    const edge = detectEdge(state, lower);

    if ((isHazard || isClear) && (edge || lower.includes('bridge') || lower.includes('road') || lower.includes('corridor'))) {
      const targetEdge = edge || state.edges.find(e => e.isBridge && !e.blocked) || state.edges[4];
      return {
        intent: isClear ? 'CLEAR_EDGE' : 'BLOCK_EDGE',
        edgeId: targetEdge.id,
        edgeName: targetEdge.name,
        summary: `${isClear ? 'Reopening' : 'Marking'} ${targetEdge.name} (${targetEdge.id}) ${isClear ? 'operational' : 'flooded/blocked'}.`
      };
    }

    // 2. Check for multi-SOS escalation wave
    if (/\b(wave|surge|all shelters|mass|cascade)\b/.test(lower)) {
      return {
        intent: 'ESCALATION_WAVE',
        summary: 'Triggering 3 simultaneous emergency SOS orders across high-risk shelters.'
      };
    }

    // 3. Extract SOS relief order(s)
    const qtyMatch = lower.match(/\b(\d{2,3})\s*(u|units|pallets|kits|people)?\b/);
    let qty = qtyMatch ? Math.min(180, Math.max(15, parseInt(qtyMatch[1], 10))) : 55;
    if (qtyMatch && qtyMatch[2] === 'people') {
      qty = Math.min(180, Math.max(20, Math.round(qty * 0.6)));
    }

    const detectedSupplies = [];
    for (const s of SUPPLY_KEYWORDS) {
      if (s.words.some(w => lower.includes(w))) {
        detectedSupplies.push(s.type);
      }
    }
    if (detectedSupplies.length === 0) detectedSupplies.push('water');

    const priority =
      /\b(critical|urgent|urgently|emergency|life|trapped|icu|immediately|sos)\b/.test(lower)
        ? 'CRITICAL'
        : /\b(high|soon|asap|priority)\b/.test(lower)
          ? 'HIGH'
          : 'MEDIUM';

    const target = detectTargetNode(state, lower);

    return {
      intent: 'SUBMIT_SOS',
      orders: detectedSupplies.map(sup => ({
        targetId: target.id,
        supply: sup,
        qty,
        priority
      })),
      summary: `Parsed ${detectedSupplies.length} relief order(s) (${detectedSupplies.join(' + ')}, ${qty}u, ${priority}) → ${target.name}.`
    };
  }

  async function tryGeminiParse(state, text, apiKey) {
    const nodesList = state.nodes
      .filter(n => n.type === 'hospital' || n.type === 'shelter')
      .map(n => `${n.id}: ${n.name}`)
      .join('; ');
    const edgesList = state.edges.map(e => `${e.id}: ${e.name}`).join('; ');

    const prompt =
      `You are AEGIS-NET Commander AI. Convert this emergency operator message into strict JSON.\n` +
      `Targets: ${nodesList}\nCorridors: ${edgesList}\n` +
      `Supplies allowed: medical, water, food, power. Priorities: CRITICAL, HIGH, MEDIUM.\n` +
      `Return ONLY valid JSON matching one of:\n` +
      `{"intent":"SUBMIT_SOS","orders":[{"targetId":"...","supply":"...","qty":50,"priority":"CRITICAL"}],"summary":"..."}\n` +
      `or {"intent":"BLOCK_EDGE","edgeId":"...","summary":"..."}\n` +
      `or {"intent":"CLEAR_EDGE","edgeId":"...","summary":"..."}\n` +
      `Message: "${text}"`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
        })
      }
    );

    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) throw new Error('Empty Gemini response');
    return JSON.parse(raw);
  }

  async function executeNaturalCommand(state, rawText, onAgentFire) {
    const text = (rawText || '').trim();
    if (!text) return null;

    const apiKey = (localStorage.getItem('aegis_gemini_key') || '').trim();
    let parsed = null;
    let engine = 'LOCAL_NLP';

    if (apiKey) {
      try {
        parsed = await tryGeminiParse(state, text, apiKey);
        engine = 'GEMINI_2.5';
      } catch (_err) {
        parsed = localParseCommand(state, text);
      }
    } else {
      parsed = localParseCommand(state, text);
    }

    AEGIS.pushLog(
      state,
      'COMMANDER',
      `[${engine}] Operator input interpreted: ${parsed.summary || text}`,
      onAgentFire,
      { from: 'COMMANDER', to: 'SENTINEL', protocol: 'NLP_INTENT' }
    );

    if (parsed.intent === 'BLOCK_EDGE' || parsed.intent === 'CLEAR_EDGE') {
      const edge = state.edges.find(e => e.id === parsed.edgeId);
      if (edge) {
        const wantsBlock = parsed.intent === 'BLOCK_EDGE';
        if (edge.blocked !== wantsBlock) {
          AEGIS.toggleRoadHazard(state, edge.id, onAgentFire);
        }
      }
    } else if (parsed.intent === 'ESCALATION_WAVE') {
      triggerEscalationWave(state, onAgentFire);
    } else if (parsed.intent === 'SUBMIT_SOS' && Array.isArray(parsed.orders)) {
      for (const ord of parsed.orders) {
        AEGIS.submitSosOrder(state, ord, onAgentFire);
      }
    }

    return parsed;
  }

  function triggerEscalationWave(state, onAgentFire) {
    const wave = [
      { targetId: 'HOSP_CENTRAL', supply: 'medical', qty: 65, priority: 'CRITICAL' },
      { targetId: 'SHL_HARBOR', supply: 'water', qty: 90, priority: 'CRITICAL' },
      { targetId: 'SHL_OAK', supply: 'power', qty: 45, priority: 'HIGH' }
    ];
    AEGIS.pushLog(
      state,
      'SENTINEL',
      'ESCALATION WAVE: Multiple disaster distress beacons received simultaneously — initiating parallel multi-agent dispatch.',
      onAgentFire,
      { from: 'SENTINEL', to: 'COMMANDER', protocol: 'SOS_SURGE' }
    );
    wave.forEach((sos, i) => {
      setTimeout(() => AEGIS.submitSosOrder(state, sos, onAgentFire), i * 260);
    });
  }

  AEGIS.executeNaturalCommand = executeNaturalCommand;
  AEGIS.triggerEscalationWave = triggerEscalationWave;
})(window.AEGIS);
