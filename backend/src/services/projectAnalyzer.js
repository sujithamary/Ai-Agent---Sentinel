import net from 'net';
import path from 'path';
import fs from 'fs-extra';
import { analyzeProject as aiAnalyzeProject } from './aiOrchestrator.js';
import logger from '../utils/logger.js';
import { emitFrameworkDetected, emitRoutesDiscovered } from '../utils/socketManager.js';

// ─── Port helpers ─────────────────────────────────────────────────────────────

/**
 * Returns true if nothing is listening on the given port right now.
 */
function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => { server.close(); resolve(true); });
    server.listen(port, '127.0.0.1');
  });
}

/**
 * Starting from `startPort`, returns the first port that is currently free.
 * Tries up to 20 consecutive ports so we don't spin forever.
 */
async function findFreePort(startPort) {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortFree(port)) return port;
  }
  // Last-resort: return startPort + 20 and let the app fail with a clear error
  return startPort + 20;
}

// ─── Framework detection patterns ─────────────────────────────────────────────

const FRAMEWORK_PATTERNS = {
  next: {
    name: 'Next.js',
    detect: (pkg) => !!pkg.dependencies?.next || !!pkg.devDependencies?.next,
    configFiles: ['next.config.js', 'next.config.mjs', 'next.config.ts'],
    defaultPort: 3000,
    defaultStartScript: 'dev',
  },
  react: {
    name: 'React',
    detect: (pkg) => !!pkg.dependencies?.react && !pkg.dependencies?.next,
    configFiles: ['vite.config.js', 'vite.config.ts', 'react-scripts'],
    defaultPort: 5173,
    defaultStartScript: 'dev',
  },
  vue: {
    name: 'Vue',
    detect: (pkg) => !!pkg.dependencies?.vue || !!pkg.devDependencies?.vue,
    configFiles: ['vite.config.js', 'vue.config.js'],
    defaultPort: 5173,
    defaultStartScript: 'dev',
  },
  angular: {
    name: 'Angular',
    detect: (pkg) => !!pkg.dependencies?.['@angular/core'] || !!pkg.devDependencies?.['@angular/core'],
    configFiles: ['angular.json'],
    defaultPort: 4200,
    defaultStartScript: 'start',
  },
  vite: {
    name: 'Vite',
    detect: (pkg) => !!pkg.devDependencies?.vite || !!pkg.dependencies?.vite,
    configFiles: ['vite.config.js', 'vite.config.ts'],
    defaultPort: 5173,
    defaultStartScript: 'dev',
  },
  svelte: {
    name: 'Svelte',
    detect: (pkg) => !!pkg.dependencies?.svelte || !!pkg.devDependencies?.svelte,
    configFiles: ['svelte.config.js'],
    defaultPort: 5173,
    defaultStartScript: 'dev',
  },
  nuxt: {
    name: 'Nuxt.js',
    detect: (pkg) => !!pkg.dependencies?.nuxt || !!pkg.devDependencies?.nuxt,
    configFiles: ['nuxt.config.js', 'nuxt.config.ts'],
    defaultPort: 3000,
    defaultStartScript: 'dev',
  },
};

