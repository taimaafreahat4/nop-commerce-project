'use strict';

// The 480 × 720 coordinates match the skier model artwork. The product
// photography is fitted locally so choosing a new item never needs a render API.
function createForgeTryOn(canvas, reportUnavailable) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => reportUnavailable(true);

  const photos = new Map();
  let version = 0;

  function gearPhoto(url) {
    if (!url) return Promise.resolve(null);
    if (photos.has(url)) return photos.get(url);
    const loading = new Promise((resolve, reject) => {
      const photo = new Image();
      photo.crossOrigin = 'anonymous';
      photo.onload = () => resolve(photo);
      photo.onerror = reject;
      photo.src = url;
    }).then(cutout).catch(() => null);
    if (photos.size >= 40) photos.delete(photos.keys().next().value);
    photos.set(url, loading);
    return loading;
  }

  function cutout(photo) {
    const buffer = document.createElement('canvas');
    const scale = Math.min(1, 400 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const w = buffer.width = Math.round(photo.naturalWidth * scale);
    const h = buffer.height = Math.round(photo.naturalHeight * scale);
    const pixels = buffer.getContext('2d', { willReadFrequently: true });
    pixels.drawImage(photo, 0, 0, w, h);
    const image = pixels.getImageData(0, 0, w, h);
    const rgba = image.data;
    const regions = new Int32Array(w * h);
    const queue = new Int32Array(w * h);
    const components = [];

    // Keep dark and saturated product details. The studio backgrounds in the
    // FORGE catalog are neutral white or light gray, including their shadows.
    for (let i = 0; i < regions.length; i++) {
      const j = i * 4;
      const light = (rgba[j] * 2 + rgba[j + 1] * 5 + rgba[j + 2]) / 8;
      const chroma = Math.max(rgba[j], rgba[j + 1], rgba[j + 2]) - Math.min(rgba[j], rgba[j + 1], rgba[j + 2]);
      regions[i] = rgba[j + 3] > 30 && (light < 172 || (light < 237 && chroma > 27)) ? -1 : 0;
    }
    for (let i = 0; i < regions.length; i++) {
      if (regions[i] !== -1) continue;
      const label = components.length + 1;
      let left = w, right = 0, top = h, bottom = 0, size = 0;
      regions[i] = label;
      queue[size++] = i;
      function visit(index) {
        if (regions[index] !== -1) return;
        regions[index] = label;
        queue[size++] = index;
      }
      for (let j = 0; j < size; j++) {
        const index = queue[j];
        const x = index % w, y = (index / w) | 0;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        if (x > 0) visit(index - 1);
        if (x < w - 1) visit(index + 1);
        if (y > 0) visit(index - w);
        if (y < h - 1) visit(index + w);
      }
      components.push({ label, size, left, right, top, bottom });
    }
    const largest = components.reduce((best, part) => part.size > (best?.size ?? 0) ? part : best, null);
    if (!largest || largest.size < 100) return null;
    const pieces = components.filter(part => part.size >= largest.size * .065 &&
      part.bottom >= largest.top && part.top <= largest.bottom);
    const kept = new Set(pieces.map(part => part.label));
    const left = Math.max(0, Math.min(...pieces.map(part => part.left)) - 1);
    const right = Math.min(w, Math.max(...pieces.map(part => part.right)) + 2);
    const top = Math.max(0, Math.min(...pieces.map(part => part.top)) - 1);
    const bottom = Math.min(h, Math.max(...pieces.map(part => part.bottom)) + 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const inside = kept.has(regions[i]);
        const edge = (x > 0 && kept.has(regions[i - 1])) || (x < w - 1 && kept.has(regions[i + 1])) ||
          (y > 0 && kept.has(regions[i - w])) || (y < h - 1 && kept.has(regions[i + w]));
        const j = i * 4;
        const lightest = Math.max(rgba[j], rgba[j + 1], rgba[j + 2]);
        if (!inside) {
          rgba[j + 3] = edge ? Math.min(rgba[j + 3], Math.max(0, (224 - lightest) * 2)) : 0;
          continue;
        }
        const touchesBackground = !kept.has(regions[i - 1]) || !kept.has(regions[i + 1]) ||
          !kept.has(regions[i - w]) || !kept.has(regions[i + w]);
        const chroma = lightest - Math.min(rgba[j], rgba[j + 1], rgba[j + 2]);
        if (touchesBackground && chroma < 35 && lightest > 128)
          rgba[j + 3] = Math.min(rgba[j + 3], 255 - (lightest - 128));
      }
    }
    pixels.putImageData(image, 0, 0);
    const fitted = document.createElement('canvas');
    fitted.width = right - left;
    fitted.height = bottom - top;
    fitted.getContext('2d').drawImage(buffer, left, top, fitted.width, fitted.height, 0, 0, fitted.width, fitted.height);
    return fitted;
  }

  function piece(photo, x, y, width, height, { mirror = false, angle = 0, from = 0, to = 1, mask, opening } = {}) {
    ctx.save();
    ctx.translate(x + width / 2, y + height / 2);
    ctx.rotate(angle);
    ctx.scale(mirror ? -1 : 1, 1);
    if (mask) {
      ctx.beginPath();
      mask.forEach(([u, v], index) => {
        const px = (u - .5) * width, py = (v - .5) * height;
        if (index) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.closePath();
      ctx.clip();
    }
    if (opening) {
      // The shadow inside a catalog helmet is empty space. Open it so the
      // skier's face remains visible inside the shell and behind the chin strap.
      const u = value => (value - .5) * width;
      const v = value => (value - .5) * height;
      ctx.beginPath();
      ctx.rect(u(0), v(0), width, height);
      ctx.moveTo(u(-.02), v(.47));
      ctx.bezierCurveTo(u(.20), v(.42), u(.46), v(.46), u(.53), v(.53));
      ctx.bezierCurveTo(u(.59), v(.64), u(.47), v(.69), u(.43), v(.81));
      ctx.bezierCurveTo(u(.43), v(.84), u(.22), v(.89), u(-.02), v(.82));
      ctx.closePath();
      ctx.clip('evenodd');
    }
    ctx.drawImage(photo, photo.width * from, 0, photo.width * (to - from), photo.height,
      -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  // Map the catalog jacket's collar, shoulders, elbows and cuffs to the model.
  // Slices share endpoints so the zipper/trim follows one continuous surface.
  const jacketFit = [
    { source: 0, y: 101, width: 246, center: 233 },
    { source: .19, y: 122, width: 289, center: 234 },
    { source: .37, y: 161, width: 271, center: 233 },
    { source: .62, y: 242, width: 253, center: 233 },
    { source: .83, y: 307, width: 244, center: 232 },
    { source: 1, y: 361, width: 239, center: 232 },
  ];

  function fitJacket(photo) {
    for (let index = 1; index < jacketFit.length; index++) {
      const upper = jacketFit[index - 1], lower = jacketFit[index];
      for (let y = upper.y; y < lower.y; y++) {
        const range = lower.y - upper.y;
        const progress = (y - upper.y) / range;
        const width = upper.width + (lower.width - upper.width) * progress;
        const center = upper.center + (lower.center - upper.center) * progress;
        const inputHeight = (lower.source - upper.source) * photo.height / range;
        ctx.drawImage(photo, 0, upper.source * photo.height + inputHeight * (y - upper.y),
          photo.width, inputHeight, center - width / 2, y, width, 1);
      }
    }
  }

  const frontBoot = [[0,0],[.71,0],[.76,.17],[.72,.49],[.87,.59],[1,.72],[1,1],[0,1]];
  const wearable = {
    boots: photo => {
      piece(photo, 263, 609, 75, 105, { to: .81, mask: frontBoot });
      piece(photo, 126, 612, 77, 102, { mirror: true, angle: -.04, to: .81, mask: frontBoot });
    },
    pants: photo => piece(photo, 139, 322, 181, 343),
    gloves: photo => {
      piece(photo, 112, 344, 42, 81, { from: .50, angle: Math.PI - .10 });
      piece(photo, 312, 344, 44, 81, { to: .50, angle: Math.PI + .10 });
    },
    jackets: fitJacket,
    helmets: (photo, product) => {
      const visor = /visor|بواقية|بقناع/i.test(product.name);
      piece(photo, 188, 1, 89, visor ? 108 : 101, { mirror: true, opening: !visor });
    },
    goggles: photo => piece(photo, 195, 36, 79, 35, { mirror: true, angle: -.025 }),
  };

  return async selections => {
    const current = ++version;
    const slots = Object.keys(wearable).filter(slot => selections.has(slot));
    const layers = slots.map(async slot => {
      const item = selections.get(slot);
      const photo = await gearPhoto(item.image) || await gearPhoto(item.product.image);
      return { slot, photo, product: item.product };
    });
    const ready = await Promise.all(layers);
    if (current !== version) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const { slot, photo, product } of ready) {
      if (photo) wearable[slot](photo, product);
    }
    canvas.dataset.wearing = ready.filter(layer => layer.photo).map(layer => layer.product.id).join(' ');
    reportUnavailable(ready.some(layer => !layer.photo));
  };
}
