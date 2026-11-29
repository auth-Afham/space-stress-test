// Draws the analytic result. It computes no engineering values of its own.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const BEAM_SCALE = 1 / 20; // scene units per mm
const ROVER_SCALE = 1 / 100;

const material = (color) => new THREE.MeshStandardMaterial({ color });

function box(width, height, depth, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color));
  mesh.position.set(x, y, z);
  return mesh;
}

function line(from, to, color) {
  const geometry = new THREE.BufferGeometry().setFromPoints([from, to]);
  return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color }));
}

function beamModel({ params, results }) {
  const group = new THREE.Group();
  const length = params.length_mm * BEAM_SCALE;
  const height = params.height_mm * BEAM_SCALE;
  const deflection = results.tip_deflection_mm * BEAM_SCALE;
  const geometry = new THREE.BoxGeometry(length, height, params.width_mm * BEAM_SCALE, 60, 1, 1);
  const positions = geometry.attributes.position;
  const base = positions.array.slice();
  const colors = new Float32Array(base.length);
  const color = new THREE.Color();
  for (let i = 0; i < base.length; i += 3) {
    const stressFraction = 0.5 - base[i] / length; // bending moment falls linearly to the tip
    color.setHSL((1 - stressFraction) * 0.62, 0.85, 0.55);
    color.toArray(colors, i);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const beam = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true }));
  const wall = box(0.5, 4, 3, 0x6b7280, -length / 2 - 0.25);
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 1.6, 0xffc857, 0.4, 0.3);
  arrow.position.set(length / 2, 1.6 + height / 2 - deflection, 0);
  group.add(wall, beam, arrow);

  function animate(time, vibrate) {
    const swing = vibrate ? Math.sin(time / 160) * 0.5 : 0;
    for (let i = 0; i < base.length; i += 3) {
      const s = base[i] / length + 0.5; // 0 at the wall, 1 at the tip
      const shape = (s * s * (3 - s)) / 2; // static tip-load shape, also used to suggest mode 1
      let y = base[i + 1] - (vibrate ? 0 : deflection * shape);
      let z = base[i + 2];
      if (vibrate && results.first_mode_plane === "height") y += swing * shape;
      if (vibrate && results.first_mode_plane === "width") z += swing * shape;
      positions.setXYZ(i / 3, base[i], y, z);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    arrow.visible = !vibrate;
  }
  animate(0, false);
  return { group, animate, camera: [4.6, 4.6, 18], target: [0, -0.4, 0] };
}

function roverModel({ params, results }) {
  const group = new THREE.Group();
  const slope = THREE.MathUtils.degToRad(params.slope_deg);
  const track = params.track_width_mm * ROVER_SCALE;
  const clearance = params.ground_clearance_mm * ROVER_SCALE;
  const cg = results.cg_height_mm * ROVER_SCALE;
  const radius = 1.2;

  // Everything on the slope is built level, then rotated. x is across the slope, downhill is -x.
  const tilted = new THREE.Group();
  tilted.rotation.z = slope;
  tilted.add(box(16, 0.3, 9, 0x8a5a3c, 0, -0.15));
  for (const x of [-track / 2, track / 2]) {
    for (const z of [-2.2, 2.2]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.7, 28), material(0x596070));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, radius, z);
      tilted.add(wheel);
    }
  }
  // The body is drawn centred on the centre of gravity, with its floor at the ground clearance.
  const body = box(Math.max(track - 0.8, 1), 2 * (cg - clearance), 3.4, 0xcfd6e4, 0, cg);
  body.material.transparent = true;
  body.material.opacity = 0.6;
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), material(0xffc857));
  marker.position.set(0, cg, 0);
  tilted.add(body, marker);
  group.add(tilted);

  // Weight line: world-vertical from the CG down to the slope surface.
  const axis = new THREE.Vector3(0, 0, 1);
  const top = new THREE.Vector3(0, cg, 0).applyAxisAngle(axis, slope);
  const hit = new THREE.Vector3(-cg * Math.tan(slope), 0, 0).applyAxisAngle(axis, slope);
  group.add(line(top, hit, 0xffc857));
  group.position.y = -3;
  return { group, camera: [0, 4, 24], target: [0, 0, 0] };
}


const ball = (radius, color) => new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), material(color));

function circle(radius, color) {
  const points = Array.from({ length: 129 }, (_, i) => {
    const angle = (i / 128) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
  });
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color }));
}

