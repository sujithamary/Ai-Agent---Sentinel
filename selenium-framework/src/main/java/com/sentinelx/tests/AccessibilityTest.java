package com.sentinelx.tests;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sentinelx.config.Constants;
import com.sentinelx.reporting.BugReport;
import com.sentinelx.utils.AccessibilityChecker;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.testng.annotations.Test;

import java.util.ArrayList;
import java.util.List;

/**
 * Accessibility tests: alt text, form labels, heading structure, keyboard nav, focus indicators.
 */
public class AccessibilityTest extends BaseTest {

    private List<String> getTestRoutes() {
        String routesJson = System.getProperty("routes", "[\"/\"]");
        List<String> routes = new ArrayList<>();
        try {
            ObjectMapper mapper = new ObjectMapper();
            routes = mapper.readValue(routesJson,
                mapper.getTypeFactory().constructCollectionType(List.class, String.class));
        } catch (Exception e) {
            routes.add("/");
        }
        return routes;
    }

    // ---------------------------------------------------------------
    // Tests
    // ---------------------------------------------------------------

    @Test(description = "All images have meaningful alt text or are marked decorative")
    public void testImageAltText() {
        WebDriver driver = getDriver();
        List<String> routes = getTestRoutes();
        int totalIssues = 0;

        for (String route : routes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            List<AccessibilityChecker.A11yIssue> issues = AccessibilityChecker.checkImagesHaveAlt(driver);

            for (AccessibilityChecker.A11yIssue issue : issues) {
                totalIssues++;
                String screenshot = takeScreenshot("a11y_alt_" + route.replace("/", "_"));
                emitBugDetected(getBugReport()
                    .severity(issue.getSeverity())
                    .category(Constants.CATEGORY_ACCESSIBILITY)
                    .module("Accessibility/" + route)
                    .confidence(90)
                    .description("[" + route + "] " + issue.getDescription())
                    .expected("All images have descriptive alt text")
                    .actual(issue.getDescription())
                    .reproStep("Navigate to " + config.getBaseUrl() + route)
                    .reproStep("Inspect: " + issue.getElement())
                    .suggestion(issue.getSuggestion())
                    .screenshot(screenshot)
                    .build());
            }

            if (issues.isEmpty()) {
                logPass("Route " + route + ": all images have appropriate alt text");
            } else {
                logWarning("Route " + route + ": " + issues.size() + " alt text issue(s)");
            }
        }

        logInfo("Image alt text test complete. Total issues: " + totalIssues);
    }

    @Test(description = "All form inputs have associated labels")
    public void testFormLabels() {
        WebDriver driver = getDriver();
        List<String> routes = getTestRoutes();

        // Also check form-specific routes
        String[] extraRoutes = {"/login", "/register", "/signup", "/contact"};

        List<String> allRoutes = new ArrayList<>(routes);
        for (String extra : extraRoutes) {
            if (!allRoutes.contains(extra)) allRoutes.add(extra);
        }

        int totalIssues = 0;

        for (String route : allRoutes) {
            try {
                driver.get(config.getBaseUrl() + route);
                WaitUtils.waitForPageLoad(driver);

                // Check if we actually got to a real page
                if (driver.getPageSource().toLowerCase().contains("404") &&
                    driver.getPageSource().toLowerCase().contains("not found")) {
                    continue;
                }

                List<AccessibilityChecker.A11yIssue> issues = AccessibilityChecker.checkFormLabels(driver);

                for (AccessibilityChecker.A11yIssue issue : issues) {
                    totalIssues++;
                    String screenshot = takeScreenshot("a11y_label_" + route.replace("/", "_"));
                    emitBugDetected(getBugReport()
                        .severity(issue.getSeverity())
                        .category(Constants.CATEGORY_ACCESSIBILITY)
                        .module("Accessibility/FormLabels/" + route)
                        .confidence(85)
                        .description("[" + route + "] " + issue.getDescription())
                        .expected("All form inputs have accessible labels")
                        .actual(issue.getDescription())
                        .reproStep("Navigate to " + config.getBaseUrl() + route)
                        .reproStep("Run accessibility scan for form labels")
                        .suggestion(issue.getSuggestion())
                        .screenshot(screenshot)
                        .build());
                }

                if (issues.isEmpty()) {
                    logPass("Route " + route + ": all form inputs have labels");
                } else {
                    logWarning("Route " + route + ": " + issues.size() + " form label issue(s)");
                }
            } catch (Exception e) {
                log.debug("Could not check route {} for form labels: {}", route, e.getMessage());
            }
        }

        logInfo("Form label test complete. Total issues: " + totalIssues);
    }

