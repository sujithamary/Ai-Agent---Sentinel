import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';
import { generateExecutiveSummary } from './aiOrchestrator.js';
import logger from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || path.join(__dirname, '../../sessions'));

// ─── Metrics ──────────────────────────────────────────────────────────────────

export function calculateMetrics(bugs = [], testResults = []) {
  const totalTests = testResults.length;
  const passed = testResults.filter((t) => t.status === 'pass').length;
  const failed = testResults.filter((t) => t.status === 'fail').length;
  const skipped = testResults.filter((t) => t.status === 'skip').length;
  const duration = testResults.reduce((acc, t) => acc + (t.duration || 0), 0);

  const bugsFound = bugs.length;
  const criticalBugs = bugs.filter((b) => b.severity === 'Critical').length;
  const highBugs = bugs.filter((b) => b.severity === 'High').length;
  const mediumBugs = bugs.filter((b) => b.severity === 'Medium').length;
  const lowBugs = bugs.filter((b) => b.severity === 'Low').length;

  const bugsByCategory = bugs.reduce((acc, bug) => {
    acc[bug.category] = (acc[bug.category] || 0) + 1;
    return acc;
  }, {});

  const avgConfidence =
    bugs.length > 0 ? Math.round(bugs.reduce((acc, b) => acc + (b.confidence || 0), 0) / bugs.length) : 0;

  const coverage = totalTests > 0 ? Math.round((passed / totalTests) * 100) : 0;

  return {
    totalTests,
    passed,
    failed,
    skipped,
    duration,
    coverage,
    bugsFound,
    criticalBugs,
    highBugs,
    mediumBugs,
    lowBugs,
    bugsByCategory,
    avgConfidence,
    passRate: totalTests > 0 ? Math.round((passed / totalTests) * 100) : 0,
  };
}

// ─── Bug Report Section ────────────────────────────────────────────────────────

export function createBugReport(bugs = []) {
  const byPriority = {
    Critical: bugs.filter((b) => b.severity === 'Critical'),
    High: bugs.filter((b) => b.severity === 'High'),
    Medium: bugs.filter((b) => b.severity === 'Medium'),
    Low: bugs.filter((b) => b.severity === 'Low'),
  };

  return {
    total: bugs.length,
    byPriority,
    summary: Object.entries(byPriority)
      .filter(([, arr]) => arr.length > 0)
      .map(([severity, arr]) => `${arr.length} ${severity}`)
      .join(', '),
    bugs,
  };
}

// ─── HTML Report ──────────────────────────────────────────────────────────────

function severityColor(severity) {
  const map = { Critical: '#ef4444', High: '#f97316', Medium: '#eab308', Low: '#22c55e' };
  return map[severity] || '#6b7280';
}

function statusColor(status) {
  const map = { pass: '#22c55e', fail: '#ef4444', skip: '#6b7280' };
  return map[status] || '#6b7280';
}

