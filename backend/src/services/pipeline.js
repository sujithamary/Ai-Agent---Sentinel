import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';
import {
  emitAgentStatus,
  emitAgentProgress,
  emitExecutionComplete,
  emitLogEntry,
} from '../utils/socketManager.js';
import { analyzeProjectDirectory } from './projectAnalyzer.js';
import { installDependencies, startApplication, waitForAppReady, stopApplication } from './executionEngine.js';
import { launchBrowser, discoverRoutes, buildInteractionGraph, detectAuthFlow, closeBrowser } from './uiDiscoveryEngine.js';
import { generateTestScenarios } from './aiOrchestrator.js';
import { runTestSuite } from './testRunner.js';
import { generateExecutionReport } from './reportGenerator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || path.join(__dirname, '../../sessions'));

const PIPELINE_STEPS = [
  'Analyzing project',
  'Installing dependencies',
  'Launching application',
  'Discovering UI',
  'Generating test scenarios',
  'Running tests',
  'Generating report',
];

async function updateSession(sessionId, updates) {
  const sessionFile = path.join(SESSION_DIR, sessionId, 'session.json');
  const session = await fs.readJson(sessionFile);
  const updated = { ...session, ...updates, updatedAt: new Date().toISOString() };
  await fs.writeJson(sessionFile, updated, { spaces: 2 });
  return updated;
}

function log(level, message, sessionId) {
  // logger already emits log:entry via socket when sessionId is provided
  logger[level](message, sessionId);
}

/**
 * Orchestrates the full QA pipeline for a session.
 * Called by POST /api/sessions/:id/start
 */
