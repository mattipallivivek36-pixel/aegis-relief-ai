// AEGIS-NET Live Weather Telemetry Integration (Open-Meteo API with Tactical Fallback)

window.AEGIS = window.AEGIS || {};

(function (AEGIS) {
  const WEATHER_REGIONS = {
    sim: { id: 'sim', label: 'Simulated Tactical Radar', live: false },
    visakhapatnam: { id: 'visakhapatnam', label: 'Visakhapatnam Coast (Live)', lat: 17.6868, lon: 83.2185, live: true },
    chennai: { id: 'chennai', label: 'Chennai Coastal Basin (Live)', lat: 13.0827, lon: 80.2707, live: true },
    vijayawada: { id: 'vijayawada', label: 'Vijayawada Krishna River (Live)', lat: 16.5062, lon: 80.648, live: true },
    mumbai: { id: 'mumbai', label: 'Mumbai Western Corridor (Live)', lat: 19.076, lon: 72.8777, live: true }
  };

  function describeWmoCode(code) {
    if (code >= 95) return 'SEVERE STORM';
    if (code >= 80) return 'HEAVY SQUALL';
    if (code >= 61) return 'RAIN FLOOD RISK';
    if (code >= 51) return 'MODERATE RAIN';
    if (code >= 45) return 'FOG / LOW VIS';
    return 'LIVE MONITOR';
  }

  async function syncRegionWeather(state, regionKey, onAgentFire) {
    const region = WEATHER_REGIONS[regionKey] || WEATHER_REGIONS.sim;
    if (!region.live) {
      state.liveWeather = null;
      AEGIS.pushLog(
        state,
        'SENTINEL',
        `Switched to ${state.scenario.label} tactical radar simulation.`,
        onAgentFire,
        { from: 'SENTINEL', to: 'PATHFINDER', protocol: 'RADAR_MODE' }
      );
      return { ok: true, mode: 'sim' };
    }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${region.lat}&longitude=${region.lon}` +
      `&current=temperature_2m,relative_humidity_2m,rain,precipitation,wind_speed_10m,weather_code&timezone=auto`;

    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const cur = data.current || {};
      const wind = Number(cur.wind_speed_10m ?? 18);
      const rain = Number(cur.rain ?? cur.precipitation ?? 0);
      const temp = Number(cur.temperature_2m ?? 28);
      const hum = Number(cur.relative_humidity_2m ?? 75);
      const code = Number(cur.weather_code ?? 0);

      // Map live conditions onto tactical storm intensity while preserving scenario hazard baseline
      const liveSeverity = Math.min(0.95, Math.max(0.35, wind / 85 + rain / 40));
      state.liveWeather = {
        regionLabel: region.label,
        wind,
        rain,
        temp,
        hum,
        code,
        badge: describeWmoCode(code),
        updatedAt: new Date().toTimeString().slice(0, 8)
      };

      for (const storm of state.storms) {
        storm.intensity = Number(Math.max(storm.intensity, liveSeverity).toFixed(2));
      }
      AEGIS.recomputeEdgeHazards(state);

      AEGIS.pushLog(
        state,
        'SENTINEL',
        `LIVE WEATHER SYNC [${region.label}]: Wind ${wind} km/h • Rain ${rain} mm/h • ${temp}°C (${hum}% RH). Radar risk matrix updated.`,
        onAgentFire,
        { from: 'SENTINEL', to: 'COMMANDER', protocol: 'LIVE_METEO' }
      );
      return { ok: true, mode: 'live', data: state.liveWeather };
    } catch (err) {
      AEGIS.pushLog(
        state,
        'SENTINEL',
        `Live Open-Meteo unreachable (${err.message}); retaining autonomous tactical radar telemetry.`,
        onAgentFire,
        { from: 'SENTINEL', to: 'COMMANDER', protocol: 'METEO_FALLBACK' }
      );
      return { ok: false, error: err.message };
    }
  }

  AEGIS.WEATHER_REGIONS = WEATHER_REGIONS;
  AEGIS.syncRegionWeather = syncRegionWeather;
})(window.AEGIS);
