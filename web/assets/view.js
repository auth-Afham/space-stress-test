// Draws the analytic result. It computes no engineering values of its own.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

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
  return { group, animate, camera: [4, 4, 15], target: [0, 0, 0] };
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

const MODELS = { beam: beamModel, rover: roverModel };

export function createView(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10141c);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 8, 6);
  scene.add(sun);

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
    if (vibrate) model?.animate?.(time, true);
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    show(report) {
      remove();
      model = MODELS[report.kind](report);
      scene.add(model.group);
      if (kind !== report.kind) {
        // Keep the visitor's viewpoint between runs of the same kind.
        camera.position.set(...model.camera);
        controls.target.set(...model.target);
        kind = report.kind;
      }
    },
    clear: remove,
    setVibrate(on) {
      vibrate = on;
      model?.animate?.(0, on);
    },
  };
}
