package com.sentinelx.tests;

import com.aventstack.extentreports.ExtentReports;
import com.aventstack.extentreports.ExtentTest;
import com.sentinelx.config.Config;
import com.sentinelx.config.Constants;
import com.sentinelx.driver.WebDriverFactory;
import com.sentinelx.reporting.BugReport;
import com.sentinelx.reporting.ExtentReportManager;
import com.sentinelx.reporting.JsonReporter;
import com.sentinelx.utils.ConsoleErrorCaptor;
import com.sentinelx.utils.ScreenshotUtils;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.WebDriver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.testng.ITestResult;
import org.testng.annotations.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * TestNG base test class. All test classes extend this.
 */
public abstract class BaseTest {

    protected static final Logger log = LoggerFactory.getLogger(BaseTest.class);
    protected static final Config config = Config.getInstance();

    // Thread-local ExtentTest (for potential parallel use)
    private static final ThreadLocal<ExtentTest> extentTestThreadLocal = new ThreadLocal<>();
    private static final ThreadLocal<Long> testStartTime = new ThreadLocal<>();

    // Suite-level counters
    private static final AtomicInteger suitePassed = new AtomicInteger(0);
    private static final AtomicInteger suiteFailed = new AtomicInteger(0);
    private static final AtomicInteger suiteSkipped = new AtomicInteger(0);
    private static final AtomicInteger bugCount = new AtomicInteger(0);
    private static final AtomicLong suiteStartMs = new AtomicLong(0);

    // ---------------------------------------------------------------
    // Suite lifecycle
    // ---------------------------------------------------------------

    @BeforeSuite(alwaysRun = true)
    public void setUpSuite() {
        suiteStartMs.set(System.currentTimeMillis());
        suitePassed.set(0);
        suiteFailed.set(0);
        suiteSkipped.set(0);
        bugCount.set(0);

        log.info("=== Sentinel-X Test Suite Starting ===");
        log.info("Base URL: {}", config.getBaseUrl());
        log.info("Browser: {}", config.getBrowser());
        log.info("Headless: {}", config.isHeadless());

        // Initialise WebDriver (shared instance for sequential execution)
        WebDriverFactory.getDriver();

        // Initialise Extent Reports
        ExtentReportManager.initReports(config.getReportDir());

        // Emit suite start event
        JsonReporter.writeSuiteStart("Sentinel-X Suite", config.getBaseUrl(), 0);
    }

    @AfterSuite(alwaysRun = true)
    public void tearDownSuite() {
        log.info("=== Sentinel-X Test Suite Complete ===");
        log.info("Passed: {}, Failed: {}, Skipped: {}, Bugs: {}",
            suitePassed.get(), suiteFailed.get(), suiteSkipped.get(), bugCount.get());

        // Finalise reports
        ExtentReportManager.finalizeReport();

        // Emit execution summary
        JsonReporter.ExecutionSummary summary = new JsonReporter.ExecutionSummary();
        summary.setTotal(suitePassed.get() + suiteFailed.get() + suiteSkipped.get());
        summary.setPassed(suitePassed.get());
        summary.setFailed(suiteFailed.get());
        summary.setSkipped(suiteSkipped.get());
        summary.setBugsFound(bugCount.get());
        summary.setTotalDurationMs(System.currentTimeMillis() - suiteStartMs.get());
        summary.setReportPath(ExtentReportManager.getReportPath());
        summary.setBaseUrl(config.getBaseUrl());
        JsonReporter.writeExecutionSummary(summary);

        // Emit suite end
        JsonReporter.writeSuiteEnd("Sentinel-X Suite",
            System.currentTimeMillis() - suiteStartMs.get(),
            suitePassed.get(), suiteFailed.get(), suiteSkipped.get());

        // Quit driver
        WebDriverFactory.quitDriver();
    }

    // ---------------------------------------------------------------
    // Method lifecycle
    // ---------------------------------------------------------------

    @BeforeMethod(alwaysRun = true)
    public void setUpMethod(java.lang.reflect.Method method) {
        testStartTime.set(System.currentTimeMillis());
        String testName = method.getName();
        log.info("--- Starting test: {} ---", testName);

        WebDriver driver = getDriver();

        // Navigate to base URL
        try {
            driver.get(config.getBaseUrl());
            WaitUtils.waitForPageLoad(driver);
        } catch (Exception e) {
            log.warn("Could not navigate to base URL before test: {}", e.getMessage());
        }

        // Inject error captors
        ConsoleErrorCaptor.injectAllCaptors(driver);
        ConsoleErrorCaptor.clearErrors(driver);

        // Create Extent test entry
        String category = getCategoryForTest(testName);
        ExtentTest test = ExtentReportManager.createTest(testName, "", category);
        extentTestThreadLocal.set(test);
    }

