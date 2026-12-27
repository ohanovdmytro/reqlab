export const MAX_HEADER_SIZE = 1024 * 1024; // 1 MB: request metadata travels in a header
export const MAX_REQUEST_BODY = 100 * 1024 * 1024; // 100 MB outgoing body
export const MAX_RESPONSE_BODY = 50 * 1024 * 1024; // 50 MB decoded response body
export const MAX_REDIRECTS = 10;
export const DEFAULT_TIMEOUT_MS = 30000;
