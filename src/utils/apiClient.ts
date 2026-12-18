export class ApiRequestError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

export async function postJson<TResponse>(
  url: string,
  payload: unknown,
  timeoutMs = 65000
): Promise<TResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiRequestError(
        "The AI request timed out before the server responded. Please try again.",
        504
      );
    }
    throw new ApiRequestError(
      err instanceof Error
        ? `Network error reaching backend (${err.message}).`
        : "Network error reaching backend.",
      0
    );
  } finally {
    clearTimeout(timer);
  }

  const rawText = await response.text();
  const trimmed = rawText.trim();
  const contentType = response.headers.get("content-type") ?? "";
  const looksLikeHtml =
    trimmed.startsWith("<") || contentType.toLowerCase().includes("text/html");

  if (looksLikeHtml) {
    if (response.status === 502 || response.status === 504) {
      throw new ApiRequestError(
        `Backend gateway timeout or unavailable (HTTP ${response.status}). Please retry in a moment.`,
        response.status
      );
    }
    if (response.status === 404) {
      throw new ApiRequestError(
        `API route not found (${url}). Verify the Express backend server is running.`,
        404
      );
    }
    throw new ApiRequestError(
      `Received an HTML error page instead of JSON (HTTP ${response.status}).`,
      response.status || 502
    );
  }

  if (!trimmed) {
    throw new ApiRequestError(
      `Server returned an empty response (HTTP ${response.status}).`,
      response.status
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new ApiRequestError(
      `Server returned invalid JSON (HTTP ${response.status}): ${trimmed.slice(0, 140)}`,
      response.status
    );
  }

  if (!response.ok) {
    const errObj = parsed as { error?: string; message?: string } | null;
    const msg =
      errObj?.error ||
      errObj?.message ||
      `Request failed with status ${response.status}.`;
    throw new ApiRequestError(msg, response.status);
  }

  return parsed as TResponse;
}
