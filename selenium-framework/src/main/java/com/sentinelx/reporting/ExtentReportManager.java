package com.sentinelx.reporting;

import com.aventstack.extentreports.ExtentReports;
import com.aventstack.extentreports.ExtentTest;
import com.aventstack.extentreports.MediaEntityBuilder;
import com.aventstack.extentreports.Status;
import com.aventstack.extentreports.reporter.ExtentSparkReporter;
import com.aventstack.extentreports.reporter.configuration.Theme;
import com.sentinelx.config.Constants;
import com.sentinelx.utils.ScreenshotUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * Extent Reports 5 manager. Provides HTML reports alongside JSON stdout output.
 */
public class ExtentReportManager {

    private static final Logger log = LoggerFactory.getLogger(ExtentReportManager.class);
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss");

    private static ExtentReports extentReports;
    private static String reportPath;

    private ExtentReportManager() {
        // Static utility
    }

    // ---------------------------------------------------------------
    // Initialization
    // ---------------------------------------------------------------

    /**
     * Initialize the ExtentReports instance. Safe to call once per suite.
     *
     * @param outputDir Directory to write the HTML report into
     * @return The initialised ExtentReports instance
     */
    public static synchronized ExtentReports initReports(String outputDir) {
        if (extentReports != null) {
            return extentReports;
        }

        try {
            Files.createDirectories(Paths.get(outputDir));
        } catch (Exception e) {
            log.warn("Could not create report directory {}: {}", outputDir, e.getMessage());
        }

        String timestamp = LocalDateTime.now().format(FMT);
        reportPath = outputDir + File.separator + "sentinel-x-report-" + timestamp + ".html";

        ExtentSparkReporter sparkReporter = new ExtentSparkReporter(reportPath);
        sparkReporter.config().setDocumentTitle("Sentinel-X AI Test Report");
        sparkReporter.config().setReportName("Automated QA Report");
        sparkReporter.config().setTheme(Theme.DARK);
        sparkReporter.config().setTimeStampFormat("yyyy-MM-dd HH:mm:ss");
        sparkReporter.config().setEncoding("UTF-8");
        sparkReporter.config().setCss(
            ".badge-primary { background-color: #7952b3 !important; }" +
            ".card-title { font-size: 14px; }" +
            "body { font-family: 'Segoe UI', Arial, sans-serif; }");

        extentReports = new ExtentReports();
        extentReports.attachReporter(sparkReporter);
        extentReports.setSystemInfo("Framework", "Sentinel-X Selenium Framework 1.0.0");
        extentReports.setSystemInfo("OS", System.getProperty("os.name"));
        extentReports.setSystemInfo("Java", System.getProperty("java.version"));
        extentReports.setSystemInfo("Browser", System.getProperty("browser", "chrome"));

        log.info("Extent report initialised: {}", reportPath);
        return extentReports;
    }

    /**
     * Get the current ExtentReports instance (must call initReports first).
     */
    public static ExtentReports getExtentReports() {
        return extentReports;
    }

    /**
     * Get the absolute path to the generated HTML report.
     */
    public static String getReportPath() {
        return reportPath;
    }

    // ---------------------------------------------------------------
    // Test creation
    // ---------------------------------------------------------------

    /**
     * Create a new test entry in the report.
     *
     * @param name        Test name
     * @param description Optional description
     * @return ExtentTest instance for logging
     */
    public static ExtentTest createTest(String name, String description) {
        if (extentReports == null) {
            log.warn("ExtentReports not initialised — call initReports() first");
            return null;
        }
        if (description != null && !description.isEmpty()) {
            return extentReports.createTest(name, description);
        }
        return extentReports.createTest(name);
    }

    /**
     * Create a test with a category tag.
     */
    public static ExtentTest createTest(String name, String description, String category) {
        ExtentTest test = createTest(name, description);
        if (test != null && category != null) {
            test.assignCategory(category);
        }
        return test;
    }

    // ---------------------------------------------------------------
    // Logging helpers
    // ---------------------------------------------------------------

    public static void logPass(ExtentTest test, String message) {
        if (test != null) {
            test.log(Status.PASS, message);
        }
    }

    public static void logFail(ExtentTest test, String message) {
        if (test != null) {
            test.log(Status.FAIL, message);
        }
    }

    public static void logInfo(ExtentTest test, String message) {
        if (test != null) {
            test.log(Status.INFO, message);
        }
    }

    public static void logWarning(ExtentTest test, String message) {
        if (test != null) {
            test.log(Status.WARNING, message);
        }
    }

    public static void logSkip(ExtentTest test, String message) {
        if (test != null) {
            test.log(Status.SKIP, message);
        }
    }

    public static void logException(ExtentTest test, Throwable t) {
        if (test != null) {
            test.log(Status.FAIL, t);
        }
    }

    // ---------------------------------------------------------------
    // Screenshot attachment
    // ---------------------------------------------------------------

    /**
     * Attach a screenshot to the test report.
     *
     * @param test      ExtentTest instance
     * @param filePath  Absolute path to screenshot file
     */
    public static void addScreenshot(ExtentTest test, String filePath) {
        if (test == null || filePath == null) return;
        try {
            String base64 = ScreenshotUtils.encodeToBase64(filePath);
            if (base64 != null) {
                test.addScreenCaptureFromBase64String(base64, "Screenshot");
            } else {
                test.addScreenCaptureFromPath(filePath);
            }
        } catch (Exception e) {
            log.warn("Failed to attach screenshot to report: {}", e.getMessage());
            try {
                test.addScreenCaptureFromPath(filePath);
            } catch (Exception e2) {
                log.debug("Fallback screenshot attach also failed");
            }
        }
    }

    /**
     * Attach a Base64-encoded screenshot directly.
     */
    public static void addScreenshotBase64(ExtentTest test, String base64) {
        if (test == null || base64 == null) return;
        try {
            test.addScreenCaptureFromBase64String(base64);
        } catch (Exception e) {
            log.warn("Failed to attach Base64 screenshot: {}", e.getMessage());
        }
    }

    // ---------------------------------------------------------------
    // Finalization
    // ---------------------------------------------------------------

    /**
     * Flush the report and write the HTML file. Call at end of suite.
     */
    public static synchronized void finalizeReport() {
        if (extentReports != null) {
            try {
                extentReports.flush();
                log.info("Extent report written: {}", reportPath);
            } catch (Exception e) {
                log.error("Failed to finalize Extent report: {}", e.getMessage());
            }
        }
    }

    /**
     * Reset the manager (for use between test runs).
     */
    public static synchronized void reset() {
        if (extentReports != null) {
            finalizeReport();
        }
        extentReports = null;
        reportPath = null;
    }
}
