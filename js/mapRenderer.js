// AEGIS-NET High-DPI Tactical GIS Canvas Renderer & Hit-Testing

window.AEGIS = window.AEGIS || {};

(function (AEGIS) {
  const WORLD_W = 1000;
  const WORLD_H = 640;

  class TacticalMapRenderer {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.callbacks = callbacks || {};
      this.layers = { weather: true, routes: true, labels: true };
      this.hazardMode = false;
      this.selectedEntity = null; // { kind: 'node'|'vehicle'|'edge', id }
      this.hoverItem = null;
      this.time = 0;

      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;

      this.bindEvents();
    }

    bindEvents() {
      this.canvas.addEventListener('mousemove', e => this.handlePointerMove(e));
      this.canvas.addEventListener('mouseleave', () => {
        this.hoverItem = null;
        if (this.callbacks.onHover) this.callbacks.onHover(null, 0, 0);
      });
      this.canvas.addEventListener('click', e => this.handleClick(e));
    }

    setStateRef(getStateFn) {
      this.getState = getStateFn;
    }

    toWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      return {
        wx: (px - this.offsetX) / this.scale,
        wy: (py - this.offsetY) / this.scale,
        px,
        py
      };
    }

    findHit(wx, wy) {
      const state = this.getState ? this.getState() : null;
      if (!state) return null;

      // 1. Vehicles first (if not in hazard road mode)
      if (!this.hazardMode) {
        for (const v of state.fleet) {
          if (Math.hypot(wx - v.x, wy - v.y) <= 18) {
            return { kind: 'vehicle', id: v.id, item: v };
          }
        }
        // 2. Nodes
        for (const n of state.nodes) {
          const r = n.type === 'junction' ? 12 : 18;
          if (Math.hypot(wx - n.x, wy - n.y) <= r) {
            return { kind: 'node', id: n.id, item: n };
          }
        }
      }

      // 3. Edges (roads/bridges)
      const byId = Object.fromEntries(state.nodes.map(n => [n.id, n]));
      let closestEdge = null;
      let bestDist = 14;
      for (const edge of state.edges) {
        const a = byId[edge.from];
        const b = byId[edge.to];
        const d = AEGIS.pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y);
        if (d < bestDist) {
          bestDist = d;
          closestEdge = edge;
        }
      }
      if (closestEdge) {
        return { kind: 'edge', id: closestEdge.id, item: closestEdge };
      }

      // Fallback node check even in hazard mode
      if (this.hazardMode) {
        for (const n of state.nodes) {
          if (Math.hypot(wx - n.x, wy - n.y) <= 16) {
            return { kind: 'node', id: n.id, item: n };
          }
        }
      }
      return null;
    }

    handlePointerMove(e) {
      const { wx, wy, px, py } = this.toWorld(e.clientX, e.clientY);
      const hit = this.findHit(wx, wy);
      this.hoverItem = hit;
      this.canvas.style.cursor = hit
        ? this.hazardMode && hit.kind === 'edge'
          ? 'pointer'
          : 'pointer'
        : this.hazardMode
          ? 'crosshair'
          : 'default';

      if (this.callbacks.onHover) {
        this.callbacks.onHover(hit, px, py);
      }
    }

    handleClick(e) {
      const { wx, wy } = this.toWorld(e.clientX, e.clientY);
      const hit = this.findHit(wx, wy);
      if (!hit) {
        this.selectedEntity = null;
        if (this.callbacks.onSelect) this.callbacks.onSelect(null);
        return;
      }

      if (this.hazardMode && hit.kind === 'edge') {
        if (this.callbacks.onToggleEdge) this.callbacks.onToggleEdge(hit.id);
        return;
      }

      this.selectedEntity = { kind: hit.kind, id: hit.id };
      if (this.callbacks.onSelect) this.callbacks.onSelect(hit);
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (w === 0 || h === 0) return;

      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pad = 16;
      const availW = w - pad * 2;
      const availH = h - pad * 2;
      this.scale = Math.min(availW / WORLD_W, availH / WORLD_H);
      this.offsetX = (w - WORLD_W * this.scale) / 2;
      this.offsetY = (h - WORLD_H * this.scale) / 2;
    }

    render(state, dt) {
      this.time += dt;
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (w === 0 || h === 0) return;

      const ctx = this.ctx;
      ctx.clearRect(0, 0, w, h);

      // Background dark tactical base
      ctx.fillStyle = '#060b14';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(this.offsetX, this.offsetY);
      ctx.scale(this.scale, this.scale);

      this.drawTerrainAndGrid(ctx);
      if (this.layers.weather) this.drawWeatherRadar(ctx, state);
      this.drawRoads(ctx, state);
      if (this.layers.routes) this.drawActiveRoutes(ctx, state);
      this.drawNodes(ctx, state);
      this.drawVehicles(ctx, state);

      ctx.restore();
    }

    drawTerrainAndGrid(ctx) {
      // Tactical grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= WORLD_W; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, WORLD_H);
        ctx.stroke();
      }
      for (let y = 0; y <= WORLD_H; y += 50) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WORLD_W, y);
        ctx.stroke();
      }

      // Elevated highland contour zones (North & East)
      ctx.fillStyle = 'rgba(30, 41, 59, 0.28)';
      ctx.beginPath();
      ctx.ellipse(180, 120, 145, 85, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(810, 155, 130, 95, 0.25, 0, Math.PI * 2);
      ctx.fill();

      // Delta River & Coastal Bay waterway (runs diagonally under the bridges)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(210, 640);
      ctx.bezierCurveTo(280, 500, 385, 370, 465, 345);
      ctx.bezierCurveTo(565, 310, 600, 405, 650, 490);
      ctx.bezierCurveTo(705, 575, 745, 615, 790, 640);
      ctx.lineTo(210, 640);
      ctx.closePath();

      const waterGrad = ctx.createLinearGradient(250, 340, 700, 640);
      waterGrad.addColorStop(0, 'rgba(14, 116, 144, 0.22)');
      waterGrad.addColorStop(1, 'rgba(6, 78, 119, 0.34)');
      ctx.fillStyle = waterGrad;
      ctx.fill();

      // River channel flowing from NW through Central Span to Bay
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.24)';
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 325);
      ctx.bezierCurveTo(185, 315, 345, 330, 515, 345);
      ctx.bezierCurveTo(630, 355, 635, 455, 675, 640);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, 325);
      ctx.bezierCurveTo(185, 315, 345, 330, 515, 345);
      ctx.bezierCurveTo(630, 355, 635, 455, 675, 640);
      ctx.stroke();
      ctx.restore();
    }

    drawWeatherRadar(ctx, state) {
      for (const storm of state.storms) {
        const pulse = 1 + Math.sin(this.time * 2.2) * 0.04;
        const r = storm.radius * pulse;

        const grad = ctx.createRadialGradient(storm.x, storm.y, r * 0.1, storm.x, storm.y, r);
        grad.addColorStop(0, 'rgba(239, 68, 68, 0.26)');
        grad.addColorStop(0.5, 'rgba(245, 158, 11, 0.16)');
        grad.addColorStop(0.85, 'rgba(56, 189, 248, 0.08)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(storm.x, storm.y, r, 0, Math.PI * 2);
        ctx.fill();

        // Outer radar contour
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(storm.x, storm.y, r * 0.78, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Radar label
        ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`⛈ ${storm.label}`, storm.x, storm.y - r * 0.55);
      }
    }

    drawRoads(ctx, state) {
      const byId = Object.fromEntries(state.nodes.map(n => [n.id, n]));

      for (const edge of state.edges) {
        const a = byId[edge.from];
        const b = byId[edge.to];
        const isHovered = this.hoverItem && this.hoverItem.kind === 'edge' && this.hoverItem.id === edge.id;

        ctx.save();
        if (edge.blocked) {
          ctx.strokeStyle = isHovered ? '#fca5a5' : 'rgba(239, 68, 68, 0.85)';
          ctx.lineWidth = isHovered ? 5.5 : 3.8;
          ctx.setLineDash([7, 6]);
          ctx.lineDashOffset = -this.time * 18;
        } else if (edge.floodLevel > 0.35) {
          ctx.strokeStyle = isHovered ? '#fde68a' : 'rgba(245, 158, 11, 0.72)';
          ctx.lineWidth = isHovered ? 5 : 3.2;
        } else {
          ctx.strokeStyle = isHovered
            ? '#38bdf8'
            : edge.isBridge
              ? 'rgba(100, 116, 139, 0.75)'
              : 'rgba(71, 85, 105, 0.62)';
          ctx.lineWidth = isHovered ? 4.8 : edge.isBridge ? 4 : 2.6;
        }

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();

        // Draw bridge marker or blocked X icon at midpoint
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        if (edge.blocked) {
          ctx.save();
          ctx.fillStyle = '#7f1d1d';
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(mx, my, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = '#fecaca';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(mx - 3.5, my - 3.5);
          ctx.lineTo(mx + 3.5, my + 3.5);
          ctx.moveTo(mx + 3.5, my - 3.5);
          ctx.lineTo(mx - 3.5, my + 3.5);
          ctx.stroke();
          ctx.restore();
        } else if (edge.isBridge) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('BRIDGE', mx, my - 6);
        }
      }
    }

    drawActiveRoutes(ctx, state) {
      const byId = Object.fromEntries(state.nodes.map(n => [n.id, n]));

      for (const veh of state.fleet) {
        if (veh.status !== 'EN_ROUTE' || !veh.route || veh.route.length < 2) continue;

        ctx.save();
        const isDrone = veh.mode === 'DRONE';
        const isAmphib = veh.mode === 'AMPHIBIOUS';
        ctx.strokeStyle = isDrone ? '#c084fc' : isAmphib ? '#22d3ee' : '#34d399';
        ctx.lineWidth = isDrone ? 2.4 : 4;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 10;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -this.time * 36;

        ctx.beginPath();
        const start = byId[veh.route[0]];
        ctx.moveTo(start.x, start.y);
        for (let i = 1; i < veh.route.length; i++) {
          const pt = byId[veh.route[i]];
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    drawNodes(ctx, state) {
      const activeTargets = new Set(
        state.orders.filter(o => o.status !== 'DELIVERED').map(o => o.targetId)
      );

      for (const node of state.nodes) {
        const isSelected =
          this.selectedEntity &&
          this.selectedEntity.kind === 'node' &&
          this.selectedEntity.id === node.id;

        if (node.type === 'junction') {
          ctx.fillStyle = '#475569';
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          continue;
        }

        // Pulsing SOS halo if active relief order targets this node
        if (activeTargets.has(node.id)) {
          const ringR = 16 + ((this.time * 18) % 16);
          const alpha = Math.max(0, 1 - (ringR - 16) / 16) * 0.75;
          ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(node.x, node.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isSelected) {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 18, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (node.type === 'supplier') {
          // Cyan diamond warehouse
          ctx.save();
          ctx.translate(node.x, node.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#083344';
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 2.2;
          ctx.fillRect(-10, -10, 20, 20);
          ctx.strokeRect(-10, -10, 20, 20);
          ctx.restore();

          ctx.fillStyle = '#cffafe';
          ctx.font = '700 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('DEPOT', node.x, node.y);
        } else if (node.type === 'hospital') {
          ctx.fillStyle = '#450a0a';
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Red cross symbol
          ctx.fillStyle = '#fecaca';
          ctx.fillRect(node.x - 2, node.y - 6, 4, 12);
          ctx.fillRect(node.x - 6, node.y - 2, 12, 4);
        } else if (node.type === 'shelter') {
          ctx.fillStyle = '#451a03';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(node.x, node.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#fde68a';
          ctx.font = '700 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('S', node.x, node.y + 0.5);
        }

        if (this.layers.labels) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 10.5px "Inter", "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(node.name, node.x, node.y + 15);
        }
      }
    }

    drawVehicles(ctx, state) {
      for (const veh of state.fleet) {
        const isSelected =
          this.selectedEntity &&
          this.selectedEntity.kind === 'vehicle' &&
          this.selectedEntity.id === veh.id;

        ctx.save();
        ctx.translate(veh.x, veh.y);

        // Glow ring + directional heading indicator for active units
        if (veh.status === 'EN_ROUTE') {
          const modeColor =
            veh.mode === 'DRONE'
              ? '#c084fc'
              : veh.mode === 'AMPHIBIOUS'
                ? '#22d3ee'
                : '#34d399';
          ctx.fillStyle =
            veh.mode === 'DRONE'
              ? 'rgba(168, 85, 247, 0.25)'
              : veh.mode === 'AMPHIBIOUS'
                ? 'rgba(6, 182, 212, 0.25)'
                : 'rgba(16, 185, 129, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();

          // Heading nose chevron
          ctx.save();
          ctx.rotate(veh.heading || 0);
          ctx.fillStyle = modeColor;
          ctx.beginPath();
          ctx.moveTo(19, 0);
          ctx.lineTo(13, -4);
          ctx.lineTo(13, 4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        if (isSelected) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 18, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Badge pill
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle =
          veh.status === 'EN_ROUTE'
            ? veh.mode === 'DRONE'
              ? '#c084fc'
              : veh.mode === 'AMPHIBIOUS'
                ? '#22d3ee'
                : '#34d399'
            : '#64748b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(veh.icon, 0, 1);

        // Callsign tag above unit & phase tag below when en route
        if (veh.status === 'EN_ROUTE' || this.layers.labels) {
          ctx.fillStyle = veh.status === 'EN_ROUTE' ? '#f8fafc' : '#94a3b8';
          ctx.font = '700 9.5px "JetBrains Mono", monospace';
          ctx.fillText(veh.id, 0, -18);
        }
        if (veh.status === 'EN_ROUTE') {
          ctx.fillStyle = veh.pickedUp ? '#34d399' : '#fbbf24';
          ctx.font = '700 8.5px "JetBrains Mono", monospace';
          ctx.fillText(veh.pickedUp ? 'DELIVERY' : 'PICKUP', 0, 19);
        }

        ctx.restore();
      }
    }
  }

  AEGIS.TacticalMapRenderer = TacticalMapRenderer;
})(window.AEGIS);
