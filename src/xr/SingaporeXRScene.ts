import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface XRSceneHandle {
  setTimeOfDay: (mode: 'dusk' | 'night' | 'day') => void;
  toggleSpin: () => void;
  resetView: () => void;
  dispose: () => void;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function mountSingaporeSkyline(container: HTMLElement): XRSceneHandle {
  const isSoftwareGl = detectSoftwareGl();
  const width = container.clientWidth || 800;
  const height = container.clientHeight || 460;

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b162a);
  scene.fog = new THREE.FogExp2(0x0b162a, 0.022);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
  camera.position.set(16, 9.5, 19);
  camera.lookAt(0, 2.2, 0);

  // Warm/Cool Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.3);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffdfb0, 2.4);
  keyLight.position.set(14, 18, 12);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 16;
  keyLight.shadow.camera.bottom = -16;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
  rimLight.position.set(-14, 8, -12);
  scene.add(rimLight);

  const skyline = new THREE.Group();
  scene.add(skyline);

  // Procedural window/facade CanvasTexture
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 128;
  texCanvas.height = 256;
  const ctx = texCanvas.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 128, 256);
  for (let row = 0; row < 28; row++) {
    for (let col = 0; col < 8; col++) {
      const lit = ((row * 17 + col * 11) % 5) !== 0;
      ctx.fillStyle = lit ? (row % 3 === 0 ? '#bae6fd' : '#fde68a') : '#0f172a';
      ctx.fillRect(col * 16 + 3, row * 9 + 2, 10, 5);
    }
  }
  const facadeTex = new THREE.CanvasTexture(texCanvas);
  facadeTex.colorSpace = THREE.SRGBColorSpace;
  facadeTex.wrapS = THREE.RepeatWrapping;
  facadeTex.wrapT = THREE.RepeatWrapping;
  facadeTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  // Bay Water Plane
  const waterGeo = new THREE.CircleGeometry(46, 64);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0a2540,
    roughness: 0.14,
    metalness: 0.65,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.05;
  water.receiveShadow = true;
  skyline.add(water);

  // Curved Waterfront Promenade Island
  const baseGeo = new THREE.CylinderGeometry(11.5, 12.2, 0.36, 48);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.78,
    metalness: 0.12,
  });
  const promenade = new THREE.Mesh(baseGeo, baseMat);
  promenade.position.y = 0.15;
  promenade.receiveShadow = true;
  skyline.add(promenade);

  // Marina Bay Sands (Composite 3-tower + curved SkyPark)
  const mbs = new THREE.Group();
  mbs.position.set(-1.5, 0.33, -1.8);
  const glassMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    color: 0xcbd5e1,
    roughness: 0.2,
    metalness: 0.75,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.68,
    metalness: 0.15,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.35,
    metalness: 0.6,
  });
  const poolMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.5,
    roughness: 0.12,
    metalness: 0.4,
  });

  const towerPositions = [-2.35, 0, 2.35];
  towerPositions.forEach((tx, idx) => {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.2, 0.85), glassMat);
    legA.position.set(tx, 3.05, 0.62);
    legA.rotation.x = -0.13;
    legA.castShadow = true;
    mbs.add(legA);

    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.2, 0.65), concreteMat);
    legB.position.set(tx, 3.05, -0.55);
    legB.rotation.x = 0.08;
    legB.castShadow = true;
    mbs.add(legB);

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 6.1, 0.4), deckMat);
    core.position.set(tx, 3.05, 0.05 + idx * 0.01);
    mbs.add(core);
  });

  // SkyPark Ship Deck (rounded bow via ExtrudeGeometry)
  const shipShape = new THREE.Shape();
  shipShape.moveTo(-4.1, -0.95);
  shipShape.lineTo(3.8, -0.95);
  shipShape.quadraticCurveTo(5.2, 0, 3.8, 0.95);
  shipShape.lineTo(-4.1, 0.95);
  shipShape.quadraticCurveTo(-4.8, 0, -4.1, -0.95);
  const deckGeo = new THREE.ExtrudeGeometry(shipShape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3 });
  deckGeo.rotateX(Math.PI / 2);
  const skyPark = new THREE.Mesh(deckGeo, deckMat);
  skyPark.position.set(0.35, 6.45, 0);
  skyPark.castShadow = true;
  mbs.add(skyPark);

  const pool = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.08, 0.55), poolMat);
  pool.position.set(-0.2, 6.58, 0.35);
  mbs.add(pool);

  const gardenStrip = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.14, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.85, metalness: 0.05 }),
  );
  gardenStrip.position.set(0.35, 6.55, -0.35);
  mbs.add(gardenStrip);

  skyline.add(mbs);

  // ArtScience Museum (Lotus Petals composite)
  const lotus = new THREE.Group();
  lotus.position.set(2.9, 0.34, 2.3);
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.2 });
  const lotusBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.6, 0.6, 16), deckMat);
  lotusBase.position.y = 0.3;
  lotus.add(lotusBase);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.9 + (i % 2) * 0.45, 6), petalMat);
    petal.position.set(Math.cos(angle) * 0.72, 1.05, Math.sin(angle) * 0.72);
    petal.rotation.z = -Math.cos(angle) * 0.48;
    petal.rotation.x = Math.sin(angle) * 0.48;
    petal.castShadow = true;
    lotus.add(petal);
  }
  skyline.add(lotus);

  // Supertree Grove (3 composite glowing canopies)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8, metalness: 0.15 });
  const canopyGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0xbe123c,
    emissiveIntensity: 0.65,
    roughness: 0.4,
    metalness: 0.3,
  });
  const supertreeSpecs = [
    { x: -6.2, z: 2.1, h: 3.1, r: 1.35 },
    { x: -4.8, z: 3.6, h: 2.35, r: 1.05 },
    { x: -7.1, z: -0.2, h: 2.55, r: 1.15 },
  ];
  supertreeSpecs.forEach((st) => {
    const tree = new THREE.Group();
    tree.position.set(st.x, 0.33, st.z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, st.h, 12), trunkMat);
    trunk.position.y = st.h / 2;
    trunk.castShadow = true;
    tree.add(trunk);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(st.r, st.r * 0.45, 0.32, 16), canopyGlowMat);
    crown.position.y = st.h;
    tree.add(crown);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(st.r * 0.88, 0.05, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.9 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = st.h + 0.14;
    tree.add(ring);
    skyline.add(tree);
  });

  // Singapore Flyer Observation Wheel
  const flyer = new THREE.Group();
  flyer.position.set(6.4, 0.33, -2.5);
  const legMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.7 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.12, 12, 40), legMat);
  rim.position.y = 3.1;
  flyer.add(rim);
  const wheelSpokes = new THREE.Group();
  wheelSpokes.position.y = 3.1;
  for (let i = 0; i < 12; i++) {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 4.65, 6), deckMat);
    spoke.rotation.z = (i / 12) * Math.PI;
    wheelSpokes.add(spoke);
  }
  flyer.add(wheelSpokes);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 16), canopyGlowMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.y = 3.1;
  flyer.add(hub);
  [-0.95, 0.95].forEach((offset) => {
    const support = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 3.4, 8), legMat);
    support.position.set(offset, 1.55, 0);
    support.rotation.z = offset > 0 ? 0.32 : -0.32;
    flyer.add(support);
  });
  skyline.add(flyer);

  // Instanced CBD background towers
  const cbdGeo = new THREE.BoxGeometry(1, 1, 1);
  const cbdCount = 24;
  const cbdInst = new THREE.InstancedMesh(cbdGeo, glassMat, cbdCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < cbdCount; i++) {
    const angle = (i / cbdCount) * Math.PI * 1.15 - 0.55;
    const rad = 14 + (i % 3) * 2.4;
    const h = 2.6 + ((i * 23) % 55) / 10;
    const w = 0.8 + (i % 3) * 0.35;
    dummy.position.set(Math.cos(angle) * rad - 4, h / 2, Math.sin(angle) * -rad - 1.5);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    cbdInst.setMatrixAt(i, dummy.matrix);
  }
  cbdInst.computeBoundingSphere();
  skyline.add(cbdInst);

  // Pointer drag orbit
  let dragging = false;
  let lastX = 0;
  let yaw = 0.45;
  let targetYaw = 0.45;
  let spin = !isSoftwareGl;

  const onDown = (e: PointerEvent) => { dragging = true; lastX = e.clientX; };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    targetYaw += (e.clientX - lastX) * 0.008;
    lastX = e.clientX;
    if (isSoftwareGl) requestDraw();
  };
  const onUp = () => { dragging = false; };
  renderer.domElement.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const onResize = () => {
    const nw = container.clientWidth || 800;
    const nh = container.clientHeight || 460;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
    if (isSoftwareGl) requestDraw();
  };
  window.addEventListener('resize', onResize);

  let disposed = false;
  let frameId = 0;
  let drawPending = false;
  let lastTs = performance.now();

  function renderFrame() {
    const now = performance.now();
    const dt = Math.min((now - lastTs) / 1000, 0.05);
    lastTs = now;
    if (spin && !dragging) targetYaw += dt * 0.14;
    yaw += (targetYaw - yaw) * (isSoftwareGl ? 1 : 1 - Math.exp(-6 * dt));
    skyline.rotation.y = yaw;
    wheelSpokes.rotation.z += dt * 0.25;
    renderer.render(scene, camera);
  }

  function requestDraw() {
    if (disposed || drawPending) return;
    drawPending = true;
    frameId = requestAnimationFrame(() => {
      drawPending = false;
      renderFrame();
    });
  }

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 8);
      } else {
        gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 90);
      }
    };
    frameId = window.setTimeout(poll, 8);
  }

  function loop() {
    if (disposed) return;
    renderFrame();
    if (isSoftwareGl) afterDraw(() => {}); // Static initial frame on software WebGL; redraw on interaction
    else frameId = requestAnimationFrame(loop);
  }
  loop();

  return {
    setTimeOfDay(mode) {
      if (mode === 'day') {
        scene.background = new THREE.Color(0xdbeafe);
        scene.fog = new THREE.FogExp2(0xdbeafe, 0.018);
        hemiLight.intensity = 2.0;
        keyLight.color.setHex(0xffffff);
        keyLight.intensity = 2.8;
        waterMat.color.setHex(0x0284c7);
      } else if (mode === 'night') {
        scene.background = new THREE.Color(0x040812);
        scene.fog = new THREE.FogExp2(0x040812, 0.025);
        hemiLight.intensity = 0.75;
        keyLight.color.setHex(0x93c5fd);
        keyLight.intensity = 1.25;
        waterMat.color.setHex(0x061529);
      } else {
        scene.background = new THREE.Color(0x0b162a);
        scene.fog = new THREE.FogExp2(0x0b162a, 0.022);
        hemiLight.intensity = 1.3;
        keyLight.color.setHex(0xffdfb0);
        keyLight.intensity = 2.4;
        waterMat.color.setHex(0x0a2540);
      }
      if (isSoftwareGl) requestDraw();
    },
    toggleSpin() {
      spin = !spin;
      if (spin && isSoftwareGl) {
        targetYaw += 0.35;
        requestDraw();
      }
    },
    resetView() {
      targetYaw = 0.45;
      if (isSoftwareGl) requestDraw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      envRT.dispose();
      facadeTex.dispose();
      renderer.dispose();
    },
  };
}
