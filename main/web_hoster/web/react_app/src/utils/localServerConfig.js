const LOCAL_SERVER_OVERRIDE_KEY = 'safehaven_local_server_url_v1';
const LOCAL_SERVER_CONFIG_EVENT = 'safehaven:local-server-config-changed';
const DEFAULT_LOCAL_SERVER_PORT = '8081';

export function isLoopbackHost(hostname) {
  const normalized = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  return normalized === 'localhost'
    || normalized === '::1'
    || /^127(?:\.\d{1,3}){3}$/.test(normalized);
}

export function normalizeLocalServerUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  const candidate = trimmed
    .replace(/^wss:/i, 'https:')
    .replace(/^ws:/i, 'http:');

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  if (parsed.protocol === 'http:' && !isLoopbackHost(parsed.hostname)) {
    return null;
  }

  return parsed.origin;
}

function httpOriginToWsUrl(httpOrigin) {
  if (!httpOrigin) return '';
  return httpOrigin
    .replace(/^https:/, 'wss:')
    .replace(/^http:/, 'ws:');
}

function readStoredOverride() {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(LOCAL_SERVER_OVERRIDE_KEY);
    if (!raw) return '';
    return normalizeLocalServerUrl(raw) || '';
  } catch {
    return '';
  }
}

function readRuntimeGlobalUrl() {
  if (typeof window === 'undefined') return '';
  const configured = window.__SAFEHAVEN_CONFIG__?.localServerUrl;
  if (!configured) return '';
  return normalizeLocalServerUrl(configured) || '';
}

function readDevEnvUrl() {
  const envUrl = import.meta.env?.VITE_LOCAL_SERVER_URL || import.meta.env?.VITE_LAN_BRIDGE_URL || '';
  if (!envUrl) return '';
  return normalizeLocalServerUrl(envUrl) || '';
}

function inferSameHostUrl() {
  if (typeof window === 'undefined' || !window.location) return '';
  const { protocol, hostname } = window.location;
  if (!hostname) return '';

  const formattedHost = hostname.includes(':') && !hostname.startsWith('[')
    ? `[${hostname}]`
    : hostname;

  if (protocol === 'https:') {
    return `https://${formattedHost}:${DEFAULT_LOCAL_SERVER_PORT}`;
  }
  if (protocol === 'http:' && isLoopbackHost(hostname)) {
    return `http://${formattedHost}:${DEFAULT_LOCAL_SERVER_PORT}`;
  }
  return '';
}

export function getLocalServerConfig() {
  const storedOverride = readStoredOverride();
  if (storedOverride) {
    return {
      httpBase: storedOverride,
      wsUrl: httpOriginToWsUrl(storedOverride),
      source: 'runtime-override',
      hasOverride: true
    };
  }

  const runtimeGlobal = readRuntimeGlobalUrl();
  if (runtimeGlobal) {
    return {
      httpBase: runtimeGlobal,
      wsUrl: httpOriginToWsUrl(runtimeGlobal),
      source: 'runtime-global',
      hasOverride: false
    };
  }

  const devEnv = readDevEnvUrl();
  if (devEnv) {
    return {
      httpBase: devEnv,
      wsUrl: httpOriginToWsUrl(devEnv),
      source: 'dev-env',
      hasOverride: false
    };
  }

  const sameHost = inferSameHostUrl();
  if (sameHost) {
    return {
      httpBase: sameHost,
      wsUrl: httpOriginToWsUrl(sameHost),
      source: 'same-host',
      hasOverride: false
    };
  }

  return {
    httpBase: '',
    wsUrl: '',
    source: 'unconfigured',
    hasOverride: false
  };
}

export function setLocalServerUrlOverride(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    try {
      window.localStorage.removeItem(LOCAL_SERVER_OVERRIDE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LOCAL_SERVER_CONFIG_EVENT));
    }
    return { ok: true, config: getLocalServerConfig() };
  }

  const normalized = normalizeLocalServerUrl(trimmed);
  if (!normalized) {
    return {
      ok: false,
      error: 'Enter a valid https:// local server URL (http:// is allowed only for localhost or 127.0.0.1).'
    };
  }

  try {
    window.localStorage.setItem(LOCAL_SERVER_OVERRIDE_KEY, normalized);
  } catch {
    return {
      ok: false,
      error: 'Unable to save the local server URL in browser storage.'
    };
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_SERVER_CONFIG_EVENT));
  }
  return { ok: true, config: getLocalServerConfig() };
}

export function subscribeLocalServerConfig(callback) {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = () => callback(getLocalServerConfig());
  const handleStorage = (event) => {
    if (event.key === LOCAL_SERVER_OVERRIDE_KEY) {
      callback(getLocalServerConfig());
    }
  };
  window.addEventListener(LOCAL_SERVER_CONFIG_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(LOCAL_SERVER_CONFIG_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}
