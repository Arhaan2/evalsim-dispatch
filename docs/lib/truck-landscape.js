// Illustrative scenery around the fleet graph. Only the replay supplies truck
// movements and cargo. All dimensions here are drawing units.
const TAU = Math.PI * 2;
const asPoint = ([x, z]) => ({ x, z });
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const length = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

function sampleRoad(edge, nodes) {
  const origin = nodes.get(edge.from),
    destination = nodes.get(edge.to);
  const vertices = [origin, ...(edge.points || []).map(asPoint), destination].filter(
    (point, i, all) => !i || length(point, all[i - 1]) > 0.001,
  );
  const points = [vertices[0]];
  // Trim and round the survey waypoints. The road drawing and the steering
  // sample this same polyline by arc length, including on the return journey.
  for (let i = 1; i < vertices.length - 1; i++) {
    const a = vertices[i - 1],
      b = vertices[i],
      c = vertices[i + 1];
    const cut = Math.min(10, length(a, b) * 0.25, length(b, c) * 0.25);
    const enter = lerp(b, a, cut / length(a, b)),
      leave = lerp(b, c, cut / length(b, c));
    points.push(enter);
    for (let j = 1; j <= 5; j++) {
      const t = j / 5;
      points.push(lerp(lerp(enter, b, t), lerp(b, leave, t), t));
    }
  }
  points.push(destination);
  const distances = [0];
  for (let i = 1; i < points.length; i++) distances.push(distances[i - 1] + length(points[i - 1], points[i]));
  return { ...edge, points, distances, length: distances.at(-1) };
}

export function roadPose(road, progress) {
  const distance = Math.max(0, Math.min(1, progress)) * road.length;
  let i = 1;
  while (i < road.points.length - 1 && road.distances[i] < distance) i++;
  const a = road.points[i - 1],
    b = road.points[i];
  return {
    ...lerp(a, b, (distance - road.distances[i - 1]) / (road.distances[i] - road.distances[i - 1])),
    angle: Math.atan2(b.x - a.x, b.z - a.z),
  };
}

// Ground features are painted in physical layers; solid faces are sorted by
// camera depth. Bounds are reused when culling a whole building or tree.
function face(target, points, color) {
  let x = 0,
    y = 0,
    z = 0;
  for (const p of points) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  x /= points.length;
  y /= points.length;
  z /= points.length;
  const radius = Math.max(...points.map((p) => Math.hypot(x - p[0], y - p[1], z - p[2])));
  const surface = { points, color, x, y, z, radius };
  target.push(surface);
  return surface;
}

function patch(out, points, color, height = 0) {
  face(
    out,
    points.map(([x, z]) => [x, height, z]),
    color,
  );
}
function rect(out, x, z, w, d, color) {
  patch(
    out,
    [
      [x, z],
      [x + w, z],
      [x + w, z + d],
      [x, z + d],
    ],
    color,
  );
}
function box(out, x, y, z, w, h, d, top, front, side) {
  const a = [x, y + h, z],
    b = [x + w, y + h, z],
    c = [x + w, y + h, z + d],
    e = [x, y + h, z + d];
  face(out, [a, e, c, b], top);
  const facade = face(out, [[x, y, z + d], [x + w, y, z + d], c, e], front);
  face(out, [[x + w, y, z], [x, y, z], a, b], side);
  face(out, [[x + w, y, z + d], [x + w, y, z], b, c], side);
  face(out, [[x, y, z], [x, y, z + d], e, a], front);
  return facade;
}
function radial(out, x, z, y, bottom, top, height, colors, sides = 8) {
  const lid = [];
  for (let i = 0; i < sides; i++) {
    const a = (i * TAU) / sides,
      b = ((i + 1) * TAU) / sides;
    const ax = Math.cos(a),
      az = Math.sin(a),
      bx = Math.cos(b),
      bz = Math.sin(b);
    const upper = [x + top * ax, y + height, z + top * az];
    lid.push(upper);
    face(
      out,
      [
        [x + bottom * ax, y, z + bottom * az],
        [x + bottom * bx, y, z + bottom * bz],
        [x + top * bx, y + height, z + top * bz],
        upper,
      ],
      colors[(i + 1) % colors.length],
    );
  }
  if (top > 0) face(out, lid, colors[0]);
}
function strip(out, a, b, width, color) {
  const l = length(a, b),
    dx = ((b.z - a.z) * width) / (2 * l),
    dz = ((a.x - b.x) * width) / (2 * l);
  patch(
    out,
    [
      [a.x + dx, a.z + dz],
      [b.x + dx, b.z + dz],
      [b.x - dx, b.z - dz],
      [a.x - dx, a.z - dz],
    ],
    color,
  );
}
function traceRoad(out, road, width, color) {
  const left = [],
    right = [];
  for (let i = 0; i < road.points.length; i++) {
    const a = road.points[Math.max(0, i - 1)],
      b = road.points[Math.min(i + 1, road.points.length - 1)],
      p = road.points[i];
    const l = length(a, b),
      dx = ((b.z - a.z) * width) / (2 * l),
      dz = ((a.x - b.x) * width) / (2 * l);
    left.push([p.x + dx, p.z + dz]);
    right.push([p.x - dx, p.z - dz]);
  }
  for (let i = 1; i < left.length; i++) patch(out, [left[i - 1], left[i], right[i], right[i - 1]], color);
}

