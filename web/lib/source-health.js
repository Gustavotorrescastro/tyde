export function recifeTimestamp(value) {
  const match = String(value ?? "").match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]}T${match[2]}-03:00` : null;
}

export function isRecentObservation(observedAt, maxAgeMs, now = Date.now()) {
  const age = now - Date.parse(observedAt);
  return Number.isFinite(age) && age >= -5 * 60_000 && age <= maxAgeMs;
}

export function latestSedecResource(resources) {
  return (Array.isArray(resources) ? resources : [])
    .filter((resource) => resource.name === "Sedec Solicitações Tempo Real" && resource.id)
    .sort((left, right) => String(right.created ?? "").localeCompare(String(left.created ?? "")))[0];
}
