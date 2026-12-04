(() => {
  const root = document.querySelector('[data-coaster-inspector]');
  if (!root || !window.THREE) return;
  const compactViewer = document.body.classList.contains('v2');

  const stage = root.querySelector('[data-coaster-stage]');
  const canvas = root.querySelector('[data-coaster-canvas]');
  const status = root.querySelector('[data-coaster-status]');
  const lidButton = root.querySelector('[data-coaster-lid]');
  const explodeButton = root.querySelector('[data-coaster-explode]');
  const resetButton = root.querySelector('[data-coaster-reset]');
  const viewButtons = [...root.querySelectorAll('[data-coaster-view]')];
  const vesselButtons = [...root.querySelectorAll('[data-coaster-vessel]')];
  const simVessel = root.querySelector('[data-coaster-sim-vessel]');
  const simLux = root.querySelector('[data-coaster-sim-lux]');
  const simTemp = root.querySelector('[data-coaster-sim-temp]');
  const simMode = root.querySelector('[data-coaster-sim-mode]');
  const partPanel = root.querySelector('[data-coaster-part]');
  const partName = root.querySelector('[data-coaster-part-name]');
  const partDetail = root.querySelector('[data-coaster-part-detail]');
  const partReadout = root.querySelector('[data-coaster-readout]');
  const liveRegion = document.querySelector('[data-coaster-live]');
  const announce = (message) => { if (liveRegion) liveRegion.textContent = message; };
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;
  const scriptUrl = document.currentScript?.src ? new URL(document.currentScript.src, window.location.href) : null;
  const assetVersion = scriptUrl?.searchParams.get('v') || 'dev';
  const versionedAsset = (file) => `${file}?v=${encodeURIComponent(assetVersion)}`;

  const renderer = window.PortfolioExplorer?.createRenderer
    ? window.PortfolioExplorer.createRenderer(THREE, { canvas, antialias: true, alpha: true })
    : new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  if (!renderer) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, 3, 500);
  const target = new THREE.Vector3(0, 2.7, 0);
  let targetTargetY = target.y;

  scene.add(new THREE.HemisphereLight(0xe6ebe8, 0x121513, 1.18));
  const key = new THREE.DirectionalLight(0xfffcf6, 1.48); key.position.set(-55, 75, 42); scene.add(key);
  const fill = new THREE.DirectionalLight(0xd8e6ed, 0.48); fill.position.set(54, 30, -62); scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffdac3, 0.28); rim.position.set(-45, 16, -48); scene.add(rim);

  const cadRoot = new THREE.Group();
  cadRoot.rotation.x = -Math.PI / 2;
  scene.add(cadRoot);

  const mat = {
    base: new THREE.MeshPhysicalMaterial({ color: 0xb7c8c5, roughness: 0.20, metalness: 0, transparent: true, opacity: 0.16, transmission: 0.05, clearcoat: 0.46, clearcoatRoughness: 0.20, side: THREE.FrontSide, depthWrite: false }),
    lid: new THREE.MeshPhysicalMaterial({ color: 0xc9d8d5, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.055, transmission: 0.025, clearcoat: 0.48, clearcoatRoughness: 0.18, side: THREE.FrontSide, depthWrite: false }),
    board: new THREE.MeshBasicMaterial({ color: 0x030404, side: THREE.DoubleSide }),
    leds: new THREE.MeshStandardMaterial({ color: 0xe6f4ec, roughness: 0.31, emissive: 0x55ffd4, emissiveIntensity: 0.52 }),
    chip: new THREE.MeshStandardMaterial({ color: 0x151718, roughness: 0.48, metalness: 0.03 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xe2dfd8, roughness: 0.38, metalness: 0.01 }),
    resistor: new THREE.MeshStandardMaterial({ color: 0x3b3935, roughness: 0.55, metalness: 0.02 }),
    fuse: new THREE.MeshStandardMaterial({ color: 0xd7d2c7, roughness: 0.42, metalness: 0.02 }),
    optical: new THREE.MeshPhysicalMaterial({ color: 0x263b35, roughness: 0.2, metalness: 0.02, clearcoat: 0.28, clearcoatRoughness: 0.18 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9bec0, roughness: 0.27, metalness: 0.78 }),
    mockCup: new THREE.MeshPhysicalMaterial({ color: 0xe7e0d5, roughness: 0.48, metalness: 0.01, clearcoat: 0.16, clearcoatRoughness: 0.34, side: THREE.DoubleSide }),
    mockDrink: new THREE.MeshPhysicalMaterial({ color: 0x4c2114, roughness: 0.32, metalness: 0, clearcoat: 0.22, clearcoatRoughness: 0.28 })
  };

  const partSpecs = [
    { key: 'base', file: 'coaster-base.stl', material: mat.base, name: 'Bottom enclosure', detail: 'Exact Coaster Base.step geometry.', offset: [0, 0, -9], delay: 0.00 },
    { key: 'board', file: 'coaster-board.stl', material: mat.board, name: '80 mm PCB', detail: 'Black solder mask with exact KiCad F.Mask openings and F.SilkS artwork over the STEP board geometry.', offset: [0, 0, 0], delay: 0.00 },
    { key: 'leds', file: 'coaster-led-ring.stl', material: mat.leds, name: '24 × RGB LEDs', detail: 'WS2812C-2020 ring using the exact fitted LED solids and board positions.', offset: [0, 0, 6.0], delay: 0.13 },
    { key: 'capacitors', file: 'coaster-capacitors.stl', material: mat.ceramic, name: 'Ceramic capacitors', detail: 'All fitted C-designators split from the source STEP assembly so the 0603 package geometry remains distinct.', offset: [0, 0, 5.0], delay: 0.17 },
    { key: 'resistors', file: 'coaster-resistors.stl', material: mat.resistor, name: 'Resistors', detail: 'All fitted R-designators using their exact source STEP package geometry.', offset: [0, 0, 5.8], delay: 0.19 },
    { key: 'fuse', file: 'coaster-f1-fuse.stl', material: mat.fuse, name: 'F1 · input fuse', detail: 'Source STEP Fuse_1206_3216Metric package.', offset: [-3.0, 1.5, 8.0], delay: 0.22 },
    { key: 'diode', file: 'coaster-d1-diode.stl', material: mat.chip, name: 'D1 · protection diode', detail: 'Source STEP SOD-123FL package.', offset: [-2.0, -2.0, 8.5], delay: 0.23 },
    { key: 'regulator', file: 'coaster-u2-regulator.stl', material: mat.chip, name: 'U2 · regulator', detail: 'Source STEP SOT-223 package with finer component tessellation.', offset: [2.0, -3.0, 10.0], delay: 0.24 },
    { key: 'mcu', file: 'coaster-u3-mcu.stl', material: mat.chip, name: 'U3 · STM32C011F6P', detail: '48 MHz Cortex-M0+ MCU in TSSOP-20.', offset: [0, -2.5, 12.5], delay: 0.25 },
    { key: 'sht', file: 'coaster-u4-sht.stl', material: mat.ceramic, name: 'U4 · SHT4x', detail: 'Temperature and humidity sensor under the centre of the resin lid.', offset: [3.5, 2.5, 13.0], delay: 0.30 },
    { key: 'veml', file: 'coaster-u1-veml.stl', material: mat.optical, name: 'U1 · VEML7700', detail: 'Ambient-light sensor used for cup-shadow detection and brightness control.', offset: [-3.5, 4.5, 12.5], delay: 0.29 },
    { key: 'level', file: 'coaster-u6-level.stl', material: mat.chip, name: 'U6 · SN74LV1T34', detail: '3.3 V to 5 V logic buffer for the RGB data line.', offset: [7.5, -2.0, 10.5], delay: 0.31 },
    { key: 'usb', file: 'coaster-j1-usbc.stl', material: mat.metal, name: 'J1 · USB-C power', detail: '5 V power input; USB data pins are not connected.', offset: [0, 12.0, 6.5], delay: 0.10 },
    { key: 'lid', file: 'coaster-lid.stl', material: mat.lid, name: 'Clear resin lid', detail: 'Exact Coaster Lid.step geometry; the central cup-contact region is 3 mm thick.', offset: [0, 0, 18.0], delay: 0.04, transparent: true }
  ];
  if (compactViewer) partSpecs.forEach((spec, index) => {
    if (spec.key === 'board') return;
    const phase = index * 2.399963;
    spec.rotation = new THREE.Euler(THREE.MathUtils.degToRad(Math.sin(phase) * 5), THREE.MathUtils.degToRad(Math.cos(phase) * 6), THREE.MathUtils.degToRad(Math.sin(phase + 0.5) * 7));
    if (spec.key === 'base') spec.offset = [-1.6, 0.8, -10];
    if (spec.key === 'lid') spec.offset = [1.4, -1.2, 19];
    if (spec.key === 'leds') spec.offset = [0.8, 0.6, 7];
    if (spec.key === 'capacitors') spec.offset = [-1.8, -0.8, 6.2];
    if (spec.key === 'resistors') spec.offset = [1.6, 1.2, 6.8];
  });

  // These vessels are intentionally procedural visualiser mockups, not source CAD.
  // They demonstrate how the real VEML7700/SHT4x firmware inputs affect the LED state.
  const vesselSpecs = {
    cup: {
      name: 'Mock cup',
      detail: 'Procedural visualiser mockup, not source CAD. It drives the documented VEML7700 occupancy and SHT4x temperature-delta behaviour used by the current calm firmware.'
    }
  };
  const vesselStates = {
    none: { label: 'Empty', lux: 320, temp: 23.0, focusY: 2.7, camera: { iso: 142, top: 132, side: 136 } },
    cup: { label: 'Warm cup', lux: 72, temp: 28.8, focusY: 42, camera: { iso: 205, top: 158, side: 205 } }
  };
  const VESSEL_BASE_Z = 7.95;
  const vesselRoot = new THREE.Group();
  vesselRoot.name = 'Drink simulation';
  cadRoot.add(vesselRoot);
  const vesselPickMeshes = [];

  const addVesselMesh = (group, geometry, material, spec, transform = {}) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(transform.x || 0, transform.y || 0, transform.z || 0);
    mesh.rotation.set(transform.rx || 0, transform.ry || 0, transform.rz || 0);
    mesh.userData.spec = spec;
    group.add(mesh);
    vesselPickMeshes.push(mesh);
    return mesh;
  };

  const cupGroup = new THREE.Group();
  cupGroup.name = 'Mock cup';
  addVesselMesh(cupGroup, new THREE.CylinderGeometry(30, 25, 82, 48, 1, true), mat.mockCup, vesselSpecs.cup, { z: VESSEL_BASE_Z + 41, rx: Math.PI / 2 });
  addVesselMesh(cupGroup, new THREE.CylinderGeometry(25, 25, 2, 48), mat.mockCup, vesselSpecs.cup, { z: VESSEL_BASE_Z + 1, rx: Math.PI / 2 });
  addVesselMesh(cupGroup, new THREE.TorusGeometry(30, 1.6, 10, 48), mat.mockCup, vesselSpecs.cup, { z: VESSEL_BASE_Z + 82 });
  addVesselMesh(cupGroup, new THREE.CylinderGeometry(27.5, 27.5, 1.4, 48), mat.mockDrink, vesselSpecs.cup, { z: VESSEL_BASE_Z + 78.2, rx: Math.PI / 2 });
  addVesselMesh(cupGroup, new THREE.TorusGeometry(10.5, 2.2, 10, 32), mat.mockCup, vesselSpecs.cup, { x: 27, z: VESSEL_BASE_Z + 44, rx: Math.PI / 2 });
  cupGroup.visible = false;
  vesselRoot.add(cupGroup);

  const parseBinarySTL = (buffer) => {
    if (buffer.byteLength < 84) throw new Error('Invalid STL');
    const view = new DataView(buffer);
    const triangles = view.getUint32(80, true);
    if (84 + triangles * 50 > buffer.byteLength) throw new Error('Invalid binary STL');
    const positions = new Float32Array(triangles * 9);
    let offset = 84, out = 0;
    for (let triangle = 0; triangle < triangles; triangle += 1) {
      offset += 12;
      for (let vertex = 0; vertex < 3; vertex += 1) {
        positions[out++] = view.getFloat32(offset, true); offset += 4;
        positions[out++] = view.getFloat32(offset, true); offset += 4;
        positions[out++] = view.getFloat32(offset, true); offset += 4;
      }
      offset += 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  };

  const wrappers = new Map();
  const pickMeshes = [...vesselPickMeshes];
  let loaded = 0;
  let surfaceLoaded = 0;
  let surfaceSetupStarted = false;
  let backSurfaceSetupStarted = false;
  let ensureBackSurface = () => {};
  let lidVisible = true;
  let explodeTarget = 0;
  let explodeProgress = 0;
  let needsRender = true;
  let vesselState = 'none';
  let sensorLux = vesselStates.none.lux;
  let sensorTemp = vesselStates.none.temp;
  let tempReference = vesselStates.none.temp;
  let occupied = false;
  let occupancyCandidate = null;
  let occupancyCandidateSince = 0;
  let nextSensorSampleAt = 0;
  let nextLedFrameAt = 0;
  let vesselLift = 0;
  let firmwareLedSetupStarted = false;
  const ledPixels = [];
  const firmwareColour = new THREE.Color();
  const firmwareCool = new THREE.Color(0x4aa9ff);
  const firmwareNeutral = new THREE.Color(0x55ffd4);
  const firmwareWarm = new THREE.Color(0xff7838);
  const LIGHT_REFERENCE_LUX = vesselStates.none.lux;
  const LIGHT_OCCUPIED_RATIO = 0.65;
  const LIGHT_EMPTY_RATIO = 0.85;
  const OCCUPANCY_HOLD_MS = 500;
  const SENSOR_PERIOD_MS = 250;
  const LED_FRAME_MS = 25;
  const HIGHLIGHT_PERIOD_MS = 6000;

  const updateSimulationReadout = (now = performance.now()) => {
    const state = vesselStates[vesselState];
    const ratio = LIGHT_REFERENCE_LUX > 0 ? sensorLux / LIGHT_REFERENCE_LUX : 0;
    const delta = sensorTemp - tempReference;
    let firmwareMode = occupied ? 'Calm highlight · 6.0 s/lap' : 'Empty · LEDs off';
    if (occupancyCandidate === 'occupied') firmwareMode = 'Cup debounce · ' + Math.min(OCCUPANCY_HOLD_MS, Math.max(0, Math.round(now - occupancyCandidateSince))) + ' / 500 ms';
    else if (occupancyCandidate === 'empty') firmwareMode = 'Removal debounce · ' + Math.min(OCCUPANCY_HOLD_MS, Math.max(0, Math.round(now - occupancyCandidateSince))) + ' / 500 ms';
    if (simVessel) simVessel.textContent = state.label;
    if (simLux) simLux.textContent = Math.round(sensorLux) + ' lx · ' + Math.round(ratio * 100) + '% ref';
    if (simTemp) simTemp.textContent = sensorTemp.toFixed(1) + ' °C' + (occupied ? ' · Δ ' + (delta >= 0 ? '+' : '') + delta.toFixed(1) + ' °C' : '');
    if (simMode) simMode.textContent = firmwareMode;
    stage.dataset.coasterVessel = vesselState;
    stage.dataset.coasterOccupied = String(occupied);
    stage.dataset.coasterLedMode = occupied ? 'calm-highlight' : 'off';
    stage.dataset.coasterCamera = currentView || 'iso';
    stage.dataset.coasterTargetDistance = Number.isFinite(targetDistance) ? targetDistance.toFixed(1) : '';
  };

  const setOccupancyCandidate = (candidate, now) => {
    if (occupancyCandidate === candidate) return;
    occupancyCandidate = candidate;
    occupancyCandidateSince = now;
  };

  const sampleFirmwareSensors = (now) => {
    if (now < nextSensorSampleAt) return;
    nextSensorSampleAt = now + SENSOR_PERIOD_MS;
    const state = vesselStates[vesselState];
    sensorLux = state.lux;
    sensorTemp = state.temp;
    const ratio = sensorLux / LIGHT_REFERENCE_LUX;

    if (!occupied) {
      if (ratio <= LIGHT_OCCUPIED_RATIO) {
        setOccupancyCandidate('occupied', now);
        if (now - occupancyCandidateSince >= OCCUPANCY_HOLD_MS) {
          occupied = true;
          occupancyCandidate = null;
          occupancyCandidateSince = 0;
          announce('Cup detected. Calm firmware highlight active.');
        }
      } else {
        occupancyCandidate = null;
        occupancyCandidateSince = 0;
        if (vesselState === 'none') tempReference += (sensorTemp - tempReference) * 0.02;
      }
    } else if (ratio >= LIGHT_EMPTY_RATIO) {
      setOccupancyCandidate('empty', now);
      if (now - occupancyCandidateSince >= OCCUPANCY_HOLD_MS) {
        occupied = false;
        occupancyCandidate = null;
        occupancyCandidateSince = 0;
        tempReference = sensorTemp;
        announce('Cup removed. LEDs off.');
      }
    } else {
      occupancyCandidate = null;
      occupancyCandidateSince = 0;
    }
    updateSimulationReadout(now);
  };

  const firmwareColourForDelta = (delta) => {
    if (delta >= 0) return firmwareColour.copy(firmwareNeutral).lerp(firmwareWarm, THREE.MathUtils.clamp(delta / 6, 0, 1));
    return firmwareColour.copy(firmwareNeutral).lerp(firmwareCool, THREE.MathUtils.clamp(-delta / 6, 0, 1));
  };

  const updateFirmwareLedFrame = (now, force = false) => {
    if (!force && now < nextLedFrameAt) return;
    if (force || nextLedFrameAt === 0) nextLedFrameAt = now + LED_FRAME_MS;
    else {
      nextLedFrameAt += LED_FRAME_MS;
      if (nextLedFrameAt <= now - LED_FRAME_MS) nextLedFrameAt = now + LED_FRAME_MS;
    }
    if (!occupied) {
      mat.leds.emissiveIntensity = 0;
      ledPixels.forEach(({ core, halo }) => {
        core.opacity = 0;
        halo.opacity = 0;
      });
      stage.dataset.coasterLitPixels = '0';
      stage.dataset.coasterLedPeak = '0.000';
      return;
    }

    const colour = firmwareColourForDelta(sensorTemp - tempReference);
    mat.leds.emissive.copy(colour);
    mat.leds.emissiveIntensity = 0.12;
    const head = reducedMotion ? 0 : (now % HIGHLIGHT_PERIOD_MS) / HIGHLIGHT_PERIOD_MS * ledPixels.length;
    let peakOpacity = 0;
    let litPixels = 0;
    ledPixels.forEach(({ core, halo }, index) => {
      const trail = (head - index + ledPixels.length) % ledPixels.length;
      const highlight = trail < 6 ? Math.exp(-0.72 * trail) : 0;
      const coreOpacity = 0.38 + 0.62 * highlight;
      const haloOpacity = 0.055 + 0.30 * highlight;
      core.color.copy(colour);
      core.opacity = coreOpacity;
      halo.color.copy(colour);
      halo.opacity = haloOpacity;
      peakOpacity = Math.max(peakOpacity, coreOpacity);
      if (coreOpacity >= 0.38) litPixels += 1;
    });
    stage.dataset.coasterLitPixels = String(litPixels);
    stage.dataset.coasterLedPeak = peakOpacity.toFixed(3);
  };

  let wakeRenderer = null;
  const invalidate = () => { needsRender = true; wakeRenderer?.(); };
  motionQuery.addEventListener?.('change', (event) => {
    reducedMotion = event.matches;
    if (reducedMotion) {
      yaw = targetYaw;
      pitch = targetPitch;
      distance = targetDistance;
      explodeProgress = explodeTarget;
      target.y = targetTargetY;
      vesselLift = 0;
      sampleFirmwareSensors(performance.now());
      updateFirmwareLedFrame(performance.now(), true);
      updateSimulationReadout();
    }
    invalidate();
  });

  const maybeReady = () => {
    if (loaded !== partSpecs.length || surfaceLoaded !== 2) return;
    status.textContent = compactViewer ? 'Assembly ready' : 'STEP + KiCad board surfaces loaded';
    status.classList.add('is-ready');
    announce(compactViewer ? 'Coaster 3D model ready' : 'Coaster source-derived 3D model ready');
  };
  mat.board.toneMapped = false;

  const attachBoardSurface = (manifest) => {
    if (surfaceSetupStarted) return;
    const boardWrapper = wrappers.get('board');
    const registration = manifest?.surface_registration;
    const assets = manifest?.surface_assets;
    if (!boardWrapper || !registration || !assets) return;
    surfaceSetupStarted = true;

    const [vx, vy, vw, vh] = registration.svg_viewbox_mm;
    const [boardCx, boardCy] = registration.board_center_svg_mm;
    const pageCx = vx + vw / 2;
    const pageCy = vy + vh / 2;
    const localX = pageCx - boardCx;
    const localY = boardCy - pageCy;
    const boardBottom = registration.board_bottom_z_mm;
    const boardTop = registration.board_top_z_mm;

    const addSurface = (asset, zPosition, renderOrder, label, countForReady, side) => {
      if (!asset?.file) {
        console.warn(`Coaster ${label} asset metadata missing`);
        return;
      }
      const material = new THREE.MeshBasicMaterial({
        transparent: true,
        alphaTest: 0.004,
        depthTest: true,
        depthWrite: false,
        side
      });
      material.toneMapped = false;
      const overlay = new THREE.Mesh(new THREE.PlaneGeometry(vw, vh), material);
      overlay.position.set(localX, localY, zPosition);
      overlay.renderOrder = renderOrder;
      overlay.frustumCulled = false;
      overlay.raycast = () => {};
      boardWrapper.add(overlay);

      new THREE.TextureLoader().load(
        `${assetBase}${asset.file}?v=${asset.sha256?.slice(0, 16) || assetVersion}`,
        (texture) => {
          texture.encoding = THREE.sRGBEncoding;
          texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
          texture.generateMipmaps = true;
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          material.map = texture;
          material.needsUpdate = true;
          invalidate();
          if (countForReady) {
            surfaceLoaded += 1;
            maybeReady();
          }
        },
        undefined,
        (error) => {
          status.textContent = `KiCad ${label} unavailable`;
          status.classList.remove('is-ready');
          console.warn(`Coaster ${label} texture failed to load`, error);
        }
      );
    };

    // The generated opening texture combines exact F.Mask with F.Cu: copper-backed
    // openings use the representative plated-copper finish while copper-clearance
    // openings show laminate.  F.SilkS sits above that with mask subtraction
    // already applied by KiCad's plotter.
    addSurface(assets.front_mask_openings, boardTop + 0.020, 105, 'front solder-mask openings', true, THREE.FrontSide);
    addSurface(assets.front_silkscreen, boardTop + 0.050, 110, 'front silkscreen', true, THREE.FrontSide);
    ensureBackSurface = () => {
      if (backSurfaceSetupStarted) return;
      backSurfaceSetupStarted = true;
      addSurface(assets.back_mask_openings, boardBottom - 0.020, 105, 'back solder-mask openings', false, THREE.BackSide);
      addSurface(assets.back_silkscreen, boardBottom - 0.050, 110, 'back silkscreen', false, THREE.BackSide);
    };
  };

  const attachFirmwareLedPixels = (manifest) => {
    if (firmwareLedSetupStarted) return;
    const ledWrapper = wrappers.get('leds');
    const components = manifest?.pcb_step_components?.filter((component) => /^LED\d+$/.test(component.ref)) || [];
    if (!ledWrapper || components.length !== 24) return;
    const localCentre = (component) => {
      const [x0, y0, z0, x1, y1] = component.bounds_mm;
      return { x: (x0 + x1) / 2 - 133.2, y: (y0 + y1) / 2 + 94.59 };
    };
    firmwareLedSetupStarted = true;
    components.sort((a, b) => {
      const ca = localCentre(a), cb = localCentre(b);
      return Math.atan2(ca.y, ca.x) - Math.atan2(cb.y, cb.x);
    });
    components.forEach((component) => {
      const [x0, y0, z0, x1, y1, z1] = component.bounds_mm;
      const coreMaterial = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.NormalBlending
      });
      coreMaterial.toneMapped = false;
      const haloMaterial = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending
      });
      haloMaterial.toneMapped = false;

      const halo = new THREE.Mesh(new THREE.CircleGeometry(1.60, 24), haloMaterial);
      halo.position.set((x0 + x1) / 2 - 133.2, (y0 + y1) / 2 + 94.59, z1 + 0.18);
      halo.renderOrder = 129;
      halo.raycast = () => {};
      ledWrapper.add(halo);

      const core = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 1.82), coreMaterial);
      core.position.set((x0 + x1) / 2 - 133.2, (y0 + y1) / 2 + 94.59, z1 + 0.25);
      core.renderOrder = 130;
      core.raycast = () => {};
      ledWrapper.add(core);
      ledPixels.push({ core: coreMaterial, halo: haloMaterial });
    });
    stage.dataset.coasterLedPixels = String(ledPixels.length);
    stage.dataset.coasterLedRenderer = 'normal-core+additive-halo';
    updateFirmwareLedFrame(performance.now(), true);
    invalidate();
  };

  let surfaceManifest = null;
  fetch(versionedAsset('assets/models/coaster/manifest.json'))
    .then((response) => { if (!response.ok) throw new Error(`HTTP ${response.status}`); return response.json(); })
    .then((manifest) => {
      surfaceManifest = manifest;
      attachBoardSurface(manifest);
      attachFirmwareLedPixels(manifest);
      invalidate();
    })
    .catch((error) => {
      status.textContent = 'KiCad board surface metadata unavailable';
      console.warn('Coaster surface manifest failed to load', error);
    });

  const setPartPanel = (spec) => {
    if (compactViewer) {
      const identity = spec?.ref || spec?.key || spec?.name || '', label = spec?.name || '';
      if (root.dataset.coasterSelection === identity && partReadout?.textContent === label) return;
      root.dataset.coasterSelection = identity;
      if (partReadout) { partReadout.hidden = !spec; partReadout.textContent = label; }
      return;
    }
    if (!partPanel || !partName || !partDetail) return;
    if (!spec) {
      partPanel.classList.remove('is-active');
      partName.textContent = 'Assembly map';
      partDetail.textContent = 'Point to or tap the enclosure, PCB, a component group or a simulated drink to identify it.';
      return;
    }
    partPanel.classList.add('is-active');
    partName.textContent = spec.name;
    partDetail.textContent = spec.detail;
  };

  const assetBase = 'assets/models/coaster/';
  partSpecs.forEach((spec) => {
    fetch(versionedAsset(assetBase + spec.file))
      .then((response) => { if (!response.ok) throw new Error(`${spec.file}: HTTP ${response.status}`); return response.arrayBuffer(); })
      .then((buffer) => {
        const geometry = parseBinarySTL(buffer);
        // STEP/KiCad source coordinates use X/Y in the board plane and Z up.
        // Centre the exact 80 mm board datum before cadRoot rotates Z into WebGL Y.
        geometry.translate(-133.2, 94.59, 0);
        const wrapper = new THREE.Group();
        wrapper.userData.spec = spec;
        if (compactViewer) {
          geometry.computeBoundingBox();
          wrapper.userData.pivot = geometry.boundingBox.getCenter(new THREE.Vector3());
          wrapper.userData.turn = new THREE.Quaternion().setFromEuler(spec.rotation || new THREE.Euler());
        }
        const mesh = new THREE.Mesh(geometry, spec.material);
        mesh.userData.spec = spec;
        mesh.renderOrder = spec.transparent ? 5 : 1;
        if (spec.transparent && !compactViewer) mesh.raycast = () => {};
        wrapper.add(mesh);
        cadRoot.add(wrapper);
        wrappers.set(spec.key, wrapper);
        if (!spec.transparent || compactViewer) pickMeshes.push(mesh);
        loaded += 1;
        invalidate();
        if (spec.key === 'board' && surfaceManifest) attachBoardSurface(surfaceManifest);
        if (spec.key === 'leds' && surfaceManifest) attachFirmwareLedPixels(surfaceManifest);
        maybeReady();
      })
      .catch((error) => {
        console.warn('Coaster source mesh failed to load', error);
        status.textContent = 'Some source meshes unavailable';
      });
  });

  const presets = {
    iso: { yaw: -36, pitch: 29, distance: 142 },
    top: { yaw: 0, pitch: 86, distance: 132 },
    bottom: { yaw: 180, pitch: -84, distance: 132 },
    side: { yaw: -90, pitch: 9, distance: 136 }
  };
  let yaw = THREE.MathUtils.degToRad(presets.iso.yaw);
  let pitch = THREE.MathUtils.degToRad(presets.iso.pitch);
  let distance = presets.iso.distance;
  let targetYaw = yaw, targetPitch = pitch, targetDistance = distance;
  let currentView = 'iso';
  let dragging = false, lastX = 0, lastY = 0;

  const setPreset = (key, speak = true) => {
    const preset = presets[key] || presets.iso;
    currentView = key;
    targetYaw = THREE.MathUtils.degToRad(preset.yaw);
    targetPitch = THREE.MathUtils.degToRad(preset.pitch);
    targetDistance = preset.distance;
    if (vesselState === 'cup' && key !== 'bottom') {
      const vessel = vesselStates.cup;
      targetDistance = Math.max(targetDistance, vessel.camera[key] || vessel.camera.iso);
      targetTargetY = vessel.focusY;
    } else {
      targetTargetY = 2.7;
    }
    if (key === 'bottom') ensureBackSurface();
    if (reducedMotion) {
      yaw = targetYaw;
      pitch = targetPitch;
      distance = targetDistance;
      target.y = targetTargetY;
    }
    invalidate();
    viewButtons.forEach((button) => {
      const active = button.dataset.coasterView === key;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (speak) announce(`${key} camera selected`);
  };

  viewButtons.forEach((button) => button.addEventListener('click', () => setPreset(button.dataset.coasterView)));

  const setVessel = (nextState, speak = true) => {
    const stateKey = nextState === 'cup' ? 'cup' : 'none';
    vesselState = stateKey;
    const state = vesselStates[stateKey];
    cupGroup.visible = stateKey === 'cup';
    vesselButtons.forEach((button) => {
      const active = button.dataset.coasterVessel === stateKey;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    nextSensorSampleAt = 0;

    if (stateKey === 'cup') {
      vesselLift = reducedMotion ? 0 : 12;
      setPreset('iso', false);
      targetTargetY = state.focusY;
      targetDistance = state.camera.iso;
    } else {
      setPreset('iso', false);
      targetTargetY = 2.7;
      targetDistance = presets.iso.distance;
    }

    if (reducedMotion) {
      yaw = targetYaw;
      pitch = targetPitch;
      distance = targetDistance;
      target.y = targetTargetY;
      vesselLift = 0;
    }
    sampleFirmwareSensors(performance.now());
    updateFirmwareLedFrame(performance.now(), true);
    updateSimulationReadout();
    invalidate();
    window.setTimeout(() => { invalidate(); }, OCCUPANCY_HOLD_MS + SENSOR_PERIOD_MS + 40);
    if (speak) announce(stateKey === 'cup'
      ? 'Mock cup placed. Camera zoomed out; firmware shadow debounce started.'
      : 'Drink simulation cleared. Firmware removal debounce started.');
  };

  vesselButtons.forEach((button) => button.addEventListener('click', () => setVessel(button.dataset.coasterVessel)));

  lidButton?.addEventListener('click', () => {
    lidVisible = !lidVisible;
    const lid = wrappers.get('lid');
    if (lid) lid.visible = lidVisible;
    invalidate();
    lidButton.setAttribute('aria-pressed', String(lidVisible));
    lidButton.textContent = lidVisible ? 'Hide lid' : 'Show lid';
    announce(lidVisible ? 'Clear lid shown' : 'Clear lid hidden');
  });

  explodeButton?.addEventListener('click', () => {
    explodeTarget = explodeTarget > 0.5 ? 0 : 1;
    if (reducedMotion) explodeProgress = explodeTarget;
    invalidate();
    explodeButton.setAttribute('aria-pressed', String(explodeTarget > 0.5));
    explodeButton.textContent = explodeTarget > 0.5 ? 'Assemble' : compactViewer ? 'Disassemble' : 'Explode';
    if (compactViewer) setPartPanel(null);
    announce(explodeTarget > 0.5 ? 'Exploding coaster assembly' : 'Assembling coaster');
  });

  resetButton?.addEventListener('click', () => {
    explodeTarget = 0;
    if (reducedMotion) explodeProgress = 0;
    explodeButton?.setAttribute('aria-pressed', 'false');
    if (explodeButton) explodeButton.textContent = compactViewer ? 'Disassemble' : 'Explode';
    lidVisible = true;
    const lid = wrappers.get('lid');
    if (lid) lid.visible = true;
    lidButton?.setAttribute('aria-pressed', 'true');
    if (lidButton) lidButton.textContent = 'Hide lid';
    setVessel('none', false);
    setPreset('iso', false);
    setPartPanel(null);
    invalidate();
    announce('Coaster 3D view reset');
  });

  const clampPitch = (value) => THREE.MathUtils.clamp(value, THREE.MathUtils.degToRad(-88), THREE.MathUtils.degToRad(88));
  let pointerTouch = false, draggedDistance = 0;
  if (compactViewer) stage.style.touchAction = 'pan-y pinch-zoom';
  stage.addEventListener('pointerdown', (event) => {
    if (compactViewer && (event.button !== 0 || !event.isPrimary)) return;
    dragging = true; lastX = event.clientX; lastY = event.clientY; draggedDistance = 0; pointerTouch = event.pointerType === 'touch';
    stage.classList.add('is-dragging');
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    draggedDistance += Math.hypot(event.clientX - lastX, event.clientY - lastY);
    targetYaw -= (event.clientX - lastX) * 0.008;
    if (!compactViewer || !pointerTouch) targetPitch = clampPitch(targetPitch + (event.clientY - lastY) * 0.006);
    if (compactViewer && draggedDistance > 4) { hoverPoint = null; setPartPanel(null); }
    invalidate();
    lastX = event.clientX; lastY = event.clientY;
  });
  const stopDrag = (event) => {
    dragging = false; stage.classList.remove('is-dragging');
    if (compactViewer && event?.type === 'pointercancel') { hoverPoint = null; setPartPanel(null); }
    if (event?.pointerId !== undefined && stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
  };
  stage.addEventListener('pointerup', stopDrag);
  stage.addEventListener('pointercancel', stopDrag);
  stage.addEventListener('wheel', (event) => {
    if (compactViewer && document.activeElement !== stage) return;
    event.preventDefault();
    targetDistance = THREE.MathUtils.clamp(targetDistance + event.deltaY * 0.06, 92, 205);
    invalidate();
  }, { passive: false });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hoverPoint = null;
  const isVisibleForPick = (object) => {
    for (let node = object; node; node = node.parent) {
      if (!node.visible) return false;
    }
    return true;
  };
  const identifyNdc = (x, y, speak = false) => {
    if (!pickMeshes.length) return;
    pointer.x = x;
    pointer.y = y;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickMeshes.filter(isVisibleForPick), false);
    // The clear lid remains identifiable where it extends beyond opaque parts,
    // while the visibly transparent interior allows inspecting the board below.
    const hit = compactViewer ? hits.find(hit => !hit.object.userData.spec?.transparent) || hits[0] : hits[0];
    let spec = hit?.object?.userData?.spec || null;
    if (compactViewer && hit && surfaceManifest && !['base','board','lid'].includes(spec?.key)) {
      const point = hit.object.worldToLocal(hit.point.clone()); point.x += 133.2; point.y -= 94.59;
      const component = surfaceManifest.pcb_step_components.find(component => {
        const [x0,y0,z0,x1,y1,z1] = component.bounds_mm, tolerance = 0.08;
        return point.x >= x0-tolerance && point.x <= x1+tolerance && point.y >= y0-tolerance && point.y <= y1+tolerance && point.z >= z0-tolerance && point.z <= z1+tolerance;
      });
      if (component) spec = { ...spec, ref: component.ref, name: spec.name.startsWith(component.ref + ' ·') ? spec.name : `${component.ref} · ${component.step_product.replace(/_/g, ' ')}` };
    }
    setPartPanel(spec);
    if (speak && spec) announce(compactViewer ? spec.name : `${spec.name}. ${spec.detail}`);
  };
  const identifyClient = (x, y) => {
    const rect = canvas.getBoundingClientRect();
    identifyNdc(
      ((x - rect.left) / rect.width) * 2 - 1,
      -((y - rect.top) / rect.height) * 2 + 1
    );
  };
  const identifyAt = (event) => {
    if (dragging) return;
    if (compactViewer && (event.type === 'click' && draggedDistance > 5 || event.pointerType === 'touch' && event.type !== 'click')) return;
    if (compactViewer && event.pointerType !== 'touch') hoverPoint = [event.clientX, event.clientY];
    identifyClient(event.clientX, event.clientY);
  };
  stage.addEventListener('pointermove', identifyAt);
  stage.addEventListener('click', identifyAt);
  stage.addEventListener('pointerleave', (event) => {
    if (!dragging && (!compactViewer || event.pointerType !== 'touch')) { hoverPoint = null; setPartPanel(null); }
  });

  stage.addEventListener('keydown', (event) => {
    if (compactViewer && event.key === 'Escape') { hoverPoint = null; setPartPanel(null); event.preventDefault(); return; }
    if (compactViewer && event.key === 'Home') { event.preventDefault(); setPreset('iso'); invalidate(); return; }
    if (compactViewer && ['+', '=', '-'].includes(event.key)) {
      event.preventDefault();
      targetDistance = THREE.MathUtils.clamp(targetDistance + (event.key === '-' ? 8 : -8), 92, 205);
      invalidate(); return;
    }
    if (event.key === '1') { setVessel('none'); event.preventDefault(); return; }
    if (event.key === '2') { setVessel('cup'); event.preventDefault(); return; }
    const step = THREE.MathUtils.degToRad(4);
    if (event.key === 'ArrowLeft') targetYaw += step;
    else if (event.key === 'ArrowRight') targetYaw -= step;
    else if (event.key === 'ArrowUp') targetPitch = clampPitch(targetPitch + step);
    else if (event.key === 'ArrowDown') targetPitch = clampPitch(targetPitch - step);
    else if (event.key === 'Enter' || event.key === ' ') {
      identifyNdc(0, 0, true);
      event.preventDefault();
      return;
    } else return;
    if (targetPitch < THREE.MathUtils.degToRad(-20)) ensureBackSurface();
    if (reducedMotion) {
      yaw = targetYaw;
      pitch = targetPitch;
    }
    invalidate();
    event.preventDefault();
  });

  const resize = () => {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / rect.height;
    camera.updateProjectionMatrix();
    invalidate();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  const smoothstep = (t) => { const x = THREE.MathUtils.clamp(t, 0, 1); return x * x * (3 - 2 * x); };
  let lastFrameTime = performance.now();
  const renderFrame = () => {
    const now = performance.now();
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    const animating = !reducedMotion && (
      Math.abs(targetYaw - yaw) > 0.0001 ||
      Math.abs(targetPitch - pitch) > 0.0001 ||
      Math.abs(targetDistance - distance) > 0.01 ||
      Math.abs(targetTargetY - target.y) > 0.01 ||
      Math.abs(vesselLift) > 0.01 ||
      Math.abs(explodeTarget - explodeProgress) > 0.0001 ||
      (!reducedMotion && (vesselState === 'cup' || occupied || occupancyCandidate !== null))
    );
    if (!needsRender && !animating) return false;
    if (reducedMotion) {
      yaw = targetYaw;
      pitch = targetPitch;
      distance = targetDistance;
      explodeProgress = explodeTarget;
      target.y = targetTargetY;
      vesselLift = 0;
    } else {
      const smoothing = 1 - Math.pow(0.001, dt);
      yaw += (targetYaw - yaw) * smoothing;
      pitch += (targetPitch - pitch) * smoothing;
      distance += (targetDistance - distance) * smoothing;
      target.y += (targetTargetY - target.y) * smoothing;
      vesselLift += (0 - vesselLift) * (1 - Math.pow(0.006, dt));
      explodeProgress += (explodeTarget - explodeProgress) * (1 - Math.pow(0.018, dt));
    }
    if (Math.abs(explodeTarget - explodeProgress) < 0.0001) explodeProgress = explodeTarget;
    sampleFirmwareSensors(now);
    if (pitch < THREE.MathUtils.degToRad(-20)) ensureBackSurface();

    partSpecs.forEach((spec) => {
      const wrapper = wrappers.get(spec.key);
      if (!wrapper) return;
      const raw = THREE.MathUtils.clamp((explodeProgress - spec.delay) / Math.max(0.001, 1 - spec.delay), 0, 1);
      const t = smoothstep(raw);
      wrapper.position.set(spec.offset[0] * t, spec.offset[1] * t, spec.offset[2] * t);
      if (compactViewer && spec.rotation) {
        wrapper.quaternion.identity().slerp(wrapper.userData.turn, t);
        const pivot = wrapper.userData.pivot;
        // Rotate around the actual geometry centre without altering source STL.
        if (t) wrapper.position.add(pivot).sub(pivot.clone().applyQuaternion(wrapper.quaternion));
      }
    });
    const lidRaw = THREE.MathUtils.clamp((explodeProgress - 0.04) / 0.96, 0, 1);
    vesselRoot.position.z = 18 * smoothstep(lidRaw) + vesselLift;
    updateFirmwareLedFrame(now);
    updateSimulationReadout(now);

    const cp = Math.cos(pitch);
    const framedDistance = distance * (compactViewer ? Math.max(1.08, 1.28 / camera.aspect) : 1);
    camera.position.set(
      target.x + framedDistance * cp * Math.sin(yaw),
      target.y + framedDistance * Math.sin(pitch),
      target.z + framedDistance * cp * Math.cos(yaw)
    );
    camera.lookAt(target);
    renderer.render(scene, camera);
    if (compactViewer && hoverPoint && !dragging) identifyClient(...hoverPoint);
    if (compactViewer) {
      root.dataset.coasterProgress = explodeProgress.toFixed(4);
      root.dataset.coasterFrames = String(Number(root.dataset.coasterFrames || 0) + 1);
    }
    needsRender = false;
    return animating;
  };

  setPartPanel(null);
  setVessel('none', false);
  setPreset('iso', false);
  if (compactViewer && explodeButton) explodeButton.textContent = 'Disassemble';
  if (window.PortfolioExplorer?.start) wakeRenderer = window.PortfolioExplorer.start(renderFrame, stage, { demand: compactViewer });
  else {
    const animate = () => { requestAnimationFrame(animate); renderFrame(); };
    animate();
  }
})();
