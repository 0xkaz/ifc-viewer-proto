import * as THREE from "three";
import * as WEBIFC from "web-ifc";
import {
  Components,
  IfcLoader,
  SimpleCamera,
  SimpleRenderer,
  SimpleScene,
  Worlds,
  type SimpleWorld,
} from "@thatopen/components";
import type { FragmentsGroup } from "@thatopen/fragments";
import "./styles.css";
import { compareWithGoldenExpectations, extractIfcStats, type IfcStats } from "./ifcStats";

type ViewerWorld = SimpleWorld<SimpleScene, SimpleCamera, SimpleRenderer>;

interface ViewerState {
  components: Components;
  world: ViewerWorld;
  ifcLoader: IfcLoader;
  model: FragmentsGroup | null;
}

const fixturePath = "/fixtures/golden-house.ifc";
const textDecoder = new TextDecoder("utf-8");
let viewerState: ViewerState | null = null;
let loadingRequest = 0;

const app = queryRequired<HTMLDivElement>("#app");

app.innerHTML = `
  <main class="shell">
    <section class="viewer-panel" aria-label="IFC model viewport">
      <div class="topbar">
        <div>
          <p class="eyebrow">BIM / IFC Experiment</p>
          <h1>IFC Preview</h1>
        </div>
        <div class="actions">
          <button class="button" id="load-button" type="button">Load IFC</button>
          <input id="file-input" type="file" accept=".ifc,.ifczip,application/octet-stream" />
        </div>
      </div>
      <div id="viewer" class="viewer" tabindex="0"></div>
      <div id="drop-overlay" class="drop-overlay" aria-hidden="true">Drop IFC</div>
      <div id="status" class="status">Starting viewer</div>
    </section>
    <aside class="inspect-panel" aria-label="IFC validation panel">
      <div class="panel-section">
        <div class="section-heading">
          <h2>Validation</h2>
          <span id="source-name" class="source-name">golden-house.ifc</span>
        </div>
        <div id="summary-grid" class="summary-grid"></div>
      </div>
      <div class="panel-section">
        <h2>Golden Match</h2>
        <div id="expectations" class="expectations"></div>
      </div>
      <div class="panel-section global-section">
        <h2>GlobalIds</h2>
        <div id="global-list" class="global-list"></div>
      </div>
    </aside>
  </main>
`;

const viewerElement = queryRequired<HTMLDivElement>("#viewer");
const statusElement = queryRequired<HTMLDivElement>("#status");
const sourceNameElement = queryRequired<HTMLSpanElement>("#source-name");
const summaryGridElement = queryRequired<HTMLDivElement>("#summary-grid");
const expectationsElement = queryRequired<HTMLDivElement>("#expectations");
const globalListElement = queryRequired<HTMLDivElement>("#global-list");
const fileInput = queryRequired<HTMLInputElement>("#file-input");
const loadButton = queryRequired<HTMLButtonElement>("#load-button");
const dropOverlay = queryRequired<HTMLDivElement>("#drop-overlay");
const viewerPanel = queryRequired<HTMLElement>(".viewer-panel");

loadButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (file) void loadIfcFile(file);
  fileInput.value = "";
});

for (const eventName of ["dragenter", "dragover"]) {
  viewerPanel.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropOverlay.classList.add("visible");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  viewerPanel.addEventListener(eventName, (event) => {
    event.preventDefault();
    if (eventName === "dragleave" && event.target !== viewerPanel) return;
    dropOverlay.classList.remove("visible");
  });
}

viewerPanel.addEventListener("drop", (event) => {
  const file = event.dataTransfer?.files[0];
  if (!file) return;

  if (!file.name.toLowerCase().endsWith(".ifc")) {
    setStatus("Select an .ifc file", "error");
    return;
  }

  void loadIfcFile(file);
});

void loadFixture();

async function loadFixture() {
  try {
    const response = await fetch(fixturePath);
    if (!response.ok) {
      throw new Error(`Fixture request failed with ${response.status}`);
    }

    const buffer = await response.arrayBuffer();
    await loadIfcBuffer(buffer, "golden-house.ifc");
  } catch (error) {
    setStatus(formatError(error), "error");
  }
}

async function loadIfcFile(file: File) {
  const buffer = await file.arrayBuffer();
  await loadIfcBuffer(buffer, file.name);
}

async function loadIfcBuffer(buffer: ArrayBuffer, fileName: string) {
  const requestId = (loadingRequest += 1);
  const sourceText = textDecoder.decode(buffer.slice(0));
  const stats = extractIfcStats(sourceText);

  sourceNameElement.textContent = fileName;
  renderStats(stats);
  setStatus(`Loading ${fileName}`, "active");

  try {
    const state = await getViewerState();
    if (requestId !== loadingRequest) return;

    if (state.model) {
      state.world.scene.three.remove(state.model);
      state.model.dispose?.();
      state.model = null;
    }

    const model = await state.ifcLoader.load(new Uint8Array(buffer.slice(0)));
    model.name = fileName;
    styleModel(model, stats);
    state.world.scene.three.add(model);
    state.model = model;

    fitCameraToObject(state.world, model);
    setStatus(`Loaded ${fileName}`, "ready");
  } catch (error) {
    setStatus(`Viewer load failed: ${formatError(error)}`, "error");
  }
}

