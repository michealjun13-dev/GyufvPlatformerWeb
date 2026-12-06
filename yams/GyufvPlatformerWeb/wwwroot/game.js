import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';

let renderer, scene, camera, playerMesh, levelGroup, rideMeshes = [], laserMeshes = [];
let dotnet, rafId = 0, timerId = 0, running = false, busy = false;
let lastFrame = 0, lastSnapshot = null, activeLevel = 0;
const keys = new Set();
const worldColors = [0x261459, 0x33383f, 0x14501f, 0x6b190a, 0x33749e, 0x0a0d30, 0x8c2e66, 0x5caacc];
const accents = [0xff38e8, 0xffa612, 0x40d83d, 0xff2828, 0x4deaff, 0x8060ff, 0xff66b2, 0xffe63d];

export async function startGame(canvasId, gameReference) {
  dotnet = gameReference;
  const canvas = document.getElementById(canvasId);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(worldColors[0]);
  scene.fog = new THREE.Fog(worldColors[0], 35, 170);
  camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x303044, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-8, 18, -4);
  sun.castShadow = true;
  scene.add(sun);
  playerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1, 5, 10), new THREE.MeshStandardMaterial({ color: 0xffd21f, roughness: 0.55 }));
  playerMesh.castShadow = true;
  scene.add(playerMesh);
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearKeys);
  resize();
  running = true;
  lastFrame = performance.now();
  await updateGame(1 / 60);
  rafId = requestAnimationFrame(renderLoop);
  timerId = window.setInterval(() => { if (running && !busy) updateGame(1 / 30); }, 33);
  const loading = document.getElementById('loading-message');
  if (loading) loading.style.display = 'none';
}

function onKeyDown(e) {
  const accepted = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyA','KeyD','KeyW','KeyS','KeyX','KeyZ'];
  if (accepted.includes(e.code)) e.preventDefault();
  keys.add(e.code);
}
function onKeyUp(e) { keys.delete(e.code); }
function clearKeys() { keys.clear(); }
function resize() {
  if (!renderer || !camera) return;
  const canvas = renderer.domElement;
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(h, 1);
  camera.updateProjectionMatrix();
}

async function updateGame(dt) {
  if (!dotnet || busy) return;
  busy = true;
  try {
    const input = {
      left: keys.has('ArrowLeft'), right: keys.has('ArrowRight'),
      forward: keys.has('ArrowUp'), back: keys.has('ArrowDown'),
      turnLeft: keys.has('KeyA'), turnRight: keys.has('KeyD'),
      lookUp: keys.has('KeyW'), lookDown: keys.has('KeyS'),
      slide: keys.has('KeyZ'), jumpPressed: keys.has('Space'), longJumpPressed: keys.has('KeyX')
    };
    const state = await dotnet.invokeMethodAsync('Step', input, dt);
    if (state) {
      lastSnapshot = state;
      if (state.levelChanged || state.level !== activeLevel) buildLevel(state);
      applyState(state);
    }
  } catch (err) {
    console.error('Game update failed:', err);
  } finally { busy = false; }
}

function renderLoop(now) {
  if (!running) return;
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  if (lastSnapshot) animateScene(lastSnapshot, now / 1000);
  renderer.render(scene, camera);
  rafId = requestAnimationFrame(renderLoop);
}

