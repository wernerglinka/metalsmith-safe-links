/**
 * URL helpers shared by the attribute and the style processors
 */

const ABSOLUTE_URL = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i;

/**
 * Split an absolute URL into its hostname and everything after the authority.
 *
 * The rest (path, query and hash) is cut from the original string, so it is
 * returned exactly as the author wrote it. Only the hostname goes through the
 * WHATWG URL parser, which lower-cases it and drops credentials and port.
 *
 * @param {string} url - The URL to split
 * @returns {{hostname: string, rest: string}|null} Null when the URL has no scheme and authority
 */
export const splitAbsoluteUrl = (url) => {
  const match = url.match(ABSOLUTE_URL);
  if (!match || !URL.canParse(url)) {
    return null;
  }

  const { hostname } = new URL(url);
  if (!hostname) {
    return null;
  }

  const rest = url.slice(match[0].length);
  return { hostname, rest: rest.startsWith('/') ? rest : `/${rest}` };
};

/**
 * Whether a URL is root-relative: it starts with one slash, not two
 * @param {string} url - The URL to check
 * @returns {boolean} True for /path, false for //host/path and everything else
 */
export const isRootRelative = (url) => url.startsWith('/') && !url.startsWith('//');

/**
 * Put the base path in front of a root-relative path
 * @param {string} basePath - Normalized base path, without slashes at either end; may be empty
 * @param {string} path - Root-relative path
 * @returns {string} The path below the base path
 */
export const withBasePath = (basePath, path) => (basePath ? `/${basePath}${path}` : path);

/**
 * Rewrite one URL: strip the origin of a local absolute URL and put the base
 * path in front of the result and of root-relative URLs.
 *
 * @param {string} url - The URL as written
 * @param {Set<string>} hostnames - Hostnames considered local
 * @param {string} basePath - Normalized base path; may be empty
 * @returns {{url: string, kind: 'local'|'external'|'other'}} The new URL and what the original was
 */
export const rewriteUrl = (url, hostnames, basePath) => {
  if (isRootRelative(url)) {
    return { url: withBasePath(basePath, url), kind: basePath ? 'local' : 'other' };
  }

  const parts = splitAbsoluteUrl(url);
  if (!parts) {
    return { url, kind: 'other' };
  }

  if (hostnames.has(parts.hostname)) {
    return { url: withBasePath(basePath, parts.rest), kind: 'local' };
  }

  return { url, kind: 'external' };
};

/**
 * Rewrite every URL of a srcset value, keeping the descriptors.
 *
 * Follows the candidate grammar of the HTML standard: a URL is a run of
 * non-whitespace characters, so a comma inside a URL (as in image service
 * paths) does not end the candidate; a comma at the end of the URL or after
 * the descriptor does.
 *
 * @param {string} srcset - The attribute value
 * @param {function(string): string} rewrite - Maps one URL to its replacement
 * @returns {string} The rewritten value; unchanged when no URL changed
 */
export const rewriteSrcset = (srcset, rewrite) => {
  const candidates = [];
  let changed = false;
  let position = 0;

  while (position < srcset.length) {
    // Skip whitespace and commas between candidates
    while (position < srcset.length && /[\s,]/.test(srcset[position])) {
      position++;
    }
    if (position >= srcset.length) {
      break;
    }

    let end = position;
    while (end < srcset.length && !/\s/.test(srcset[end])) {
      end++;
    }
    let url = srcset.slice(position, end);
    position = end;

    let descriptor = '';
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
    } else {
      const comma = srcset.indexOf(',', position);
      const stop = comma === -1 ? srcset.length : comma;
      descriptor = srcset.slice(position, stop).trim();
      position = stop;
    }

    const newUrl = rewrite(url);
    changed = changed || newUrl !== url;
    candidates.push(descriptor ? `${newUrl} ${descriptor}` : newUrl);
  }

  return changed ? candidates.join(', ') : srcset;
};