function container(out, x, z, y, top, front, side) {
  box(out, x, y, z, 11, 3.8, 4.5, top, front, side);
  for (let i = 1; i < 11; i += 2) box(out, x + i, y + 0.35, z + 4.5, 0.18, 3, 0.14, side, side, side);
}
function footprint(out, x, z, w, d, height) {
  const reach = height * 0.47;
  patch(
    out,
    [
      [x, z],
      [x + w, z],
      [x + w + reach, z + reach * 0.68],
      [x + w + reach, z + d + reach * 0.68],
      [x + reach, z + d + reach * 0.68],
      [x, z + d],
    ],
    "rgba(42,63,48,.17)",
  );
}
function warehouse(ground, out, x, z, broad) {
  const w = broad ? 27 : 21,
    d = 14,
    h = 8.5;
  footprint(ground, x, z, w, d, h + 2.8);
  const dockWall = box(out, x, 0, z, w, h, d, "#b7c2ab", "#d7dac4", "#9fad97");
  dockWall.details = [];
  const panel = (xx, yy, width, height, color) =>
    face(
      dockWall.details,
      [
        [xx, yy, z + d],
        [xx + width, yy, z + d],
        [xx + width, yy + height, z + d],
        [xx, yy + height, z + d],
      ],
      color,
    );
  const a = [x - 0.8, h, z - 0.8],
    b = [x + w + 0.8, h, z - 0.8],
    c = [x + w + 0.8, h + 2.8, z + d / 2],
    e = [x - 0.8, h + 2.8, z + d / 2];
  face(out, [a, b, c, e], "#718c80");
  face(out, [e, c, [x + w + 0.8, h, z + d + 0.8], [x - 0.8, h, z + d + 0.8]], "#91aa99");
  face(
    out,
    [
      [x + w, h, z],
      [x + w, h + 2.8, z + d / 2],
      [x + w, h, z + d],
    ],
    "#b2bda5",
  );
  for (let i = 2; i < w - 5; i += 7) {
    panel(x + i, 0.1, 5.1, 5.3, "#536d61");
    for (let y = 1; y < 5; y += 1.05) panel(x + i + 0.28, y, 4.54, 0.13, "#8da193");
    panel(x + i - 0.2, 5.4, 5.5, 0.55, "#bac4ad");
  }
}
function tree(out, x, z, scale) {
  box(out, x - 0.45, 0, z - 0.45, 0.9, 3.5 * scale, 0.9, "#665e46", "#766e51", "#605b44");
  radial(out, x, z, 2.6 * scale, 2.2 * scale, 3.4 * scale, 3.2 * scale, ["#829875", "#718969", "#657e64"], 7);
  radial(out, x, z, 5.8 * scale, 3.4 * scale, 0.85 * scale, 3.1 * scale, ["#93a57f", "#809674", "#748a6b"], 7);
}