    @Test(description = "Page heading structure follows correct hierarchy (h1 present, no skips)")
    public void testHeadingStructure() {
        WebDriver driver = getDriver();
        List<String> routes = getTestRoutes();
        int totalIssues = 0;

        for (String route : routes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            List<AccessibilityChecker.A11yIssue> issues = AccessibilityChecker.checkHeadingStructure(driver);

            // Log heading structure for debugging
            StringBuilder headingLog = new StringBuilder("Headings on " + route + ": ");
            for (int i = 1; i <= 6; i++) {
                List<WebElement> hElements = driver.findElements(By.tagName("h" + i));
                if (!hElements.isEmpty()) {
                    headingLog.append("h").append(i).append("(").append(hElements.size()).append(") ");
                }
            }
            logInfo(headingLog.toString());

            for (AccessibilityChecker.A11yIssue issue : issues) {
                totalIssues++;
                emitBugDetected(getBugReport()
                    .severity(issue.getSeverity())
                    .category(Constants.CATEGORY_ACCESSIBILITY)
                    .module("Accessibility/HeadingStructure/" + route)
                    .confidence(85)
                    .description("[" + route + "] " + issue.getDescription())
                    .expected("Proper heading hierarchy starting with h1")
                    .actual(issue.getDescription())
                    .reproStep("Navigate to " + config.getBaseUrl() + route)
                    .reproStep("Inspect heading elements")
                    .suggestion(issue.getSuggestion())
                    .build());
            }

            if (issues.isEmpty()) {
                logPass("Route " + route + ": heading structure is correct");
            }
        }

        logInfo("Heading structure test complete. Total issues: " + totalIssues);
    }

    @Test(description = "Keyboard navigation: interactive elements are reachable via keyboard")
    public void testKeyboardNavigation() {
        WebDriver driver = getDriver();
        List<String> routes = getTestRoutes();
        int totalIssues = 0;

        for (String route : routes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            List<AccessibilityChecker.A11yIssue> issues = AccessibilityChecker.checkKeyboardNavigation(driver);

            for (AccessibilityChecker.A11yIssue issue : issues) {
                totalIssues++;
                String screenshot = takeScreenshot("a11y_keyboard_" + route.replace("/", "_"));
                emitBugDetected(getBugReport()
                    .severity(issue.getSeverity())
                    .category(Constants.CATEGORY_ACCESSIBILITY)
                    .module("Accessibility/Keyboard/" + route)
                    .confidence(85)
                    .description("[" + route + "] " + issue.getDescription())
                    .expected("All interactive elements keyboard accessible")
                    .actual(issue.getDescription())
                    .reproStep("Navigate to " + config.getBaseUrl() + route)
                    .reproStep("Tab through all interactive elements")
                    .suggestion(issue.getSuggestion())
                    .screenshot(screenshot)
                    .build());
            }

            // Count focusable elements
            List<WebElement> focusable = driver.findElements(By.cssSelector(
                "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), " +
                "select:not([disabled]), textarea:not([disabled])"));
            logInfo("Route " + route + ": " + focusable.size() + " focusable elements found");

            if (issues.isEmpty()) {
                logPass("Route " + route + ": keyboard navigation check passed");
            }
        }

        logInfo("Keyboard navigation test complete. Total issues: " + totalIssues);
    }

    @Test(description = "Focus indicators are visible on interactive elements")
    public void testFocusIndicators() {
        WebDriver driver = getDriver();
        List<String> routes = getTestRoutes();
        int totalIssues = 0;

        for (String route : routes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            List<AccessibilityChecker.A11yIssue> issues = AccessibilityChecker.checkFocusIndicators(driver);

            for (AccessibilityChecker.A11yIssue issue : issues) {
                totalIssues++;
                emitBugDetected(getBugReport()
                    .severity(issue.getSeverity())
                    .category(Constants.CATEGORY_ACCESSIBILITY)
                    .module("Accessibility/FocusIndicator/" + route)
                    .confidence(70)
                    .description("[" + route + "] " + issue.getDescription())
                    .expected("Visible focus indicator on all interactive elements")
                    .actual(issue.getDescription())
                    .reproStep("Navigate to " + config.getBaseUrl() + route)
                    .reproStep("Tab to interactive elements and observe focus indicator")
                    .suggestion(issue.getSuggestion())
                    .hypothesis("CSS removes default browser focus outline without providing custom one")
                    .build());
            }

            if (issues.isEmpty()) {
                logPass("Route " + route + ": focus indicators appear to be present");
            } else {
                logWarning("Route " + route + ": " + issues.size() + " focus indicator issue(s)");
            }
        }

        // Also check ARIA roles
        for (String route : routes) {
            try {
                driver.get(config.getBaseUrl() + route);
                WaitUtils.waitForPageLoad(driver);

                List<AccessibilityChecker.A11yIssue> ariaIssues = AccessibilityChecker.checkAriaRoles(driver);
                for (AccessibilityChecker.A11yIssue issue : ariaIssues) {
                    totalIssues++;
                    emitBugDetected(getBugReport()
                        .severity(issue.getSeverity())
                        .category(Constants.CATEGORY_ACCESSIBILITY)
                        .module("Accessibility/ARIA/" + route)
                        .confidence(80)
                        .description("[" + route + "] " + issue.getDescription())
                        .expected("Valid WAI-ARIA roles used correctly")
                        .actual(issue.getDescription())
                        .suggestion(issue.getSuggestion())
                        .build());
                }
            } catch (Exception e) {
                log.debug("ARIA check failed for {}: {}", route, e.getMessage());
            }
        }

        logInfo("Focus indicators & ARIA test complete. Total issues: " + totalIssues);
    }
}
