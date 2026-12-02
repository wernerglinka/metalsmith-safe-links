import * as cheerio from 'cheerio';
import { extname } from 'node:path';
import { absoluteUrlSelector, urlSelectors, srcsetSelectors } from '../config/selectors.js';
import { rewriteSrcset, rewriteUrl } from '../utils/url.js';
import { processUrlElement } from './url-processor.js';
import { processElementStyle } from './style-processor.js';

/**
 * Check if a file is an HTML file
 * @param {string} filePath - Path to check
 * @returns {boolean} True if file is HTML
 */
export const isHTMLFile = (filePath) => /\.html$|\.htm$/i.test(extname(filePath));

/**
 * Process a single HTML file
 * @param {string} file - File path
 * @param {Object} fileData - File data object
 * @param {Object} params - Processing parameters
 * @param {Set} params.hostnames - Set of local hostnames
 * @param {Object} params.opts - Plugin options
 * @param {Function} params.debug - Debug function
 * @returns {Object} Processing statistics
 */
export const processHTMLFile = (file, fileData, { hostnames, opts, debug }) => {
  // Validate file contents before processing
  if (!fileData.contents || !Buffer.isBuffer(fileData.contents)) {
    debug(`Skipping ${file}: invalid or missing file contents`);
    return {
      linkCount: 0,
      localLinkCount: 0,
      externalLinkCount: 0,
      styleCount: 0,
      localStyleCount: 0,
      externalStyleCount: 0
    };
  }

  const contents = fileData.contents.toString();

  // Load content into cheerio
  const $ = cheerio.load(contents, {
    decodeEntities: false
  });

  // Process all elements with URL attributes
  let linkCount = 0;
  let localLinkCount = 0;
  let externalLinkCount = 0;
  let styleCount = 0;
  let localStyleCount = 0;
  let externalStyleCount = 0;

  // Process each selector type
  urlSelectors.forEach(({ selector, attr, isAnchor }) => {
    $(selector).each(function () {
      const element = $(this);
      const elementAttributes = element[0].attribs;
      const url = elementAttributes[attr];

      if (!url || typeof url !== 'string') {
        return;
      }

      linkCount++;

      // Process the URL element
      const { localCount, externalCount } = processUrlElement({
        element,
        attr,
        url,
        isAnchor,
        keepAbsolute: element.is(absoluteUrlSelector),
        hostnames,
        opts,
        debug
      });
      localLinkCount += localCount;
      externalLinkCount += externalCount;
    });
  });

  // Process image candidate lists (srcset). Each candidate URL is rewritten
  // like a single URL; the descriptors are kept.
  srcsetSelectors.forEach(({ selector, attr }) => {
    $(selector).each(function () {
      const element = $(this);
      const srcset = element.attr(attr);
      let localInSet = 0;

      const updated = rewriteSrcset(srcset, (url) => {
        const result = rewriteUrl(url, hostnames, opts.basePath);
        if (result.kind === 'local') {
          localInSet++;
        }
        return result.url;
      });

      if (updated !== srcset) {
        debug('Converting %s: %s to %s', attr, srcset, updated);
        element.attr(attr, updated);
        linkCount += localInSet;
        localLinkCount += localInSet;
      }
    });
  });

  // Process inline styles on all elements with style attributes
  $('[style]').each(function () {
    const element = $(this);
    const { localCount, externalCount, processed } = processElementStyle({ element, hostnames, opts, debug });

    if (processed) {
      styleCount++;
      localStyleCount += localCount;
      externalStyleCount += externalCount;
    }
  });

  // Save statistics
  debug(
    `File ${file}: processed ${linkCount} links (${localLinkCount} local, ${externalLinkCount} external), ${styleCount} inline styles (${localStyleCount} local, ${externalStyleCount} external)`
  );

  // Update file contents only when something was rewritten, so that files
  // without any matching URL are not re-serialized
  if (localLinkCount + externalLinkCount + localStyleCount > 0) {
    fileData.contents = Buffer.from($.html());
  }

  return {
    linkCount,
    localLinkCount,
    externalLinkCount,
    styleCount,
    localStyleCount,
    externalStyleCount
  };
};