async function getViewerState(): Promise<ViewerState> {
  if (viewerState) return viewerState;

  const components = new Components();
  const worlds = components.get(Worlds);
  const world = worlds.create<SimpleScene, SimpleCamera, SimpleRenderer>() as ViewerWorld;
  const scene = new SimpleScene(components);

  world.scene = scene;
  world.renderer = new SimpleRenderer(components, viewerElement);
  world.camera = new SimpleCamera(components);

  await components.init();
  scene.setup();
  scene.three.background = new THREE.Color(0x30373a);

  addLights(scene.three);

  const ifcLoader = components.get(IfcLoader);
  await setupIfcLoader(ifcLoader);

  const nextState: ViewerState = {
    components,
    world,
    ifcLoader,
    model: null,
  };

  viewerState = nextState;
  return nextState;
}

async function setupIfcLoader(ifcLoader: IfcLoader) {
  await ifcLoader.setup({
    autoSetWasm: false,
    optionalCategories: [WEBIFC.IFCSPACE],
    wasm: {
      path: "/wasm/",
      absolute: true,
    },
  });
}

const MODEL_BASE_COLOR = 0xd7dbd4;
const SPACE_COLOR = 0xb9c7dd;

function styleModel(model: FragmentsGroup, stats: IfcStats) {
  model.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const lambert = material as THREE.MeshLambertMaterial;
      if (lambert.color) lambert.color.set(MODEL_BASE_COLOR);
    }
  });

  const spaceColor = new THREE.Color(SPACE_COLOR);
  for (const entry of stats.globalIds) {
    if (entry.type !== "IfcSpace") continue;

    const fragmentId = model.keyFragments.get(entry.expressId);
    const fragment = model.items.find((item) => item.id === fragmentId);
    fragment?.setColor(spaceColor, [entry.expressId], true);
  }
}

function addLights(scene: THREE.Scene) {
  const ambient = new THREE.AmbientLight(0xffffff, 0.55);
  const key = new THREE.DirectionalLight(0xffffff, 1.35);
  const fill = new THREE.DirectionalLight(0xc7d7ff, 0.5);

  key.position.set(8, -10, 12);
  fill.position.set(-8, 10, 6);
  scene.add(ambient, key, fill);
}

function fitCameraToObject(world: ViewerWorld, object: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(object);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Number.isFinite(sphere.radius) && sphere.radius > 0 ? sphere.radius : 8;
  const center = sphere.center;
  const offset = radius * 1.45;

  world.camera.controls?.setLookAt?.(
    center.x + offset,
    center.y - offset * 1.15,
    center.z + offset * 0.85,
    center.x,
    center.y,
    center.z,
    true,
  );
}

function renderStats(stats: IfcStats) {
  const summaryItems = [
    ["Schema", stats.schema.join(", ") || "Unknown"],
    ["Storeys", stats.storeyCount],
    ["IfcWallStandardCase", stats.wallStandardCaseCount],
    ["IfcSpace", stats.spaceCount],
    ["Units", stats.units.join(", ") || "None"],
    ["MILLI", stats.hasMilliLengthUnit ? "Declared" : "Missing"],
  ];

  summaryGridElement.innerHTML = summaryItems
    .map(
      ([label, value]) => `
        <div class="metric">
          <span>${escapeHtml(String(label))}</span>
          <strong>${escapeHtml(String(value))}</strong>
        </div>
      `,
    )
    .join("");

  expectationsElement.innerHTML = compareWithGoldenExpectations(stats)
    .map(
      (result) => `
        <div class="expectation ${result.passed ? "pass" : "fail"}">
          <span class="mark">${result.passed ? "✓" : "✗"}</span>
          <span>${escapeHtml(result.label)}</span>
          <small>${escapeHtml(result.actual)} / ${escapeHtml(result.expected)}</small>
        </div>
      `,
    )
    .join("");

  globalListElement.innerHTML =
    stats.globalIds.length > 0
      ? stats.globalIds
          .map(
            (entry) => `
              <div class="global-row">
                <span class="entity">${escapeHtml(entry.type)} #${entry.expressId}</span>
                <code>${escapeHtml(entry.globalId)}</code>
                <span class="name">${escapeHtml(entry.name ?? "-")}</span>
              </div>
            `,
          )
          .join("")
      : `<p class="empty">No GlobalIds found</p>`;
}

function setStatus(message: string, tone: "active" | "ready" | "error" = "active") {
  statusElement.textContent = message;
  statusElement.dataset.tone = tone;
}

function formatError(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function queryRequired<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing element: ${selector}`);
  }
  return element;
}
