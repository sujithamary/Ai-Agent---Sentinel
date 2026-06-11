import path from 'path';
import fs from 'fs-extra';
import { v4 as uuidv4 } from 'uuid';
import { chromium } from 'playwright';
import logger from '../utils/logger.js';
import {
  emitTestResult,
  emitBugDetected,
  emitAgentStatus,
} from '../utils/socketManager.js';
import { generateBugReport, explainFailure } from './aiOrchestrator.js';
import { detectComponents, takeFullPageScreenshot, explorePage } from './uiDiscoveryEngine.js';

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 667 },
];

const DEFAULT_TIMEOUT = 15_000;

function log(level, message, sessionId) {
  // logger already emits log:entry socket event when sessionId is provided
  logger[level](message, sessionId);
}

async function captureScreenshot(page, name, screenshotsDir) {
  try {
    await fs.ensureDir(screenshotsDir);
    const filename = `${name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.png`;
    const filePath = path.join(screenshotsDir, filename);
    await page.screenshot({ path: filePath, fullPage: false });
    // screenshotsDir = SESSION_DIR/<sessionId>/screenshots
    // server serves: GET /screenshots/<sessionId>/screenshots/<filename>
    //             → SESSION_DIR/<sessionId>/screenshots/<filename>  ✓
    const sessionFolder = path.basename(path.dirname(screenshotsDir));
    return { filename, filePath, relativePath: `/screenshots/${sessionFolder}/screenshots/${filename}` };
  } catch {
    return null;
  }
}

// ─── Main Test Suite Runner ───────────────────────────────────────────────────

export async function runTestSuite(sessionId, testScenarios, baseUrl, screenshotsDir, interactionGraph = {}) {
  log('info', `Starting test suite: ${testScenarios.length} scenarios`, sessionId);
  emitAgentStatus(sessionId, `Running ${testScenarios.length} test scenarios...`, 'action');

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });

  const results = [];

  try {
    for (let i = 0; i < testScenarios.length; i++) {
      const scenario = testScenarios[i];
      log('info', `[${i + 1}/${testScenarios.length}] Running: ${scenario.name}`, sessionId);

      const result = await runScenario(browser, scenario, baseUrl, screenshotsDir, sessionId, interactionGraph);
      results.push(result);

      emitTestResult(sessionId, result.testId, result.testName, result.status, result.duration, result.screenshot, scenario.category);

      if (result.status === 'fail' && result.bug) {
        emitBugDetected(sessionId, result.bug);
      }
    }
  } finally {
    await browser.close().catch(() => {});
  }

  log('info', `Test suite complete: ${results.filter((r) => r.status === 'pass').length} passed, ${results.filter((r) => r.status === 'fail').length} failed`, sessionId);
  return results;
}

