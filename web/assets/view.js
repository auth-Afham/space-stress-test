// Draws the analytic result. It computes no engineering values of its own.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const SCALE = 1 / 20; // scene units per mm

export function createView(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10141c);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(4, 4, 15);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(4, 8, 6);
  scene.add(sun);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 4, 3),
    new THREE.MeshStandardMaterial({ color: 0x6b7280 }),
  );
  wall.position.x = -5.25;
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 1.6, 0xffc857, 0.4, 0.3);
  scene.add(wall, arrow);

  let mesh = null;
  let state = null;
  let vibrate = false;

  function bend(time) {
    const { positions, base, length, deflection, plane } = state;
    const swing = vibrate ? Math.sin(time / 160) * 0.5 : 0;
    for (let i = 0; i < base.length; i += 3) {
      const s = base[i] / length + 0.5; // 0 at the wall, 1 at the tip
      const shape = (s * s * (3 - s)) / 2; // static tip-load shape, also used to suggest mode 1
      let y = base[i + 1] - (vibrate ? 0 : deflection * shape);
      let z = base[i + 2];
      if (vibrate && plane === "height") y += swing * shape;
      if (vibrate && plane === "width") z += swing * shape;
      positions.setXYZ(i / 3, base[i], y, z);
    }
    positions.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    arrow.visible = !vibrate;
    arrow.position.set(length / 2, 1.6 + state.height / 2 - deflection, 0);
  }

  function show({ beam, results }) {
    if (mesh) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    const length = beam.length_mm * SCALE;
    const height = beam.height_mm * SCALE;
    const geometry = new THREE.BoxGeometry(length, height, beam.width_mm * SCALE, 60, 1, 1);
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
    mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true }));
    scene.add(mesh);
    state = {
      positions,
      base,
      length,
      height,
      deflection: results.tip_deflection_mm * SCALE,
      plane: results.first_mode_plane,
    };
    bend(0);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = width / height;
    // Pull back on narrow panels so the whole beam stays visible.
    camera.fov = camera.aspect < 1.3 ? 40 * (1.3 / camera.aspect) : 40;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);

  renderer.setAnimationLoop((time) => {
    if (state && vibrate) bend(time);
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    show,
    clear() {
      if (mesh) scene.remove(mesh);
      mesh = state = null;
      arrow.visible = false;
    },
    setVibrate(on) {
      vibrate = on;
      if (state) bend(0);
    },
  };
}
