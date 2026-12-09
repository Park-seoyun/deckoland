/* Viewport-only atmosphere: never mutates the world or catches input. */
(() => {
  'use strict';
  const SEQUENCE = ['clear', 'rain', 'clear', 'snow', 'rain', 'clear'];
  const PERIOD = 10 * 60 * 1000;
  const TIMES = ['day', 'evening', 'night'];
  const WEATHER = ['clear', 'rain', 'snow'];
  const reducedQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const wrap = (n, m) => ((n % m) + m) % m;
  const lerp = (a, b, n) => a + (b-a)*n;

  function resolve(now = Date.now(), options = {}) {
    const date = new Date(now);
    const hour = date.getHours();
    const time = TIMES.includes(options.time) ? options.time
      : hour >= 6 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'evening' : 'night';
    const weather = WEATHER.includes(options.weather) ? options.weather
      : SEQUENCE[wrap(Math.floor(now / PERIOD), SEQUENCE.length)];
    return {weather, time};
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d', {alpha:true});
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.pointerEvents = 'none';
    let w = 0, h = 0, dpr = 0, lastPaint = -Infinity, lastKey = '', nextSize = 0;

    // Stable particle seeds across scenes, frame rates, resizes, and reloads.
    const rand = i => {
      const seed = Math.sin(73.79 * i + 2801.19) * 43758.5453;
      return seed - Math.floor(seed);
    };
    const motes = Array.from({length:156}, (_, i) => ({
      x:rand(i*5), y:rand(i*5+1), v:rand(i*5+2), s:rand(i*5+3), o:rand(i*5+4)
    }));

    function size(frame, force) {
      if (!force && frame < nextSize) return false;
      nextSize = frame + 250;
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(1,rect.width), H = Math.max(1,rect.height);
      const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      if (W===w && H===h && ratio===dpr) return false;
      w=W; h=H; dpr=ratio;
      canvas.width = Math.round(w*dpr);
      canvas.height = Math.round(h*dpr);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      return true;
    }

    const wash = color => {
      ctx.fillStyle=color;
      ctx.fillRect(0,0,w,h);
    };

    function sky(time, weather) {
      if (time === 'evening') {
        const g=ctx.createLinearGradient(0,0,w*.30,h);
        g.addColorStop(0,'rgba(239,136,72,.27)');
        g.addColorStop(.58,'rgba(221,122,74,.10)');
        g.addColorStop(1,'rgba(91,57,92,.20)');
        wash(g);
      } else if (time === 'night') {
        const g=ctx.createLinearGradient(0,0,0,h);
        g.addColorStop(0,'rgba(34,45,101,.46)');
        g.addColorStop(.5,'rgba(40,56,106,.33)');
        g.addColorStop(1,'rgba(28,35,79,.43)');
        wash(g);
      }
      if (weather === 'rain') wash('rgba(53,88,103,.12)');
      if (weather === 'snow') wash('rgba(214,234,246,.19)');
    }

    function rain(t, reduced) {
      // Three grouped depths reduce context changes while retaining a sense of space.
      ctx.lineCap = 'round';
      for (let layer=0;layer<3;layer++) {
        ctx.beginPath();
        for(let i=layer;i<motes.length;i+=3) {
          if (reduced && i%4) continue;
          const p=motes[i], l=lerp(6,18,p.s);
          const x=wrap(p.x*(w+36)-t*(38+25*p.v),w+36)-18;
          const y=wrap(p.y*(h+36)+t*(198+260*p.v),h+36)-18;
          ctx.moveTo(x,y);
          ctx.lineTo(x-l*.28,y+l);
        }
        ctx.strokeStyle=['rgba(203,237,255,.30)','rgba(236,248,255,.43)','rgba(232,246,254,.60)'][layer];
        ctx.lineWidth=[1,1.3,1.65][layer];
        ctx.stroke();
      }
    }

    function snow(t, reduced) {
      for(let layer=0;layer<3;layer++) {
        ctx.beginPath();
        for(let i=layer;i<motes.length;i+=3) {
          if (reduced && i%4) continue;
          const p=motes[i], r=lerp(.85,2.5,p.s);
          const x=wrap(p.x*(w+24)+Math.sin(p.o*18+t*.8)*15+t*(5+11*p.v),w+24)-12;
          const y=wrap(p.y*(h+24)+t*(17+34*p.v),h+24)-12;
          ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);
        }
        ctx.fillStyle=['rgba(251,254,255,.44)','rgba(245,252,255,.62)','rgba(255,255,255,.90)'][layer];
        ctx.fill();
      }
    }

    function tick(nowMs = Date.now(), options = {}) {
      // Accept either epoch time (deterministic tests) or a game-loop timestamp.
      const givenEpoch = Number.isFinite(nowMs) && nowMs > 1e11;
      const wall = givenEpoch ? nowMs : Date.now();
      const frame = givenEpoch ? nowMs : (Number.isFinite(nowMs) ? nowMs : performance.now());
      const { weather, time } = resolve(wall,options);
      const reduced = options.reducedMotion ?? !!reducedQuery?.matches;
      if (!ctx) return {weather,time};
      const key = weather + '/' + time + '/' + reduced;
      const changed = key !== lastKey;
      const resized = size(frame,changed || frame < lastPaint);
      // A clear frozen overlay needs no repaint, and weather can be drawn at ~30 Hz.
      if (!changed && !resized && (weather==='clear' || reduced || (frame-lastPaint >= 0 && frame-lastPaint < 30)))
        return {weather,time};
      lastKey=key;
      lastPaint=frame;
      ctx.clearRect(0,0,w,h);
      sky(time,weather);
      const t = reduced ? 0 : wrap(frame/1000,10007);
      if (weather==='rain') rain(t,reduced);
      if (weather==='snow') snow(t,reduced);
      return {weather,time};
    }
    return {tick};
  }
  window.DeckoWeather = Object.freeze({create, resolve});
})();
