const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function fetchWithRetry(url, options = {}, config = {}) {
  const attempts = config.attempts ?? 4;
  const timeoutMs = config.timeoutMs ?? 30_000;
  const baseDelayMs = config.baseDelayMs ?? 500;
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!RETRYABLE_STATUSES.has(response.status)) return response;
      await response.body?.cancel().catch(() => undefined);
      throw new Error(`HTTP ${response.status} ${response.statusText} while fetching ${url}`);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await wait(baseDelayMs * 2 ** (attempt - 1));
    }
  }

  throw lastError;
}
