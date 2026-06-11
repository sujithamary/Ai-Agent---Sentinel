import Anthropic from '@anthropic-ai/sdk';
import logger from '../utils/logger.js';

const MODEL = 'claude-sonnet-4-6';
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

let _client = null;

function getClient() {
  if (!_client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY environment variable is not set');
    }
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

async function withRetry(fn, retries = MAX_RETRIES) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const isRetryable = err.status >= 500 || err.status === 429;
      if (!isRetryable || attempt === retries) break;
      const delay = RETRY_DELAY_MS * attempt;
      logger.warn(`Anthropic API call failed (attempt ${attempt}/${retries}), retrying in ${delay}ms: ${err.message}`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

async function callClaude(systemPrompt, userMessage, options = {}) {
  const client = getClient();
  const TIMEOUT_MS = options.timeout || 30_000; // 30s default — fail fast rather than hang

  const response = await withRetry(() => {
    const apiCall = client.messages.create({
      model: MODEL,
      max_tokens: options.maxTokens || 2048,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    });
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Claude API timeout after ${TIMEOUT_MS}ms`)), TIMEOUT_MS)
    );
    return Promise.race([apiCall, timeout]);
  });
  return response.content[0]?.text || '';
}

function extractJSON(text) {
  // Try to find JSON block in the response
  const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[1]);
    } catch {
      // fall through
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ─── Exported functions ───────────────────────────────────────────────────────

/**
 * Deep analysis of project structure — returns intelligence report.
 */
export async function analyzeProject(projectStructure) {
  const system = `You are Sentinel-X, an expert AI QA engineer. Analyze front-end project structures and provide actionable testing intelligence. Always respond with valid JSON.`;

  const user = `Analyze this project structure and provide a detailed QA intelligence report:

${JSON.stringify(projectStructure, null, 2)}

Return a JSON object with:
{
  "projectType": "string describing what this app does",
  "complexity": "low|medium|high",
  "riskAreas": ["list of high-risk areas to test"],
  "suggestedTestFocus": ["key areas that need testing"],
  "potentialIssues": ["common issues for this framework/setup"],
  "accessibilityRisks": ["potential a11y issues"],
  "performanceRisks": ["potential performance concerns"],
  "securityConsiderations": ["frontend security checks to perform"],
  "testingStrategy": "brief description of overall test approach"
}`;

  const raw = await callClaude(system, user, { maxTokens: 2048 });
  const parsed = extractJSON(raw);
  if (!parsed) {
    logger.warn('AI project analysis returned unparseable JSON, using raw text');
    return { raw };
  }
  return parsed;
}

/**
 * Generate test scenarios from project analysis.
 */
export async function generateTestScenarios(projectAnalysis) {
  const system = `You are Sentinel-X, an expert AI QA engineer specializing in automated test generation for modern web applications. Respond only with valid JSON.`;

  // Summarise which routes have CTA buttons so the AI can generate cta tests for them
  const ctaRoutes = [];
  if (projectAnalysis.interactionGraph) {
    for (const [route, data] of Object.entries(projectAnalysis.interactionGraph)) {
      if (!data?.buttons) continue;
      const CTA_RE = /add\s+to\s+(cart|bag|basket)|buy\s+now|purchase|checkout|place\s+order|order\s+now|pay\s+now/i;
      const hasCTA = data.buttons.some((b) => CTA_RE.test(b.text || b.ariaLabel || ''));
      if (hasCTA) ctaRoutes.push(route);
    }
  }

  const user = `Based on this project analysis, generate comprehensive test scenarios:

Framework: ${projectAnalysis.framework}
Routes: ${JSON.stringify(projectAnalysis.routes)}
AI Insights: ${JSON.stringify(projectAnalysis.aiInsights || {})}
Dependencies: ${JSON.stringify(projectAnalysis.dependencies?.direct?.slice(0, 20))}
${ctaRoutes.length > 0 ? `Routes with CTA buttons (Add to cart / Buy now / Checkout): ${JSON.stringify(ctaRoutes)}` : ''}

Generate a JSON array of test scenarios:
[
  {
    "id": "test_001",
    "name": "Human-readable test name",
    "category": "navigation|form|auth|responsive|accessibility|performance|cta",
    "priority": "critical|high|medium|low",
    "description": "What this test verifies",
    "steps": ["step 1", "step 2", "..."],
    "expectedOutcome": "What should happen",
    "route": "/path/to/test (if applicable)",
    "selectors": ["CSS selectors if known"],
    "data": {}
  }
]

IMPORTANT RULES:
- For every route listed under "Routes with CTA buttons", generate a "cta" category test that clicks the CTA buttons and verifies the cart/UI updates.
- A "cta" test MUST verify: button is not permanently disabled, clicking it produces a DOM change (cart count update, toast, navigation, or modal).
- Include at minimum: navigation tests for each route, form interaction tests, responsive layout tests, basic accessibility tests, and error state tests.
- If this looks like an e-commerce app, generate cta tests with priority "critical".`;

  const raw = await callClaude(system, user, { maxTokens: 4096 });
  const parsed = extractJSON(raw);
  if (!Array.isArray(parsed)) {
    logger.warn('AI scenario generation returned non-array, defaulting to empty');
    return [];
  }
  return parsed;
}

/**
 * Analyze a screenshot for visual issues.
 */
export async function analyzeScreenshot(screenshotBase64, context = {}) {
  const client = getClient();

  const response = await withRetry(() =>
    client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/png',
                data: screenshotBase64,
              },
            },
            {
              type: 'text',
              text: `Analyze this screenshot for visual bugs and UI issues. Context: ${JSON.stringify(context)}

Return JSON:
{
  "visualIssues": ["list of visual problems observed"],
  "layoutProblems": ["layout/alignment issues"],
  "accessibilityIssues": ["a11y problems visible"],
  "uiAnomalies": ["unexpected UI states"],
  "overallQuality": "good|acceptable|poor",
  "confidence": 0-100
}`,
            },
          ],
        },
      ],
    })
  );

  const raw = response.content[0]?.text || '';
  return extractJSON(raw) || { raw, visualIssues: [], overallQuality: 'unknown' };
}

/**
 * Generate a structured bug report from an error and its context.
 */
export async function generateBugReport(error, context = {}, screenshotBase64 = null) {
  const { v4: uuidv4 } = await import('uuid');

  const system = `You are Sentinel-X, an expert software QA engineer. Generate detailed, actionable bug reports. Respond with valid JSON only.`;

  const contentParts = [
    {
      type: 'text',
      text: `Generate a detailed bug report for this issue:

Error: ${typeof error === 'string' ? error : JSON.stringify(error)}
Context: ${JSON.stringify(context, null, 2)}

Return JSON matching this Bug type:
{
  "id": "generate a UUID",
  "severity": "Critical|High|Medium|Low",
  "category": "Navigation|Form|Authentication|CTA|Performance|Visual|Accessibility|Console Error|Network",
  "confidence": 0-100,
  "module": "component or page where bug occurred",
  "description": "clear description of the bug",
  "reproSteps": ["numbered reproduction steps"],
  "expected": "what should happen",
  "actual": "what actually happened",
  "hypothesis": "likely root cause",
  "suggestion": "how to fix this",
  "consoleLogs": [],
  "networkErrors": [],
  "timestamp": "${new Date().toISOString()}"
}`,
    },
  ];

  let rawResponse;
  if (screenshotBase64) {
    const client = getClient();
    const response = await withRetry(() =>
      client.messages.create({
        model: MODEL,
        max_tokens: 2048,
        system,
        messages: [
          {
            role: 'user',
            content: [
              ...contentParts,
              {
                type: 'image',
                source: { type: 'base64', media_type: 'image/png', data: screenshotBase64 },
              },
            ],
          },
        ],
      })
    );
    rawResponse = response.content[0]?.text || '';
  } else {
    rawResponse = await callClaude(system, contentParts[0].text, { maxTokens: 2048 });
  }

  const parsed = extractJSON(rawResponse);
  if (!parsed) {
    return {
      id: uuidv4(),
      severity: 'Medium',
      category: 'Unknown',
      confidence: 50,
      module: context.route || 'Unknown',
      description: typeof error === 'string' ? error : String(error),
      reproSteps: ['Reproduce steps not available'],
      expected: 'Application should function normally',
      actual: 'Error occurred',
      hypothesis: 'Unknown root cause',
      suggestion: 'Investigate error manually',
      consoleLogs: context.consoleLogs || [],
      networkErrors: context.networkErrors || [],
      timestamp: new Date().toISOString(),
    };
  }

  // Ensure id and timestamp are set
  parsed.id = parsed.id || uuidv4();
  parsed.timestamp = parsed.timestamp || new Date().toISOString();
  return parsed;
}

/**
 * Explain why a test failed — root cause analysis.
 */
export async function explainFailure(testResult) {
  const system = `You are Sentinel-X, an expert QA engineer who specializes in root cause analysis. Be concise and actionable. Respond with JSON.`;

  const user = `Explain this test failure and provide root cause analysis:

Test: ${testResult.testName}
Status: ${testResult.status}
Error: ${testResult.error || 'No explicit error'}
Duration: ${testResult.duration}ms
Route: ${testResult.route || 'N/A'}
Steps Completed: ${JSON.stringify(testResult.stepsCompleted || [])}

Return JSON:
{
  "rootCause": "primary reason for failure",
  "category": "network|timing|selector|data|state|auth|bug",
  "confidence": 0-100,
  "explanation": "detailed explanation",
  "isFlakey": boolean,
  "suggestedFix": "recommended fix",
  "relatedIssues": ["similar problems to watch for"]
}`;

  const raw = await callClaude(system, user, { maxTokens: 1024 });
  return extractJSON(raw) || { rootCause: 'Unknown', explanation: raw, confidence: 0 };
}

/**
 * Generate a natural-language summary for the final execution report.
 */
export async function generateExecutiveSummary(session, testResults, bugs) {
  const system = `You are Sentinel-X, an AI QA platform. Generate clear executive summaries for QA reports. Be professional and concise.`;

  const user = `Generate an executive summary for this QA run:

Project: ${session.projectName}
Framework: ${session.framework}
Total Tests: ${testResults.length}
Passed: ${testResults.filter((t) => t.status === 'pass').length}
Failed: ${testResults.filter((t) => t.status === 'fail').length}
Bugs Found: ${bugs.length}
Critical Bugs: ${bugs.filter((b) => b.severity === 'Critical').length}
High Bugs: ${bugs.filter((b) => b.severity === 'High').length}

Return JSON:
{
  "headline": "one-line summary",
  "overallStatus": "passed|warning|failed|critical",
  "summary": "2-3 sentence executive summary",
  "keyFindings": ["bullet points of important findings"],
  "recommendations": ["prioritized list of actions"],
  "riskLevel": "low|medium|high|critical"
}`;

  const raw = await callClaude(system, user, { maxTokens: 1024 });
  return extractJSON(raw) || { headline: 'QA Run Complete', summary: raw, overallStatus: 'warning' };
}