export function makeLandscape(network) {
  const nodes = new Map(network.nodes.map((n) => [n.id, n]));
  const roads = network.roads.map((edge) => sampleRoad(edge, nodes));
  const ground = [],
    solids = [],
    labels = [];
  const xmin = Math.min(...network.nodes.map((n) => n.x)),
    xmax = Math.max(...network.nodes.map((n) => n.x));
  const zmin = Math.min(...network.nodes.map((n) => n.z)),
    zmax = Math.max(...network.nodes.map((n) => n.z));
  const harbor = nodes.get("Harbor") || network.nodes[0];
  const coast = (z) => harbor.x - 28 + Math.sin((z - harbor.z) * 0.038) * 4 + Math.sin((z - harbor.z) * 0.013) * 6;
  const noise = (x, z) => {
    const n = Math.sin(x * 123.32 + z * 347.41) * 1378.93;
    return n - Math.floor(n);
  };
  const parcels = ["#bbc5a5", "#c0c9a9", "#b4c0a2", "#c5ccad", "#c9ceb1", "#b8c4a5"];
  for (let x = xmin - 180; x < xmax + 190; x += 53)
    for (let z = zmin - 190; z < zmax + 210; z += 41) {
      const v = noise(x, z);
      rect(ground, x, z, 52, 40, parcels[Math.floor(v * parcels.length)]);
      if (v > 0.66) for (let j = 3; j < 39; j += 5) rect(ground, x + 1, z + j, 49, 0.45, "#adb99a");
    }
  for (let z = zmin - 300; z < zmax + 310; z += 12) {
    const a = coast(z),
      b = coast(z + 12);
    patch(
      ground,
      [
        [a, z],
        [b, z + 12],
        [xmin - 400, z + 12],
        [xmin - 400, z],
      ],
      "#91b7b0",
    );
    patch(
      ground,
      [
        [a, z],
        [b, z + 12],
        [b - 3, z + 12],
        [a - 3, z],
      ],
      "#afc9b8",
    );
    const x = a - 10 - noise(1, z) * 60;
    rect(ground, x, z + 3, 6 + noise(z, 3) * 7, 0.35, "#b8cfc3");
  }
  for (const n of network.nodes) {
    rect(ground, n.x - 38, n.z - 35, 78, 48, "#abb59d");
    rect(ground, n.x - 36, n.z - 32, 72, 43, "#c6c8b3");
    // Incoming Junction roads converge from the northwest. Its loading dock
    // sits on the eastern apron, clear of both road centerlines.
    const dockX = n.x + (n.id === "Junction" ? 5 : -23);
    warehouse(ground, solids, dockX, n.z - 26, n.id === "Harbor");
    labels.push({ x: dockX + 11, y: 12, z: n.z - 19, name: n.name });
    // Marshalling lines are set off from the drivable road.
    for (let j = 0; j < 5; j++) rect(ground, n.x - 31 + j * 5, n.z - 10, 0.35, 5, "#ecedd5");
    if (n.id === "Harbor") {
      footprint(ground, n.x + 5, n.z - 24, 11, 11, 7.6);
      for (const [xx, zz, yy, a, b, c] of [
        [5, -24, 0, "#d39573", "#ab775c", "#865e4d"],
        [6, -17, 0, "#849f92", "#6b897a", "#526f65"],
        [5, -24, 3.8, "#b8c49b", "#8f9e77", "#798967"],
      ])
        container(solids, n.x + xx, n.z + zz, yy, a, b, c);
      const px = n.x - 30,
        pz = n.z - 7;
      footprint(ground, px, pz - 2, 2, 5.4, 19);
      for (const zz of [pz - 2, pz + 2]) box(solids, px, 0, zz, 1.7, 19, 1.4, "#cda674", "#b88c64", "#9e795b");
      box(solids, px - 7, 18.7, pz - 2, 17, 1.6, 5.2, "#e0ba80", "#c29b70", "#a47f60");
      box(solids, px - 5, 11, pz + 0.4, 0.35, 8, 0.35, "#65776b", "#65776b", "#53685e");
    } else if (n.id === "Inland") {
      for (let j = 0; j < 2; j++) {
        const sx = n.x + 7 + j * 8,
          sz = n.z - 23;
        footprint(ground, sx - 2.7, sz - 2.7, 5.4, 5.4, 11);
        radial(solids, sx, sz, 0, 3.7, 3.7, 11, ["#c5cbb6", "#aab9a9", "#98ac9f", "#bac3af"]);
        radial(solids, sx, sz, 11, 3.9, 0.45, 2.8, ["#8fa799", "#a8b7a6", "#859b8f"]);
      }
    } else {
      footprint(ground, n.x + 29, n.z - 8, 4, 4, 15);
      for (const xx of [28, 32])
        for (const zz of [-10, -7]) box(solids, n.x + xx, 0, n.z + zz, 0.8, 12, 0.8, "#889d8e", "#748c7f", "#607969");
      radial(solids, n.x + 30, n.z - 8.5, 10, 2.7, 4, 2.1, ["#7a9487", "#8da295", "#789083"]);
      radial(solids, n.x + 30, n.z - 8.5, 12.1, 4, 3.8, 3.2, ["#aebfad", "#bacab8", "#99ad9d"]);
    }
  }
  for (const road of roads) traceRoad(ground, road, 11.4, "#a9ae97");
  for (const road of roads) traceRoad(ground, road, 8.3, "#69766d");
  for (const road of roads)
    for (let d = 9; d < road.length - 7; d += 8.1)
      strip(ground, roadPose(road, d / road.length), roadPose(road, (d + 2.7) / road.length), 0.4, "#d9d8ac");

  for (let i = 0; i < 390; i++) {
    const x = xmin - 110 + noise(i, 12) * (xmax - xmin + 230),
      z = zmin - 130 + noise(i, 61) * (zmax - zmin + 270);
    if (x < coast(z) + 5 || network.nodes.some((n) => Math.abs(n.x - x) < 44 && Math.abs(n.z - z) < 37)) continue;
    // Keep vegetation outside the road right-of-way so a passing truck is visible.
    let roadside = false;
    for (const road of roads)
      for (let j = 1; j < road.points.length; j++) {
        const a = road.points[j - 1],
          b = road.points[j],
          dx = b.x - a.x,
          dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
        if (Math.hypot(x - a.x - t * dx, z - a.z - t * dz) < 12) roadside = true;
      }
    if (!roadside) {
      const size = 0.62 + noise(i, 7) * 0.46;
      const shadow = [];
      for (let j = 0; j < 8; j++) {
        const angle = (j * TAU) / 8;
        shadow.push([x + (2.4 + 4.1 * Math.cos(angle)) * size, z + (1.4 + 2.25 * Math.sin(angle)) * size]);
      }
      patch(ground, shadow, "rgba(58,78,55,.18)");
      tree(solids, x, z, size);
    }
  }
  return { nodes, roads, ground, solids, labels };
}

