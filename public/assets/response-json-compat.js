// The Neon auth SDK uses the static Response.json() factory for cached
// sessions. Older Chromium releases support Response#json() but not that
// factory. Provide it before initializing the SDK, without replacing any
// native implementation or altering request/authentication behavior.
export function ensureResponseJson(ResponseCtor = globalThis.Response, HeadersCtor = globalThis.Headers) {
  if (typeof ResponseCtor !== 'function' || typeof ResponseCtor.json === 'function') return;
  Object.defineProperty(ResponseCtor, 'json', {
    configurable: true,
    writable: true,
    value(data, init = {}) {
      const body = JSON.stringify(data);
      if (body === undefined) throw new TypeError('Value is not JSON serializable');
      const headers = new HeadersCtor(init?.headers);
      if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
      return new ResponseCtor(body, { ...init, headers });
    },
  });
}