async function runScenario(browser, scenario, baseUrl, screenshotsDir, sessionId, interactionGraph) {
  const start = Date.now();
  const testId = scenario.id || uuidv4();
  const context = await browser.newContext({
    viewport: VIEWPORTS[0],
    ignoreHTTPSErrors: true,
    recordVideo: undefined,
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const networkErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('requestfailed', (req) => networkErrors.push({ url: req.url(), error: req.failure()?.errorText }));

  let screenshotData = null;

  try {
    let testResult;

    switch (scenario.category) {
      case 'navigation':
        testResult = await testNavigationScenario(page, baseUrl, scenario);
        break;
      case 'form':
        testResult = await testFormScenario(page, baseUrl, scenario);
        break;
      case 'auth':
        testResult = await testAuthScenario(page, baseUrl, scenario);
        break;
      case 'responsive':
        testResult = await testResponsiveScenario(browser, baseUrl, scenario, screenshotsDir);
        break;
      case 'accessibility':
        testResult = await testAccessibilityScenario(page, baseUrl, scenario);
        break;
      case 'performance':
        testResult = await testPerformanceScenario(page, baseUrl, scenario);
        break;
      case 'cta':
        testResult = await testCTAScenario(page, baseUrl, scenario);
        break;
      default:
        testResult = await testGenericScenario(page, baseUrl, scenario);
    }

    if (testResult.status === 'fail') {
      screenshotData = await captureScreenshot(page, `fail_${testId}`, screenshotsDir);

      // Read screenshot for AI analysis
      let screenshotBase64 = null;
      if (screenshotData?.filePath) {
        try {
          const buf = await fs.readFile(screenshotData.filePath);
          screenshotBase64 = buf.toString('base64');
        } catch {
          // ignore
        }
      }

      const bug = await generateBugReport(
        testResult.error || 'Test assertion failed',
        {
          testName: scenario.name,
          route: scenario.route || '/',
          category: scenario.category,
          consoleLogs: consoleErrors,
          networkErrors,
          ...testResult.context,
        },
        screenshotBase64
      ).catch(() => null);

      if (bug) {
        bug.screenshot = screenshotData?.relativePath;
        bug.consoleLogs = consoleErrors;
        bug.networkErrors = networkErrors;
        return {
          testId,
          testName: scenario.name,
          status: 'fail',
          duration: Date.now() - start,
          screenshot: screenshotData?.relativePath,
          error: testResult.error,
          bug,
        };
      }
    }

    return {
      testId,
      testName: scenario.name,
      status: testResult.status,
      duration: Date.now() - start,
      screenshot: screenshotData?.relativePath,
      details: testResult.details,
    };
  } catch (err) {
    screenshotData = await captureScreenshot(page, `error_${testId}`, screenshotsDir).catch(() => null);

    let screenshotBase64 = null;
    if (screenshotData?.filePath) {
      try {
        const buf = await fs.readFile(screenshotData.filePath);
        screenshotBase64 = buf.toString('base64');
      } catch {
        // ignore
      }
    }

    const bug = await generateBugReport(
      err.message,
      { testName: scenario.name, route: scenario.route, consoleLogs: consoleErrors, networkErrors },
      screenshotBase64
    ).catch(() => null);

    return {
      testId,
      testName: scenario.name,
      status: 'fail',
      duration: Date.now() - start,
      screenshot: screenshotData?.relativePath,
      error: err.message,
      bug,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

// ─── Navigation Tests ─────────────────────────────────────────────────────────

async function testNavigationScenario(page, baseUrl, scenario) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;

  const response = await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
  const statusCode = response?.status() || 0;

  if (statusCode >= 400) {
    return { status: 'fail', error: `HTTP ${statusCode} on ${route}`, context: { statusCode, route } };
  }

  const title = await page.title();
  if (!title) {
    return { status: 'fail', error: 'Page has no title', context: { route } };
  }

  // Check for common error indicators
  const pageContent = await page.textContent('body').catch(() => '');
  const errorPatterns = /404|not found|error occurred|something went wrong|cannot read/i;
  if (errorPatterns.test(pageContent) && statusCode === 200) {
    return { status: 'fail', error: 'Page content indicates an error despite 200 status', context: { route, title } };
  }

  return { status: 'pass', details: { statusCode, title, route } };
}

// ─── Form Tests ───────────────────────────────────────────────────────────────

async function testFormScenario(page, baseUrl, scenario) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;

  await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });

  const forms = await page.$$('form');
  if (forms.length === 0) {
    return { status: 'skip', details: { reason: 'No forms found on page' } };
  }

  // Test the first form
  const form = forms[0];
  const inputs = await form.$$('input:not([type="hidden"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]), textarea');

  for (const input of inputs) {
    const type = await input.getAttribute('type');
    const name = await input.getAttribute('name') || await input.getAttribute('id') || '';

    try {
      if (type === 'email') {
        await input.fill('test@sentinel-x.com');
      } else if (type === 'password') {
        await input.fill('TestPass123!');
      } else if (type === 'number') {
        await input.fill('42');
      } else if (type === 'tel') {
        await input.fill('+1-555-0100');
      } else if (type === 'url') {
        await input.fill('https://example.com');
      } else {
        await input.fill('Test value');
      }
    } catch {
      // Input may not be interactable
    }
  }

  // Check if submit button is present
  const submitBtn = await form.$('[type="submit"], button[type="submit"], button:not([type])');
  if (!submitBtn) {
    return { status: 'pass', details: { message: 'Form filled successfully, no submit button found' } };
  }

  return { status: 'pass', details: { inputsFilled: inputs.length, formFound: true } };
}

// ─── Auth Tests ───────────────────────────────────────────────────────────────

async function testAuthScenario(page, baseUrl, scenario) {
  const loginRoute = scenario.route || '/login';
  const url = new URL(loginRoute, baseUrl).href;

  const response = await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
  if (response?.status() === 404) {
    return { status: 'skip', details: { reason: 'Login page not found' } };
  }

  const emailInput = await page.$('input[type="email"], input[name*="email"], input[name*="user"], input[placeholder*="email" i]');
  const passwordInput = await page.$('input[type="password"]');

  if (!emailInput || !passwordInput) {
    return { status: 'skip', details: { reason: 'Login form fields not found' } };
  }

  // Test with invalid credentials
  await emailInput.fill('invalid@test.com');
  await passwordInput.fill('wrongpassword');

  const submitBtn = await page.$('[type="submit"], button[type="submit"]');
  if (submitBtn) {
    await submitBtn.click();
    await page.waitForTimeout(2000);

    // Check for error message (expected behavior)
    const errorMsg = await page.$('[class*="error"], [class*="alert"], [role="alert"], [class*="invalid"]');
    if (!errorMsg) {
      // Check if we were redirected to a protected page (would be a bug)
      const currentUrl = page.url();
      if (!currentUrl.includes('login') && !currentUrl.includes('auth')) {
        return {
          status: 'fail',
          error: 'App accepted invalid credentials without showing error',
          context: { route: loginRoute, redirectedTo: currentUrl },
        };
      }
    }
  }

  return { status: 'pass', details: { loginPageFound: true, invalidCredentialsHandled: true } };
}

// ─── Responsive Tests ─────────────────────────────────────────────────────────

async function testResponsiveScenario(browser, baseUrl, scenario, screenshotsDir) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;
  const issues = [];

  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true });
    const page = await context.newPage();

    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
      await page.waitForTimeout(300);

      // Check for horizontal overflow (common responsive bug)
      const hasOverflow = await page.evaluate(() => {
        return document.body.scrollWidth > window.innerWidth;
      });

      if (hasOverflow) {
        issues.push(`Horizontal overflow detected at ${viewport.name} (${viewport.width}px)`);
      }

      // Check for elements overflowing their containers
      const overflowingElements = await page.evaluate(() => {
        const elements = document.querySelectorAll('*');
        const overflowing = [];
        for (const el of elements) {
          if (el.offsetWidth > document.body.offsetWidth + 10) {
            overflowing.push(el.tagName + (el.className ? '.' + el.className.split(' ')[0] : ''));
          }
        }
        return overflowing.slice(0, 5);
      });

      if (overflowingElements.length > 0) {
        issues.push(`Overflow at ${viewport.name}: ${overflowingElements.join(', ')}`);
      }
    } finally {
      await context.close().catch(() => {});
    }
  }

  if (issues.length > 0) {
    return { status: 'fail', error: issues.join('; '), context: { issues } };
  }

  return { status: 'pass', details: { viewportsTested: VIEWPORTS.length } };
}

