package com.sentinelx;

import com.sentinelx.config.Config;
import com.sentinelx.reporting.JsonReporter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.testng.TestNG;
import org.testng.xml.XmlSuite;
import org.testng.xml.XmlTest;
import org.testng.xml.XmlClass;

import java.util.Arrays;
import java.util.Collections;

/**
 * Main entry point for running the framework as an executable JAR.
 * Also usable for programmatic test execution from Node.js via child_process.
 *
 * Exit codes:
 *   0 = all tests passed
 *   1 = test failures found
 *   2 = framework error
 */
public class Main {

    private static final Logger log = LoggerFactory.getLogger(Main.class);

    public static void main(String[] args) {
        log.info("Sentinel-X Selenium Framework v1.0.0 starting...");

        Config config = Config.getInstance();
        log.info("Base URL: {}", config.getBaseUrl());
        log.info("Browser: {}, Headless: {}", config.getBrowser(), config.isHeadless());

        try {
            int exitCode = runTests();
            log.info("Framework exiting with code: {}", exitCode);
            System.exit(exitCode);
        } catch (Exception e) {
            log.error("Framework error: {}", e.getMessage(), e);

            // Emit error event
            try {
                JsonReporter.ExecutionSummary summary = new JsonReporter.ExecutionSummary();
                summary.setTotal(0);
                summary.setPassed(0);
                summary.setFailed(0);
                summary.setBaseUrl(config.getBaseUrl());
                JsonReporter.writeExecutionSummary(summary);
            } catch (Exception ignored) {
                // Best-effort
            }

            System.exit(2);
        }
    }

    public static int runTests() {
        TestNG testNG = new TestNG();
        testNG.setUseDefaultListeners(true);
        testNG.setVerbose(1);

        // Use testng.xml if available, otherwise build suite programmatically
        try {
            testNG.setTestSuites(Collections.singletonList("testng.xml"));
        } catch (Exception e) {
            log.warn("Could not load testng.xml, building suite programmatically");
            testNG.setXmlSuites(Collections.singletonList(buildDynamicSuite()));
        }

        testNG.run();

        int status = testNG.getStatus();
        // TestNG status: 0=success, 1=failure, 2=skip, 8=error
        if (status == 0) return 0;
        if ((status & 1) != 0) return 1; // has failures
        if ((status & 8) != 0) return 2; // framework error
        return 1;
    }

    private static XmlSuite buildDynamicSuite() {
        XmlSuite suite = new XmlSuite();
        suite.setName("Sentinel-X Suite");
        suite.setParallel(XmlSuite.ParallelMode.NONE);

        String[] testClasses = {
            "com.sentinelx.tests.NavigationTest",
            "com.sentinelx.tests.FormValidationTest",
            "com.sentinelx.tests.ResponsiveTest",
            "com.sentinelx.tests.AccessibilityTest",
            "com.sentinelx.tests.AIGeneratedTest"
        };

        for (String className : testClasses) {
            XmlTest test = new XmlTest(suite);
            test.setName(className.substring(className.lastIndexOf('.') + 1));
            XmlClass xmlClass = new XmlClass(className);
            test.setClasses(Collections.singletonList(xmlClass));
        }

        return suite;
    }
}
