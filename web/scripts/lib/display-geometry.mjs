const DEFAULT_TOLERANCE = 0.00001;

function squaredSegmentDistance(point, start, end) {
  let x = start[0];
  let y = start[1];
  let dx = end[0] - x;
  let dy = end[1] - y;

  if (dx !== 0 || dy !== 0) {
    const position = ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy);
    if (position > 1) {
      x = end[0];
      y = end[1];
    } else if (position > 0) {
      x += dx * position;
      y += dy * position;
    }
  }

  dx = point[0] - x;
  dy = point[1] - y;
  return dx * dx + dy * dy;
}

function simplifyLine(points, squaredTolerance) {
  if (points.length <= 2) return points;

  const markers = new Uint8Array(points.length);
  const stack = [[0, points.length - 1]];
  markers[0] = 1;
  markers[points.length - 1] = 1;

  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let farthestIndex = -1;
    let farthestDistance = squaredTolerance;

    for (let index = first + 1; index < last; index += 1) {
      const distance = squaredSegmentDistance(points[index], points[first], points[last]);
      if (distance > farthestDistance) {
        farthestDistance = distance;
        farthestIndex = index;
      }
    }

    if (farthestIndex !== -1) {
      markers[farthestIndex] = 1;
      stack.push([first, farthestIndex], [farthestIndex, last]);
    }
  }

  return points.filter((_, index) => markers[index] === 1);
}

function simplifyRing(ring, tolerance) {
  if (ring.length <= 5) return ring;

  const openRing = ring.slice(0, -1);
  const start = openRing[0];
  let splitIndex = 1;
  let splitDistance = 0;

  for (let index = 1; index < openRing.length; index += 1) {
    const dx = openRing[index][0] - start[0];
    const dy = openRing[index][1] - start[1];
    const distance = dx * dx + dy * dy;
    if (distance > splitDistance) {
      splitDistance = distance;
      splitIndex = index;
    }
  }

  const squaredTolerance = tolerance * tolerance;
  const firstArc = simplifyLine(openRing.slice(0, splitIndex + 1), squaredTolerance);
  const secondArc = simplifyLine([...openRing.slice(splitIndex), start], squaredTolerance);
  const simplified = [...firstArc.slice(0, -1), ...secondArc]
    .map(([longitude, latitude]) => [Number(longitude.toFixed(6)), Number(latitude.toFixed(6))]);

  return simplified.length >= 4 ? simplified : ring;
}

function simplifyGeometry(geometry, tolerance) {
  const simplifyPolygon = (polygon) => polygon.map((ring) => simplifyRing(ring, tolerance));
  return {
    ...geometry,
    coordinates: geometry.type === "Polygon"
      ? simplifyPolygon(geometry.coordinates)
      : geometry.coordinates.map(simplifyPolygon),
  };
}

export function buildDisplayGeometry(collection, tolerance = DEFAULT_TOLERANCE) {
  return {
    ...collection,
    metadata: {
      ...collection.metadata,
      geometryPurpose: "visualização web simplificada",
      geometryToleranceDegrees: tolerance,
    },
    features: collection.features.map((feature) => ({
      ...feature,
      geometry: simplifyGeometry(feature.geometry, tolerance),
    })),
  };
}
