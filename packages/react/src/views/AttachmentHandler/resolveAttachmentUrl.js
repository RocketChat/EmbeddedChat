/**
 * Safely resolves an attachment or avatar path against a Rocket.Chat host URL.
 * Preserves host subpaths (e.g. /chat), blocks unsafe schemes (javascript:, data:)
 * and protocol-relative or backslash-prefixed paths (//, /\, \), and strips ASCII
 * control characters before validation.
 */
const resolveAttachmentUrl = (host, rawPath) => {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    return '';
  }

  // Strip ASCII control characters so obfuscated schemes (e.g. java\tscript:) cannot bypass checks
  const trimmedPath = Array.from(rawPath)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join('')
    .trim();
  if (!trimmedPath) {
    return '';
  }

  if (/^(https?:|blob:)/i.test(trimmedPath)) {
    try {
      const parsed = new URL(trimmedPath);
      if (
        parsed.protocol === 'http:' ||
        parsed.protocol === 'https:' ||
        parsed.protocol === 'blob:'
      ) {
        return trimmedPath;
      }
    } catch {
      return '';
    }
    return '';
  }

  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|\/\\|\\)/i.test(trimmedPath)) {
    return '';
  }

  if (typeof host !== 'string' || !host.trim()) {
    return trimmedPath.startsWith('/') ? trimmedPath : `/${trimmedPath}`;
  }

  const normalizedHost = host.trim().replace(/\/+$/, '');
  const normalizedPath = trimmedPath.startsWith('/')
    ? trimmedPath
    : `/${trimmedPath}`;

  try {
    const baseUrl = new URL(normalizedHost);
    const basePath = baseUrl.pathname.replace(/\/+$/, '');
    if (
      basePath &&
      basePath !== '/' &&
      (normalizedPath === basePath || normalizedPath.startsWith(`${basePath}/`))
    ) {
      return `${baseUrl.origin}${normalizedPath}`;
    }
    return `${baseUrl.origin}${basePath}${normalizedPath}`;
  } catch {
    if (
      normalizedHost.startsWith('/') &&
      (normalizedPath === normalizedHost ||
        normalizedPath.startsWith(`${normalizedHost}/`))
    ) {
      return normalizedPath;
    }
    return `${normalizedHost}${normalizedPath}`;
  }
};

export default resolveAttachmentUrl;
