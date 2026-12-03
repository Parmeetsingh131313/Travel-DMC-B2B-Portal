import { Router } from 'express';

// Synthetic hotel artwork. Instead of shipping stock photos (licensing, real
// brands), each hotel gets a deterministic illustrated scene generated from its
// slug. hotels.image_url in the database points at this route.

const router = Router();

const THEMES = {
  dubai: { sky: ['#f6c56b', '#ef8f5a', '#7d3f5c'], ground: '#c98a4b', far: '#a8603f', ink: '#3b2038', kind: 'towers' },
  bali: { sky: ['#bfe8dc', '#7fcdbb', '#2f8f83'], ground: '#1f6f66', far: '#3f9c7a', ink: '#0f3f3c', kind: 'palms' },
  bangkok: { sky: ['#ffd9a0', '#f29e7a', '#5b4b8a'], ground: '#40356b', far: '#6d5a9c', ink: '#231c40', kind: 'spires' },
  singapore: { sky: ['#cfe9f7', '#8cc4e8', '#3a6ea5'], ground: '#2a5a8c', far: '#4f86bd', ink: '#12304f', kind: 'towers' },
};

function rng(seedText) {
  let h = 1779033703;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function renderScene(slug) {
  const theme = THEMES[slug.split('-')[0]] ?? THEMES.singapore;
  const rand = rng(slug);
  const W = 800;
  const H = 520;
  const horizon = 330 + Math.floor(rand() * 40);
  const sunX = 140 + rand() * 520;
  const sunY = 110 + rand() * 120;
  const parts = [];

  // far hills
  let hills = `M0 ${horizon}`;
  for (let x = 0; x <= W; x += 80) hills += ` Q${x + 40} ${horizon - 30 - rand() * 70} ${x + 80} ${horizon - rand() * 20}`;
  parts.push(`<path d="${hills} L${W} ${H} L0 ${H} Z" fill="${theme.far}" opacity=".55"/>`);

  if (theme.kind === 'palms') {
    for (let i = 0; i < 5; i += 1) {
      const x = 60 + rand() * 680;
      const top = horizon - 120 - rand() * 90;
      const lean = (rand() - 0.5) * 60;
      let fronds = '';
      for (let f = 0; f < 7; f += 1) {
        const a = (Math.PI * 2 * f) / 7 + rand() * 0.4;
        const fx = x + lean + Math.cos(a) * 70;
        const fy = top + Math.sin(a) * 34 + 14;
        fronds += `<path d="M${x + lean} ${top} Q${(x + lean + fx) / 2} ${top - 26} ${fx} ${fy}" stroke="${theme.ink}" stroke-width="7" fill="none" stroke-linecap="round"/>`;
      }
      parts.push(`<path d="M${x} ${horizon + 20} Q${x + lean / 3} ${(horizon + top) / 2} ${x + lean} ${top}" stroke="${theme.ink}" stroke-width="9" fill="none" stroke-linecap="round"/>${fronds}`);
    }
  } else {
    let x = 20;
    while (x < W - 40) {
      const w = 34 + rand() * 60;
      const h = 70 + rand() * (theme.kind === 'towers' ? 210 : 130);
      const y = horizon - h;
      let shape = `<rect x="${x}" y="${y}" width="${w}" height="${h + 30}" fill="${theme.ink}"/>`;
      if (theme.kind === 'spires' && rand() > 0.45) {
        shape += `<path d="M${x} ${y} L${x + w / 2} ${y - 50 - rand() * 50} L${x + w} ${y} Z" fill="${theme.ink}"/>`;
      } else if (rand() > 0.6) {
        shape += `<rect x="${x + w / 2 - 2}" y="${y - 36}" width="4" height="36" fill="${theme.ink}"/>`;
      }
      let windows = '';
      for (let wy = y + 12; wy < horizon - 10; wy += 16) {
        for (let wx = x + 7; wx < x + w - 9; wx += 12) {
          if (rand() > 0.55) windows += `<rect x="${wx}" y="${wy}" width="5" height="8" fill="${theme.sky[0]}" opacity=".8"/>`;
        }
      }
      parts.push(shape + windows);
      x += w + 6 + rand() * 26;
    }
  }

  // foreground + reflections
  parts.push(`<rect x="0" y="${horizon + 18}" width="${W}" height="${H - horizon}" fill="${theme.ground}"/>`);
  for (let i = 0; i < 9; i += 1) {
    const y = horizon + 34 + i * 17;
    const x = sunX - 90 + rand() * 60;
    parts.push(`<rect x="${x}" y="${y}" width="${60 + rand() * 120}" height="4" rx="2" fill="${theme.sky[0]}" opacity="${0.5 - i * 0.045}"/>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustrated view of the hotel surroundings">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${theme.sky[2]}"/><stop offset=".55" stop-color="${theme.sky[1]}"/><stop offset="1" stop-color="${theme.sky[0]}"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="${sunX}" cy="${sunY}" r="${44 + rand() * 22}" fill="${theme.sky[0]}" opacity=".95"/>
${parts.join('\n')}
</svg>`;
}

router.get('/:file', (req, res) => {
  const match = /^([a-z0-9-]{1,80})\.svg$/.exec(req.params.file);
  if (!match) return res.status(404).end();
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(renderScene(match[1]));
});

export default router;