function generateHTMLReport(session, metrics, bugReport, testResults, executiveSummary) {
  const now = new Date().toLocaleString();

  const bugsHTML = bugReport.bugs
    .map(
      (bug) => `
    <div class="bug-card" style="border-left: 4px solid ${severityColor(bug.severity)}">
      <div class="bug-header">
        <span class="badge" style="background:${severityColor(bug.severity)}">${bug.severity}</span>
        <span class="bug-title">${bug.description}</span>
        <span class="bug-confidence">AI Confidence: ${bug.confidence}%</span>
      </div>
      <div class="bug-meta">
        <span>Category: ${bug.category}</span> |
        <span>Module: ${bug.module}</span> |
        <span>${new Date(bug.timestamp).toLocaleString()}</span>
      </div>
      <div class="bug-section">
        <strong>Expected:</strong> ${bug.expected}<br>
        <strong>Actual:</strong> ${bug.actual}
      </div>
      <div class="bug-section">
        <strong>Hypothesis:</strong> ${bug.hypothesis}
      </div>
      <div class="bug-section">
        <strong>Suggestion:</strong> ${bug.suggestion}
      </div>
      ${
        bug.reproSteps?.length
          ? `<div class="bug-section"><strong>Reproduction Steps:</strong><ol>${bug.reproSteps.map((s) => `<li>${s}</li>`).join('')}</ol></div>`
          : ''
      }
      ${bug.screenshot ? `<div class="bug-screenshot"><img src="${bug.screenshot}" alt="Bug screenshot" style="max-width:100%;border-radius:4px;"></div>` : ''}
    </div>`
    )
    .join('');

  const testResultsHTML = testResults
    .map(
      (t) => `
    <tr>
      <td style="color:${statusColor(t.status)};font-weight:600">${t.status.toUpperCase()}</td>
      <td>${t.testName}</td>
      <td>${t.duration}ms</td>
      <td>${t.error || '-'}</td>
    </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Sentinel-X QA Report — ${session.projectName}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f172a; color: #e2e8f0; }
  .container { max-width: 1200px; margin: 0 auto; padding: 2rem; }
  header { background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); border-bottom: 1px solid #334155; padding: 2rem; margin-bottom: 2rem; border-radius: 8px; }
  h1 { font-size: 2rem; font-weight: 700; color: #7c3aed; }
  h2 { font-size: 1.25rem; font-weight: 600; color: #94a3b8; margin: 2rem 0 1rem; }
  .meta { color: #64748b; font-size: 0.875rem; margin-top: 0.5rem; }
  .metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
  .metric-card { background: #1e293b; border-radius: 8px; padding: 1.25rem; text-align: center; border: 1px solid #334155; }
  .metric-value { font-size: 2rem; font-weight: 700; }
  .metric-label { font-size: 0.75rem; color: #64748b; margin-top: 0.25rem; text-transform: uppercase; letter-spacing: 0.05em; }
  .executive-box { background: #1e293b; border-radius: 8px; padding: 1.5rem; border: 1px solid #334155; margin-bottom: 2rem; }
  .executive-box p { line-height: 1.6; color: #cbd5e1; }
  .badge { display: inline-block; padding: 0.2em 0.6em; border-radius: 4px; font-size: 0.75rem; font-weight: 600; color: white; }
  .bug-card { background: #1e293b; border-radius: 8px; padding: 1.25rem; margin-bottom: 1rem; border: 1px solid #334155; }
  .bug-header { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; flex-wrap: wrap; }
  .bug-title { flex: 1; font-weight: 500; }
  .bug-confidence { font-size: 0.75rem; color: #64748b; }
  .bug-meta { font-size: 0.75rem; color: #64748b; margin-bottom: 0.75rem; }
  .bug-section { margin-top: 0.5rem; font-size: 0.875rem; color: #cbd5e1; line-height: 1.5; }
  .bug-section ol { margin-left: 1.5rem; margin-top: 0.25rem; }
  table { width: 100%; border-collapse: collapse; background: #1e293b; border-radius: 8px; overflow: hidden; border: 1px solid #334155; }
  th { background: #0f172a; padding: 0.75rem 1rem; text-align: left; font-size: 0.75rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
  td { padding: 0.75rem 1rem; border-top: 1px solid #334155; font-size: 0.875rem; }
  tr:hover td { background: #253348; }
  footer { text-align: center; color: #475569; font-size: 0.75rem; margin-top: 3rem; padding: 1rem; }
</style>
</head>
<body>
<div class="container">
  <header>
    <h1>Sentinel-X QA Report</h1>
    <div class="meta">Project: <strong>${session.projectName}</strong> &nbsp;|&nbsp; Framework: ${session.framework || 'Unknown'} &nbsp;|&nbsp; Generated: ${now}</div>
    ${executiveSummary?.headline ? `<div style="margin-top:1rem;font-size:1.1rem;color:#a78bfa">${executiveSummary.headline}</div>` : ''}
  </header>

  <h2>Summary Metrics</h2>
  <div class="metrics-grid">
    <div class="metric-card"><div class="metric-value" style="color:#7c3aed">${metrics.totalTests}</div><div class="metric-label">Total Tests</div></div>
    <div class="metric-card"><div class="metric-value" style="color:#22c55e">${metrics.passed}</div><div class="metric-label">Passed</div></div>
    <div class="metric-card"><div class="metric-value" style="color:#ef4444">${metrics.failed}</div><div class="metric-label">Failed</div></div>
    <div class="metric-card"><div class="metric-value" style="color:#f97316">${metrics.bugsFound}</div><div class="metric-label">Bugs Found</div></div>
    <div class="metric-card"><div class="metric-value" style="color:#ef4444">${metrics.criticalBugs}</div><div class="metric-label">Critical Bugs</div></div>
    <div class="metric-card"><div class="metric-value" style="color:#22c55e">${metrics.passRate}%</div><div class="metric-label">Pass Rate</div></div>
  </div>

  ${
    executiveSummary?.summary
      ? `<h2>Executive Summary</h2>
  <div class="executive-box">
    <p>${executiveSummary.summary}</p>
    ${executiveSummary.keyFindings?.length ? `<ul style="margin-top:1rem;padding-left:1.5rem;color:#cbd5e1">${executiveSummary.keyFindings.map((f) => `<li style="margin-bottom:0.25rem">${f}</li>`).join('')}</ul>` : ''}
  </div>`
      : ''
  }

  <h2>Bugs Detected (${bugReport.total})</h2>
  ${bugsHTML || '<p style="color:#64748b">No bugs detected.</p>'}

  <h2>Test Results</h2>
  <table>
    <thead><tr><th>Status</th><th>Test Name</th><th>Duration</th><th>Error</th></tr></thead>
    <tbody>${testResultsHTML}</tbody>
  </table>

  <footer>Generated by Sentinel-X AI &mdash; ${now}</footer>
</div>
</body>
</html>`;
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function generateExecutionReport(session, testResults = []) {
  logger.info(`Generating execution report for session ${session.id}`);

  const bugs = session.bugs || [];
  const metrics = calculateMetrics(bugs, testResults);
  const bugReport = createBugReport(bugs);

  let executiveSummary = null;
  try {
    executiveSummary = await generateExecutiveSummary(session, testResults, bugs);
  } catch (err) {
    logger.warn(`Failed to generate executive summary: ${err.message}`);
  }

  const report = {
    sessionId: session.id,
    projectName: session.projectName,
    framework: session.framework,
    generatedAt: new Date().toISOString(),
    metrics,
    executiveSummary,
    bugReport,
    testResults,
    session: {
      id: session.id,
      status: session.status,
      routes: session.routes,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    },
  };

  // Save JSON report
  await saveReport(session.id, report);

  // Save HTML report
  try {
    const html = generateHTMLReport(session, metrics, bugReport, testResults, executiveSummary);
    const sessionPath = path.join(SESSION_DIR, session.id);
    await fs.writeFile(path.join(sessionPath, 'report.html'), html, 'utf8');
    logger.info(`HTML report saved for session ${session.id}`);
  } catch (err) {
    logger.warn(`Failed to save HTML report: ${err.message}`);
  }

  return report;
}

export async function saveReport(sessionId, report) {
  const sessionPath = path.join(SESSION_DIR, sessionId);
  await fs.ensureDir(sessionPath);
  const reportPath = path.join(sessionPath, 'report.json');
  await fs.writeJson(reportPath, report, { spaces: 2 });
  logger.info(`Report saved to ${reportPath}`);
  return reportPath;
}