// Model coordinates use +z as the nose. Geometry is cached once per load state.
export function makeTruck(loaded) {
  const trailer = [],
    tractor = [];
  box(tractor, -2.4, 1.1, 1.3, 4.8, 1.2, 6.4, "#526659", "#3c5045", "#31473f");
  box(trailer, -2.4, 1.35, -7.8, 4.8, 0.85, 11.1, "#526659", "#3c5045", "#31473f");
  box(trailer, -2.75, 2.2, -8.2, 5.5, 0.65, 11.6, "#bcc5aa", "#798879", "#637569");
  if (loaded) {
    box(trailer, -2.65, 2.9, -7.95, 5.3, 4.1, 10.55, "#e8edc4", "#c8d3a7", "#a6ba94");
    for (let z = -7.45; z < 2.2; z += 1.45)
      for (const x of [-2.72, 2.65]) box(trailer, x, 3.1, z, 0.08, 3.55, 0.13, "#c7d2ac", "#98ad8c", "#93a987");
  } else {
    for (let z = -7.25; z < 3; z += 1.55) box(trailer, -2.65, 2.85, z, 5.3, 0.1, 0.13, "#91a28c", "#738876", "#738876");
  }
  // Tractor, raised cab, sloped windscreen, side glazing and lights.
  box(tractor, -2.6, 1.7, 3.8, 5.2, 2.25, 4.8, "#d9eb76", "#b8d454", "#91b452");
  box(tractor, -2.4, 3.9, 4, 4.8, 2.1, 3.65, "#e4ef95", "#bed758", "#9eb755");
  face(
    tractor,
    [
      [-2.15, 4.15, 7.72],
      [2.15, 4.15, 7.72],
      [2.05, 5.72, 7.67],
      [-2.05, 5.72, 7.67],
    ],
    "#375b51",
  );
  face(
    tractor,
    [
      [-1.8, 4.5, 3.98],
      [1.8, 4.5, 3.98],
      [1.8, 5.64, 3.98],
      [-1.8, 5.64, 3.98],
    ],
    "#52736a",
  );
  for (const x of [-2.42, 2.42])
    face(
      tractor,
      [
        [x, 4.22, 4.55],
        [x, 4.22, 7.28],
        [x, 5.7, 7.13],
        [x, 5.7, 4.55],
      ],
      "#52736a",
    );
  box(tractor, -2.5, 5.93, 3.84, 5, 0.34, 3.91, "#e8f190", "#c8dc75", "#acc765");
  box(tractor, -2.25, 2.08, 8.58, 4.5, 0.5, 0.15, "#b4bd9e", "#526856", "#687f69");
  for (const x of [-2.45, 1.45]) box(tractor, x, 2.63, 8.56, 1, 0.46, 0.15, "#fbf0bd", "#f8efb7", "#c8cca5");
  for (const z of [-6.7, -4.65, 2.8, 6.95])
    for (const side of [-1, 1]) {
      const axle = z < 0 ? trailer : tractor;
      const back = side * 2.13,
        front = side * 2.83,
        hub = side * 2.85;
      const edge = [],
        cap = [];
      for (let i = 0; i < 10; i++) {
        const angle = (i * TAU) / 10,
          next = ((i + 1) * TAU) / 10,
          cy = 1.32,
          radius = 1.25;
        const y = cy + radius * Math.sin(angle),
          zz = z + radius * Math.cos(angle);
        const y2 = cy + radius * Math.sin(next),
          zz2 = z + radius * Math.cos(next);
        face(
          axle,
          [
            [back, y, zz],
            [front, y, zz],
            [front, y2, zz2],
            [back, y2, zz2],
          ],
          "#34473e",
        );
        edge.push([front, y, zz]);
        cap.push([hub, cy + 0.53 * Math.sin(angle), z + 0.53 * Math.cos(angle)]);
      }
      face(axle, edge, "#33483f");
      face(axle, cap, "#9fac96");
    }
  return { tractor, trailer };
}