function material(color, roughness = 0.8, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function cube(parent, name, pos, size, mat, cast = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.name = name; mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function buildLevel(state) {
  activeLevel = state.level;
  if (levelGroup) scene.remove(levelGroup);
  levelGroup = new THREE.Group(); scene.add(levelGroup);
  rideMeshes = []; laserMeshes = [];
  const world = state.world;
  const baseColor = worldColors[world];
  const accent = accents[world];
  scene.background.setHex(baseColor);
  scene.fog.color.setHex(baseColor);
  const groundMat = material(new THREE.Color(baseColor).lerp(new THREE.Color(0xffffff), 0.35));
  const accentMat = material(accent, 0.45, 0.15);
  const darkMat = material(0x20202b);
  // A large distant floor gives the level a horizon and catches shadows.
  cube(levelGroup, 'environment floor', [0, -1.25, 58], [100, 0.5, 220], material(baseColor), false);
  for (let i = 0; i < 10; i++) {
    const z = i * 12;
    cube(levelGroup, 'Path platform', [0, -0.5, z], [8, 1, 8], groundMat, true);
    if (i < 9) {
      const ride = cube(levelGroup, 'Rideable hover vehicle', [0, -0.2, z + 6], [4, 0.6, 4], accentMat, true);
      rideMeshes.push(ride);
      cube(ride, 'Vehicle nose', [0, 0.36, 1.7], [1.3, 0.2, 0.6], material(0xffffff), false);
      if (i > 0 && (i + state.level) % 3 === 0) {
        const beam = cube(levelGroup, 'Laser hazard', [0, 0.85, z + 2], [7.5, 0.18, 0.2], material(0xff1717, 0.25, 0.2), false);
        const glow = cube(levelGroup, 'Laser glow', [0, 0.85, z + 2], [7.5, 0.07, 0.32], new THREE.MeshBasicMaterial({ color: 0xff6545 }), false);
        laserMeshes.push({ beam, glow });
      }
      addScenery(levelGroup, world, z, accentMat, darkMat);
    }
  }
  cube(levelGroup, 'Finish platform', [0, -0.5, 120], [12, 1, 10], groundMat, true);
  // Finish gate frame and bright center.
  cube(levelGroup, 'Finish left post', [-1.25, 1.2, 120], [0.22, 2.5, 0.3], accentMat, false);
  cube(levelGroup, 'Finish right post', [1.25, 1.2, 120], [0.22, 2.5, 0.3], accentMat, false);
  cube(levelGroup, 'Finish top', [0, 2.35, 120], [2.7, 0.22, 0.3], accentMat, false);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 10, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  ring.position.set(0, 1.2, 120); levelGroup.add(ring);
  // Decorative distant side columns vary by theme.
  for (let z = 8; z < 116; z += 12) {
    for (const side of [-1, 1]) {
      const h = world === 2 ? 3.5 : 2.2;
      cube(levelGroup, 'World scenery', [side * 6, h / 2 - 0.2, z], [0.45, h, 0.45], accentMat, false);
    }
  }
  updateHud(state);
}

function addScenery(parent, world, z, accent, dark) {
  if (world === 1) {
    for (let n = -1; n <= 1; n++) cube(parent, 'Road marking', [n * 2.5, 0.02, z], [0.12, 0.04, 3], accent, false);
    cube(parent, 'Roadside post', [-5, 0.7, z], [0.35, 1.4, 0.35], accent, false);
    cube(parent, 'Roadside post', [5, 0.7, z], [0.35, 1.4, 0.35], accent, false);
  } else if (world === 2) {
    for (const side of [-1, 1]) {
      cube(parent, 'Jungle trunk', [side * 6, 1, z], [0.55, 2, 0.55], material(0x48270f), false);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), accent);
      leaves.position.set(side * 6, 2.6, z); parent.add(leaves);
    }
  } else if (world === 0) {
    cube(parent, 'Arcade light', [-5, 1, z], [0.25, 2, 2], accent, false);
    cube(parent, 'Arcade light', [5, 1, z], [0.25, 2, 2], accent, false);
  }
}

function applyState(s) {
  playerMesh.position.set(s.playerX, s.playerY, s.playerZ);
  playerMesh.scale.y = s.sliding ? 0.58 : 1;
  updateHud(s);
  const yaw = THREE.MathUtils.degToRad(s.yaw);
  const pitch = THREE.MathUtils.degToRad(s.pitch);
  const offset = new THREE.Vector3(0, 2.5, -7).applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  camera.position.copy(playerMesh.position).add(offset);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  // Keep the camera aimed toward the player, while retaining the original orbit angle.
  camera.lookAt(playerMesh.position.x, playerMesh.position.y + 0.35, playerMesh.position.z);
  if (s.platforms) s.platforms.forEach(p => { if (rideMeshes[p.index]) rideMeshes[p.index].position.x = p.x; });
}
function animateScene(s, time) {
  // Small hover animation for the moving rides; authoritative X positions come from C#.
  rideMeshes.forEach((ride, i) => { ride.position.y = -0.2 + Math.sin(time * 2 + i) * 0.08; });
  if (playerMesh) playerMesh.rotation.y = THREE.MathUtils.degToRad(s.yaw);
}
function updateHud(s) {
  const level = document.getElementById('level-label');
  const world = document.getElementById('world-label');
  const status = document.getElementById('status-label');
  if (level) level.textContent = `LEVEL ${s.level} / 140`;
  if (world) world.textContent = `WORLD: ${String(s.worldName).toUpperCase()}`;
  if (status) status.textContent = s.status || 'Reach the finish gate!';
}

export function stopGame() {
  running = false;
  if (rafId) cancelAnimationFrame(rafId);
  if (timerId) clearInterval(timerId);
  window.removeEventListener('resize', resize);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('blur', clearKeys);
  renderer?.dispose();
  keys.clear();
}
