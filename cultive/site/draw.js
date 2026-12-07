/* Cultive — dessin des plantes (SVG), de la graine à la floraison.
 * drawPlant(plant, growth 0..1, wilt 0..1, options) → chaîne SVG.
 */
(function () {
  const R = n => Math.round(n * 10) / 10;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = t => 1 - Math.pow(1 - clamp(t), 2.2);

  function hex(c) {
    c = c.replace("#", "");
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }
  function mix(a, b, t) {
    const x = hex(a), y = hex(b);
    const m = x.map((v, i) => Math.round(v + (y[i] - v) * t));
    return "#" + m.map(v => v.toString(16).padStart(2, "0")).join("");
  }
  function seeded(str) {
    let h = 2166136261;
    for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }

  const GROUND = 196;

  function pot(kind) {
    if (kind === "water") {
      return `<ellipse cx="100" cy="236" rx="70" ry="5" fill="#000" opacity=".08"/>
        <path d="M34 196 Q40 236 100 236 Q160 236 166 196 Z" fill="#3F6FA8"/>
        <path d="M34 196 Q40 236 100 236 Q160 236 166 196 Z" fill="url(#potShade)"/>
        <ellipse cx="100" cy="196" rx="66" ry="8" fill="#5FA3D9"/>
        <ellipse cx="100" cy="196" rx="58" ry="5" fill="#8CC3EA" opacity=".6"/>`;
    }
    return `<ellipse cx="100" cy="237" rx="44" ry="4.5" fill="#000" opacity=".08"/>
      <path d="M62 202 L70 234 Q71 237 75 237 L125 237 Q129 237 130 234 L138 202 Z" fill="#C8714A"/>
      <path d="M62 202 L70 234 Q71 237 75 237 L125 237 Q129 237 130 234 L138 202 Z" fill="url(#potShade)"/>
      <rect x="56" y="192" width="88" height="12" rx="4" fill="#D9825A"/>
      <rect x="56" y="192" width="88" height="4" rx="2" fill="#E89A72"/>
      <ellipse cx="100" cy="195" rx="40" ry="3.2" fill="#5A3B28"/>`;
  }

  function defs(uid) {
    return `<defs>
      <linearGradient id="potShade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".0"/>
        <stop offset=".7" stop-color="#000" stop-opacity=".0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>
      <radialGradient id="glow${uid}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".55"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>`;
  }

  // ───────── éléments de base ─────────
  function leaf(x, y, ang, len, col, wid = 0.38) {
    const w = len * wid;
    return `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(ang)})">
      <path d="M0 0 Q${R(len * .45)} ${R(-w)} ${R(len)} 0 Q${R(len * .45)} ${R(w)} 0 0Z" fill="${col}"/>
      <path d="M0 0 L${R(len * .9)} 0" stroke="#000" stroke-opacity=".15" stroke-width="1"/></g>`;
  }
  function stemPath(x0, y0, x1, y1, bend) {
    const cx = (x0 + x1) / 2 + bend, cy = (y0 + y1) / 2;
    return { d: `M${R(x0)} ${R(y0)} Q${R(cx)} ${R(cy)} ${R(x1)} ${R(y1)}`, at: t => ({
      x: (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1,
      y: (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1 }) };
  }

  // ───────── têtes de fleurs (centrées en 0,0, taille s) ─────────
  const HEADS = {
    radial(d, s, C) {
      const n = d.n || 16, L = d.size * s, big = d.size >= 28;
      const cr = L * (big ? .5 : .34);
      let p = "";
      for (let i = 0; i < n; i++) {
        const a = 360 * i / n;
        p += `<ellipse cx="${R(cr + L * .42)}" cy="0" rx="${R(L * .5)}" ry="${R(L * (big ? .17 : .15))}" fill="${C(d.c1)}" transform="rotate(${R(a)})" stroke="#000" stroke-opacity=".06"/>`;
      }
      if (big) for (let i = 0; i < n; i++) {
        const a = 360 * (i + .5) / n;
        p += `<ellipse cx="${R(cr + L * .3)}" cy="0" rx="${R(L * .42)}" ry="${R(L * .14)}" fill="${C(mix(d.c1, "#E09A12", .35))}" transform="rotate(${R(a)})"/>`;
      }
      p += `<circle r="${R(cr)}" fill="${C(d.c2)}"/>`;
      if (big) {
        for (let i = 0; i < 40; i++) {
          const a = i * 137.5 * Math.PI / 180, r = cr * Math.sqrt(i / 40) * .92;
          p += `<circle cx="${R(Math.cos(a) * r)}" cy="${R(Math.sin(a) * r)}" r="${R(cr * .07)}" fill="#000" opacity=".25"/>`;
        }
      } else p += `<circle r="${R(cr * .55)}" fill="#fff" opacity=".18"/>`;
      return p;
    },
    dahlia(d, s, C) {
      const L = d.size * s;
      let p = "";
      [[1, 16, 0], [.75, 14, 10], [.5, 12, 4], [.28, 9, 15]].forEach(([k, n, off], j) => {
        const col = C(mix(d.c1, d.c2, j / 3));
        for (let i = 0; i < n; i++) {
          const a = 360 * i / n + off;
          p += `<path d="M0 0 Q${R(L * k * .5)} ${R(-L * k * .2)} ${R(L * k)} 0 Q${R(L * k * .5)} ${R(L * k * .2)} 0 0Z" fill="${col}" transform="rotate(${R(a)})" stroke="#000" stroke-opacity=".07"/>`;
        }
      });
      return p + `<circle r="${R(L * .1)}" fill="${C("#E8C04A")}"/>`;
    },
    rose(d, s, C) {
      const L = d.size * s;
      let p = "";
      const rings = d.lush ? [[1, 7], [.8, 6], [.62, 6], [.45, 5], [.3, 5]] : [[1, 5], [.78, 5], [.56, 5], [.36, 4]];
      const shown = Math.max(1, Math.ceil(rings.length * Math.min(1, s * 1.15)));
      rings.forEach(([k, n], j) => {
        if (j < rings.length - shown) return;      // les pétales extérieurs s'ouvrent en dernier
        const col = C(mix(d.c1, d.c2, j / rings.length));
        for (let i = 0; i < n; i++) {
          const a = 360 * i / n + j * 23;
          p += `<ellipse cx="${R(L * k * .45)}" cy="0" rx="${R(L * k * .52)}" ry="${R(L * k * .42)}" fill="${col}" transform="rotate(${R(a)})" stroke="#000" stroke-opacity=".1"/>`;
        }
      });
      if (d.camellia) {
        p += `<circle r="${R(L * .16)}" fill="${C("#F2D04A")}"/>`;
      } else {
        p += `<path d="M0 0 m${R(-L * .12)} 0 a${R(L * .12)} ${R(L * .12)} 0 1 1 ${R(L * .2)} ${R(L * .06)}" fill="none" stroke="${C(mix(d.c2, "#000000", .3))}" stroke-width="1.4"/>`;
      }
      return p;
    },
    tulip(d, s, C) {
      const L = d.size * s;
      return `<g transform="translate(0 ${R(L * .2)})">
        <path d="M0 ${R(L * .55)} C${R(-L * .9)} ${R(L * .4)} ${R(-L * .75)} ${R(-L * .7)} ${R(-L * .35)} ${R(-L * .8)} C${R(-L * .2)} ${R(-L * .3)} 0 ${R(-L * .3)} 0 ${R(L * .55)}Z" fill="${C(d.c2)}"/>
        <path d="M0 ${R(L * .55)} C${R(L * .9)} ${R(L * .4)} ${R(L * .75)} ${R(-L * .7)} ${R(L * .35)} ${R(-L * .8)} C${R(L * .2)} ${R(-L * .3)} 0 ${R(-L * .3)} 0 ${R(L * .55)}Z" fill="${C(d.c2)}"/>
        <path d="M0 ${R(L * .58)} C${R(-L * .55)} ${R(L * .45)} ${R(-L * .45)} ${R(-L * .9)} 0 ${R(-L * 1.02)} C${R(L * .45)} ${R(-L * .9)} ${R(L * .55)} ${R(L * .45)} 0 ${R(L * .58)}Z" fill="${C(d.c1)}"/>
        <path d="M0 ${R(-L * .9)} L0 ${R(L * .4)}" stroke="#fff" stroke-opacity=".2" stroke-width="2"/></g>`;
    },
    poppy(d, s, C) {
      const L = d.size * s;
      let p = "";
      [[-50, .95], [50, .95], [-140, 1], [140, 1]].forEach(([a, k], i) => {
        p += `<ellipse cx="0" cy="${R(-L * .5 * k)}" rx="${R(L * .62 * k)}" ry="${R(L * .55 * k)}" fill="${C(i < 2 ? d.c1 : mix(d.c1, "#000000", .12))}" transform="rotate(${a})" stroke="#000" stroke-opacity=".1"/>`;
      });
      p += `<circle r="${R(L * .26)}" fill="${C(d.c2)}" opacity=".9"/>`;
      p += `<circle r="${R(L * .14)}" fill="${C("#4C5E3A")}"/>`;
      return p;
    },
    umbel(d, s, C, rnd) {
      const L = d.size * s;
      let p = `<circle r="${R(L * .95)}" fill="${C(mix(d.c2, "#000000", .15))}" opacity=".35"/>`;
      const n = Math.round(26 * Math.min(1, s + .3));
      for (let i = 0; i < n; i++) {
        const a = i * 137.5 * Math.PI / 180, r = L * .82 * Math.sqrt((i + .5) / n);
        const x = Math.cos(a) * r, y = Math.sin(a) * r, fr = L * .2;
        const col = C(mix(d.c1, d.c2, rnd()));
        if (d.star) {
          const ang = Math.atan2(y, x) * 180 / Math.PI;
          p += `<path d="M0 0 L${R(x * .8)} ${R(y * .8)}" stroke="${C("#6C9A5B")}" stroke-width=".9"/>`;
          p += `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(ang)})"><path d="M${R(-fr * .4)} 0 L${R(fr * .55)} ${R(-fr * .42)} Q${R(fr * .75)} 0 ${R(fr * .55)} ${R(fr * .42)}Z" fill="${col}"/></g>`;
        } else {
          for (let k = 0; k < 4; k++) p += `<circle cx="${R(x + Math.cos(k * 1.5708 + a) * fr * .42)}" cy="${R(y + Math.sin(k * 1.5708 + a) * fr * .42)}" r="${R(fr * .45)}" fill="${col}"/>`;
          p += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(fr * .14)}" fill="#fff" opacity=".7"/>`;
        }
      }
      return p;
    },
    iris(d, s, C) {
      const L = d.size * s;
      const light = mix(d.c1, "#FFFFFF", .35);
      let p = "";
      [-120, 0, 120].forEach(a => {   // pétales tombants
        p += `<path d="M0 0 C${R(-L * .35)} ${R(L * .3)} ${R(-L * .25)} ${R(L * 1.05)} 0 ${R(L * 1.05)} C${R(L * .25)} ${R(L * 1.05)} ${R(L * .35)} ${R(L * .3)} 0 0Z" fill="${C(d.c1)}" transform="rotate(${a + 180} 0 0) scale(1 .8)"/>`;
      });
      [-35, 35, 0].forEach(a => {      // pétales dressés
        p += `<path d="M0 0 C${R(-L * .3)} ${R(-L * .3)} ${R(-L * .25)} ${R(-L * .95)} 0 ${R(-L * .95)} C${R(L * .25)} ${R(-L * .95)} ${R(L * .3)} ${R(-L * .3)} 0 0Z" fill="${C(light)}" transform="rotate(${a})"/>`;
      });
      p += `<path d="M0 ${R(L * .1)} L0 ${R(L * .6)}" stroke="${C(d.c2)}" stroke-width="${R(L * .12)}" stroke-linecap="round"/>`;
      return p;
    },
    edelweiss(d, s, C) {
      const L = d.size * s;
      let p = "";
      for (let i = 0; i < 9; i++) {
        const a = 40 * i;
        p += `<path d="M0 0 Q${R(L * .4)} ${R(-L * .2)} ${R(L)} 0 Q${R(L * .4)} ${R(L * .2)} 0 0Z" fill="${C(d.c1)}" stroke="#C9C5B8" stroke-width=".8" transform="rotate(${a})"/>`;
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 51.4 * Math.PI / 180;
        p += `<circle cx="${R(Math.cos(a) * L * .22)}" cy="${R(Math.sin(a) * L * .22)}" r="${R(L * .12)}" fill="${C(d.c2)}" stroke="#fff" stroke-width=".8"/>`;
      }
      return p + `<circle r="${R(L * .12)}" fill="${C(d.c2)}"/>`;
    },
    strelitzia(d, s, C) {
      const L = 34 * s;
      let p = `<path d="M${R(-L * 1.1)} ${R(L * .15)} Q0 ${R(-L * .1)} ${R(L * .9)} ${R(L * .25)} Q0 ${R(L * .25)} ${R(-L * 1.1)} ${R(L * .15)}Z" fill="${C("#4E7D5A")}"/>`;
      p += `<path d="M${R(-L * 1.1)} ${R(L * .15)} Q0 ${R(-L * .02)} ${R(L * .9)} ${R(L * .25)}" stroke="${C("#B0457A")}" stroke-width="2" fill="none"/>`;
      [[-10, .9], [-30, 1], [-50, .85]].forEach(([a, k]) => {
        p += `<path d="M0 0 Q${R(L * .1)} ${R(-L * .6 * k)} ${R(-L * .05)} ${R(-L * 1.05 * k)} Q${R(L * .2)} ${R(-L * .5 * k)} ${R(L * .15)} 0Z" fill="${C(d.c1)}" transform="rotate(${a} 0 0)"/>`;
      });
      p += `<path d="M0 0 Q${R(L * .35)} ${R(-L * .5)} ${R(L * .25)} ${R(-L * .8)} Q${R(L * .45)} ${R(-L * .4)} ${R(L * .2)} 0Z" fill="${C(d.c2)}"/>`;
      return p;
    },
    slipper(d, s, C) {
      const L = 26 * s;
      let p = `<path d="M0 ${R(-L * .2)} Q${R(-L * .3)} ${R(-L * 1.3)} 0 ${R(-L * 1.5)} Q${R(L * .3)} ${R(-L * 1.3)} 0 ${R(-L * .2)}Z" fill="${C(d.c2)}"/>`;
      [[-1, 1], [1, 1]].forEach(([sx]) => {
        p += `<path d="M0 0 q${R(sx * L * .4)} ${R(L * .1)} ${R(sx * L * .6)} ${R(L * .5)} q${R(sx * L * .1)} ${R(L * .3)} ${R(sx * L * .45)} ${R(L * .9)}" stroke="${C(d.c2)}" stroke-width="${R(L * .16)}" fill="none" stroke-linecap="round"/>`;
      });
      p += `<ellipse cx="0" cy="${R(L * .55)}" rx="${R(L * .48)}" ry="${R(L * .55)}" fill="${C(d.c1)}" stroke="#000" stroke-opacity=".12"/>`;
      p += `<ellipse cx="${R(-L * .12)}" cy="${R(L * .4)}" rx="${R(L * .14)}" ry="${R(L * .22)}" fill="#fff" opacity=".35"/>`;
      return p;
    },
    ghost(d, s, C) {
      const L = 26 * s;
      let p = "";
      [-1, 1].forEach(sx => {
        p += `<path d="M0 0 q${R(sx * L * .5)} ${R(-L * .2)} ${R(sx * L * .7)} ${R(-L * .6)}" stroke="${C(d.c1)}" stroke-width="${R(L * .14)}" fill="none" stroke-linecap="round"/>`;
        p += `<path d="M0 ${R(L * .15)} q${R(sx * L * .2)} ${R(L * .5)} ${R(sx * L * .8)} ${R(L * .9)} q${R(sx * L * .4)} ${R(L * .25)} ${R(sx * L * .2)} ${R(L * .65)} q${R(-sx * L * .15)} ${R(L * .3)} ${R(sx * L * .25)} ${R(L * .5)}" stroke="${C(d.c1)}" stroke-width="${R(L * .1)}" fill="none" stroke-linecap="round"/>`;
      });
      p += `<path d="M0 ${R(-L * .25)} Q${R(-L * .35)} ${R(L * .1)} 0 ${R(L * .35)} Q${R(L * .35)} ${R(L * .1)} 0 ${R(-L * .25)}Z" fill="${C(d.c1)}" stroke="#DDD" stroke-width=".6"/>`;
      p += `<circle cx="0" cy="${R(-L * .05)}" r="${R(L * .05)}" fill="${C("#9CC08A")}"/>`;
      return p;
    },
  };

  // ───────── plantes à tige (fleurs) ─────────
  function stemmed(d, g, w, C, rnd, dead) {
    const H = d.h || 110, n = d.stems || 1;
    const grow = ease((g - .08) / .82), bloom = clamp((g - .62) / .38);
    let back = "", front = "";
    // feuilles de base
    const nl = d.type === "iris" ? 5 : 4;
    for (let i = 0; i < nl; i++) {
      // chaque feuille sort à son tour, puis s'étale en s'ouvrant
      const u = ease((grow - i * .14) / .35);
      if (u <= .02) continue;
      const side = i % 2 ? 1 : -1, len = (d.type === "iris" ? 70 : 32) * u;
      const open = d.type === "iris" ? (8 + i * 5) : (40 + i * 10);
      const ang = -90 + side * (open * (.35 + .65 * u)) + w * side * (d.type === "iris" ? 40 : 50);
      const wid = (d.type === "iris" ? .12 : .38) * (.45 + .55 * u);
      back += leaf(100 + side * 3, GROUND, ang, len, C(mix("#A8C98A", d.leaf, .4 + .6 * u)), wid);
    }
    for (let k = 0; k < n; k++) {
      const off = n === 1 ? 0 : (k - (n - 1) / 2) * (n === 2 ? 30 : 22);
      const hk = H * (1 - Math.abs(off) / 110 - (n > 1 && k % 2 ? .1 : 0)) * grow;
      if (hk < 3) continue;
      const droop = w * 46 * (off >= 0 ? 1 : -1) + (off * .25);
      const x0 = 100 + off * .25, y0 = GROUND;
      const x1 = 100 + off + droop * .8, y1 = GROUND - hk + w * hk * .28;
      const sp = stemPath(x0, y0, x1, y1, off * .3 + droop * .5);
      back += `<path d="${sp.d}" stroke="${C(mix(d.leaf, "#2E4A2A", .25))}" stroke-width="${R(2.2 + H / 90)}" fill="none" stroke-linecap="round"/>`;
      // feuilles sur la tige
      const nL = d.type === "spike" ? 2 : 3;
      for (let j = 1; j <= nL; j++) {
        const t = j / (nL + 1.3);
        const u = ease((grow - t * .75) / .3);
        if (u <= .02) continue;
        const pt = sp.at(t), side = (j + k) % 2 ? 1 : -1;
        const ang = -90 + side * ((15 + 40 * u) + w * 35);
        back += leaf(pt.x, pt.y, ang, (d.type === "spike" ? 14 : 22) * u, C(mix("#A8C98A", d.leaf, .4 + .6 * u)), (d.type === "spike" ? .2 : .38) * (.5 + .5 * u));
      }
      // fleur
      const tilt = droop * 1.1 + off * .4;
      if (d.type === "spike") {
        const m = bloom > 0 ? 12 : 0;
        if (!m && grow > .7) front += `<ellipse cx="${R(x1)}" cy="${R(y1 + 6)}" rx="2.4" ry="8" fill="${C(mix(d.leaf, d.c1, .3))}"/>`;
        for (let j = 0; j < m; j++) {
          const t = .72 + .28 * j / 12, pt = sp.at(t);
          if (j / 12 > bloom * 1.1) break;
          front += `<ellipse cx="${R(pt.x - 2.6)}" cy="${R(pt.y)}" rx="3" ry="4.2" fill="${C(mix(d.c1, d.c2, j % 2 ? .1 : .5))}"/>
                    <ellipse cx="${R(pt.x + 2.6)}" cy="${R(pt.y - 1.5)}" rx="3" ry="4.2" fill="${C(mix(d.c1, d.c2, j % 2 ? .5 : .1))}"/>`;
        }
        continue;
      }
      if (d.type === "bells") {
        for (let j = 0; j < 7; j++) {
          const t = .45 + .55 * j / 7, pt = sp.at(t);
          const sz = (6.2 - j * .35) * clamp(bloom * 1.6 - j * .08);
          if (sz <= .4) continue;
          front += `<path d="M${R(pt.x + 3)} ${R(pt.y)} l0 4" stroke="${C(d.leaf)}" stroke-width=".8"/>
            <path d="M${R(pt.x + 3 - sz)} ${R(pt.y + 4 + sz * 1.3)} Q${R(pt.x + 3 - sz)} ${R(pt.y + 4)} ${R(pt.x + 3)} ${R(pt.y + 4)} Q${R(pt.x + 3 + sz)} ${R(pt.y + 4)} ${R(pt.x + 3 + sz)} ${R(pt.y + 4 + sz * 1.3)} Q${R(pt.x + 3)} ${R(pt.y + 4 + sz * .9)} ${R(pt.x + 3 - sz)} ${R(pt.y + 4 + sz * 1.3)}Z" fill="${C(d.c1)}" stroke="#9DB59F" stroke-width=".9"/>`;
        }
        continue;
      }
      const budT = clamp((grow - .62) / .3);
      if (bloom <= 0) {
        if (budT > 0) {
          const bs = .4 + .6 * budT;
          front += `<g transform="translate(${R(x1)} ${R(y1)}) rotate(${R(tilt)}) scale(${R(bs * 100) / 100})">
            <ellipse cx="0" cy="-6" rx="4.5" ry="7.5" fill="${C(mix(d.leaf, d.c1, budT * .55))}"/>
            <path d="M0 0 Q-6 -3 -4.5 -10 Q-2 -5 0 0Z M0 0 Q6 -3 4.5 -10 Q2 -5 0 0Z" fill="${C(d.leaf)}"/></g>`;
        }
        continue;
      }
      const sc = .2 + .8 * ease(bloom);
      // sépales qui s'écartent sous la fleur
      front += `<g transform="translate(${R(x1)} ${R(y1)}) rotate(${R(tilt)})">${[-1, 1].map(sx =>
        `<path d="M0 0 Q${sx * 7} -2 ${R(sx * (6 + 6 * bloom))} ${R(-6 + 10 * bloom)} Q${sx * 3} -1 0 0Z" fill="${C(d.leaf)}"/>`).join("")}</g>`;
      const head = HEADS[d.type] ? HEADS[d.type](d, sc, C, rnd) : HEADS.radial(d, sc, C, rnd);
      const faceTilt = d.type === "tulip" || d.type === "strelitzia" || d.type === "slipper" ? 0 : 0;
      front += `<g transform="translate(${R(x1)} ${R(y1)}) rotate(${R(tilt + faceTilt)})">${head}</g>`;
    }
    return back + front;
  }

  // ───────── arbustes ─────────
  function shrub(d, g, w, C, rnd) {
    const grow = ease((g - .06) / .85), bloom = clamp((g - .6) / .4);
    const H = (d.h || 110) * grow, W = 44 * grow + 6;
    let p = "";
    if (H < 4) return sprout(d, g, C);
    p += `<path d="M100 ${GROUND} L96 ${R(GROUND - H * .35)} M100 ${GROUND} L104 ${R(GROUND - H * .4)} M100 ${GROUND} L100 ${R(GROUND - H * .5)}" stroke="${C("#6B4A33")}" stroke-width="3" stroke-linecap="round"/>`;
    const blobs = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (i / 8), r = W * (.55 + rnd() * .35);
      blobs.push([100 + Math.cos(a) * W * .75, GROUND - H * .55 - Math.sin(a) * H * .42 + w * 14, r * .62]);
    }
    blobs.unshift([100, GROUND - H * .55 + w * 14, W * .7]);
    const leafC = C(d.leaf);
    blobs.forEach(([x, y, r], i) => {
      const u = ease((grow - i * .06) / .3);
      if (u <= .02) return;
      p += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(r * u)}" fill="${i % 3 ? leafC : mix(leafC, "#000000", .12)}"/>`;
    });
    if (d.fine) {
      for (let i = 0; i < 40; i++) {
        const x = 100 + (rnd() - .5) * W * 2, y = GROUND - H * (.2 + rnd() * .8) + w * 10;
        p += `<path d="M${R(x)} ${R(y)} l${R((rnd() - .5) * 8)} ${R(-6 - rnd() * 6)}" stroke="${C("#7C9A7F")}" stroke-width="1.4" stroke-linecap="round"/>`;
      }
    }
    const nf = Math.round((d.bigflowers ? 7 : d.cones ? 11 : 22) * bloom);
    for (let i = 0; i < nf; i++) {
      const b = blobs[i % blobs.length];
      const x = b[0] + (rnd() - .5) * b[2] * 1.2, y = b[1] + (rnd() - .5) * b[2] * 1.1;
      if (d.bigflowers) {
        const r = 7.5;
        for (let k = 0; k < 5; k++) p += `<ellipse cx="${R(x)}" cy="${R(y - r * .55)}" rx="${R(r * .55)}" ry="${R(r * .62)}" fill="${C(d.c1)}" transform="rotate(${k * 72} ${R(x)} ${R(y)})" stroke="#000" stroke-opacity=".08"/>`;
        p += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(r * .32)}" fill="${C(d.c2)}"/>`;
      } else if (d.cones) {
        p += `<path d="M${R(x - 9)} ${R(y + 6)} Q${R(x - 6)} ${R(y - 14)} ${R(x)} ${R(y - 22)} Q${R(x + 6)} ${R(y - 14)} ${R(x + 9)} ${R(y + 6)}Z" fill="${C(d.c1)}"/>`;
        for (let k = 0; k < 12; k++) p += `<circle cx="${R(x + (rnd() - .5) * 12)}" cy="${R(y + 3 - rnd() * 20)}" r="2" fill="${C(k % 2 ? d.c2 : mix(d.c1, "#FFFFFF", .3))}"/>`;
      } else if (d.star) {
        for (let k = 0; k < 5; k++) p += `<ellipse cx="${R(x)}" cy="${R(y - 2.4)}" rx="1.3" ry="2.6" fill="${C(d.c1)}" transform="rotate(${k * 72} ${R(x)} ${R(y)})"/>`;
      } else {
        p += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(d.fine ? 2.2 : 3.6)}" fill="${C(d.c1)}"/>`;
        if (!d.fine) p += `<circle cx="${R(x)}" cy="${R(y)}" r="1.1" fill="${C(d.c2)}"/>`;
      }
    }
    return p;
  }

  // ───────── arbres ─────────
  function tree(d, g, w, C, rnd) {
    const grow = ease((g - .06) / .86), bloom = clamp((g - .6) / .4);
    const H = (d.h || 140) * grow;
    if (H < 6) return sprout(d, g, C);
    const tw = 3 + 6 * grow, trunkTop = GROUND - H * .55;
    let p = "";
    if (d.gnarled) {
      p += `<path d="M${R(100 - tw)} ${GROUND} C${R(92 - tw)} ${R(GROUND - H * .2)} ${R(112)} ${R(GROUND - H * .3)} ${R(100 - tw * .4)} ${R(trunkTop)} L${R(100 + tw * .4)} ${R(trunkTop)} C${R(118)} ${R(GROUND - H * .32)} ${R(96 + tw)} ${R(GROUND - H * .2)} ${R(100 + tw)} ${GROUND}Z" fill="${C("#7A6A55")}"/>`;
    } else {
      p += `<path d="M${R(100 - tw)} ${GROUND} Q${R(100 - tw * .4)} ${R(GROUND - H * .3)} ${R(100 - tw * .35)} ${R(trunkTop)} L${R(100 + tw * .35)} ${R(trunkTop)} Q${R(100 + tw * .4)} ${R(GROUND - H * .3)} ${R(100 + tw)} ${GROUND}Z" fill="${C("#6B4A33")}"/>`;
    }
    p += `<path d="M100 ${R(trunkTop + 10)} L${R(100 - H * .22)} ${R(trunkTop - H * .1)} M100 ${R(trunkTop + 6)} L${R(100 + H * .2)} ${R(trunkTop - H * .14)}" stroke="${C("#6B4A33")}" stroke-width="${R(tw * .45)}" stroke-linecap="round"/>`;
    const cy = trunkTop - H * .2 + w * 12, rw = H * .42 + 8, rh = H * .32 + 6;
    const blobs = [];
    if (d.layered) {
      [[0, -.55, .55], [-.55, -.1, .5], [.55, -.15, .5], [0, .15, .7]].forEach(([dx, dy, k]) => blobs.push([100 + dx * rw, cy + dy * rh, k]));
      blobs.forEach(([x, y, k], i) => {
        p += `<ellipse cx="${R(x)}" cy="${R(y)}" rx="${R(rw * k)}" ry="${R(rh * k * .55)}" fill="${C(i % 2 ? d.c1 : d.c2)}"/>`;
      });
    } else {
      for (let i = 0; i < 11; i++) {
        const a = 2 * Math.PI * i / 11;
        blobs.push([100 + Math.cos(a) * rw * .6, cy + Math.sin(a) * rh * .55, (.42 + rnd() * .22)]);
      }
      blobs.unshift([100, cy, .7]);
      blobs.forEach(([x, y, k], i) => {
        const u = ease((grow - .1 - i * .05) / .3);
        if (u <= .02) return;
        const base = d.flowers === "blossom" ? mix("#5E8C4F", d.c1, .25 + .75 * bloom) : d.c1;
        p += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(Math.min(rw, rh) * k * u)}" fill="${C(i % 3 ? base : mix(base, "#000000", .1))}"/>`;
      });
      p += `<ellipse cx="${R(100 - rw * .25)}" cy="${R(cy - rh * .35)}" rx="${R(rw * .35)}" ry="${R(rh * .25)}" fill="#fff" opacity=".08"/>`;
    }
    const nf = Math.round({ big: 9, olives: 26, fans: 22, blossom: 60, handkerchief: 14, none: 0 }[d.flowers || "none"] * bloom);
    for (let i = 0; i < nf; i++) {
      const x = 100 + (rnd() - .5) * rw * 1.5, y = cy + (rnd() - .5) * rh * 1.2;
      switch (d.flowers) {
        case "big":
          for (let k = 0; k < 6; k++) p += `<ellipse cx="${R(x)}" cy="${R(y - 4)}" rx="3.2" ry="5" fill="${C(d.c2)}" transform="rotate(${k * 60} ${R(x)} ${R(y)})" stroke="#000" stroke-opacity=".08"/>`;
          p += `<circle cx="${R(x)}" cy="${R(y)}" r="2" fill="${C("#E3C770")}"/>`;
          break;
        case "olives":
          p += `<ellipse cx="${R(x)}" cy="${R(y)}" rx="2" ry="2.8" fill="${C(d.c2)}"/>`;
          break;
        case "fans":
          p += `<path d="M${R(x)} ${R(y)} l-4 -6 a5 5 0 0 1 8 0z" fill="${C(i % 2 ? d.c1 : d.c2)}"/>`;
          break;
        case "blossom":
          p += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(2 + rnd() * 1.6)}" fill="${C(i % 3 ? d.c1 : d.c2)}"/>`;
          if (i % 4 === 0) p += `<circle cx="${R(x)}" cy="${R(y)}" r=".9" fill="#fff"/>`;
          break;
        case "handkerchief":
          p += `<path d="M${R(x)} ${R(y)} q-4 6 -1 13 q2 -3 4 1 q2 -8 -3 -14z" fill="${C(d.c2)}" stroke="#ccc" stroke-width=".4"/>`;
          break;
      }
    }
    if (d.flowers === "fans" || (d.layered && bloom > .5)) {   // feuilles qui tombent
      for (let i = 0; i < 4 * bloom; i++) p += `<ellipse cx="${R(70 + rnd() * 60)}" cy="${R(GROUND - 6 - rnd() * 10)}" rx="2.4" ry="1.4" fill="${C(d.c1)}" opacity=".8"/>`;
    }
    return p;
  }

  function conifer(d, g, w, C) {
    const grow = ease((g - .06) / .9), H = (d.h || 150) * grow;
    if (H < 6) return sprout(d, g, C);
    let p = `<rect x="97" y="${R(GROUND - H * .25)}" width="6" height="${R(H * .25)}" fill="${C("#6B4A33")}"/>`;
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const y = GROUND - H * .15 - i * H * .14, wd = (tiers - i) * H * .07 + 6;
      p += `<path d="M${R(100 - wd)} ${R(y)} Q100 ${R(y - H * .1)} ${R(100 + wd)} ${R(y)} L100 ${R(y - H * .2)}Z" fill="${C(i % 2 ? d.c1 : d.c2)}" transform="rotate(${R(w * 8)} 100 ${GROUND})"/>`;
    }
    return p;
  }

  function cycad(d, g, w, C) {
    const grow = ease((g - .06) / .9), H = (d.h || 140) * grow;
    if (H < 6) return sprout(d, g, C);
    const th = H * .32, tw = 8 + 6 * grow;
    let p = `<rect x="${R(100 - tw)}" y="${R(GROUND - th)}" width="${R(tw * 2)}" height="${R(th)}" rx="4" fill="${C("#8A7458")}"/>`;
    for (let i = 0; i < 5; i++) p += `<path d="M${R(100 - tw)} ${R(GROUND - th + i * th / 5 + 3)} l${R(tw * 2)} ${R(th / 10)}" stroke="#5E4C38" stroke-width="1" opacity=".5"/>`;
    const top = GROUND - th;
    const fronds = [-150, -125, -100, -80, -55, -30];
    fronds.forEach((a, i) => {
      const L = H * .6 * (i === 2 || i === 3 ? 1 : .85);
      const rad = (a + w * (a < -90 ? -25 : 25)) * Math.PI / 180;
      const x2 = 100 + Math.cos(rad) * L, y2 = top + Math.sin(rad) * L * .8 + L * .2;
      p += `<path d="M100 ${R(top)} Q${R(100 + Math.cos(rad) * L * .5)} ${R(top + Math.sin(rad) * L * .7)} ${R(x2)} ${R(y2)}" stroke="${C(d.c1)}" stroke-width="2.2" fill="none"/>`;
      for (let k = 1; k < 9; k++) {
        const t = k / 9, x = 100 + (x2 - 100) * t, y = top + (y2 - top) * t - Math.sin(Math.PI * t) * L * .12;
        p += `<path d="M${R(x)} ${R(y)} l-5 -6 M${R(x)} ${R(y)} l5 -5" stroke="${C(d.leaf)}" stroke-width="2" stroke-linecap="round"/>`;
      }
    });
    if (g > .7) p += `<ellipse cx="100" cy="${R(top - 10)}" rx="8" ry="15" fill="${C(d.c2)}"/><path d="M93 ${R(top - 14)} l14 4 M93 ${R(top - 8)} l14 4" stroke="#8A6A2A" stroke-width="1"/>`;
    return p;
  }

  function hanging(d, g, w, C, rnd) {
    const grow = ease((g - .06) / .85), bloom = clamp((g - .6) / .4);
    if (grow < .05) return sprout(d, g, C);
    let p = `<path d="M60 ${GROUND} L60 40 Q100 15 140 40 L140 ${GROUND}" stroke="#B89A78" stroke-width="4" fill="none" opacity=".55"/>`;
    const H = 150 * grow;
    p += `<path d="M100 ${GROUND} C88 ${R(GROUND - H * .4)} 112 ${R(GROUND - H * .6)} 96 ${R(GROUND - H * .85)} Q80 ${R(GROUND - H - 6)} 60 ${R(GROUND - H * .82)}" stroke="${C("#7A5A3E")}" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    p += `<path d="M96 ${R(GROUND - H * .85)} Q118 ${R(GROUND - H - 8)} 140 ${R(GROUND - H * .82)}" stroke="${C("#7A5A3E")}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`;
    for (let i = 0; i < 12 * grow; i++) {
      const x = 62 + rnd() * 76, y = GROUND - H * (.75 + rnd() * .2);
      p += leaf(x, y, rnd() * 360, 11, C(d.leaf), .35);
    }
    const nr = Math.round(8 * bloom);
    for (let i = 0; i < nr; i++) {
      const x = 66 + i * 9.5 + rnd() * 3, y = GROUND - H * .86 + Math.abs(i - 3.5) * 3 + w * 8;
      const len = 28 + rnd() * 18;
      for (let k = 0; k < 9; k++) {
        const t = k / 9, r = 4.6 * (1 - t * .7);
        p += `<ellipse cx="${R(x + Math.sin(k) * 1.5)}" cy="${R(y + t * len)}" rx="${R(r)}" ry="${R(r * .75)}" fill="${C(mix(d.c2, d.c1, t))}"/>`;
      }
    }
    return p;
  }

  function lotus(d, g, w, C) {
    const grow = ease((g - .06) / .85), bloom = clamp((g - .6) / .4);
    let p = "";
    [[72, 194, 18], [130, 193, 15], [100, 199, 12]].forEach(([x, y, r], i) => {
      const rr = r * clamp(grow * 1.6 - i * .2);
      if (rr > 1) p += `<ellipse cx="${x}" cy="${y}" rx="${R(rr)}" ry="${R(rr * .35)}" fill="${C(d.leaf)}"/><path d="M${x} ${y} l${R(rr)} -1" stroke="#2E6B3A" stroke-width=".8"/>`;
    });
    const H = (d.h || 90) * grow;
    if (H > 6) {
      p += `<path d="M100 196 Q${R(104 + w * 20)} ${R(196 - H * .5)} ${R(100 + w * 30)} ${R(196 - H + w * 20)}" stroke="${C("#5C8F4E")}" stroke-width="2.6" fill="none"/>`;
      p += `<ellipse cx="128" cy="${R(196 - H * .4)}" rx="${R(16 * grow)}" ry="${R(6 * grow)}" fill="${C(d.leaf)}" transform="rotate(-12 128 ${R(196 - H * .4)})"/>`;
      p += `<path d="M100 196 Q114 ${R(196 - H * .3)} 128 ${R(196 - H * .4)}" stroke="${C("#5C8F4E")}" stroke-width="2" fill="none"/>`;
      const fx = 100 + w * 30, fy = 196 - H + w * 20, s = .3 + .7 * ease(bloom);
      if (bloom > 0) {
        let f = "";
        [[-62, .8], [62, .8], [-35, 1], [35, 1], [-12, 1.05], [12, 1.05]].forEach(([a, k], i) => {
          f += `<path d="M0 0 Q${R(-9 * s)} ${R(-14 * s * k)} 0 ${R(-26 * s * k)} Q${R(9 * s)} ${R(-14 * s * k)} 0 0Z" fill="${C(i < 2 ? d.c1 : mix(d.c1, d.c2, i / 8))}" stroke="${C(d.c1)}" stroke-width=".6" transform="rotate(${a})"/>`;
        });
        f += `<ellipse cx="0" cy="${R(-6 * s)}" rx="${R(6 * s)}" ry="${R(3.5 * s)}" fill="${C("#E8C84A")}"/>`;
        p += `<g transform="translate(${R(fx)} ${R(fy)}) rotate(${R(w * 50)})">${f}</g>`;
      } else if (grow > .6) {
        p += `<ellipse cx="${R(fx)}" cy="${R(fy - 6)}" rx="5" ry="9" fill="${C(mix(d.c1, "#7FA56A", .4))}"/>`;
      }
    }
    return p;
  }

  function dionaea(d, g, w, C) {
    const grow = ease((g - .06) / .85), open = clamp((g - .55) / .45);
    if (grow < .08) return sprout(d, g, C);
    let p = "";
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = -170 + 160 * i / (n - 1) + (w * (i < n / 2 ? -15 : 15));
      const rad = a * Math.PI / 180, L = (18 + (i % 2) * 8) * grow + 6;
      const bx = 100 + Math.cos(rad) * L, by = GROUND + Math.sin(rad) * L * .9 - 2;
      p += `<path d="M100 ${GROUND - 2} L${R(bx)} ${R(by)}" stroke="${C(d.leaf)}" stroke-width="4" stroke-linecap="round"/>`;
      const s = .5 + .5 * grow, o = 8 + 22 * open * (1 - w * .7);
      let t = `<path d="M0 0 Q-9 ${R(-7 - o * .2)} -1 ${R(-13 * s - o * .15)} L0 0Z" fill="${C(d.c2)}"/>`;
      t += `<path d="M0 0 Q9 ${R(-7 - o * .2)} 1 ${R(-13 * s - o * .15)} L0 0Z" fill="${C(d.c2)}"/>`;
      t += `<g transform="rotate(${R(-o)})"><path d="M0 0 C-12 -3 -13 -16 0 ${R(-15 * s)}" fill="${C(mix(d.c1, d.c2, .25))}" stroke="${C(d.c1)}" stroke-width="1"/>`;
      for (let k = 0; k < 6; k++) t += `<path d="M${R(-11 + k * 1.6)} ${R(-3 - k * 2.2)} l-4 -2" stroke="${C(d.c1)}" stroke-width=".8"/>`;
      t += `</g><g transform="rotate(${R(o)})"><path d="M0 0 C12 -3 13 -16 0 ${R(-15 * s)}" fill="${C(mix(d.c1, d.c2, .25))}" stroke="${C(d.c1)}" stroke-width="1"/>`;
      for (let k = 0; k < 6; k++) t += `<path d="M${R(11 - k * 1.6)} ${R(-3 - k * 2.2)} l4 -2" stroke="${C(d.c1)}" stroke-width=".8"/>`;
      t += `</g>`;
      p += `<g transform="translate(${R(bx)} ${R(by)}) rotate(${R(a + 90)}) scale(${R(s)})">${t}</g>`;
    }
    if (g > .85) p += `<path d="M100 ${GROUND} L100 ${GROUND - 60}" stroke="${C(d.leaf)}" stroke-width="1.6"/>` +
      [0, 1, 2, 3].map(k => `<circle cx="${100 + (k - 1.5) * 5}" cy="${GROUND - 62 - (k % 2) * 4}" r="3" fill="#FFF"/>`).join("");
    return p;
  }

  function welwitschia(d, g, w, C) {
    const grow = ease((g - .06) / .9);
    if (grow < .06) return sprout(d, g, C);
    let p = "";
    [-1, 1].forEach(sx => {
      const L = 70 * grow;
      p += `<path d="M100 ${GROUND - 3} C${R(100 + sx * L * .3)} ${GROUND - 14} ${R(100 + sx * L * .7)} ${GROUND + 6} ${R(100 + sx * L)} ${GROUND - 4} L${R(100 + sx * L * 1.05)} ${GROUND + 1} C${R(100 + sx * L * .6)} ${GROUND + 9} ${R(100 + sx * L * .3)} ${GROUND - 2} 100 ${GROUND + 2}Z" fill="${C(d.c1)}"/>`;
      for (let k = 0; k < 5; k++) p += `<path d="M${R(100 + sx * L * (.3 + k * .14))} ${GROUND - 2} l${R(sx * 10)} ${R(4 + k)}" stroke="${C(mix(d.c1, "#3A4A26", .4))}" stroke-width="1"/>`;
    });
    p += `<ellipse cx="100" cy="${GROUND - 5}" rx="${R(14 * grow + 4)}" ry="${R(6 * grow + 2)}" fill="${C("#7A5E3A")}"/>`;
    if (g > .65) for (let k = 0; k < 6; k++) p += `<ellipse cx="${88 + k * 5}" cy="${GROUND - 14 - (k % 2) * 3}" rx="2.6" ry="5" fill="${C(d.c2)}"/>`;
    return p;
  }

  function puya(d, g, w, C, rnd) {
    const grow = ease((g - .06) / .88), bloom = clamp((g - .55) / .45);
    if (grow < .06) return sprout(d, g, C);
    let p = "";
    for (let i = 0; i < 14; i++) {
      const a = -175 + 170 * i / 13, L = 34 * grow + 6;
      p += leaf(100, GROUND - 2, a + (w * 10), L, C(d.c2), .1);
    }
    const H = (d.h || 170) * bloom;
    if (H > 4) {
      p += `<rect x="94" y="${R(GROUND - 10 - H)}" width="12" height="${R(H)}" rx="6" fill="${C(mix(d.c2, "#9AA67A", .5))}" transform="rotate(${R(w * 8)} 100 ${GROUND})"/>`;
      for (let i = 0; i < H / 4; i++) {
        const y = GROUND - 14 - i * 4, x = 94 + rnd() * 12;
        p += `<circle cx="${R(x)}" cy="${R(y)}" r="2.2" fill="${C(d.c1)}" transform="rotate(${R(w * 8)} 100 ${GROUND})"/>`;
      }
    }
    return p;
  }

  function rafflesia(d, g, w, C, rnd) {
    const grow = ease((g - .06) / .9), open = clamp((g - .45) / .55);
    if (grow < .06) return sprout({ leaf: "#7A3B2E" }, g, C);
    let p = `<path d="M40 ${GROUND - 1} Q70 ${GROUND - 6} 100 ${GROUND - 2}" stroke="${C("#6B5A3A")}" stroke-width="3" fill="none"/>`;
    if (open <= 0) {
      const r = 8 + 22 * grow;
      return p + `<ellipse cx="100" cy="${R(GROUND - r * .7)}" rx="${R(r)}" ry="${R(r * .8)}" fill="${C("#5A2A22")}"/>
        <path d="M${R(100 - r * .7)} ${R(GROUND - r * .7)} Q100 ${R(GROUND - r * 1.7)} ${R(100 + r * .7)} ${R(GROUND - r * .7)}" stroke="#3A1A15" fill="none"/>`;
    }
    const s = .45 + .55 * ease(open);
    let f = "";
    for (let i = 0; i < 5; i++) {
      f += `<g transform="rotate(${i * 72})"><ellipse cx="0" cy="-34" rx="30" ry="26" fill="${C(d.c1)}" stroke="#7A1E18" stroke-width="1.2"/>`;
      for (let k = 0; k < 9; k++) f += `<circle cx="${R((rnd() - .5) * 40)}" cy="${R(-34 + (rnd() - .5) * 32)}" r="${R(2 + rnd() * 2.6)}" fill="${C(d.c2)}" opacity=".9"/>`;
      f += `</g>`;
    }
    f += `<circle r="22" fill="${C("#8E2A22")}"/><circle r="15" fill="${C("#3A1210")}"/><circle r="15" fill="none" stroke="${C(d.c2)}" stroke-width="2" stroke-dasharray="2 3"/>`;
    return p + `<g transform="translate(100 ${R(GROUND - 26 * s)}) scale(${R(s * .95)} ${R(s * .62)})">${f}</g>`;
  }

  function titan(d, g, w, C) {
    const grow = ease((g - .06) / .9), open = clamp((g - .55) / .45);
    if (grow < .06) return sprout(d, g, C);
    const H = (d.h || 175) * grow;
    let p = "";
    const sw = 18 + 30 * open, sh = H * .55;
    p += `<path d="M100 ${R(GROUND - H)} Q${R(96)} ${R(GROUND - H * .5)} ${R(92)} ${R(GROUND - 6)} L108 ${R(GROUND - 6)} Q104 ${R(GROUND - H * .5)} 100 ${R(GROUND - H)}Z" fill="${C(d.c2)}"/>`;
    p += `<path d="M${R(100 - sw)} ${R(GROUND - sh)} Q${R(100 - sw * .2)} ${R(GROUND - sh * .1)} 100 ${GROUND} Q${R(100 + sw * .2)} ${R(GROUND - sh * .1)} ${R(100 + sw)} ${R(GROUND - sh)} Q${R(100 + sw * .5)} ${R(GROUND - sh * .7)} ${R(100 + sw * .7)} ${R(GROUND - sh * .9)} Q100 ${R(GROUND - sh * .75)} ${R(100 - sw * .7)} ${R(GROUND - sh * .9)} Q${R(100 - sw * .5)} ${R(GROUND - sh * .7)} ${R(100 - sw)} ${R(GROUND - sh)}Z" fill="${C(d.c1)}" stroke="${C("#5E8A4A")}" stroke-width="2"/>`;
    p += `<path d="M100 ${R(GROUND - H)} Q${R(97)} ${R(GROUND - sh)} 96 ${R(GROUND - sh * .85)}" stroke="#fff" stroke-opacity=".25" stroke-width="2" fill="none"/>`;
    return p;
  }

  function sprout(d, g, C) { return germination(d, clamp(g / .25), C); }

  /** t de 0 à 1 : la graine gonfle et se fend, la tige sort en crosse, se redresse, les cotylédons s'ouvrent. */
  function germination(d, t, C) {
    const green = C(mix("#C9D98A", d.leaf || "#5E9A4E", clamp((t - .3) / .7)));
    const coat = C("#8A6A3E");
    if (t < .3) {
      const sw = 1 + .25 * clamp(t / .3);
      let p = `<ellipse cx="100" cy="193.5" rx="${R(5 * sw)}" ry="${R(3.4 * sw)}" fill="${coat}"/>
        <ellipse cx="98.6" cy="192.5" rx="${R(1.8 * sw)}" ry="1" fill="#B8925E" opacity=".7"/>`;
      if (t > .15) p += `<path d="M97 193 l2 -1.5 l2 1.2 l2 -1" stroke="#E9DDB8" stroke-width=".9" fill="none"/>`;
      if (t > .22) p += `<path d="M100 196 q.5 -1.5 1.5 -2.5" stroke="#F1EBD4" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
      return p;
    }
    if (t < .62) {                    // la tige pousse courbée en crosse, la graine encore accrochée
      const u = (t - .3) / .32, h = 3 + 13 * u, hw = 3 + 3 * u;
      return `<path d="M100 196 Q99.5 ${R(196 - h)} ${R(100 + hw)} ${R(196 - h)} Q${R(100 + hw * 1.8)} ${R(196 - h)} ${R(100 + hw * 1.9)} ${R(196 - h + 6)}"
          stroke="${green}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <ellipse cx="${R(100 + hw * 1.9)}" cy="${R(196 - h + 8)}" rx="2.8" ry="3.8" fill="${C(mix("#C9D98A", "#E3CF8E", .5))}"/>
        <path d="M${R(100 + hw * 1.9 - 3)} ${R(196 - h + 9)} a3 3.5 0 0 0 6 0" fill="${coat}"/>`;
    }
    const u = ease((t - .62) / .38), h = 16 + 6 * u;    // redressement + ouverture des cotylédons
    const lean = 6 * (1 - u), tipX = 100 + lean * .4, tipY = 196 - h;
    let p = `<path d="M100 196 Q100 ${R(196 - h * .5)} ${R(tipX)} ${R(tipY)}" stroke="${green}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    p += leaf(tipX, tipY, -90 - 70 * u - lean * 2, 7 + 3 * u, green, .55);
    p += leaf(tipX, tipY, -90 + 70 * u - lean * 2, 7 + 3 * u, green, .55);
    if (u < .7) p += `<ellipse cx="${R(tipX + 1)}" cy="${R(tipY - 6 + 8 * u)}" rx="2.6" ry="3.4" fill="${coat}" opacity="${R(1 - u * 1.3)}"/>`;
    else p += `<ellipse cx="108" cy="194.5" rx="2.6" ry="1.6" fill="${coat}"/>`;   // l'enveloppe tombée par terre
    return p;
  }

  const RENDER = {
    shrub, tree, conifer, cycad, hanging, lotus, dionaea, welwitschia, puya, rafflesia, titan,
  };

  let uidCounter = 0;
  window.drawPlant = function (plant, growth = 1, wilt = 0, opts = {}) {
    const d = plant.draw, uid = ++uidCounter;
    const dead = !!opts.dead;
    const wl = dead ? 1 : clamp(wilt);
    const C = c => (wl > 0 ? mix(c, dead ? "#8B7350" : "#9C8B5E", wl * (dead ? .85 : .5)) : c);
    const rnd = seeded(plant.id);
    const g = clamp(growth);
    const GERM = .2;     // les 20 premiers % : germination
    let body;
    if (g < 1 && g < GERM && d.type !== "rafflesia") body = germination(d, g / GERM, C);
    else {
      const g2 = d.type === "rafflesia" ? g : .1 + .9 * (g - GERM) / (1 - GERM);
      body = (RENDER[d.type] || stemmed)(d, g >= 1 ? 1 : g2, wl, C, rnd, dead);
      // les cotylédons restent un moment à la base, puis disparaissent
      const fade = 1 - clamp((g2 - .1) / .25);
      if (fade > 0 && d.type !== "rafflesia" && !dead) {
        body = `<g opacity="${R(fade)}">${germination(d, 1, C)}</g>` + body;
      }
    }
    if (opts.sway) body = `<g class="sway" style="transform-box:view-box;transform-origin:100px 196px;animation-delay:-${R((Date.now() % 6500) / 1000)}s">${body}</g>`;
    const glow = opts.glow ? `<circle cx="100" cy="120" r="95" fill="url(#glow${uid})"/>` : "";
    const potKind = d.type === "lotus" ? "water" : "pot";
    const vb = opts.viewBox || "0 0 200 240";
    const over = potKind === "water" || ["welwitschia", "rafflesia", "dionaea"].includes(d.type);
    return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" class="plant-svg">${defs(uid)}${glow}${over ? pot(potKind) + body : body + pot(potKind)}</svg>`;
  };

  window.stageName = function (g) {
    if (g < .06) return "Graine";
    if (g < .25) return "Germination";
    if (g < .62) return "Croissance";
    if (g < .9) return "Boutons";
    return "Floraison";
  };
})();