// Earth and orbit to the same scale: 4000 km per scene unit.
function orbitModel({ params }) {
  const group = new THREE.Group();
  const earth = 6378.137 / 4000;
  const radius = earth + params.altitude_km / 4000;
  const ring = circle(radius, 0xffc857);
  ring.rotation.x = Math.PI / 2;
  const satellite = ball(0.22, 0xffffff);
  group.add(ball(earth, 0x2f6fd6), ring, satellite);
  const animate = (time) => {
    const angle = time / 1500;
    satellite.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  };
  animate(0);
  return { group, animate, live: true, camera: [0, 13, 22], target: [0, 0, 0] };
}

function powerModel({ params }) {
  const group = new THREE.Group();
  const side = Math.sqrt(params.area_m2 / 2) * 10; // two square panels, 10 units per metre
  group.add(box(1.6, 1.6, 1.6, 0xc9a227));
  for (const direction of [-1, 1]) {
    group.add(
      box(side, side, 0.1, 0x2450a8, direction * (1.3 + side / 2)),
      box(0.6, 0.12, 0.12, 0xaab3c8, direction * 1.05),
    );
  }
  return { group, camera: [3, 4, 13], target: [0, 0, 0] };
}

// One scene unit is one metre.
function telescopeModel({ params }) {
  const group = new THREE.Group();
  const mirror = new THREE.Mesh(
    new THREE.CircleGeometry(params.mirror_m / 2, 64),
    new THREE.MeshStandardMaterial({ color: 0xf0b92b, metalness: 0.05, roughness: 0.45, side: THREE.DoubleSide }),
  );
  const hubble = circle(1.2, 0x5aa9ff);
  const webb = circle(3.25, 0x6fd18f);
  hubble.position.z = webb.position.z = 0.05;
  group.add(mirror, hubble, webb);
  return { group, camera: [0, 0, 17], target: [0, 0, 0] };
}

function dish(radius, color) {
  const profile = Array.from({ length: 12 }, (_, i) => {
    const r = (i / 11) * radius;
    return new THREE.Vector2(Math.max(r, 0.001), (r * r) / (2.5 * radius));
  });
  const surface = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide });
  return new THREE.Mesh(new THREE.LatheGeometry(profile, 48), surface);
}

// Dishes share one scale (10 m per unit); the gap between them does not.
function linkModel({ params }) {
  const group = new THREE.Group();
  const probe = dish(params.dish_m / 20, 0xffc857);
  probe.rotation.z = -Math.PI / 2; // facing +x, towards the ground dish
  probe.position.x = -6;
  const ground = dish(params.ground_dish_m / 20, 0xcfd6e4);
  ground.rotation.z = Math.PI / 2;
  ground.position.x = 5;
  group.add(probe, ground, box(0.25, 0.25, 0.25, 0xaab3c8, -6.15));
  for (let x = -5.4; x < 3.6; x += 0.8) {
    group.add(line(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x + 0.4, 0, 0), 0x93b0ff));
  }
  return { group, camera: [0, 3, 19], target: [0, 0, 0] };
}

// A coaxial drone over red ground. One scene unit is a third of a metre.
function droneModel({ kind, params, passed }) {
  const group = new THREE.Group();
  const craft = new THREE.Group();
  const diameter = params.rotor_diameter_m * 3;
  craft.add(box(1, 0.8, 1, 0xd9d2c0));
  if (kind === "hover") {
    const size = 0.4 + params.battery_kg * 1.6;
    craft.add(box(size, 0.45, size, 0x2f6fd6, 0, -0.65, 0));
  }
  craft.add(box(0.12, 1.4, 0.12, 0x8d97ad, 0, 1, 0), box(0.9, 0.35, 0.9, 0x2b3142, 0, 1.95, 0));
  const rotors = [0.85, 1.55].map((height) => {
    const rotor = new THREE.Group();
    rotor.add(box(diameter, 0.05, 0.22, 0x2b3142));
    const sweep = new THREE.Mesh(
      new THREE.CircleGeometry(diameter / 2, 48),
      new THREE.MeshBasicMaterial({ color: 0x9fb4ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }),
    );
    sweep.rotation.x = -Math.PI / 2;
    sweep.userData.noShadow = true;
    rotor.add(sweep);
    rotor.position.y = height;
    craft.add(rotor);
    return rotor;
  });
  for (const x of [-0.8, 0.8]) {
    for (const z of [-0.8, 0.8]) {
      const leg = box(0.1, 1.1, 0.1, 0x8d97ad, x, -0.75, z);
      leg.rotation.z = x * 0.35;
      leg.rotation.x = -z * 0.35;
      craft.add(leg);
    }
  }
  group.add(craft);
  const ground = -3;
  const resting = ground + 1.3;
  const spin = kind === "lift" ? Math.min(params.rpm, 3500) / 9000 : 0.25;
  const animate = (time) => {
    rotors[0].rotation.y = time * spin * 0.06;
    rotors[1].rotation.y = -time * spin * 0.06;
    craft.position.y = passed ? 0.3 + Math.sin(time / 500) * 0.2 : resting;
  };
  animate(0);
  return { group, animate, live: true, floor: ground, floorColour: 0x9a5b36, camera: [5, 3, 13], target: [0, 0, 0] };
}

