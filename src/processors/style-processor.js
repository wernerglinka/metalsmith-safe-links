import { rewriteUrl } from '../utils/url.js';

/**
 * Regular expression to match CSS url() functions
 * Matches: url(value), url('value'), url("value")
 * Captures the full content including spaces and quotes
 */
const CSS_URL_REGEX = /url\((\s*)(['"]?)([^'")]+)\2(\s*)\)/gi;

/**
 * Check if a CSS URL should be skipped (special URLs)
 * @param {string} url - The URL to check
 * @returns {boolean} True if URL should be skipped
 */
const shouldSkipCssUrl = (url) => {
  return url.startsWith('data:') || url.startsWith('#');
};

/**
 * Process URLs within CSS url() functions in style attributes
 * @param {string} styleValue - The style attribute value
 * @param {Set} hostnames - Set of local hostnames
 * @param {Object} opts - Plugin options
 * @param {Function} debug - Debug function
 * @returns {Object} Processing result with updated style and statistics
 */
export const processStyleUrls = (styleValue, hostnames, opts, debug) => {
  if (!styleValue || typeof styleValue !== 'string') {
    return {
      updatedStyle: styleValue,
      localCount: 0,
      externalCount: 0,
      processed: false
    };
  }

  let localCount = 0;
  let externalCount = 0;

  // Process all url() functions in the style
  const updatedStyle = styleValue.replace(CSS_URL_REGEX, (match, leadingSpace, quote, url, trailingSpace) => {
    // Skip data URLs, hash fragments, and other special URLs
    if (shouldSkipCssUrl(url)) {
      debug('Skipping special CSS URL: %s', url);
      return match;
    }

    const result = rewriteUrl(url, hostnames, opts.basePath);

    if (result.kind === 'external') {
      // External URLs in CSS are counted and left as they are
      debug('Found external CSS url: %s', url);
      externalCount++;
      return match;
    }

    if (result.kind !== 'local') {
      return match;
    }

    debug('Converting local CSS url: %s to %s', url, result.url);
    localCount++;
    return `url(${leadingSpace}${quote}${result.url}${quote}${trailingSpace})`;
  });

  return {
    updatedStyle,
    localCount,
    externalCount,
    processed: localCount > 0
  };
};

/**
 * Process style attribute on an element
 * @param {Object} params - Processing parameters
 * @param {Object} params.element - Cheerio element
 * @param {Set} params.hostnames - Set of local hostnames
 * @param {Object} params.opts - Plugin options
 * @param {Function} params.debug - Debug function
 * @returns {Object} Processing statistics
 */
export const processElementStyle = ({ element, hostnames, opts, debug }) => {
  const styleValue = element.attr('style');

  if (!styleValue) {
    return { localCount: 0, externalCount: 0, processed: false };
  }

  const result = processStyleUrls(styleValue, hostnames, opts, debug);

  if (result.processed) {
    element.attr('style', result.updatedStyle);
  }

  return {
    localCount: result.localCount,
    externalCount: result.externalCount,
    processed: result.processed
  };
};
