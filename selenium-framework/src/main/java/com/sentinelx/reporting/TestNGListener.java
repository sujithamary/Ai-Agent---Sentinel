package com.sentinelx.reporting;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.testng.*;

/**
 * TestNG listener for suite/test lifecycle events.
 * Integrates with ExtentReports and JsonReporter.
 */
public class TestNGListener implements ISuiteListener, ITestListener {

    private static final Logger log = LoggerFactory.getLogger(TestNGListener.class);

    // ---------------------------------------------------------------
    // ISuiteListener
    // ---------------------------------------------------------------

    @Override
    public void onStart(ISuite suite) {
        log.info("TestNG Suite starting: {}", suite.getName());
    }

    @Override
    public void onFinish(ISuite suite) {
        log.info("TestNG Suite finished: {}", suite.getName());
        // Ensure report is flushed
        ExtentReportManager.finalizeReport();
    }

    // ---------------------------------------------------------------
    // ITestListener
    // ---------------------------------------------------------------

    @Override
    public void onTestStart(ITestResult result) {
        log.debug("Test starting: {}", result.getName());
    }

    @Override
    public void onTestSuccess(ITestResult result) {
        log.debug("Test passed: {} ({}ms)", result.getName(),
            result.getEndMillis() - result.getStartMillis());
    }

    @Override
    public void onTestFailure(ITestResult result) {
        log.warn("Test failed: {}", result.getName());
        if (result.getThrowable() != null) {
            log.debug("Failure cause: {}", result.getThrowable().getMessage());
        }
    }

    @Override
    public void onTestSkipped(ITestResult result) {
        log.info("Test skipped: {}", result.getName());
    }

    @Override
    public void onTestFailedButWithinSuccessPercentage(ITestResult result) {
        log.warn("Test failed within success percentage: {}", result.getName());
    }

    @Override
    public void onTestFailedWithTimeout(ITestResult result) {
        log.warn("Test failed with timeout: {}", result.getName());
        onTestFailure(result);
    }

    @Override
    public void onStart(ITestContext context) {
        log.info("Test context starting: {}", context.getName());
    }

    @Override
    public void onFinish(ITestContext context) {
        log.info("Test context finished: {} | Passed={}, Failed={}, Skipped={}",
            context.getName(),
            context.getPassedTests().size(),
            context.getFailedTests().size(),
            context.getSkippedTests().size());
    }
}
