export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const headers = new Headers();
  if (!["GET", "HEAD", "OPTIONS"].includes(method))
    headers.set("X-Accountable-Request", "1");
  if (data !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/" + path, {
    method,
    signal,
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail
              .map(
                (error) =>
                  `${error.loc?.at(-1)?.replaceAll("_", " ") ?? "Value"}: ${error.msg}`,
              )
              .join(". ")
          : "The request failed. Try again.";
    throw new ApiError(message, response.status);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export function message(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Accountable could not reach the local app. Try again.";
}
