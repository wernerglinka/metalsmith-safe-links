import { rewriteUrl, splitAbsoluteUrl } from '../utils/url.js';

/**
 * Check if URL should be skipped (special link types for anchors)
 * @param {string} url - URL to check
 * @param {boolean} isAnchor - Whether this is an anchor element
 * @returns {boolean} True if URL should be skipped
 */
export const shouldSkipUrl = (url, isAnchor) => {
  return isAnchor && (url.startsWith('#') || url.startsWith('mailto:') || url.startsWith('tel:'));
};

/**
 * Add the tokens that make a target="_blank" link safe to a rel value,
 * keeping the tokens that are already there (nofollow, sponsored, ...)
 * @param {string} [rel] - Existing rel attribute value
 * @returns {string} The merged rel value
 */
export const mergeRel = (rel) => {
  const tokens = (rel || '').split(/\s+/).filter(Boolean);
  for (const token of ['noopener', 'noreferrer']) {
    if (!tokens.some((existing) => existing.toLowerCase() === token)) {
      tokens.push(token);
    }
  }
  return tokens.join(' ');
};

/**
 * Process a single URL element
 * @param {Object} params - Processing parameters
 * @param {Object} params.element - Cheerio element
 * @param {string} params.attr - Attribute name (href, src, etc.)
 * @param {string} params.url - URL to process
 * @param {boolean} params.isAnchor - Whether this is an anchor element
 * @param {boolean} [params.keepAbsolute] - Whether an absolute URL in this element stays as written
 * @param {Set} params.hostnames - Set of local hostnames
 * @param {Object} params.opts - Plugin options
 * @param {Function} params.debug - Debug function
 * @returns {{localCount: number, externalCount: number}} Processing stats
 */
export const processUrlElement = ({ element, attr, url, isAnchor, keepAbsolute = false, hostnames, opts, debug }) => {
  // Skip handling of special link types (only for anchors)
  if (shouldSkipUrl(url, isAnchor)) {
    debug('Skipping special link: %s', url);
    return { localCount: 0, externalCount: 0 };
  }

  // Crawlers read these URLs and need them absolute
  if (keepAbsolute && splitAbsoluteUrl(url)) {
    debug('Keeping absolute URL for crawlers: %s', url);
    return { localCount: 0, externalCount: 0 };
  }

  const result = rewriteUrl(url, hostnames, opts.basePath);

  if (result.kind === 'local') {
    debug('Converting local %s: %s to %s', attr, url, result.url);
    element.attr(attr, result.url);
    return { localCount: 1, externalCount: 0 };
  }

  if (result.kind === 'external' && isAnchor) {
    // Add target and rel to external anchor links only
    debug('Adding target and rel to external link: %s', url);
    element.attr('target', '_blank');
    element.attr('rel', mergeRel(element.attr('rel')));
    return { localCount: 0, externalCount: 1 };
  }

  return { localCount: 0, externalCount: 0 };
};