    @AfterMethod(alwaysRun = true)
    public void tearDownMethod(ITestResult result) {
        long duration = System.currentTimeMillis() - testStartTime.get();
        String testName = result.getName();
        String status;
        String errorMsg = null;
        String screenshotPath = null;

        switch (result.getStatus()) {
            case ITestResult.SUCCESS:
                status = Constants.STATUS_PASSED;
                suitePassed.incrementAndGet();
                ExtentReportManager.logPass(getCurrentExtentTest(), "Test passed");
                break;

            case ITestResult.FAILURE:
                status = Constants.STATUS_FAILED;
                suiteFailed.incrementAndGet();
                Throwable ex = result.getThrowable();
                errorMsg = ex != null ? ex.getMessage() : "Unknown failure";

                // Screenshot on failure
                if (config.isScreenshotOnFailure() && WebDriverFactory.hasDriver()) {
                    screenshotPath = ScreenshotUtils.takeScreenshot(getDriver(), "FAIL_" + testName);
                    if (screenshotPath != null) {
                        ExtentReportManager.addScreenshot(getCurrentExtentTest(), screenshotPath);
                    }
                }

                ExtentReportManager.logFail(getCurrentExtentTest(),
                    "Test failed: " + (errorMsg != null ? errorMsg : ""));
                if (ex != null) {
                    ExtentReportManager.logException(getCurrentExtentTest(), ex);
                }
                break;

            case ITestResult.SKIP:
                status = Constants.STATUS_SKIPPED;
                suiteSkipped.incrementAndGet();
                ExtentReportManager.logSkip(getCurrentExtentTest(), "Test skipped");
                break;

            default:
                status = Constants.STATUS_ERROR;
                suiteFailed.incrementAndGet();
        }

        log.info("Test '{}' {}: {}ms", testName, status.toUpperCase(), duration);

        // Always emit test result
        String category = getCategoryForTest(testName);
        emitTestResult(testName, status, duration, screenshotPath, errorMsg, category);
    }

    // ---------------------------------------------------------------
    // Driver access
    // ---------------------------------------------------------------

    protected WebDriver getDriver() {
        return WebDriverFactory.getDriver();
    }

    // ---------------------------------------------------------------
    // Emit helpers
    // ---------------------------------------------------------------

    /**
     * Emit a test:result JSON line to stdout.
     */
    protected void emitTestResult(String name, String status, long durationMs,
                                   String screenshot, String error, String category) {
        JsonReporter.writeTestResult(name, status, durationMs, screenshot, error, category);
    }

    /**
     * Emit a bug:detected JSON line to stdout and increment bug counter.
     */
    protected void emitBugDetected(BugReport bug) {
        bugCount.incrementAndGet();
        JsonReporter.writeBugDetected(bug);
        ExtentReportManager.logWarning(getCurrentExtentTest(),
            "[BUG DETECTED] " + bug.getSeverity() + ": " + bug.getDescription());
        if (bug.getScreenshot() != null) {
            ExtentReportManager.addScreenshot(getCurrentExtentTest(), bug.getScreenshot());
        }
    }

    /**
     * Get a BugReport builder pre-populated with console logs and network errors.
     */
    protected BugReport.Builder getBugReport() {
        List<String> consoleLogs = new ArrayList<>();
        List<String> networkErrors = new ArrayList<>();
        if (WebDriverFactory.hasDriver()) {
            consoleLogs = ConsoleErrorCaptor.getConsoleErrors(getDriver());
            networkErrors = ConsoleErrorCaptor.getNetworkErrors(getDriver());
        }
        return BugReport.builder()
            .consoleLogs(consoleLogs)
            .networkErrors(networkErrors);
    }

    // ---------------------------------------------------------------
    // Screenshot helpers
    // ---------------------------------------------------------------

    protected String takeScreenshot(String name) {
        return ScreenshotUtils.takeScreenshot(getDriver(), name);
    }

    protected String takeScreenshotForBug(String testName) {
        String path = ScreenshotUtils.takeScreenshot(getDriver(), "BUG_" + testName);
        if (path != null) {
            ExtentReportManager.addScreenshot(getCurrentExtentTest(), path);
        }
        return path;
    }

    // ---------------------------------------------------------------
    // Extent test access
    // ---------------------------------------------------------------

    protected ExtentTest getCurrentExtentTest() {
        return extentTestThreadLocal.get();
    }

    protected void logInfo(String message) {
        log.info(message);
        ExtentReportManager.logInfo(getCurrentExtentTest(), message);
    }

    protected void logPass(String message) {
        log.info("[PASS] " + message);
        ExtentReportManager.logPass(getCurrentExtentTest(), message);
    }

    protected void logFail(String message) {
        log.error("[FAIL] " + message);
        ExtentReportManager.logFail(getCurrentExtentTest(), message);
    }

    protected void logWarning(String message) {
        log.warn("[WARN] " + message);
        ExtentReportManager.logWarning(getCurrentExtentTest(), message);
    }

    // ---------------------------------------------------------------
    // Category resolution
    // ---------------------------------------------------------------

    protected String getCategoryForTest(String testName) {
        if (testName.toLowerCase().contains("navigation") || testName.toLowerCase().contains("route")
            || testName.toLowerCase().contains("link") || testName.toLowerCase().contains("breadcrumb")) {
            return Constants.CATEGORY_NAVIGATION;
        } else if (testName.toLowerCase().contains("form") || testName.toLowerCase().contains("email")
            || testName.toLowerCase().contains("password") || testName.toLowerCase().contains("injection")
            || testName.toLowerCase().contains("xss")) {
            return Constants.CATEGORY_FORM;
        } else if (testName.toLowerCase().contains("responsive") || testName.toLowerCase().contains("mobile")
            || testName.toLowerCase().contains("tablet") || testName.toLowerCase().contains("desktop")) {
            return Constants.CATEGORY_RESPONSIVE;
        } else if (testName.toLowerCase().contains("accessibility") || testName.toLowerCase().contains("a11y")
            || testName.toLowerCase().contains("aria") || testName.toLowerCase().contains("keyboard")) {
            return Constants.CATEGORY_ACCESSIBILITY;
        } else if (testName.toLowerCase().contains("ai") || testName.toLowerCase().contains("generated")) {
            return Constants.CATEGORY_AI_GENERATED;
        }
        return "General";
    }

    protected long getTestDuration() {
        Long start = testStartTime.get();
        return start != null ? System.currentTimeMillis() - start : 0;
    }
}