function starfield() {
  const positions = new Float32Array(900 * 3);
  for (let i = 0; i < positions.length; i += 3) {
    // A fixed spread on a large sphere, the same every time.
    const k = i / 3 + 1;
    const height = ((k * 0.7548776662) % 1) * 2 - 1;
    const angle = k * 2.39996323;
    const flat = Math.sqrt(1 - height * height);
    positions.set([Math.cos(angle) * flat * 90, height * 90, Math.sin(angle) * flat * 90], i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xcfd9ff, size: 0.28 }));
}

const MODELS = {
  lift: droneModel,
  hover: droneModel,
  beam: beamModel,
  rover: roverModel,
  orbit: orbitModel,
  power: powerModel,
  telescope: telescopeModel,
  link: linkModel,
};

export function createView(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10141c);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;

  // Film-like tone mapping, soft reflections from a studio environment, a shadow-casting sun
  // and a cool rim light from behind.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const generator = new THREE.PMREMGenerator(renderer);
  scene.environment = generator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  generator.dispose();

  scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x2a2018, 0.9));
  const sun = new THREE.DirectionalLight(0xfff2df, 2.6);
  sun.position.set(6, 11, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 45 });
  const rim = new THREE.DirectionalLight(0x6f8cff, 1.2);
  rim.position.set(-8, 4, -9);
  scene.add(sun, rim, starfield());
  let daylight = false;

  // The sun travels across the sky, turning warmer near the horizon.
  function moveSun(time) {
    const angle = daylight ? ((time / 9000) % 1) * Math.PI : 1.05;
    const height = Math.sin(angle);
    sun.position.set(Math.cos(angle) * 14, 2 + height * 11, 8);
    sun.color.setHSL(0.07 + height * 0.04, 0.85 - height * 0.55, 0.55 + height * 0.35);
    sun.intensity = daylight ? 0.8 + height * 2.4 : 2.6;
  }

  let model = null;
  let kind = null;
  let vibrate = false;

  function remove() {
    if (!model) return;
    scene.remove(model.group);
    model.group.traverse((object) => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
    model = null;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return; // hidden panel
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = width / height;
    // Pull back on narrow panels so the whole model stays visible.
    camera.fov = camera.aspect < 1.3 ? 40 * (1.3 / camera.aspect) : 40;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);

  renderer.setAnimationLoop((time) => {
    if (!container.clientWidth) return;
    if (daylight) moveSun(time);
    if (model?.live || vibrate) model?.animate?.(time, true);
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    show(report) {
      remove();
      model = MODELS[report.kind](report);
      model.group.traverse((object) => {
        if (!object.isMesh || object.userData.noShadow) return;
        object.castShadow = object.receiveShadow = true;
      });
      // A ground disc to catch shadows, for models that don't draw their own.
      const floor = model.floor ?? (report.kind === "beam" ? -3 : null);
      if (floor !== null) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(11, 64), material(model.floorColour ?? 0x1c2333));
        disc.rotation.x = -Math.PI / 2;
        disc.position.y = floor;
        disc.receiveShadow = true;
        model.group.add(disc);
      }
      scene.add(model.group);
      if (kind !== report.kind) {
        // Keep the visitor's viewpoint between runs of the same kind.
        camera.position.set(...model.camera);
        controls.target.set(...model.target);
        kind = report.kind;
      }
    },
    clear: remove,
    recentre() {
      if (!model) return;
      camera.position.set(...model.camera);
      controls.target.set(...model.target);
    },
    setDaylight(on) {
      daylight = on;
      if (!on) {
        moveSun(0);
        sun.color.set(0xfff2df);
      }
    },
    setVibrate(on) {
      vibrate = on;
      model?.animate?.(0, on);
    },
  };
}
