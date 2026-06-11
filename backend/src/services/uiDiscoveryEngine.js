import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs-extra';
import logger from '../utils/logger.js';
import { emitAgentStatus, emitRoutesDiscovered } from '../utils/socketManager.js';

const DEFAULT_TIMEOUT = 15_000;
const MAX_DEPTH = 3;
const MAX_ROUTES = 50;

let _browser = null;
let _sessionId = null;

function log(level, message) {
  // logger already emits log:entry socket event when _sessionId is set
  logger[level](message, _sessionId);
}

// ─── Browser Lifecycle ────────────────────────────────────────────────────────

export async function launchBrowser(sessionId = null) {
  _sessionId = sessionId;
  if (_browser) await closeBrowser();

  log('info', 'Launching Playwright Chromium browser...');
  _browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1280,800',
    ],
  });
  log('info', 'Browser launched successfully');
  return _browser;
}

export async function closeBrowser() {
  if (_browser) {
    await _browser.close().catch(() => {});
    _browser = null;
    log('info', 'Browser closed');
  }
}

export function getBrowser() {
  if (!_browser) throw new Error('Browser not launched. Call launchBrowser() first.');
  return _browser;
}

async function newPage(context = null) {
  const ctx = context || (await _browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Sentinel-X QA Bot) AppleWebKit/537.36',
    ignoreHTTPSErrors: true,
  }));
  return ctx.newPage();
}

// ─── Route Discovery ──────────────────────────────────────────────────────────

/**
 * Crawl the app starting from baseUrl, discover all navigable routes.
 */
export async function discoverRoutes(baseUrl, sessionId = null) {
  _sessionId = sessionId || _sessionId;
  log('info', `Starting route discovery from ${baseUrl}`);
  emitAgentStatus(sessionId, 'Discovering application routes...', 'thinking');

  const visited = new Set();
  const routes = new Set(['/']);
  const queue = [baseUrl];
  visited.add(baseUrl);

  const context = await _browser.newContext({
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: true,
  });

  try {
    while (queue.length > 0 && routes.size < MAX_ROUTES) {
      const url = queue.shift();
      const page = await context.newPage();

      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
        await page.waitForTimeout(500);

        // Extract all internal links
        const links = await page.evaluate((base) => {
          const anchors = Array.from(document.querySelectorAll('a[href]'));
          return anchors
            .map((a) => {
              try {
                const href = new URL(a.href, base);
                if (href.origin === new URL(base).origin) {
                  return href.pathname + href.search;
                }
              } catch {
                // ignore
              }
              return null;
            })
            .filter(Boolean);
        }, baseUrl);

        for (const link of links) {
          const normalized = link.split('?')[0].replace(/\/$/, '') || '/';
          if (!routes.has(normalized)) {
            routes.add(normalized);
            const fullUrl = new URL(normalized, baseUrl).href;
            if (!visited.has(fullUrl)) {
              visited.add(fullUrl);
              queue.push(fullUrl);
            }
          }
        }

        // Also look for router-link, data-href, etc.
        const dataLinks = await page.evaluate(() => {
          const elements = Array.from(document.querySelectorAll('[data-href], [routerlink], [to]'));
          return elements.map((el) => el.getAttribute('data-href') || el.getAttribute('routerlink') || el.getAttribute('to')).filter(Boolean);
        });

        for (const link of dataLinks) {
          if (link.startsWith('/') && !routes.has(link)) {
            routes.add(link);
          }
        }

        log('info', `Discovered ${routes.size} routes so far...`);
      } catch (err) {
        log('warn', `Failed to crawl ${url}: ${err.message}`);
      } finally {
        await page.close().catch(() => {});
      }
    }
  } finally {
    await context.close().catch(() => {});
  }

  const routeList = [...routes];
  log('info', `Route discovery complete: found ${routeList.length} routes`);
  emitRoutesDiscovered(sessionId, routeList);
  return routeList;
}

// ─── Component Detection ──────────────────────────────────────────────────────

/**
 * Analyze page DOM for interactive components.
 */
export async function detectComponents(page) {
  return page.evaluate(() => {
    const forms = Array.from(document.querySelectorAll('form')).map((form) => ({
      id: form.id || null,
      action: form.action || null,
      method: form.method || 'GET',
      inputs: Array.from(form.querySelectorAll('input, select, textarea')).map((el) => ({
        type: el.type || el.tagName.toLowerCase(),
        name: el.name || el.id || null,
        placeholder: el.placeholder || null,
        required: el.required,
      })),
      submitButton: form.querySelector('[type="submit"], button')?.textContent?.trim() || null,
    }));

    const CTA_RE = /add\s+to\s+(cart|bag|basket)|buy\s+now|purchase|checkout|place\s+order|order\s+now|pay\s+now/i;

    const buttons = Array.from(document.querySelectorAll('button, [role="button"], input[type="button"]')).map((el) => {
      const text = el.textContent?.trim() || '';
      const ariaLabel = el.getAttribute('aria-label') || '';
      const disabled = el.disabled === true || el.hasAttribute('disabled');
      return {
        text,
        type: el.type || 'button',
        disabled,
        ariaLabel,
        isCTA: CTA_RE.test(text) || CTA_RE.test(ariaLabel),
        disabledCTA: disabled && (CTA_RE.test(text) || CTA_RE.test(ariaLabel)),
      };
    }).slice(0, 30);

    // Surface disabled CTAs at the top level so AI test generation can see them immediately
    const disabledCTAs = buttons.filter((b) => b.disabledCTA).map((b) => b.text || b.ariaLabel);

    const modals = Array.from(document.querySelectorAll('[role="dialog"], .modal, [data-modal]')).map((el) => ({
      id: el.id || null,
      ariaLabel: el.getAttribute('aria-label') || null,
      visible: el.offsetParent !== null,
    }));

    const navLinks = Array.from(document.querySelectorAll('nav a, [role="navigation"] a')).map((el) => ({
      text: el.textContent?.trim(),
      href: el.getAttribute('href'),
    })).slice(0, 30);

    const images = document.querySelectorAll('img');
    const imagesWithoutAlt = Array.from(images).filter((img) => !img.alt).length;

    return { forms, buttons, modals, navLinks, imagesWithoutAlt, totalImages: images.length, disabledCTAs };
  });
}