const PACKAGE_MANAGER_MARKERS = [
  { file: 'pnpm-lock.yaml', manager: 'pnpm', installCmd: 'pnpm install', runCmd: 'pnpm' },
  { file: 'yarn.lock', manager: 'yarn', installCmd: 'yarn install', runCmd: 'yarn' },
  { file: 'package-lock.json', manager: 'npm', installCmd: 'npm install', runCmd: 'npm run' },
  { file: 'bun.lockb', manager: 'bun', installCmd: 'bun install', runCmd: 'bun run' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function safeReadJson(filePath) {
  try {
    return await fs.readJson(filePath);
  } catch {
    return null;
  }
}

async function safeReadFile(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }
}

async function fileExists(filePath) {
  return fs.pathExists(filePath);
}

// ─── Package manager detection ────────────────────────────────────────────────

async function detectPackageManager(projectDir) {
  for (const marker of PACKAGE_MANAGER_MARKERS) {
    if (await fileExists(path.join(projectDir, marker.file))) {
      return marker;
    }
  }
  return PACKAGE_MANAGER_MARKERS.find((m) => m.manager === 'npm');
}

// ─── Framework detection ──────────────────────────────────────────────────────

async function detectFramework(projectDir, pkg) {
  if (!pkg) return null;

  // Priority order: Next.js before React (it uses React too)
  const priority = ['next', 'nuxt', 'angular', 'svelte', 'vue', 'vite', 'react'];

  for (const key of priority) {
    const pattern = FRAMEWORK_PATTERNS[key];
    if (pattern.detect(pkg)) {
      // Check for config file presence to confirm
      for (const configFile of pattern.configFiles) {
        if (await fileExists(path.join(projectDir, configFile))) {
          return { key, ...pattern };
        }
      }
      // Return even without config file if dependency is present
      return { key, ...pattern };
    }
  }
  return null;
}

// ─── Version extraction ───────────────────────────────────────────────────────

function extractVersion(pkg, frameworkKey) {
  const versionMap = {
    next: pkg.dependencies?.next || pkg.devDependencies?.next,
    react: pkg.dependencies?.react,
    vue: pkg.dependencies?.vue || pkg.devDependencies?.vue,
    angular: pkg.dependencies?.['@angular/core'] || pkg.devDependencies?.['@angular/core'],
    vite: pkg.devDependencies?.vite || pkg.dependencies?.vite,
    svelte: pkg.dependencies?.svelte || pkg.devDependencies?.svelte,
    nuxt: pkg.dependencies?.nuxt || pkg.devDependencies?.nuxt,
  };
  return (versionMap[frameworkKey] || '').replace(/[\^~>=<]/g, '').split('.')[0] || 'unknown';
}

// ─── Port extraction ──────────────────────────────────────────────────────────

function extractPort(scripts = {}, defaultPort = 3000) {
  const scriptValues = Object.values(scripts).join(' ');

  // Explicit --port or -p flag wins
  const portMatch = scriptValues.match(/--port[=\s]+(\d+)/) || scriptValues.match(/-p[=\s]+(\d+)/);
  if (portMatch) return parseInt(portMatch[1], 10);

  // Explicit PORT=XXXX in script wins
  const envPortMatch = scriptValues.match(/\bPORT=(\d+)/);
  if (envPortMatch) return parseInt(envPortMatch[1], 10);

  // CRA (react-scripts) always defaults to 3000, even though the React
  // framework pattern carries 5173 (Vite default) as its defaultPort.
  // Without this check, CRA apps collide with a running Vite dev-server.
  if (scriptValues.includes('react-scripts')) return 3000;

  return defaultPort;
}

// ─── Start command resolution ─────────────────────────────────────────────────

function resolveStartCommand(pkg, pmRunCmd, framework) {
  const scripts = pkg?.scripts || {};
  const preferred = ['dev', 'start', 'serve', 'preview'];

  for (const script of preferred) {
    if (scripts[script]) {
      return `${pmRunCmd} ${script}`;
    }
  }

  if (framework?.defaultStartScript && scripts[framework.defaultStartScript]) {
    return `${pmRunCmd} ${framework.defaultStartScript}`;
  }

  return `${pmRunCmd} start`;
}

// ─── Route discovery from file system ────────────────────────────────────────

async function discoverFileSystemRoutes(projectDir, framework) {
  const routes = new Set(['/']);

  const routeDirs = {
    next: ['pages', 'app'],
    nuxt: ['pages'],
    react: ['src/pages', 'src/routes', 'pages'],
    vue: ['src/views', 'src/pages', 'src/router'],
    angular: ['src/app'],
    svelte: ['src/routes'],
    vite: ['src/pages'],
  };

  const dirs = routeDirs[framework?.key] || ['src/pages', 'pages', 'src/routes', 'src/views'];

  for (const dir of dirs) {
    const fullDir = path.join(projectDir, dir);
    if (!(await fileExists(fullDir))) continue;

    try {
      const files = await walkDir(fullDir);
      for (const file of files) {
        const rel = path.relative(fullDir, file);
        const route = fileToRoute(rel);
        if (route) routes.add(route);
      }
    } catch {
      // ignore
    }
  }

  return [...routes];
}

function fileToRoute(filePath) {
  const ext = path.extname(filePath);
  const allowed = ['.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte'];
  if (!allowed.includes(ext)) return null;

  let route = filePath.replace(/\\/g, '/').replace(ext, '');

  // Remove index
  route = route.replace(/\/index$/, '') || '/';

  // Convert [param] or :param to :param for display
  route = route.replace(/\[([^\]]+)\]/g, ':$1');

  // Ensure leading slash
  if (!route.startsWith('/')) route = '/' + route;

  // Skip special Next.js files
  if (route.includes('_app') || route.includes('_document') || route.includes('_error')) return null;

  return route;
}