// ─── Accessibility Tests ──────────────────────────────────────────────────────

async function testAccessibilityScenario(page, baseUrl, scenario) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: DEFAULT_TIMEOUT });

  const a11yIssues = await page.evaluate(() => {
    const issues = [];

    // Images without alt text
    const images = document.querySelectorAll('img:not([alt])');
    if (images.length > 0) issues.push(`${images.length} image(s) missing alt text`);

    // Form inputs without labels
    const inputs = document.querySelectorAll('input:not([type="hidden"]):not([aria-label]):not([aria-labelledby])');
    let unlabeledInputs = 0;
    for (const input of inputs) {
      const id = input.id;
      if (!id || !document.querySelector(`label[for="${id}"]`)) unlabeledInputs++;
    }
    if (unlabeledInputs > 0) issues.push(`${unlabeledInputs} input(s) without associated label`);

    // Buttons without accessible name
    const buttons = document.querySelectorAll('button:not([aria-label]):not([aria-labelledby])');
    const emptyButtons = Array.from(buttons).filter((b) => !b.textContent?.trim());
    if (emptyButtons.length > 0) issues.push(`${emptyButtons.length} button(s) without text or aria-label`);

    // Missing lang attribute
    const html = document.querySelector('html');
    if (!html?.lang) issues.push('HTML element missing lang attribute');

    // Check heading hierarchy
    const h1s = document.querySelectorAll('h1');
    if (h1s.length === 0) issues.push('Page missing H1 heading');
    if (h1s.length > 1) issues.push(`Page has ${h1s.length} H1 headings (should have 1)`);

    return issues;
  });

  if (a11yIssues.length > 3) {
    return {
      status: 'fail',
      error: `Accessibility issues found: ${a11yIssues.slice(0, 3).join('; ')}`,
      context: { allIssues: a11yIssues },
    };
  }

  return { status: 'pass', details: { issuesFound: a11yIssues.length, issues: a11yIssues } };
}

// ─── Performance Tests ────────────────────────────────────────────────────────