// ─── Interaction Graph ────────────────────────────────────────────────────────

/**
 * Build a map of navigable UI interactions across all discovered routes.
 */
export async function buildInteractionGraph(baseUrl, routes, sessionId = null) {
  _sessionId = sessionId || _sessionId;
  log('info', 'Building UI interaction graph...');

  const graph = {};
  const context = await _browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });

  for (const route of routes.slice(0, 15)) {
    const url = new URL(route, baseUrl).href;
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: DEFAULT_TIMEOUT });
      await page.waitForTimeout(500);
      const components = await detectComponents(page);
      graph[route] = components;
    } catch (err) {
      log('warn', `Failed to map interactions for ${route}: ${err.message}`);
      graph[route] = { error: err.message };
    } finally {
      await page.close().catch(() => {});
    }
  }

  await context.close().catch(() => {});
  return graph;
}

// ─── Auth Flow Detection ──────────────────────────────────────────────────────

/**
 * Scan the app for authentication-related flows.
 */
export async function detectAuthFlow(baseUrl, sessionId = null) {
  _sessionId = sessionId || _sessionId;
  log('info', 'Detecting authentication flow...');

  const authPaths = ['/login', '/signin', '/auth', '/register', '/signup', '/auth/login', '/auth/register'];
  const context = await _browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
  const authConfig = { loginPage: null, registerPage: null, fields: {}, hasAuth: false };

  for (const authPath of authPaths) {
    const url = new URL(authPath, baseUrl).href;
    const page = await context.newPage();
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 8000 });
      if (response?.status() === 200) {
        const components = await detectComponents(page);
        const hasLoginForm = components.forms.some(
          (f) => f.inputs.some((i) => i.type === 'password' || i.name?.includes('pass'))
        );
        const hasEmailField = components.forms.some(
          (f) => f.inputs.some((i) => i.type === 'email' || i.name?.includes('email') || i.name?.includes('user'))
        );

        if (hasLoginForm) {
          if (authPath.includes('register') || authPath.includes('signup')) {
            authConfig.registerPage = authPath;
          } else {
            authConfig.loginPage = authPath;
            authConfig.hasAuth = true;
            authConfig.fields = {
              email: components.forms[0]?.inputs.find((i) => i.type === 'email' || i.name?.includes('email'))?.name,
              password: components.forms[0]?.inputs.find((i) => i.type === 'password')?.name,
            };
          }
          log('info', `Auth page found: ${authPath}`);
        }
      }
    } catch {
      // Page not found or timeout — skip
    } finally {
      await page.close().catch(() => {});
    }
  }

  await context.close().catch(() => {});
  return authConfig;
}

// ─── Screenshot ───────────────────────────────────────────────────────────────

/**
 * Capture a full-page screenshot and save it.
 */
export async function takeFullPageScreenshot(page, name, screenshotsDir) {
  await fs.ensureDir(screenshotsDir);
  const filename = `${name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.png`;
  const filePath = path.join(screenshotsDir, filename);

  await page.screenshot({ path: filePath, fullPage: true });
  log('info', `Screenshot saved: ${filename}`);
  return { filename, filePath };
}

// ─── Systematic Page Exploration ──────────────────────────────────────────────

/**
 * Systematically explore a single page: scroll, wait for lazy loading, detect dynamic content.
 */
export async function explorePage(page, url) {
  const result = {
    url,
    title: null,
    statusCode: null,
    loadTime: 0,
    components: null,
    consoleErrors: [],
    networkErrors: [],
    jsErrors: [],
  };

  const start = Date.now();

  // Collect console messages
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      result.consoleErrors.push({ type: msg.type(), text: msg.text() });
    }
  });

  // Collect failed network requests
  page.on('requestfailed', (req) => {
    result.networkErrors.push({
      url: req.url(),
      method: req.method(),
      failure: req.failure()?.errorText || 'Unknown',
    });
  });

  try {
    const response = await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
    result.statusCode = response?.status();
    result.title = await page.title();
    result.loadTime = Date.now() - start;

    // Scroll to trigger lazy loading
    await autoScroll(page);
    await page.waitForTimeout(500);

    result.components = await detectComponents(page);
  } catch (err) {
    result.error = err.message;
  }

  return result;
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 300;
      const timer = setInterval(() => {
        window.scrollBy(0, distance);
        totalHeight += distance;
        if (totalHeight >= document.body.scrollHeight) {
          clearInterval(timer);
          window.scrollTo(0, 0);
          resolve();
        }
      }, 100);
      // Safety limit
      setTimeout(() => { clearInterval(timer); resolve(); }, 5000);
    });
  });
}
