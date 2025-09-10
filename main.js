import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Renderer
const canvas = document.getElementById('webglcanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb); // Sky blue

// Camera
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
let camRadius = 20;
let camAzimuth = 0;
let camPolar = Math.PI / 2.5;
let targetCamAzimuth = camAzimuth;
let targetCamPolar = camPolar;

// Lights
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
directionalLight.shadow.camera.near = 1;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -20;
directionalLight.shadow.camera.right = 20;
directionalLight.shadow.camera.top = 20;
directionalLight.shadow.camera.bottom = -20;
directionalLight.position.set(15, 15, 15);
scene.add(directionalLight);

// Helipad ground
const textureLoader = new THREE.TextureLoader();
const helipadTexture = textureLoader.load('/textures/surface.png');
helipadTexture.anisotropy = 16;

const groundMaterial = new THREE.MeshStandardMaterial({ map: helipadTexture });
groundMaterial.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <dithering_fragment>',
    `
    gl_FragColor.rgb *= vec3(0.5, 1.5, 0.0); // dark yellow tint
    #include <dithering_fragment>
    `
  );
};

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  groundMaterial
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0;
ground.receiveShadow = true;
scene.add(ground);

// Variables
let helicopter;
let rotor;

// Keyboard input
const keyboard = {};
window.addEventListener('keydown', (e) => (keyboard[e.key.toLowerCase()] = true));
window.addEventListener('keyup', (e) => (keyboard[e.key.toLowerCase()] = false));

// Mouse input for light
let mouseX = 0;
let mouseY = 0;
let mouseDown = false;
window.addEventListener('mousedown', () => (mouseDown = true));
window.addEventListener('mouseup', () => (mouseDown = false));
window.addEventListener('mousemove', (e) => {
  if (mouseDown) {
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
  }
});

// Zoom using mouse wheel
window.addEventListener('wheel', (e) => {
  camRadius += e.deltaY * 0.01;
  camRadius = Math.max(20, Math.min(50, camRadius));
});

// Load textures
const baseColor = textureLoader.load('/textures/Helicopter_baseColor.jpeg');
const roughnessMap = textureLoader.load('/textures/Helicopter_metallicRoughness.png');
const normalMap = textureLoader.load('/textures/Helicopter_normal.png');

// Load helicopter GLTF
const loader = new GLTFLoader();
loader.load(
  '/textures/model/scene.gltf',
  (gltf) => {
    console.log("🚁 Helicopter model loaded.");
    helicopter = gltf.scene;

    helicopter.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;

        const mat = child.material;

        if (child.name === "Object_26") {
          child.material = new THREE.MeshStandardMaterial({ color: 0x000000 }); // black
        } else if (child.name === "Object_28") {
          child.material = new THREE.MeshStandardMaterial({ color: 0xffffff }); // white
        } else if (child.name === "Object_30") {
          child.material = new THREE.MeshStandardMaterial({ color: 0xffff99 }); // light yellow
        } else if (child.name === "Object_48") {
          child.material = new THREE.MeshStandardMaterial({ color: 0xffffff }); // white
        } else {
          if (!mat.map) mat.map = baseColor;
          if (!mat.roughnessMap) mat.roughnessMap = roughnessMap;
          if (!mat.normalMap) mat.normalMap = normalMap;
          mat.needsUpdate = true;

          // Keep the dark yellow color
          mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <dithering_fragment>',
              `
              gl_FragColor.rgb *= vec3(2.0, 2.0, 0.0); // dark yellow
              #include <dithering_fragment>
              `
            );
          };
        }
      }

      if (child.isBone && child.name === 'Blades_01') {
        rotor = child;
      }
    });

    helicopter.scale.set(6, 6, 6);
    helicopter.position.set(0, -3.6, 0);
    scene.add(helicopter);

    updateCamera();
    animate();
  },
  (xhr) => console.log(`Loading helicopter: ${((xhr.loaded / xhr.total) * 100).toFixed(1)}%`),
  (error) => console.error('Error loading helicopter:', error)
);

// Update camera orbit
function updateCamera() {
  const camX = helicopter.position.x + camRadius * Math.sin(camPolar) * Math.sin(camAzimuth);
  const camY = helicopter.position.y + camRadius * Math.cos(camPolar);
  const camZ = helicopter.position.z + camRadius * Math.sin(camPolar) * Math.cos(camAzimuth);

  camera.position.set(camX, camY, camZ);
  camera.lookAt(helicopter.position);
}

// Animation loop
function animate() {
  requestAnimationFrame(animate);

  if (helicopter) {
    // Rotor rotation
    if (rotor) rotor.rotation.y += 0.08;

    const minPolar = 0.2;
    const maxPolar = Math.PI / 2.5;

    // Arrow keys -> update target angles
    if (keyboard['arrowleft']) targetCamAzimuth += 0.02;
    if (keyboard['arrowright']) targetCamAzimuth -= 0.02;
    if (keyboard['arrowup']) targetCamPolar = Math.max(minPolar, targetCamPolar - 0.02);
    if (keyboard['arrowdown']) targetCamPolar = Math.min(maxPolar, targetCamPolar + 0.02);

    // Smoothly interpolate camera angles
    camAzimuth += (targetCamAzimuth - camAzimuth) * 0.1;
    camPolar += (targetCamPolar - camPolar) * 0.1;

    updateCamera();

    // Mouse-controlled light
    const lightDistance = 15;
    directionalLight.position.set(
      helicopter.position.x - mouseX * lightDistance,
      helicopter.position.y + 15,
      helicopter.position.z + mouseY * lightDistance
    );
    directionalLight.lookAt(helicopter.position);
  }

  renderer.render(scene, camera);
}

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