async function testPerformanceScenario(page, baseUrl, scenario) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;

  const start = Date.now();
  await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
  const loadTime = Date.now() - start;

  const metrics = await page.evaluate(() => ({
    domNodes: document.querySelectorAll('*').length,
    images: document.querySelectorAll('img').length,
    scripts: document.querySelectorAll('script[src]').length,
    stylesheets: document.querySelectorAll('link[rel="stylesheet"]').length,
  }));

  const issues = [];

  if (loadTime > 5000) issues.push(`Slow load time: ${loadTime}ms (threshold: 5000ms)`);
  if (metrics.domNodes > 1500) issues.push(`Excessive DOM nodes: ${metrics.domNodes} (threshold: 1500)`);
  if (metrics.scripts > 20) issues.push(`Many script tags: ${metrics.scripts}`);

  if (issues.length > 0) {
    return {
      status: 'fail',
      error: issues.join('; '),
      context: { loadTime, metrics },
    };
  }

  return { status: 'pass', details: { loadTime, metrics } };
}

// ─── CTA Interaction Tests ────────────────────────────────────────────────────

/**
 * Detects permanently disabled or unresponsive CTA buttons (Add to cart, Buy now, etc.)
 * This is the most common class of "silent breakage" in e-commerce UIs.
 */
async function testCTAScenario(page, baseUrl, scenario) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;

  await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });

  // ── Phase 1: Static DOM analysis — find all CTA buttons and their state ──────
  const ctaReport = await page.evaluate(() => {
    const CTA_PATTERNS = [
      /add\s+to\s+(cart|bag|basket)/i,
      /buy\s+now/i,
      /\bpurchase\b/i,
      /proceed\s+to\s+(checkout|pay)/i,
      /place\s+(an?\s+)?order/i,
      /order\s+now/i,
      /pay\s+now/i,
      /complete\s+(purchase|order)/i,
      /get\s+it\s+now/i,
      /add\s+to\s+wishlist/i,
    ];

    const candidates = Array.from(document.querySelectorAll(
      'button, [role="button"], input[type="submit"], input[type="button"]'
    ));

    const ctaButtons = [];
    for (const el of candidates) {
      const rawText = (el.textContent?.trim() || el.getAttribute('aria-label') || el.value || '');
      const normalizedText = rawText.toLowerCase();
      if (!normalizedText || !CTA_PATTERNS.some((p) => p.test(normalizedText))) continue;

      // Multiple ways a button can be non-interactive:
      const hardDisabled = el.disabled === true || el.hasAttribute('disabled');
      const ariaDisabled = el.getAttribute('aria-disabled') === 'true';
      const noPointerEvents = window.getComputedStyle(el).pointerEvents === 'none';
      const hasNoHandler = !el.onclick && !el.getAttribute('onclick');

      ctaButtons.push({
        text: rawText,
        normalizedText,
        hardDisabled,
        ariaDisabled,
        noPointerEvents,
        hasNoHandler,
        tagName: el.tagName.toLowerCase(),
        id: el.id || null,
        classes: el.className || '',
      });
    }
    return ctaButtons;
  });

  if (ctaReport.length === 0) {
    return { status: 'skip', details: { reason: 'No CTA buttons found on this page', route } };
  }

  // Buttons that are permanently broken (disabled or pointer-events:none)
  const hardDisabled = ctaReport.filter((b) => b.hardDisabled);
  const softDisabled = ctaReport.filter((b) => !b.hardDisabled && (b.ariaDisabled || b.noPointerEvents));

  if (hardDisabled.length > 0) {
    const names = hardDisabled.map((b) => `"${b.text}"`).join(', ');
    const plural = hardDisabled.length === 1 ? 'button is' : 'buttons are';
    return {
      status: 'fail',
      error: `${hardDisabled.length} critical CTA ${plural} permanently disabled: ${names}. Users cannot complete these actions.`,
      context: {
        disabledButtons: hardDisabled,
        softDisabledButtons: softDisabled,
        allCTAsFound: ctaReport.map((b) => b.text),
        route,
        hint: 'The HTML "disabled" attribute is hardcoded. Remove it and wire up the click handler.',
      },
    };
  }

  if (softDisabled.length > 0 && softDisabled.length === ctaReport.length) {
    const names = softDisabled.map((b) => `"${b.text}"`).join(', ');
    return {
      status: 'fail',
      error: `CTA button(s) are visually present but not clickable (aria-disabled or pointer-events:none): ${names}`,
      context: { softDisabledButtons: softDisabled, route },
    };
  }

  // ── Phase 2: Click each enabled CTA and verify it produces feedback ──────────
  const clickResults = [];
  const enabledCTAs = ctaReport.filter((b) => !b.hardDisabled && !b.ariaDisabled && !b.noPointerEvents);

  for (const cta of enabledCTAs.slice(0, 3)) {
    try {
      // Use :has-text() Playwright selector — strip quotes so the selector string stays valid
      const searchText = cta.text.slice(0, 40).replace(/["']/g, '');
      const btn = await page.$(`button:has-text("${searchText}"), [role="button"]:has-text("${searchText}")`);
      if (!btn) {
        clickResults.push({ button: cta.text, responded: false, reason: 'selector not found' });
        continue;
      }

      // Snapshot pre-click: DOM size + URL + cart badge count if any
      const preState = await page.evaluate(() => ({
        htmlLen: document.body.innerHTML.length,
        url: window.location.href,
        cartCount: document.querySelector('[class*="cart"][class*="badge"], [class*="cartBadge"], [aria-label*="cart" i] .badge, .cart-count')?.textContent?.trim() || null,
      }));

      await btn.click();
      await page.waitForTimeout(1800);  // allow animations / state updates

      const postState = await page.evaluate(() => ({
        htmlLen: document.body.innerHTML.length,
        url: window.location.href,
        cartCount: document.querySelector('[class*="cart"][class*="badge"], [class*="cartBadge"], [aria-label*="cart" i] .badge, .cart-count')?.textContent?.trim() || null,
      }));

      const htmlDelta = Math.abs(postState.htmlLen - preState.htmlLen);
      const navigated = postState.url !== preState.url;
      const cartChanged = preState.cartCount !== postState.cartCount;
      const responded = htmlDelta > 80 || navigated || cartChanged;

      clickResults.push({
        button: cta.text,
        htmlDelta,
        navigated,
        cartChanged,
        responded,
      });
    } catch (err) {
      clickResults.push({ button: cta.text, responded: false, reason: err.message });
    }
  }

  const silentButtons = clickResults.filter((r) => !r.responded);
  if (silentButtons.length > 0 && silentButtons.length === clickResults.length && clickResults.length > 0) {
    const names = silentButtons.map((r) => `"${r.button}"`).join(', ');
    return {
      status: 'fail',
      error: `CTA button(s) clicked but produced no visible response (no DOM change, navigation, or cart update): ${names}`,
      context: { clickResults, route, hint: 'Check that click handlers are wired up and not swallowed by event.preventDefault().' },
    };
  }

  return {
    status: 'pass',
    details: {
      ctasFound: ctaReport.length,
      disabledCount: hardDisabled.length,
      clickResults,
    },
  };
}

// ─── Generic Test ─────────────────────────────────────────────────────────────

async function testGenericScenario(page, baseUrl, scenario) {
  const route = scenario.route || '/';
  const url = new URL(route, baseUrl).href;

  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: DEFAULT_TIMEOUT });
  if (response?.status() >= 400) {
    return { status: 'fail', error: `HTTP ${response.status()} on ${route}` };
  }

  return { status: 'pass', details: { route, statusCode: response?.status() } };
}