export async function runPipeline(session) {
  const { id: sessionId } = session;
  console.log('\n🚀 [PIPELINE] runPipeline() called for session:', sessionId, '\n');

  // Emit IMMEDIATELY before any await — this proves the function was invoked
  emitLogEntry(sessionId, 'info', '🚀 Sentinel-X pipeline engine initializing...');
  emitAgentStatus(sessionId, 'Pipeline engine started', 'action');

  const sessionPath = path.join(SESSION_DIR, sessionId);
  const projectDir = path.join(sessionPath, 'project');
  const screenshotsDir = path.join(sessionPath, 'screenshots');
  const totalSteps = PIPELINE_STEPS.length;

  let step = 0;
  let appPort = null;

  const progress = (stepName) => {
    step++;
    emitAgentProgress(sessionId, step, totalSteps, stepName);
    log('info', `[${step}/${totalSteps}] ${stepName}`, sessionId);
  };

  try {
    await updateSession(sessionId, { status: 'running' });
    emitLogEntry(sessionId, 'info', `Session loaded — project: ${session.projectName || 'Unknown'}`);

    // ── Step 1: Analyze project ────────────────────────────────────────────
    progress('Analyzing project');
    emitAgentStatus(sessionId, 'Analyzing project structure...', 'thinking');

    const projectAnalysis = await analyzeProjectDirectory(projectDir, sessionId);
    appPort = projectAnalysis.port;

    await updateSession(sessionId, {
      framework: projectAnalysis.framework,
      packageManager: projectAnalysis.packageManager,
      port: appPort,
      routes: projectAnalysis.routes,
      status: 'launching',
    });

    emitAgentStatus(sessionId, `Detected ${projectAnalysis.framework} project on port ${appPort}`, 'success');

    // ── Step 2: Install dependencies ───────────────────────────────────────
    progress('Installing dependencies');
    emitAgentStatus(sessionId, 'Installing project dependencies...', 'action');

    await installDependencies(projectDir, projectAnalysis.packageManager, sessionId);

    // ── Step 3: Launch application ─────────────────────────────────────────
    progress('Launching application');
    emitAgentStatus(sessionId, `Starting application with: ${projectAnalysis.startCommand}`, 'action');

    await startApplication(projectDir, projectAnalysis.startCommand, appPort, sessionId);
    await waitForAppReady(appPort, 120_000, sessionId);

    const baseUrl = `http://localhost:${appPort}`;
    emitAgentStatus(sessionId, `Application running at ${baseUrl}`, 'success');

    // ── Step 4: Discover UI ────────────────────────────────────────────────
    progress('Discovering UI');
    emitAgentStatus(sessionId, 'Crawling application to discover routes and components...', 'thinking');

    // Verify Playwright Chromium is installed; if not, give a clear error
    try {
      await launchBrowser(sessionId);
    } catch (browserErr) {
      if (browserErr.message?.includes('Executable') || browserErr.message?.includes('browser') || browserErr.message?.includes('chromium')) {
        log('error', 'Playwright Chromium not installed. Run: npx playwright install chromium', sessionId);
        throw new Error('Playwright Chromium is not installed. Run: npx playwright install chromium');
      }
      throw browserErr;
    }

    let discoveredRoutes = [];
    let interactionGraph = {};
    let authConfig = {};

    try {
      discoveredRoutes = await discoverRoutes(baseUrl, sessionId);
      const allRoutes = [...new Set([...projectAnalysis.routes, ...discoveredRoutes])];

      interactionGraph = await buildInteractionGraph(baseUrl, allRoutes, sessionId);
      authConfig = await detectAuthFlow(baseUrl, sessionId);

      await updateSession(sessionId, { routes: allRoutes });
      emitAgentStatus(sessionId, `Discovered ${allRoutes.length} routes`, 'success');
    } catch (err) {
      log('warn', `UI discovery partial failure: ${err.message}`, sessionId);
      discoveredRoutes = projectAnalysis.routes;
    }

    // ── Step 5: Generate test scenarios ────────────────────────────────────
    progress('Generating test scenarios');
    emitAgentStatus(sessionId, 'AI generating test scenarios...', 'thinking');

    let testScenarios = [];
    try {
      testScenarios = await generateTestScenarios({
        ...projectAnalysis,
        routes: discoveredRoutes.length ? discoveredRoutes : projectAnalysis.routes,
        interactionGraph,
        authConfig,
      });
      emitAgentStatus(sessionId, `Generated ${testScenarios.length} test scenarios`, 'success');
    } catch (err) {
      log('warn', `AI scenario generation failed, using default scenarios: ${err.message}`, sessionId);
      testScenarios = buildDefaultScenarios(discoveredRoutes.length ? discoveredRoutes : projectAnalysis.routes);
    }

    // ── Step 6: Run tests ──────────────────────────────────────────────────
    progress('Running tests');
    await updateSession(sessionId, { status: 'testing' });
    emitAgentStatus(sessionId, `Running ${testScenarios.length} tests...`, 'action');

    const testResults = await runTestSuite(sessionId, testScenarios, baseUrl, screenshotsDir, interactionGraph);

    // Collect bugs from failed tests
    const bugs = testResults.filter((r) => r.bug).map((r) => r.bug);
    const screenshots = testResults
      .filter((r) => r.screenshot)
      .map((r) => ({ filename: path.basename(r.screenshot), path: r.screenshot, testName: r.testName }));

    await updateSession(sessionId, { bugs, screenshots });

    emitAgentStatus(
      sessionId,
      `Testing complete: ${testResults.filter((r) => r.status === 'pass').length} passed, ${testResults.filter((r) => r.status === 'fail').length} failed`,
      'success'
    );

    // ── Step 7: Generate report ────────────────────────────────────────────
    progress('Generating report');
    emitAgentStatus(sessionId, 'Generating execution report...', 'action');

    const currentSession = await fs.readJson(path.join(sessionPath, 'session.json'));
    const report = await generateExecutionReport(currentSession, testResults);

    const summary = {
      totalTests: report.metrics.totalTests,
      passed: report.metrics.passed,
      failed: report.metrics.failed,
      skipped: report.metrics.skipped,
      duration: report.metrics.duration,
      coverage: report.metrics.coverage,
      bugsFound: report.metrics.bugsFound,
      criticalBugs: report.metrics.criticalBugs,
    };

    const finalSession = await updateSession(sessionId, { status: 'completed', summary });

    emitExecutionComplete(sessionId, summary);
    emitAgentStatus(sessionId, 'Pipeline complete!', 'success');

    log('info', `Pipeline completed for session ${sessionId}`, sessionId);
    return finalSession;
  } catch (err) {
    const errMsg = err?.message || String(err);
    log('error', `✗ Pipeline failed at step ${step}/${totalSteps}: ${errMsg}`, sessionId);
    emitAgentStatus(sessionId, `Pipeline failed: ${errMsg}`, 'error');

    await updateSession(sessionId, { status: 'failed' }).catch(() => {});
    throw err;
  } finally {
    // Always clean up browser and app process
    await closeBrowser().catch(() => {});
    await stopApplication(sessionId).catch(() => {});
  }
}

