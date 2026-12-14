'use client';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_HALF_SIZE } from './config.js';

export class MapManager {
  constructor(scene, shaderManager) {
    this.scene = scene;
    this.shaders = shaderManager;
    this.group = new THREE.Group();
    this.colliders = [];
    this.walkableSurfaces = [];
    this.indoorZones = [];
    this.obstacleMeshes = [];
    this.geometries = [];
    this.materials = [];

    this.halfSize = ARENA_HALF_SIZE;
    // World footprint is 10% larger than the authored layout coordinates —
    // every XZ position/size authored below is multiplied by this scale.
    this.coordScale = this.halfSize / 90;
    this.gridSize = 2;
    this.navCols = Math.floor((this.halfSize * 2) / this.gridSize);
    this.navGrid = [];
    this.navFloor = [];

    this.blueSpawns = [];
    this.redSpawns = [];
    this.armories = [];
    this.coverPoints = [];
    this.pickupSpawns = [];
    this.rainSystem = null;
    this.grassMesh = null;
    this.mapId = 'warehouse';
  }

  buildMap(mapId, quality = 'high') {
    this.dispose();
    // Single arena — IRON DOCKYARD. Any legacy/invalid id falls back to it.
    this.mapId = 'warehouse';
    this.group = new THREE.Group();

    const isRain = true;
    this._setupAtmosphere(isRain, quality);

    // Shared STRIKEZONE art direction: pale quartz stone ground, warm neutral
    // architecture, muted container tones. No heavy blue grading.
    const terrainPBR = this.shaders.createPBRTextureSet('stone', 26, 26);
    const roadPBR = this.shaders.createPBRTextureSet('paving', 5, 22);
    const concretePBR = this.shaders.createPBRTextureSet('concrete', 2, 1);
    const metalPBR = this.shaders.createPBRTextureSet('metal', 2, 1);
    const woodPBR = this.shaders.createPBRTextureSet('wood', 1, 1);

    const matTerrain = new THREE.MeshStandardMaterial({
      ...terrainPBR,
      color: 0xe8e2d4,
      roughness: 0.94,
      metalness: 0.02,
    });
    const matRoad = new THREE.MeshStandardMaterial({
      ...roadPBR,
      color: 0xd9d2c2,
      roughness: 0.88,
      metalness: 0.03,
    });
    const matConcrete = new THREE.MeshStandardMaterial({ ...concretePBR, color: 0xe8e4da, roughness: 0.86, metalness: 0.04 });
    const matBuilding = new THREE.MeshStandardMaterial({
      ...concretePBR,
      color: isRain ? 0xd8d4c8 : 0xefe9dc,
      roughness: 0.84,
    });
    const matCrate = new THREE.MeshStandardMaterial({ ...woodPBR, color: 0xb08a5a, roughness: 0.78 });
    const matCrateDark = new THREE.MeshStandardMaterial({ ...woodPBR, color: 0x8a6a45, roughness: 0.8 });
    const matContBlue = new THREE.MeshStandardMaterial({ ...metalPBR, color: 0x7d94a8, roughness: 0.5, metalness: 0.4 });
    const matContRed = new THREE.MeshStandardMaterial({ ...metalPBR, color: 0xa8705f, roughness: 0.5, metalness: 0.4 });
    const matContOlive = new THREE.MeshStandardMaterial({ ...metalPBR, color: 0x8f9678, roughness: 0.52, metalness: 0.38 });
    const matSteel = new THREE.MeshStandardMaterial({ ...metalPBR, color: 0x9aa0a6, roughness: 0.45, metalness: 0.55 });
    const matStone = new THREE.MeshStandardMaterial({ ...concretePBR, color: 0xcfc9ba, roughness: 0.9, metalness: 0.02 });
    const matBarrel = new THREE.MeshStandardMaterial({ ...metalPBR, color: 0x77808a, roughness: 0.5, metalness: 0.55 });

    // Surface tags for impact/footstep audio
    matTerrain.userData.surface = 'stone';
    matRoad.userData.surface = 'concrete';
    matConcrete.userData.surface = 'concrete';
    matBuilding.userData.surface = 'concrete';
    matCrate.userData.surface = 'wood';
    matCrateDark.userData.surface = 'wood';
    matContBlue.userData.surface = 'metal';
    matContRed.userData.surface = 'metal';
    matContOlive.userData.surface = 'metal';
    matSteel.userData.surface = 'metal';
    matStone.userData.surface = 'concrete';
    matBarrel.userData.surface = 'metal';

    this.materials.push(matTerrain, matRoad, matConcrete, matBuilding, matCrate, matCrateDark, matContBlue, matContRed, matContOlive, matSteel, matStone, matBarrel);

    // Subdivided Realistic Terrain with subtle soil/gravel elevation outside buildings
    const terrainGeo = new THREE.PlaneGeometry(this.halfSize * 2, this.halfSize * 2, 56, 56);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i); // maps to world -Z after rotation
      const distCenter = Math.abs(x);
      // Keep central lane & building zones flat, add natural undulation on flanks
      if (distCenter > 12 && Math.abs(y) < 42) {
        const bump = (Math.sin(x * 0.18) * Math.cos(y * 0.16) + Math.sin(x * 0.42 + y * 0.31) * 0.4) * 0.07;
        posAttr.setZ(i, Math.max(-0.03, bump));
      }
    }
    terrainGeo.computeVertexNormals();

    const terrain = new THREE.Mesh(terrainGeo, matTerrain);
    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = true;
    terrain.userData.surface = 'stone';
    this.group.add(terrain);
    this.obstacleMeshes.push(terrain);
    this.geometries.push(terrainGeo);

    // Central tactical asphalt road strip
    const roadGeo = new THREE.PlaneGeometry(16 * this.coordScale, this.halfSize * 2);
    const road = new THREE.Mesh(roadGeo, matRoad);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.02;
    road.receiveShadow = true;
    road.userData.surface = 'concrete';
    this.group.add(road);
    this.geometries.push(roadGeo);

    const addBox = (x, y, z, w, h, d, mat, castShadow = true, walkableTop = false) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.userData.surface = mat.userData?.surface || 'concrete';
      this.group.add(mesh);
      this.obstacleMeshes.push(mesh);
      this.geometries.push(geo);

      const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(w, h, d)
      );
      box.surface = mesh.userData.surface;
      this.colliders.push(box);
      if (walkableTop) {
        this.walkableSurfaces.push({ box, topY: y + h / 2, surface: mesh.userData.surface });
      }
      return mesh;
    };

    const addRamp = (x, z, w, length, yStart, yEnd, axis, dir, mat) => {
      const steps = 10;
      const stepLen = length / steps;
      const stepH = (yEnd - yStart) / steps;
      for (let i = 0; i < steps; i++) {
        const sx = axis === 'x' ? x - length / 2 + stepLen * (i + 0.5) : x;
        const sz = axis === 'z' ? z - length / 2 + stepLen * (i + 0.5) : z;
        const sw = axis === 'x' ? stepLen + 0.05 : w;
        const sd = axis === 'z' ? stepLen + 0.05 : w;
        const height = Math.max(0.3, stepH * (i + 1));
        addBox(sx, yStart + height / 2, sz, sw, height, sd, mat, true, true);
      }
    };

    // Perimeter Walls
    const hs = this.halfSize;
    addBox(0, 5, -hs - 1, hs * 2 + 2, 10, 2, matConcrete, false);
    addBox(0, 5, hs + 1, hs * 2 + 2, 10, 2, matConcrete, false);
    addBox(-hs - 1, 5, 0, 2, 10, hs * 2 + 2, matConcrete, false);
    addBox(hs + 1, 5, 0, 2, 10, hs * 2 + 2, matConcrete, false);

    this._matRoad = matRoad;
    this._buildWarehouseMap(addBox, addRamp, matBuilding, matConcrete, matContBlue, matContRed, matContOlive, matCrate, matCrateDark, matSteel, matStone, matBarrel, quality);

    // Lane landmarks — rendered on the radar/minimap (world coords)
    const S = this.coordScale;
    this.landmarks = [
      { x: -57 * S, z: 0, label: 'LEFT' },
      { x: 0, z: 0, label: 'MID' },
      { x: 57 * S, z: 0, label: 'RIGHT' },
    ];

    this._addTacticalCover(addBox, matCrate, matCrateDark, matStone, matBarrel, matSteel);
    this._buildArmory(mapId, addBox, matSteel, matConcrete, matCrate, matCrateDark);
    this._bakeNavGrid();
    this.scene.add(this.group);
  }

  // Intentional tactical cover field — wooden crates, low stone barriers,
  // barrels and pillars placed for readable lanes. No random scatter.
  _addTacticalCover(addBox, matCrate, matCrateDark, matStone, matBarrel, matSteel) {
    const edgeMat = matCrateDark;
    const battenGeos = []; // merged into a single mesh at the end (1 draw call)
    const S = this.coordScale; // authored coords are in 90-half design space

    const addCrate = (x, z, s = 1.8, h = null, mat = matCrate, yOff = 0) => {
      const hh = h || s; // height stays in real units — crates must remain jumpable
      x *= S; z *= S; s *= S;
      addBox(x, yOff + hh / 2, z, s, hh, s, mat, true, yOff + hh <= 1.05);
      // Edge battens — visual construction detail, flush with the crate so no
      // extra colliders are needed. Geometry is translated into world space and
      // merged into one mesh after all crates are placed.
      const t = 0.09;
      const mk = (w, hh2, d, px, py, pz) => {
        const geo = new THREE.BoxGeometry(w, hh2, d);
        geo.translate(x + px, yOff + py, z + pz);
        battenGeos.push(geo);
      };
      const e = s / 2 - t / 2;
      mk(s, t, t, 0, hh - t / 2, e);
      mk(s, t, t, 0, hh - t / 2, -e);
      mk(t, t, s, e, hh - t / 2, 0);
      mk(t, t, s, -e, hh - t / 2, 0);
      mk(t, hh, t, e, hh / 2, e);
      mk(t, hh, t, -e, hh / 2, e);
      mk(t, hh, t, e, hh / 2, -e);
      mk(t, hh, t, -e, hh / 2, -e);
    };

    const addBarrier = (x, z, w, d, mat = matStone) => {
      x *= S; z *= S; w *= S; d *= S;
      addBox(x, 0.58, z, w, 1.16, d, mat, true, true);
      // Cap rail detail
      addBox(x, 1.2, z, w, 0.08, d + 0.06, matSteel, false);
    };

    const addPillar = (x, z) => {
      x *= S; z *= S;
      addBox(x, 1.7, z, 0.9, 3.4, 0.9, matStone, true);
      addBox(x, 3.55, z, 1.15, 0.3, 1.15, matStone, true);
    };

    const addBarrel = (x, z) => {
      x *= S; z *= S;
      const geo = new THREE.CylinderGeometry(0.44, 0.44, 1.15, 12);
      const m = new THREE.Mesh(geo, matBarrel);
      m.position.set(x, 0.58, z);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.surface = 'metal';
      this.group.add(m);
      this.obstacleMeshes.push(m);
      this.geometries.push(geo);
      const box = new THREE.Box3().setFromCenterAndSize(m.position, new THREE.Vector3(0.9, 1.15, 0.9));
      box.surface = 'metal';
      this.colliders.push(box);
      // rim rings
      for (const ry of [0.25, 0.9]) {
        const rg = new THREE.TorusGeometry(0.45, 0.03, 6, 14);
        const rm = new THREE.Mesh(rg, matSteel);
        rm.rotation.x = Math.PI / 2;
        rm.position.set(x, ry, z);
        this.group.add(rm);
        this.geometries.push(rg);
      }
    };

    // --- Crate cover — curated per lane so every angle has a duck spot ---
    // |z| stays below ~70 so spawn pockets, armories and base screens stay clear
    const crateSpots = [
      // LEFT lane (container yard) — x -80..-30
      [-58, -40], [-46, -18], [-72, -2], [-40, 22], [-62, 46],
      [-78, -56], [-38, -60], [-52, 66], [-66, 24], [-44, -34],
      // MID lane (crosswalk plaza) — x -22..22
      [-15, -46], [15, -18], [-9, 28], [17, 46], [0, -58],
      [-19, 8], [19, -44], [-6, 14], [8, -34],
      // RIGHT lane (dockside) — x 30..80
      [58, -44], [44, -12], [66, 6], [40, 30], [62, 50],
      [76, -58], [38, 62], [54, -68], [70, 36], [46, 14],
    ];
    for (const [x, z] of crateSpots) {
      addCrate(x, z, 1.8, null, ((x * 3 + z * 7) % 5 === 0) ? matCrateDark : matCrate);
    }
    // Stacked pairs beside lane containers for verticality
    const stacks = [[-56, -30], [56, 26], [-70, 34], [44, -46], [0, 52], [-16, -58]];
    for (const [x, z] of stacks) {
      addCrate(x, z, 1.8, 1.8, matCrateDark);
      addCrate(x, z, 1.8, 1.8, matCrate, 1.8);
    }

    // --- Low stone barriers (jumpable vault cover) — staggered per lane ---
    const barriers = [
      // LEFT lane
      [-57, -14, 6, 0.7], [-57, 38, 6, 0.7],
      [-44, -52, 0.7, 5], [-68, 24, 0.7, 5],
      [-52, 58, 6, 0.7],
      // MID lane — crosswalk peek cover
      [0, -26, 6, 0.7], [0, 44, 6, 0.7],
      [-16, -6, 0.7, 5], [16, 12, 0.7, 5],
      // RIGHT lane
      [57, -36, 6, 0.7], [57, 16, 6, 0.7],
      [44, 44, 0.7, 5], [68, -8, 0.7, 5],
      [52, -56, 6, 0.7],
      // base-approach screens inside each lane mouth
      [-20, 56, 5, 0.7], [20, -56, 5, 0.7],
      [60, 58, 5, 0.7], [-60, -58, 5, 0.7],
    ];
    for (const [x, z, w, d] of barriers) addBarrier(x, z, w, d);

    // --- Corner pillars marking lane entrances & divider gaps ---
    const pillars = [
      // divider-wall gap mouths
      [-27, -29], [-27, 21], [27, -37], [27, 15],
      // mid plaza corners
      [-20, -10], [20, -10], [-20, 10], [20, 10],
      // side-lane interior markers
      [-58, -46], [58, 42],
    ];
    for (const [x, z] of pillars) addPillar(x, z);

    // --- Barrel clusters beside lane cover ---
    const barrelSpots = [
      // LEFT lane
      [-56.4, -39.4], [-45.4, -17.4], [-72.4, -1.4], [-39.4, 23.4],
      [-62.4, 47.4], [-77.4, -55.4], [-37.4, -59.4], [-51.4, 67.4],
      // MID lane
      [-14.4, -45.4], [16.4, -17.4], [-8.4, 29.4], [18.4, 47.4],
      [-1.4, -57.4], [-18.4, 9.4], [20.4, -43.4],
      // RIGHT lane
      [59.4, -43.4], [45.4, -11.4], [67.4, 7.4], [41.4, 31.4],
      [63.4, 51.4], [77.4, -57.4], [39.4, 63.4], [55.4, -67.4],
    ];
    for (const [x, z] of barrelSpots) addBarrel(x, z);

    // Merge every crate batten into a single draw call
    if (battenGeos.length) {
      this.geometries.push(...battenGeos); // disposed on map teardown
      const merged = mergeGeometries(battenGeos, false);
      if (merged) {
        const mesh = new THREE.Mesh(merged, edgeMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.surface = 'wood';
        this.group.add(mesh);
        this.geometries.push(merged);
      } else {
        for (const geo of battenGeos) {
          const m = new THREE.Mesh(geo, edgeMat);
          m.castShadow = true; m.receiveShadow = true;
          this.group.add(m);
          this.geometries.push(geo);
        }
      }
    }
  }

  _setupAtmosphere(isRain, quality) {
    // Bright Daytime Sky & Natural Fog
    this.scene.background = new THREE.Color(isRain ? 0x94a3b8 : 0x87ceeb);
    this.scene.fog = new THREE.FogExp2(isRain ? 0x9db2c4 : 0xcbe3f5, isRain ? 0.0036 : 0.0028);

    const skyGeo = new THREE.SphereGeometry(240, 20, 14);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (isRain) {
      grad.addColorStop(0, '#475569');
      grad.addColorStop(0.55, '#94a3b8');
      grad.addColorStop(1, '#cbd5e1');
    } else {
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.45, '#7dd3fc');
      grad.addColorStop(0.85, '#e0f2fe');
      grad.addColorStop(1, '#f8fafc');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const skyTex = new THREE.CanvasTexture(canvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.shaders.textures.push(skyTex);

    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(sky);
    this.geometries.push(skyGeo);
    this.materials.push(skyMat);

    // Bright Balanced Daytime Lighting (eliminates dark ground/weapons/buildings)
    const ambient = new THREE.AmbientLight(0xffffff, isRain ? 0.55 : 0.65);
    this.group.add(ambient);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0xb8a890, isRain ? 1.05 : 1.35);
    this.group.add(hemi);

    const shadowRes = quality === 'ultra' ? 2048 : quality === 'high' ? 1536 : 1024;
    this.sunLight = new THREE.DirectionalLight(isRain ? 0xe2e8f0 : 0xfffbeb, isRain ? 1.45 : 2.15);
    this.sunLight.position.set(42, 68, 34);
    this.sunLight.castShadow = quality !== 'low';
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    const d = 106;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.group.add(this.sunLight);

    // Soft fill light from opposite side so shadowed faces aren't pitch black
    const fill = new THREE.DirectionalLight(0xbae6fd, 0.55);
    fill.position.set(-40, 25, -40);
    this.group.add(fill);
  }

  // IRON DOCKYARD — structured 3-lane tactical layout.
  // Blue base south (+Z), Red post north (-Z). Two tall divider walls split the
  // yard into LEFT (container yard), MID (warehouse crosswalk) and RIGHT
  // (dockside) lanes. Staggered gaps are the rotation connectors between lanes.
  _buildWarehouseMap(addBox, addRamp, matBuilding, matConcrete, matContBlue, matContRed, matContOlive, matCrate, matCrateDark, matSteel, matStone, matBarrel, quality) {
    // All coordinates below are authored in the 90-half design space; B()
    // scales XZ positions + footprint sizes into world space (Y unchanged).
    const S = this.coordScale;
    const B = (x, y, z, w, h, d, m, cs, wt) => addBox(x * S, y, z * S, w * S, h, d * S, m, cs, wt);

    const wall = (x, z, w, d, mat = matBuilding, h = 7) =>
      B(x, h / 2, z, w, h, d, mat, true);

    // ---- Lane divider walls — full height, block every cross-map sightline ----
    // LEFT divider x=-26 — connector gaps at z≈-24 and z≈+26
    wall(-26, -54, 1.4, 48);
    wall(-26, 1, 1.4, 38);
    wall(-26, 55, 1.4, 46);
    // RIGHT divider x=+26 — connector gaps at z≈-32 and z≈+20 (staggered vs left)
    wall(26, -58, 1.4, 40);
    wall(26, -6, 1.4, 40);
    wall(26, 52, 1.4, 52);

    // ---- MID lane: warehouse crosswalk ----
    // Two solid blocks bend the mid push around the central plaza.
    B(-14, 3, -34, 20, 6, 14, matBuilding);
    B(14, 3, 34, 20, 6, 14, matBuilding);
    // Slim towers flanking the crosswalk — peek angles at mid entrances
    B(-21, 3, 0, 2.4, 6, 12, matConcrete);
    B(21, 3, 0, 2.4, 6, 12, matConcrete);
    // Container pair marking the mid lane mouths
    B(-8, 1.8, -52, 8, 3.6, 3.2, matContOlive, true, true);
    B(8, 1.8, 52, 8, 3.6, 3.2, matContRed, true, true);

    // ---- LEFT lane: container yard — alleys, stacks, tight angles ----
    const leftYard = [
      [-62, 1.8, -56, 3.2, 3.6, 11, matContBlue],
      [-62, 5.4, -56, 3.2, 3.6, 11, matContRed],   // stacked → 7.2m, breaks lane sightline
      [-42, 1.8, -48, 11, 3.6, 3.2, matContOlive],
      [-76, 1.8, -34, 3.2, 3.6, 10, matContRed],
      [-50, 1.8, -24, 3.2, 3.6, 10, matContBlue],
      [-64, 1.8, -10, 3.2, 3.6, 10, matContOlive],
      [-44, 1.8, 4, 11, 3.6, 3.2, matContBlue],
      [-70, 1.8, 18, 3.2, 3.6, 10, matContRed],
      [-52, 5.4, 30, 11, 3.6, 3.2, matContOlive],  // needs base below
      [-52, 1.8, 30, 11, 3.6, 3.2, matContOlive],
      [-64, 1.8, 48, 3.2, 3.6, 10, matContBlue],
      [-76, 1.8, 60, 3.2, 3.6, 10, matContRed],
      [-44, 1.8, 62, 11, 3.6, 3.2, matContOlive],
      [-58, 1.8, 72, 3.2, 3.6, 10, matContBlue],
      [-36, 1.8, -64, 10, 3.6, 3.2, matContRed],   // red-end cover
      [-78, 1.8, -64, 3.2, 3.6, 10, matContOlive],
    ];
    for (const [x, y, z, w, h, d, m] of leftYard) B(x, y, z, w, h, d, m, true, y <= 1.9);

    // ---- RIGHT lane: dockside — pillars, staggered blocks, long sightlines broken ----
    const dockside = [
      [48, 1.8, -52, 11, 3.6, 3.2, matContBlue],
      [70, 1.8, -40, 3.2, 3.6, 10, matContRed],
      [70, 5.4, -40, 3.2, 3.6, 10, matContOlive],  // stacked
      [54, 1.8, -28, 3.2, 3.6, 10, matContOlive],
      [76, 1.8, -14, 3.2, 3.6, 10, matContBlue],
      [50, 1.8, 6, 11, 3.6, 3.2, matContRed],
      [72, 1.8, 22, 3.2, 3.6, 10, matContOlive],
      [52, 1.8, 40, 11, 3.6, 3.2, matContBlue],
      [52, 5.4, 40, 11, 3.6, 3.2, matContRed],     // stacked
      [78, 1.8, 54, 3.2, 3.6, 10, matContRed],
      [56, 1.8, 66, 3.2, 3.6, 10, matContOlive],
      [36, 1.8, -64, 10, 3.6, 3.2, matContBlue],   // red-end cover
      [80, 1.8, -64, 3.2, 3.6, 10, matContOlive],
    ];
    for (const [x, y, z, w, h, d, m] of dockside) B(x, y, z, w, h, d, m, true, y <= 1.9);

    // Dock pillars — tall posts breaking the long right-lane sightlines
    for (const pz of [-58, -8, 34, 62]) {
      B(64, 1.7, pz, 0.9, 3.4, 0.9, matStone, true);
      B(64, 3.55, pz, 1.15, 0.3, 1.15, matStone, true);
    }
    // Tall dock blocks staggered through the right lane
    B(58, 2.5, -62, 9, 5, 2, matConcrete);
    B(44, 2.5, 8, 2, 5, 9, matConcrete);

    // ---- Base screens: low walls at each end leave 3 entries (lane mouths) ----
    // Red post (north, z=-64) and Blue post (south, z=+64) — gaps at |x|<12 (mid)
    // and |x|>36 (side lanes), so pushes enter through left/mid/right mouths.
    for (const sz of [-64, 64]) {
      B(-24, 0.7, sz, 24, 1.4, 1.2, matConcrete, true, true);
      B(24, 0.7, sz, 24, 1.4, 1.2, matConcrete, true, true);
    }

    // Extra mid-lane cover blocks so the crosswalk isn't a shooting gallery
    const midCover = [
      [-18, 0.75, -14, 5, 1.5, 1, matConcrete],
      [18, 0.75, 14, 5, 1.5, 1, matConcrete],
      [-10, 0.75, 20, 5, 1.5, 1, matConcrete],
      [10, 0.75, -20, 5, 1.5, 1, matConcrete],
    ];
    for (const [x, y, z, w, h, d, m] of midCover) B(x, y, z, w, h, d, m, true, true);

    // Lane guide strips — visual roads down the side lanes (center road exists)
    for (const rx of [-57, 57]) {
      const rg = new THREE.PlaneGeometry(10 * S, this.halfSize * 2);
      const road = new THREE.Mesh(rg, this._matRoad);
      road.rotation.x = -Math.PI / 2;
      road.position.set(rx * S, 0.021, 0);
      road.receiveShadow = true;
      this.group.add(road);
      this.geometries.push(rg);
    }

    const rainCount = quality === 'low' ? 0 : quality === 'medium' ? 350 : quality === 'high' ? 700 : 1100;
    if (rainCount > 0) {
      const geo = new THREE.BufferGeometry();
      const positions = new Float32Array(rainCount * 3);
      const spread = this.halfSize * 2 + 20;
      for (let i = 0; i < rainCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * spread;
        positions[i * 3 + 1] = Math.random() * 30;
        positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.14, transparent: true, opacity: 0.55 });
      this.rainSystem = new THREE.Points(geo, mat);
      this.group.add(this.rainSystem);
      this.geometries.push(geo);
      this.materials.push(mat);
    }

    this._populateSpawnsAndCover();
  }

  // Tactical loadout stations — one beside EACH team's spawn area.
  // Positions are derived from the actual spawn coordinates, never hardcoded,
  // so they stay correct on every map. Low profile, never blocks nav lanes.
  _buildArmory(mapId, addBox, matSteel, matConcrete, matWood, matWoodDark) {
    this.armories = [];
    if (!this.blueSpawns.length || !this.redSpawns.length) return;

    const centroid = (list) => {
      const c = new THREE.Vector3();
      for (const s of list) c.add(s);
      return c.multiplyScalar(1 / list.length);
    };

    const blueC = centroid(this.blueSpawns);
    const redC = centroid(this.redSpawns);

    // Station sits between the spawn cluster and map centre (~5.5m ahead of
    // the spawn centroid, on the side facing the fight).
    const stationFor = (team, c) => {
      const dir = new THREE.Vector3(-c.x, 0, -c.z);
      if (dir.lengthSq() < 0.001) dir.set(0, 0, team === 'BLUE' ? -1 : 1);
      dir.normalize();
      const pos = new THREE.Vector3(c.x, 0, c.z).addScaledVector(dir, 5.5);
      // Which side do players approach from? Toward the spawn centroid.
      const toSpawn = new THREE.Vector3(c.x - pos.x, 0, c.z - pos.z).normalize();
      const playerSide = Math.abs(toSpawn.z) >= Math.abs(toSpawn.x)
        ? Math.sign(toSpawn.z) || 1
        : Math.sign(toSpawn.x) || 1;
      // Keep inside arena bounds
      pos.x = THREE.MathUtils.clamp(pos.x, -this.halfSize + 6, this.halfSize - 6);
      pos.z = THREE.MathUtils.clamp(pos.z, -this.halfSize + 6, this.halfSize - 6);
      return { pos, playerSide };
    };

    this._buildArmoryStation('BLUE', stationFor('BLUE', blueC), addBox, matSteel, matConcrete, matWood, matWoodDark);
    this._buildArmoryStation('RED', stationFor('RED', redC), addBox, matSteel, matConcrete, matWood, matWoodDark);
  }

  // Compact tactical loadout counter: wooden body, steel rack, three displayed
  // weapons, subtle team accent. Low profile — never blocks the player's view.
  _buildArmoryStation(team, { pos, playerSide }, addBox, matSteel, matConcrete, matWood, matWoodDark) {
    const isBlue = team === 'BLUE';
    const accent = isBlue ? 0x3b82f6 : 0xef4444;
    const trimMat = new THREE.MeshStandardMaterial({
      color: accent, emissive: accent, emissiveIntensity: 0.55,
      metalness: 0.3, roughness: 0.5,
    });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.75, roughness: 0.38 });
    this.materials.push(trimMat, gunMat);

    const f = playerSide; // +1 = players approach from +Z side, -1 = from -Z
    const bz = pos.z - 0.42 * f;   // counter back edge
    const cz = pos.z + 0.18 * f;   // counter front face

    // Plinth step (low, walkable)
    addBox(pos.x, 0.06, pos.z, 3.6, 0.12, 1.9, matConcrete, true, true);

    // Wooden counter body with darker kick plate
    addBox(pos.x, 0.56, cz - 0.12 * f, 3.2, 1.0, 0.85, matWood, true);
    addBox(pos.x, 0.1, cz - 0.12 * f + 0.44 * f, 3.2, 0.2, 0.06, matWoodDark, false);
    // Counter top slab
    addBox(pos.x, 1.1, cz - 0.12 * f, 3.4, 0.08, 1.0, matWoodDark, true);

    // Rear rack: two posts + top beam
    const postGeo = new THREE.BoxGeometry(0.12, 2.1, 0.12);
    for (const sx of [-1.55, 1.55]) {
      const post = new THREE.Mesh(postGeo, matSteel);
      post.position.set(pos.x + sx, 1.1, bz - 0.15 * f);
      post.castShadow = true;
      this.group.add(post);
    }
    this.geometries.push(postGeo);
    addBox(pos.x, 2.16, bz - 0.15 * f, 3.3, 0.12, 0.14, matSteel, true);
    // Subtle team-colour strip along the beam
    addBox(pos.x, 2.02, bz - 0.15 * f + 0.09 * f, 3.1, 0.05, 0.05, trimMat, false);

    // Three displayed weapons resting on the counter — simple silhouettes:
    // receiver + barrel + magazine + stock, dark metal with team accent tip.
    const display = (dx, kind) => {
      const g = new THREE.Group();
      const add = (geo, mat, px, py, pz, rx = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(px, py, pz);
        if (rx) m.rotation.x = rx;
        m.castShadow = true;
        g.add(m);
        this.geometries.push(geo);
      };
      if (kind === 'rifle') {
        add(new THREE.BoxGeometry(0.9, 0.12, 0.08), gunMat, 0, 0, 0);
        add(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8), gunMat, 0.62, 0.02, 0, Math.PI / 2);
        add(new THREE.BoxGeometry(0.1, 0.22, 0.07), gunMat, -0.05, -0.16, 0, 0.25);
        add(new THREE.BoxGeometry(0.28, 0.1, 0.07), gunMat, -0.4, 0, 0);
        add(new THREE.BoxGeometry(0.06, 0.1, 0.06), trimMat, 0.88, 0.02, 0);
      } else if (kind === 'pistol') {
        add(new THREE.BoxGeometry(0.34, 0.1, 0.07), gunMat, 0, 0, 0);
        add(new THREE.BoxGeometry(0.08, 0.18, 0.06), gunMat, -0.12, -0.13, 0, 0.15);
        add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), gunMat, 0.24, 0.02, 0, Math.PI / 2);
        add(new THREE.BoxGeometry(0.05, 0.07, 0.05), trimMat, 0.32, 0.02, 0);
      } else {
        add(new THREE.BoxGeometry(0.7, 0.14, 0.09), gunMat, 0, 0, 0);
        add(new THREE.CylinderGeometry(0.045, 0.045, 0.55, 8), gunMat, 0.55, 0.03, 0, Math.PI / 2);
        add(new THREE.BoxGeometry(0.08, 0.2, 0.08), gunMat, -0.05, -0.16, 0);
        add(new THREE.BoxGeometry(0.3, 0.1, 0.08), gunMat, -0.38, 0, 0);
        add(new THREE.BoxGeometry(0.06, 0.12, 0.06), trimMat, 0.8, 0.03, 0);
      }
      // display stand
      add(new THREE.BoxGeometry(0.5, 0.06, 0.2), matWoodDark, 0.05, -0.12, 0);
      g.position.set(pos.x + dx, 1.32, cz - 0.1 * f);
      this.group.add(g);
    };
    display(-1.0, 'rifle');
    display(0, 'pistol');
    display(1.0, 'sniper');

    // Small identification plate — neutral slate, thin team accent border
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const cx = cv.getContext('2d');
    cx.fillStyle = 'rgba(15,20,28,0.9)';
    cx.fillRect(0, 0, 512, 128);
    cx.strokeStyle = isBlue ? '#60a5fa' : '#f87171'; cx.lineWidth = 5;
    cx.strokeRect(7, 7, 498, 114);
    cx.fillStyle = '#eef2f7';
    cx.font = 'bold 50px Arial, sans-serif';
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText(`${team} ARMORY`, 256, 46);
    cx.fillStyle = isBlue ? '#93c5fd' : '#fca5a5';
    cx.font = 'bold 25px Arial, sans-serif';
    cx.fillText('PRESS [E] TO CHANGE LOADOUT', 256, 92);
    const signTex = new THREE.CanvasTexture(cv);
    signTex.colorSpace = THREE.SRGBColorSpace;
    this.shaders.textures.push(signTex);
    const signGeo = new THREE.PlaneGeometry(2.6, 0.65);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(pos.x, 2.42, bz - 0.06 * f);
    sign.rotation.y = f > 0 ? 0 : Math.PI;
    this.group.add(sign);
    this.geometries.push(signGeo);
    this.materials.push(signMat);

    // Warm neutral light with a faint team tint — no saturated glow
    const light = new THREE.PointLight(0xfff1dd, 9, 7, 1.9);
    light.position.set(pos.x, 2.2, pos.z + 0.2 * f);
    this.group.add(light);
    const accentLight = new THREE.PointLight(accent, 4, 4, 2);
    accentLight.position.set(pos.x, 2.05, bz + 0.3 * f);
    this.group.add(accentLight);

    // Interaction anchor on the player side of the station
    const anchor = new THREE.Vector3(pos.x, 0, pos.z + 1.7 * f);
    this.armories.push({ team, pos, anchor, radius: 2.8 });
  }

  // Surface type under a position for footsteps/impacts
  getSurfaceAt(x, z, feetY = 0) {
    let best = -Infinity;
    let surface = null;
    const lim = feetY + 0.7;
    const m = 0.4;
    for (const s of this.walkableSurfaces) {
      if (s.topY <= lim && s.topY > best &&
        x >= s.box.min.x - m && x <= s.box.max.x + m &&
        z >= s.box.min.z - m && z <= s.box.max.z + m) {
        best = s.topY;
        surface = s.surface || 'concrete';
      }
    }
    if (surface) return surface;
    for (const c of this.colliders) {
      const top = c.max.y;
      if (top <= lim && top > best &&
        x >= c.min.x - m && x <= c.max.x + m &&
        z >= c.min.z - m && z <= c.max.z + m) {
        best = top;
        surface = c.surface || 'concrete';
      }
    }
    if (surface) return surface;
    return this.isIndoors(new THREE.Vector3(x, feetY + 1, z)) ? 'concrete' : 'grass';
  }

  _populateSpawnsAndCover() {
    // Spawn pockets sit ~10m inside the perimeter on each end, spread across
    // all three lanes so players choose their push route at spawn.
    // Authored in 90-half design space, then scaled to world coords.
    const S = this.coordScale;
    const sz = (this.halfSize / S) - 10;
    this.blueSpawns = [
      new THREE.Vector3(-57, 1.7, sz),
      new THREE.Vector3(-20, 1.7, sz + 2),
      new THREE.Vector3(0, 1.7, sz),
      new THREE.Vector3(20, 1.7, sz + 2),
      new THREE.Vector3(57, 1.7, sz),
    ];
    this.redSpawns = [
      new THREE.Vector3(-57, 1.7, -sz),
      new THREE.Vector3(-20, 1.7, -(sz + 2)),
      new THREE.Vector3(0, 1.7, -sz),
      new THREE.Vector3(20, 1.7, -(sz + 2)),
      new THREE.Vector3(57, 1.7, -sz),
    ];
    // AI cover points — one cluster per lane per half
    this.coverPoints = [
      // LEFT lane
      new THREE.Vector3(-57, 0, -30), new THREE.Vector3(-57, 0, 30),
      new THREE.Vector3(-45, 0, -50), new THREE.Vector3(-70, 0, 10),
      new THREE.Vector3(-50, 0, 55),
      // MID lane
      new THREE.Vector3(0, 0, -20), new THREE.Vector3(0, 0, 25),
      new THREE.Vector3(-15, 0, -45), new THREE.Vector3(15, 0, 45),
      new THREE.Vector3(-10, 0, 5), new THREE.Vector3(10, 0, -5),
      // RIGHT lane
      new THREE.Vector3(57, 0, -35), new THREE.Vector3(57, 0, 20),
      new THREE.Vector3(45, 0, 45), new THREE.Vector3(68, 0, -15),
      new THREE.Vector3(55, 0, -60),
    ];
    this.pickupSpawns = [
      // weapons — spread across lanes and halves
      { pos: new THREE.Vector3(-57, 0.6, -45), type: 'weapon', weaponId: 'shotgun' },
      { pos: new THREE.Vector3(57, 0.6, 35), type: 'weapon', weaponId: 'sniper' },
      { pos: new THREE.Vector3(0, 0.6, -48), type: 'weapon', weaponId: 'ak47' },
      { pos: new THREE.Vector3(-30, 0.6, 40), type: 'weapon', weaponId: 'smg' },
      { pos: new THREE.Vector3(30, 0.6, -40), type: 'weapon', weaponId: 'assault' },
      // health & ammo
      { pos: new THREE.Vector3(0, 0.85, 0), type: 'health' },
      { pos: new THREE.Vector3(-57, 0.6, 15), type: 'ammo' },
      { pos: new THREE.Vector3(57, 0.6, -25), type: 'ammo' },
      { pos: new THREE.Vector3(-45, 0.6, -62), type: 'health' },
      { pos: new THREE.Vector3(45, 0.6, 62), type: 'health' },
      { pos: new THREE.Vector3(0, 0.6, 58), type: 'ammo' },
      { pos: new THREE.Vector3(0, 0.6, -58), type: 'ammo' },
    ];

    // Design-space → world-space for everything authored above
    for (const v of [...this.blueSpawns, ...this.redSpawns, ...this.coverPoints]) {
      v.x *= S; v.z *= S;
    }
    for (const p of this.pickupSpawns) {
      p.pos.x *= S; p.pos.z *= S;
    }
  }

  // Bake a jump-aware navigation grid.
  // Cell values: 0 = free, 1 = blocked (too tall / no headroom), 2 = jumpable obstacle.
  _bakeNavGrid() {
    this.navGrid = [];
    this.navFloor = [];
    this.navCols = Math.floor((this.halfSize * 2) / this.gridSize);
    const testBox = new THREE.Box3();
    const headBox = new THREE.Box3();
    const MAX_JUMP = 1.95;

    for (let gz = 0; gz < this.navCols; gz++) {
      const row = [];
      const frow = [];
      for (let gx = 0; gx < this.navCols; gx++) {
        const wx = -this.halfSize + (gx + 0.5) * this.gridSize;
        const wz = -this.halfSize + (gz + 0.5) * this.gridSize;

        // Local ground estimate: highest low walkable surface covering this cell
        let floorY = 0;
        for (const s of this.walkableSurfaces) {
          if (
            s.topY <= 1.6 && s.topY > floorY &&
            wx >= s.box.min.x - 0.4 && wx <= s.box.max.x + 0.4 &&
            wz >= s.box.min.z - 0.4 && wz <= s.box.max.z + 0.4
          ) {
            floorY = s.topY;
          }
        }
        frow.push(floorY);

        testBox.min.set(wx - 0.55, floorY + 0.3, wz - 0.55);
        testBox.max.set(wx + 0.55, floorY + 1.8, wz + 0.55);

        let hasBlocker = false;
        let unjumpable = false;
        let mountTop = 0;
        for (let i = 0; i < this.colliders.length; i++) {
          const c = this.colliders[i];
          if (!testBox.intersectsBox(c)) continue;
          if (c.max.y <= floorY + 0.4) continue; // low step, bots walk/jump it reactively
          hasBlocker = true;
          if (c.max.y - floorY > MAX_JUMP) {
            unjumpable = true;
            break;
          }
          if (c.max.y > mountTop) mountTop = c.max.y;
        }

        let state = 0;
        if (hasBlocker) {
          if (unjumpable) {
            state = 1;
          } else {
            // Verify headroom above the mount point so bots don't vault into ceilings
            headBox.min.set(wx - 0.5, mountTop + 0.12, wz - 0.5);
            headBox.max.set(wx + 0.5, mountTop + 1.9, wz + 0.5);
            let noHeadroom = false;
            for (let i = 0; i < this.colliders.length; i++) {
              if (headBox.intersectsBox(this.colliders[i])) {
                noHeadroom = true;
                break;
              }
            }
            state = noHeadroom ? 1 : 2;
          }
        }
        row.push(state);
      }
      this.navGrid.push(row);
      this.navFloor.push(frow);
    }
  }

  findPath(startPos, endPos) {
    const toGrid = (v) => ({
      x: Math.max(0, Math.min(this.navCols - 1, Math.floor((v.x + this.halfSize) / this.gridSize))),
      z: Math.max(0, Math.min(this.navCols - 1, Math.floor((v.z + this.halfSize) / this.gridSize))),
    });
    const toWorld = (gx, gz) =>
      new THREE.Vector3(
        -this.halfSize + (gx + 0.5) * this.gridSize,
        this.navFloor[gz] ? this.navFloor[gz][gx] : 0,
        -this.halfSize + (gz + 0.5) * this.gridSize
      );

    const s = toGrid(startPos);
    const e = toGrid(endPos);
    if (s.x === e.x && s.z === e.z) return [endPos.clone()];

    const key = (x, z) => `${x},${z}`;
    const open = [{ x: s.x, z: s.z, g: 0, f: Math.abs(e.x - s.x) + Math.abs(e.z - s.z) }];
    const cameFrom = new Map();
    const gScore = new Map([[key(s.x, s.z), 0]]);
    const closed = new Set();

    let iterations = 0;
    const dirs = [[1,0],[-1,0],[0,1],[0,-1]];

    while (open.length > 0 && iterations < 180) {
      iterations++;
      open.sort((a, b) => a.f - b.f);
      const curr = open.shift();
      const ck = key(curr.x, curr.z);

      if (curr.x === e.x && curr.z === e.z) {
        const path = [];
        let k = ck;
        while (cameFrom.has(k)) {
          const [px, pz] = k.split(',').map(Number);
          path.unshift(toWorld(px, pz));
          k = cameFrom.get(k);
        }
        return path.length > 0 ? path : [endPos.clone()];
      }

      closed.add(ck);
      for (const [dx, dz] of dirs) {
        const nx = curr.x + dx;
        const nz = curr.z + dz;
        if (nx < 0 || nz < 0 || nx >= this.navCols || nz >= this.navCols) continue;
        if (this.navGrid[nz][nx] === 1 && !(nx === e.x && nz === e.z)) continue; // 2 = jumpable, allowed
        const nk = key(nx, nz);
        if (closed.has(nk)) continue;

        const tg = curr.g + 1;
        if (tg < (gScore.get(nk) ?? Infinity)) {
          cameFrom.set(nk, ck);
          gScore.set(nk, tg);
          open.push({ x: nx, z: nz, g: tg, f: tg + Math.abs(e.x - nx) + Math.abs(e.z - nz) });
        }
      }
    }
    return [endPos.clone()];
  }

  // Highest standable surface under (x,z) for AI bots.
  // Considers walkable surfaces AND collider tops (crate/container lids etc.),
  // allowing step-ups up to `stepUp` and landing on jumped obstacles.
  getBotGround(x, z, feetY, stepUp = 0.5) {
    let best = 0;
    const lim = feetY + stepUp;
    const m = 0.45; // generous margin so pressed-against low ledges still count as steppable
    for (const s of this.walkableSurfaces) {
      if (
        s.topY <= lim && s.topY > best &&
        x >= s.box.min.x - m && x <= s.box.max.x + m &&
        z >= s.box.min.z - m && z <= s.box.max.z + m
      ) {
        best = s.topY;
      }
    }
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const top = c.max.y;
      if (
        top <= lim && top > best &&
        x >= c.min.x - m && x <= c.max.x + m &&
        z >= c.min.z - m && z <= c.max.z + m
      ) {
        best = top;
      }
    }
    return best;
  }

  isIndoors(pos) {
    for (const z of this.indoorZones) {
      if (z.containsPoint(pos)) return true;
    }
    return false;
  }

  getFloorHeight(x, z, currentFeetY) {
    let maxY = 0;
    for (const s of this.walkableSurfaces) {
      if (
        x >= s.box.min.x - 0.25 &&
        x <= s.box.max.x + 0.25 &&
        z >= s.box.min.z - 0.25 &&
        z <= s.box.max.z + 0.25 &&
        s.topY <= currentFeetY + 0.75
      ) {
        if (s.topY > maxY) maxY = s.topY;
      }
    }
    return maxY;
  }

  update(dt) {
    if (this.rainSystem) {
      const posAttr = this.rainSystem.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= 24 * dt;
        if (arr[i] < 0) arr[i] = 28;
      }
      posAttr.needsUpdate = true;
    }
  }

  setQuality(quality) {
    if (this.sunLight) {
      this.sunLight.castShadow = quality !== 'low';
    }
  }

  dispose() {
    if (this.group) this.scene.remove(this.group);
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries = [];
    this.materials = [];
    this.colliders = [];
    this.walkableSurfaces = [];
    this.indoorZones = [];
    this.obstacleMeshes = [];
    this.rainSystem = null;
    this.grassMesh = null;
    this.armories = [];
    this.landmarks = [];
  }
}