// ─── Individual test helpers (exported for pipeline use) ─────────────────────

export async function testNavigation(page, routes, baseUrl, sessionId, screenshotsDir) {
  const results = [];
  for (const route of routes) {
    const testId = uuidv4();
    const testName = `Navigation: ${route}`;
    const start = Date.now();
    try {
      const url = new URL(route, baseUrl).href;
      const response = await page.goto(url, { waitUntil: 'networkidle', timeout: DEFAULT_TIMEOUT });
      const status = response?.status();
      const passed = status < 400;
      const duration = Date.now() - start;

      if (!passed) {
        const screenshotData = await captureScreenshot(page, `nav_fail_${route.replace(/\//g, '_')}`, screenshotsDir);
        results.push({ testId, testName, status: 'fail', duration, screenshot: screenshotData?.relativePath, error: `HTTP ${status}` });
      } else {
        results.push({ testId, testName, status: 'pass', duration });
      }
      emitTestResult(sessionId, testId, testName, passed ? 'pass' : 'fail', duration, null, 'navigation');
    } catch (err) {
      const duration = Date.now() - start;
      results.push({ testId, testName, status: 'fail', duration, error: err.message });
      emitTestResult(sessionId, testId, testName, 'fail', duration, null, 'navigation');
    }
  }
  return results;
}

export async function detectConsoleErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push({ text: msg.text(), location: msg.location() });
    }
  });
  return errors;
}

export async function detectNetworkErrors(page) {
  const errors = [];
  page.on('requestfailed', (req) => {
    errors.push({ url: req.url(), method: req.method(), error: req.failure()?.errorText });
  });
  return errors;
}