// ─── Default test scenarios fallback ─────────────────────────────────────────

function buildDefaultScenarios(routes) {
  const scenarios = [];

  // Navigation test for every route
  for (const route of routes) {
    scenarios.push({
      id: `nav_${route.replace(/\//g, '_') || 'root'}`,
      name: `Navigation: ${route || '/'}`,
      category: 'navigation',
      priority: 'high',
      description: `Verify ${route} loads successfully`,
      route: route || '/',
      steps: [`Navigate to ${route}`],
      expectedOutcome: 'Page loads with 2xx status code',
    });
  }

  // CTA interaction test — checks Add to cart / Buy now / Checkout on EVERY route.
  // This catches permanently disabled buttons, click handlers that do nothing, etc.
  for (const route of routes) {
    scenarios.push({
      id: `cta_${route.replace(/\//g, '_') || 'root'}`,
      name: `CTA Buttons: ${route || '/'}`,
      category: 'cta',
      priority: 'critical',
      description: 'Verify CTA buttons (Add to cart, Buy now, Checkout, etc.) are enabled and respond to clicks',
      route: route || '/',
      steps: [
        'Find all CTA buttons on the page',
        'Assert none have the HTML disabled attribute',
        'Click each CTA and verify a visible response (DOM change, cart update, navigation, or toast)',
      ],
      expectedOutcome: 'All CTA buttons are clickable and produce feedback when clicked',
    });
  }

  // Form interaction test for every route
  for (const route of routes) {
    scenarios.push({
      id: `form_${route.replace(/\//g, '_') || 'root'}`,
      name: `Form Interaction: ${route || '/'}`,
      category: 'form',
      priority: 'medium',
      description: `Test form fields and submission on ${route || '/'}`,
      route: route || '/',
      steps: ['Fill form fields', 'Check submit button is present and enabled'],
      expectedOutcome: 'Forms accept input and submit buttons are functional',
    });
  }

  // Generic responsive test
  scenarios.push({
    id: 'responsive_root',
    name: 'Responsive: Homepage (3 viewports)',
    category: 'responsive',
    priority: 'medium',
    description: 'Check homepage renders correctly at desktop, tablet, and mobile sizes',
    route: '/',
    steps: ['Test desktop 1280px', 'Test tablet 768px', 'Test mobile 375px'],
    expectedOutcome: 'No horizontal overflow at any viewport',
  });

  // Accessibility test
  scenarios.push({
    id: 'a11y_root',
    name: 'Accessibility: Homepage',
    category: 'accessibility',
    priority: 'medium',
    description: 'Basic accessibility checks on homepage',
    route: '/',
    steps: ['Check alt text', 'Check form labels', 'Check heading hierarchy'],
    expectedOutcome: 'No critical accessibility violations',
  });

  // Performance test
  scenarios.push({
    id: 'perf_root',
    name: 'Performance: Homepage load time',
    category: 'performance',
    priority: 'low',
    description: 'Verify homepage loads within acceptable time',
    route: '/',
    steps: ['Navigate to homepage', 'Measure load time'],
    expectedOutcome: 'Page loads in under 5 seconds',
  });

  return scenarios;
}
