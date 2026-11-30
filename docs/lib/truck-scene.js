import { makeLandscape, makeTruck, roadPose } from "./truck-landscape.js";

const NEAR = 6;
const clamp = (n) => Math.max(0, Math.min(1, n));
const smooth = (t) => t * t * (3 - 2 * t);
const truckModels = new Map();

function resolveLeg(land, from, to) {
  if (from === to) return null;
  const road = land.roads.find((r) => (r.from === from && r.to === to) || (r.from === to && r.to === from));
  return road ? { road, forward: road.from === from } : null;
}
function poseOn(leg, progress, loaded) {
  const t = leg.forward ? clamp(progress) : 1 - clamp(progress);
  const pose = roadPose(leg.road, t);
  const direction = leg.forward ? 1 : -1;
  const angle = pose.angle + (leg.forward ? 0 : Math.PI);
  // The tractor steers into the bend before the rear axle of the trailer.
  const rear = roadPose(leg.road, t - (direction * 8) / leg.road.length);
  const trailerAngle =
    Math.hypot(pose.x - rear.x, pose.z - rear.z) > 0.01 ? Math.atan2(pose.x - rear.x, pose.z - rear.z) : angle;
  return { ...pose, angle, trailerAngle, road: leg.road, t, loaded };
}

// Fixed azimuth keeps north and the three depots consistent across the replay.
// Eye and target move together with the truck. Foreground and background
// features have genuine perspective parallax, including while rewinding.
function camera(pose, width, height) {
  const ex = 0.545,
    ey = 0.505,
    ez = Math.sqrt(1 - ex * ex - ey * ey),
    planar = Math.hypot(ex, ez);
  const distance = width < 430 ? 73 : 84;
  const rightX = ez / planar,
    rightZ = -ex / planar;
  return {
    x: pose.x + distance * ex,
    y: distance * ey,
    z: pose.z + distance * ez,
    ex,
    ey,
    ez,
    rightX,
    rightZ,
    upX: (-ey * ex) / planar,
    upY: planar,
    upZ: (-ey * ez) / planar,
    focal: height * 1.43,
    cx: width * 0.5,
    cy: height * 0.6,
    width,
    height,
  };
}
function view(cam, x, y, z) {
  const dx = x - cam.x,
    dy = y - cam.y,
    dz = z - cam.z;
  return [
    dx * cam.rightX + dz * cam.rightZ,
    dx * cam.upX + dy * cam.upY + dz * cam.upZ,
    -(dx * cam.ex + dy * cam.ey + dz * cam.ez),
  ];
}
function nearClip(vertices) {
  const result = [];
  let last = vertices.at(-1);
  for (const current of vertices) {
    if (last[2] >= NEAR !== current[2] >= NEAR) {
      const t = (NEAR - last[2]) / (current[2] - last[2]);
      result.push([last[0] + (current[0] - last[0]) * t, last[1] + (current[1] - last[1]) * t, NEAR]);
    }
    if (current[2] >= NEAR) result.push(current);
    last = current;
  }
  return result;
}
function visible(cam, face, cx, cy, cz) {
  const [x, y, depth] = view(cam, cx, cy, cz),
    r = face.radius;
  if (depth + r < NEAR) return false;
  const plane = Math.max(NEAR, depth + r);
  return (
    x + r > (-cam.cx * plane) / cam.focal &&
    x - r < ((cam.width - cam.cx) * plane) / cam.focal &&
    y + r > (-(cam.height - cam.cy) * plane) / cam.focal &&
    y - r < (cam.cy * plane) / cam.focal
  );
}
function drawFace(ctx, cam, points, color) {
  let vertices = points.map((p) => view(cam, p[0], p[1], p[2]));
  if (vertices.some((v) => v[2] < NEAR)) vertices = nearClip(vertices);
  if (vertices.length < 3) return;
  ctx.beginPath();
  for (let i = 0; i < vertices.length; i++) {
    const v = vertices[i],
      k = cam.focal / v[2],
      x = cam.cx + v[0] * k,
      y = cam.cy - v[1] * k;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function shadow(ctx, cam, pose) {
  const points = [],
    s = Math.sin(pose.angle),
    c = Math.cos(pose.angle);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      u = Math.cos(a) * 4,
      v = Math.sin(a) * 9.8;
    points.push([pose.x + u * c + v * s + 1.4, 0.02, pose.z - u * s + v * c + 1.15]);
  }
  drawFace(ctx, cam, points, "rgba(35, 56, 43, .21)");
}
function placeTruck(point, pose, s, c) {
  return [pose.x + point[0] * c + point[2] * s, point[1], pose.z - point[0] * s + point[2] * c];
}
function drawLabels(ctx, cam, land, pose) {
  ctx.font = "600 12px system-ui, sans-serif";
  for (const label of land.labels) {
    if (Math.hypot(pose.x - label.x, pose.z - label.z) > 70) continue;
    const [vx, vy, depth] = view(cam, label.x, label.y, label.z);
    if (depth <= NEAR) continue;
    const x = cam.cx + (vx * cam.focal) / depth,
      y = cam.cy - (vy * cam.focal) / depth;
    const w = ctx.measureText(label.name).width + 18;
    if (x < 5 + w / 2 || x > cam.width - 5 - w / 2 || y < 30 || y > cam.height - 12) continue;
    ctx.fillStyle = "#29493f";
    ctx.fillRect(x - 0.75, y - 13, 1.5, 13);
    ctx.fillRect(x - w / 2, y - 31, w, 20);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f6f5e7";
    ctx.fillText(label.name, x, y - 21);
  }
}

function drawWorld(ctx, land, pose, width, height) {
  const cam = camera(pose, width, height);
  ctx.fillStyle = "#c0c9ac";
  ctx.fillRect(0, 0, width, height);
  for (const f of land.ground) if (visible(cam, f, f.x, f.y, f.z)) drawFace(ctx, cam, f.points, f.color);
  shadow(ctx, cam, pose);
  const queue = [];
  for (const f of land.solids) {
    if (visible(cam, f, f.x, f.y, f.z))
      queue.push({ points: f.points, color: f.color, details: f.details, depth: view(cam, f.x, f.y, f.z)[2] });
  }
  const loaded = Boolean(pose.loaded);
  if (!truckModels.has(loaded)) truckModels.set(loaded, makeTruck(loaded));
  const s = Math.sin(pose.angle),
    c = Math.cos(pose.angle);
  const model = truckModels.get(loaded);
  const tailSin = Math.sin(pose.trailerAngle),
    tailCos = Math.cos(pose.trailerAngle);
  // Both sections meet at the fifth wheel, 3.2 units ahead of the model origin.
  const pivot = { x: pose.x + 3.2 * (s - tailSin), z: pose.z + 3.2 * (c - tailCos) };
  function addSection(section, anchor, sin, cos) {
    for (const f of section) {
      const [x, y, z] = placeTruck([f.x, f.y, f.z], anchor, sin, cos);
      queue.push({
        points: f.points.map((p) => placeTruck(p, anchor, sin, cos)),
        color: f.color,
        depth: view(cam, x, y, z)[2],
      });
    }
  }
  addSection(model.tractor, pose, s, c);
  addSection(model.trailer, pivot, tailSin, tailCos);
  queue.sort((a, b) => b.depth - a.depth);
  for (const item of queue) {
    drawFace(ctx, cam, item.points, item.color);
    // Doors and their shutters share the wall's projection and occlusion.
    if (item.details) for (const inset of item.details) drawFace(ctx, cam, inset.points, inset.color);
  }
  drawLabels(ctx, cam, land, pose);
}

const landscapeCache = new WeakMap();
export function createTruckScene(canvas, network) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return null;
  if (!landscapeCache.has(network)) landscapeCache.set(network, makeLandscape(network));
  const land = landscapeCache.get(network),
    reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let pose = null,
    goal = null,
    run = null,
    raf = 0,
    width = 0,
    height = 0,
    visibleOnPage = true,
    disposed = false;
  function paint() {
    if (!pose || !width || !height || disposed || !visibleOnPage || document.hidden) return;
    drawWorld(ctx, land, pose, width, height);
  }
  function resize() {
    if (disposed) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, devicePixelRatio || 1),
      w = Math.round(width * ratio),
      h = Math.round(height * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    paint();
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    run = null;
  }
  function settle() {
    stop();
    pose = goal;
    canvas.dataset.motion = "settled";
    paint();
  }
  function tick(now) {
    raf = 0;
    if (!run || disposed) return;
    const t = clamp((now - run.time) / run.duration);
    if (t >= 1) {
      settle();
      return;
    }
    pose = poseOn(run.leg, run.start + (run.end - run.start) * smooth(t), run.loaded);
    paint();
    raf = requestAnimationFrame(tick);
  }
  function show(frame, { travel } = {}) {
    if (disposed || !frame) return;
    const from = land.nodes.get(frame.from),
      to = land.nodes.get(frame.to);
    if (!from || !to) {
      stop();
      return;
    }
    const route = resolveLeg(land, frame.from, frame.to);
    const former = goal;
    goal = route
      ? poseOn(route, frame.progress ?? 1, frame.loaded)
      : { x: to.x, z: to.z, angle: Math.PI / 2, trailerAngle: Math.PI / 2, road: null, t: 0, loaded: frame.loaded };
    const leg = travel && resolveLeg(land, travel.from, travel.to);
    if (!leg || !pose || reduced.matches || document.hidden || !visibleOnPage) {
      settle();
      return;
    }
    let start = clamp(travel.start),
      end = clamp(travel.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      settle();
      return;
    }
    // A reversal of the current leg begins at the visible position. A rapid
    // selection of a different leg starts at its actual recorded endpoint.
    if (run && pose.road === leg.road) start = leg.forward ? pose.t : 1 - pose.t;
    const loaded = travel.loaded ?? (end < start ? former?.loaded : frame.loaded);
    const distance = leg.road.length * Math.abs(end - start);
    if (distance < 0.01) {
      settle();
      return;
    }
    stop();
    run = {
      leg,
      start,
      end,
      loaded,
      time: performance.now(),
      duration: Math.min(1750, Math.max(320, 320 + distance * 4.4)),
    };
    pose = poseOn(leg, start, loaded);
    canvas.dataset.motion = "moving";
    paint();
    raf = requestAnimationFrame(tick);
  }
  function preferences() {
    if (reduced.matches || document.hidden) settle();
    else paint();
  }
  const sizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  sizeObserver?.observe(canvas);
  if (!sizeObserver) window.addEventListener("resize", resize);
  const viewportObserver =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver(([entry]) => {
          visibleOnPage = entry.isIntersecting;
          if (!visibleOnPage) settle();
          else paint();
        })
      : null;
  viewportObserver?.observe(canvas);
  document.addEventListener("visibilitychange", preferences);
  reduced.addEventListener("change", preferences);
  resize();
  return {
    show,
    destroy() {
      disposed = true;
      stop();
      sizeObserver?.disconnect();
      viewportObserver?.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", preferences);
      reduced.removeEventListener("change", preferences);
    },
  };
}
