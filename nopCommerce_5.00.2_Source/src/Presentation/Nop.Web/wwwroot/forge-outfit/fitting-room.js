import {
  ACESFilmicToneMapping, DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera,
  PlaneGeometry, Scene, ShadowMaterial, Skeleton, Spherical, Vector3, WebGLRenderer,
  GLTFLoader, OrbitControls,
} from './vendor/three-fit.js';
import { buildAvatar, rigName } from './fitting-avatar.js';

const assets = new URL('./garments/', import.meta.url);
const angles = { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
const canonical = value => JSON.stringify(Object.entries(value || {})
  .sort(([a], [b]) => a.localeCompare(b)).map(([id, ids]) => [id, [...ids].sort()]));
const productSlug = value => new URL(value, location.href).pathname.split('/').filter(Boolean).at(-1);

function resourcesOf(object) {
  const geometries = new Set(), materials = new Set(), skeletons = new Set();
  object.traverse(node => {
    if (node.geometry) geometries.add(node.geometry);
    if (node.material) [].concat(node.material).forEach(material => materials.add(material));
    if (node.skeleton) skeletons.add(node.skeleton);
  });
  return { geometries, materials, skeletons };
}

function dispose({ geometries, materials, skeletons }) {
  const textures = new Set(), images = new Set();
  for (const material of materials) {
    for (const texture of Object.values(material).filter(value => value?.isTexture)) {
      textures.add(texture);
      if (texture.source.data?.close) images.add(texture.source.data);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const image of images) image.close();
  for (const geometry of geometries) geometry.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}

function attachGarment(model, avatar, group) {
  const meshes = [];
  model.updateMatrixWorld(true);
  model.traverse(node => { if (node.isMesh) meshes.push(node); });
  if (!meshes.length || meshes.some(mesh => !mesh.isSkinnedMesh))
    throw new Error('A fitted garment requires skinned meshes.');
  const bindings = meshes.map(mesh => {
    const inverse = mesh.skeleton.boneInverses;
    const bones = mesh.skeleton.bones.map((source, index) => {
      const target = avatar.bones.get(source.userData.forgeJoint || source.name);
      const rest = target?.matrixWorld.clone().invert();
      if (!rest || inverse[index].elements.some((value, axis) => Math.abs(value - rest.elements[axis]) > .001))
        throw new Error('The garment bind pose does not match the fitting rig.');
      return target;
    });
    return { mesh, bones, inverse };
  });

  for (const { mesh, bones, inverse } of bindings) {
    group.attach(mesh);
    mesh.bind(new Skeleton(bones, inverse.map(matrix => matrix.clone())), mesh.bindMatrix.clone());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  }
}

export function mountFittingRoom(preview, L) {
  const stage = preview.querySelector('#fo-3d');
  const tools = preview.querySelector('#fo-room-tools');
  const status = preview.querySelector('#fo-fit-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fail = () => {
    preview.dataset.room = 'fallback';
    stage.hidden = tools.hidden = true;
    status.textContent = L('3D preview is unavailable on this device. Your products are listed below.',
      'عرض 3D غير متاح على هالجهاز. منتجاتك المختارة ظاهرة تحت.');
  };
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) { fail(); return null; }
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const scene = new Scene(), camera = new PerspectiveCamera(33, 1, .04, 20);
  const avatar = buildAvatar(), wardrobe = new Group();
  scene.add(avatar.group, wardrobe, new HemisphereLight(0xecfbff, 0x496b82, 1.9));

  const key = new DirectionalLight(0xf4fbff, 2.35);
  key.position.set(-1.5, 5.5, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 1.7, bottom: -1.7 });
  key.shadow.normalBias = .022;
  const rim = new DirectionalLight(0x75dcff, 1.55);
  rim.position.set(2.5, 2, -3);
  key.shadow.radius = 2;
  const floor = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: .16 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(key, rim, floor);

  stage.append(canvas);
  stage.hidden = tools.hidden = false;
  preview.dataset.room = 'ready';
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(0, .91, 0);
  camera.position.set(0, 1.02, 3.27);
  orbit.enablePan = false;
  orbit.minDistance = 1.7;
  orbit.maxDistance = 5.4;
  orbit.minPolarAngle = .92;
  orbit.maxPolarAngle = 1.68;
  orbit.update();
  const render = () => renderer.render(scene, camera);
  const size = new ResizeObserver(() => {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  });
  size.observe(stage);
  orbit.addEventListener('change', render);

  let cameraFrame = 0, disposed = false;
  const vector = new Vector3();
  function moveCamera(change) {
    cancelAnimationFrame(cameraFrame);
    const start = new Spherical().setFromVector3(vector.copy(camera.position).sub(orbit.target));
    const end = start.clone();
    change(end);
    end.theta = start.theta + Math.atan2(Math.sin(end.theta - start.theta), Math.cos(end.theta - start.theta));
    end.radius = Math.max(orbit.minDistance, Math.min(orbit.maxDistance, end.radius));
    const begin = performance.now();
    function step(now) {
      const t = reduced.matches ? 1 : Math.min(1, (now - begin) / 245);
      const ease = t * t * (3 - 2 * t);
      camera.position.setFromSphericalCoords(
        start.radius + (end.radius - start.radius) * ease,
        start.phi + (end.phi - start.phi) * ease,
        start.theta + (end.theta - start.theta) * ease,
      ).add(orbit.target);
      orbit.update();
      if (t < 1) cameraFrame = requestAnimationFrame(step);
    }
    cameraFrame = requestAnimationFrame(step);
  }
  tools.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.dataset.angle)
      moveCamera(spherical => { spherical.theta = angles[button.dataset.angle]; spherical.phi = 1.54; });
    if (button?.dataset.zoom)
      moveCamera(spherical => { spherical.radius *= button.dataset.zoom === 'in' ? .8 : 1.25; });
  });
  orbit.addEventListener('start', () => cancelAnimationFrame(cameraFrame));
  orbit.addEventListener('change', () => {
    const current = orbit.getAzimuthalAngle();
    for (const button of tools.querySelectorAll('[data-angle]'))
      button.setAttribute('aria-pressed', String(Math.abs(Math.sin((current - angles[button.dataset.angle]) / 2)) < .035));
  });

  const manifest = fetch(new URL('catalog.json', assets), { cache: 'no-cache' }).then(response => {
    if (!response.ok) throw new Error();
    return response.json();
  }).then(config => config.rig === rigName && config.products ? config.products : {})
    .catch(() => ({}));
  const active = new Map(), loader = new GLTFLoader();
  let epoch = 0;

  function syncStatus() {
    const entries = [...active.values()];
    const loaded = entries.filter(entry => entry.state === 'ready').length;
    const missing = entries.filter(entry => entry.state === 'missing').length;
    const pending = entries.length - loaded - missing;
    const referenceModels = entries.some(entry => entry.state === 'ready' && entry.asset.preview === 'photo-reference');
    const visor = active.get('helmets')?.group;
    visor?.traverse(node => {
      if (node.name.startsWith('integrated-visor')) node.visible = active.get('goggles')?.state !== 'ready';
    });
    stage.dataset.fitted = entries.filter(entry => entry.state === 'ready').map(entry => entry.productId).join(' ');
    for (const [region, meshes] of avatar.regions) {
      const hidden = entries.some(entry => entry.state === 'ready' && Array.isArray(entry.asset.hide) &&
        entry.asset.hide.includes(region));
      meshes.forEach(mesh => { mesh.visible = !hidden; });
    }
    status.textContent = !entries.length
      ? L('Drag to turn the model, or choose a view. Products need a matching 3D model to be worn.',
        'لفّي النموذج بالسحب أو اختاري زاوية. القطعة بتظهر عليه لما يتوفّر مجسّم مطابق إلها.')
      : pending ? L('Loading the selected 3D models…', 'جاري تحميل مجسّمات القطع المختارة…')
        : !loaded ? L('3D models for these pieces are unavailable. Their product photos are shown below.',
          'مجسّمات 3D لهالقطع غير متاحة. صور المنتجات ظاهرة تحت.')
          : missing ? L(`${loaded} of ${entries.length} shown in 3D. Photos of the other pieces are shown below.`,
            `المعروض بالمجسّم ${loaded} من ${entries.length}. صور باقي القطع موجودة تحت.`)
            : referenceModels ? L('3D styling preview based on product photos. Use the size guide for fit.',
              'معاينة 3D مبنية على صور المنتجات. استخدمي دليل المقاسات لتحديد قياسك.')
              : L('All selected pieces are shown on the model. Use the size guide for measurements.',
                'كل القطع المختارة ظاهرة على النموذج. استخدمي دليل المقاسات لتحديد قياسك.');
    render();
  }

  function remove(entry) {
    entry.controller?.abort();
    cancelAnimationFrame(entry.frame);
    entry.group?.removeFromParent();
    if (entry.resources) dispose(entry.resources);
  }

  function showGarment(entry) {
    if (reduced.matches) return;
    const materials = [...entry.resources.materials].map(material =>
      ({ material, opacity: material.opacity, transparent: material.transparent }));
    const start = performance.now();
    function fade(now) {
      const t = Math.min(1, (now - start) / 175);
      for (const { material, opacity, transparent } of materials) {
        material.transparent = t < 1 || transparent;
        material.opacity = opacity * (.35 + .65 * t);
      }
      render();
      if (t < 1) entry.frame = requestAnimationFrame(fade);
    }
    fade(start);
  }

  async function load(slot, entry) {
    let model, source;
    try {
      const url = new URL(entry.asset.file, assets);
      if (entry.asset.revision) url.searchParams.set('v', entry.asset.revision);
      const response = await fetch(url, { signal: entry.controller.signal });
      if (!response.ok) throw new Error();
      model = (await loader.parseAsync(await response.arrayBuffer(), assets.href)).scene;
      source = resourcesOf(model);
      if (active.get(slot) !== entry) { dispose(source); return; }
      const group = new Group();
      attachGarment(model, avatar, group);
      const resources = resourcesOf(group);
      source.skeletons.forEach(skeleton => skeleton.dispose());
      wardrobe.add(group);
      Object.assign(entry, { group, resources, state: 'ready' });
      showGarment(entry);
    } catch {
      if (source) dispose(source);
      entry.state = 'missing';
    }
    if (active.get(slot) === entry) syncStatus();
  }

  function teardown() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(cameraFrame);
    size.disconnect();
    orbit.dispose();
    active.forEach(remove);
    active.clear();
    dispose(resourcesOf(scene));
    key.shadow.dispose();
    renderer.dispose();
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); teardown(); fail(); });
  window.addEventListener('pagehide', event => { if (!event.persisted) teardown(); });

  return {
    async update(selections) {
      const request = ++epoch, selected = [...selections];
      const catalog = await manifest;
      if (disposed || request !== epoch) return;
      const keep = new Set();
      for (const [slot, item] of selected) {
        const productId = item.product.id;
        const variants = catalog[productId];
        const records = Array.isArray(variants) ? variants.filter(asset => asset?.slot === slot &&
          (!asset.slug || asset.slug === productSlug(item.product.url))) : [];
        const asset = records.find(asset => asset.options && canonical(asset.options) === canonical(item.options))
          || records.find(asset => !asset.options);
        const valid = asset && /^[\w.-]+\.glb$/i.test(asset.file);
        const key = `${productId}:${valid ? asset.file + (asset.revision || '') : ''}`;
        keep.add(slot);
        if (active.get(slot)?.key === key) continue;
        if (active.has(slot)) remove(active.get(slot));
        const entry = { productId, key, state: valid ? 'pending' : 'missing', asset,
          controller: valid ? new AbortController() : null };
        active.set(slot, entry);
        if (valid) load(slot, entry);
      }
      for (const [slot, entry] of active) {
        if (!keep.has(slot)) { remove(entry); active.delete(slot); }
      }
      syncStatus();
    },
  };
}