async function walkDir(dir) {
  const results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkDir(fullPath)));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

// ─── Folder structure summary ─────────────────────────────────────────────────

async function summarizeFolderStructure(projectDir) {
  const structure = {};
  const topLevel = await fs.readdir(projectDir, { withFileTypes: true });

  for (const entry of topLevel) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    if (entry.isDirectory()) {
      try {
        const children = await fs.readdir(path.join(projectDir, entry.name));
        structure[entry.name] = children.filter((c) => !c.startsWith('.')).slice(0, 20);
      } catch {
        structure[entry.name] = [];
      }
    } else {
      structure[entry.name] = 'file';
    }
  }

  return structure;
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Analyzes a project directory and returns a complete ProjectAnalysis object.
 * @param {string} projectDir
 * @param {string} sessionId
 * @returns {Promise<ProjectAnalysis>}
 */
export async function analyzeProjectDirectory(projectDir, sessionId) {
  logger.info('Starting project analysis...', sessionId);

  const pkg = await safeReadJson(path.join(projectDir, 'package.json'));
  const pmInfo = await detectPackageManager(projectDir);
  const framework = await detectFramework(projectDir, pkg);

  const version = framework ? extractVersion(pkg, framework.key) : null;
  const preferredPort = extractPort(pkg?.scripts, framework?.defaultPort || 3000);
  // Find a port that is actually free right now — prevents Sentinel-X's own
  // dev server (or any other process) from silently intercepting health checks.
  const port = await findFreePort(preferredPort);
  if (port !== preferredPort) {
    logger.warn(`Port ${preferredPort} is already in use — using ${port} instead`, sessionId);
  }
  const startCommand = resolveStartCommand(pkg, pmInfo.runCmd, framework);
  const routes = await discoverFileSystemRoutes(projectDir, framework);
  const folderStructure = await summarizeFolderStructure(projectDir);

  // Read relevant config files for AI analysis
  const configContents = {};
  const configsToRead = [
    'vite.config.js', 'vite.config.ts',
    'next.config.js', 'next.config.mjs',
    'angular.json',
    'tailwind.config.js',
    'tsconfig.json',
  ];
  for (const configFile of configsToRead) {
    const content = await safeReadFile(path.join(projectDir, configFile));
    if (content) configContents[configFile] = content.slice(0, 2000); // Trim for API
  }

  const analysis = {
    framework: framework?.name || 'Unknown',
    frameworkKey: framework?.key || null,
    version,
    packageManager: pmInfo.manager,
    installCommand: pmInfo.installCmd,
    startCommand,
    port,
    routes,
    scripts: pkg?.scripts || {},
    dependencies: {
      direct: Object.keys(pkg?.dependencies || {}),
      dev: Object.keys(pkg?.devDependencies || {}),
    },
    folderStructure,
    configFiles: configContents,
    hasTypeScript: !!(pkg?.devDependencies?.typescript || pkg?.dependencies?.typescript),
    hasTailwind: !!(pkg?.devDependencies?.tailwindcss || pkg?.dependencies?.tailwindcss),
    hasTests: !!(
      pkg?.devDependencies?.jest ||
      pkg?.devDependencies?.vitest ||
      pkg?.devDependencies?.cypress ||
      pkg?.devDependencies?.playwright
    ),
    projectName: pkg?.name || 'unknown-project',
  };

  logger.info(`Framework detected: ${analysis.framework} v${version || '?'} via ${analysis.packageManager}`, sessionId);

  // Emit detection events
  emitFrameworkDetected(sessionId, analysis.framework, version, analysis.packageManager);
  emitRoutesDiscovered(sessionId, routes);

  // Augment with AI analysis
  try {
    logger.info('Running AI-powered project analysis...', sessionId);
    const aiInsights = await aiAnalyzeProject({
      framework: analysis.framework,
      dependencies: analysis.dependencies,
      folderStructure: analysis.folderStructure,
      routes: analysis.routes,
      scripts: analysis.scripts,
      configFiles: analysis.configFiles,
    });
    analysis.aiInsights = aiInsights;
    logger.info('AI analysis complete', sessionId);
  } catch (err) {
    logger.warn(`AI analysis failed, continuing without it: ${err.message}`, sessionId);
    analysis.aiInsights = null;
  }

  return analysis;
}
