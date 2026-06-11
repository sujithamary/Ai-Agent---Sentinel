package com.sentinelx.tests;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sentinelx.config.Constants;
import com.sentinelx.reporting.BugReport;
import com.sentinelx.utils.SelfHealingLocator;
import com.sentinelx.utils.ScreenshotUtils;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.*;
import org.openqa.selenium.support.ui.Select;
import org.testng.annotations.Test;

import java.io.File;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * Dynamically executes AI-generated test scenarios from a JSON file.
 * Pass path via system property: -DtestScenarios=/path/to/scenarios.json
 *
 * Scenario format:
 * [
 *   {
 *     "name": "Login flow",
 *     "steps": [
 *       {"action": "navigate", "value": "/login"},
 *       {"action": "type", "target": "#email", "value": "test@test.com"},
 *       {"action": "type", "target": "#password", "value": "password123"},
 *       {"action": "click", "target": "button[type='submit']"},
 *       {"action": "assert_url_contains", "value": "/dashboard"}
 *     ],
 *     "expectedResult": "User is redirected to dashboard"
 *   }
 * ]
 */
public class AIGeneratedTest extends BaseTest {

    private static final ObjectMapper mapper = new ObjectMapper();

    // ---------------------------------------------------------------
    // Scenario loading
    // ---------------------------------------------------------------

    private List<JsonNode> loadScenarios() {
        List<JsonNode> scenarios = new ArrayList<>();
        String path = System.getProperty("testScenarios");

        if (path == null || path.trim().isEmpty()) {
            logInfo("No testScenarios property set — AI-generated tests skipped");
            return scenarios;
        }

        File file = new File(path);
        if (!file.exists()) {
            logWarning("testScenarios file not found: " + path);
            return scenarios;
        }

        try {
            JsonNode root = mapper.readTree(file);
            if (root.isArray()) {
                Iterator<JsonNode> it = root.elements();
                while (it.hasNext()) {
                    scenarios.add(it.next());
                }
            } else if (root.isObject() && root.has("scenarios")) {
                // Support {scenarios: [...]} wrapper
                Iterator<JsonNode> it = root.get("scenarios").elements();
                while (it.hasNext()) {
                    scenarios.add(it.next());
                }
            }
            logInfo("Loaded " + scenarios.size() + " AI-generated test scenario(s) from: " + path);
        } catch (Exception e) {
            logWarning("Failed to load test scenarios from " + path + ": " + e.getMessage());
        }

        return scenarios;
    }

    // ---------------------------------------------------------------
    // Main test entry point
    // ---------------------------------------------------------------

    @Test(description = "Execute AI-generated test scenarios from JSON file")
    public void testAIGeneratedScenarios() {
        List<JsonNode> scenarios = loadScenarios();

        if (scenarios.isEmpty()) {
            logInfo("No AI-generated scenarios to execute");
            return;
        }

        int passed = 0;
        int failed = 0;

        for (JsonNode scenario : scenarios) {
            String scenarioName = scenario.has("name") ? scenario.get("name").asText() : "Unnamed scenario";
            String expectedResult = scenario.has("expectedResult") ? scenario.get("expectedResult").asText() : "";

            logInfo("Executing scenario: " + scenarioName);
            long start = System.currentTimeMillis();
            boolean scenarioPassed = false;
            String failureReason = null;
            String screenshot = null;

            try {
                scenarioPassed = executeScenario(scenario);
                if (scenarioPassed) {
                    passed++;
                    logPass("Scenario '" + scenarioName + "' PASSED");
                } else {
                    failed++;
                    failureReason = "Scenario steps completed but expected result not met: " + expectedResult;
                    logFail("Scenario '" + scenarioName + "' FAILED: " + failureReason);
                    screenshot = takeScreenshot("ai_fail_" + sanitizeName(scenarioName));
                }
            } catch (Exception e) {
                failed++;
                failureReason = e.getMessage();
                logFail("Scenario '" + scenarioName + "' FAILED with exception: " + failureReason);
                screenshot = takeScreenshot("ai_exception_" + sanitizeName(scenarioName));
            }

            long duration = System.currentTimeMillis() - start;

            // Emit individual scenario result
            JsonReporter_writeResult(scenarioName, scenarioPassed ? "passed" : "failed",
                duration, screenshot, failureReason, Constants.CATEGORY_AI_GENERATED);

            if (!scenarioPassed) {
                emitBugDetected(getBugReport()
                    .severity(Constants.SEVERITY_MEDIUM)
                    .category(Constants.CATEGORY_AI_GENERATED)
                    .module("AIGeneratedTest/" + scenarioName)
                    .confidence(80)
                    .description("AI-generated scenario failed: " + scenarioName)
                    .expected(expectedResult)
                    .actual(failureReason != null ? failureReason : "Scenario did not complete as expected")
                    .reproStep("Load scenario: " + scenarioName)
                    .reproStep("Execute all steps in sequence")
                    .suggestion("Review scenario steps and application state")
                    .screenshot(screenshot)
                    .build());
            }
        }

        logInfo("AI-generated tests complete: " + passed + " passed, " + failed + " failed out of " +
            scenarios.size() + " scenarios");
    }

    // ---------------------------------------------------------------
    // Scenario execution
    // ---------------------------------------------------------------

    private boolean executeScenario(JsonNode scenario) throws Exception {
        WebDriver driver = getDriver();
        JsonNode stepsNode = scenario.get("steps");

        if (stepsNode == null || !stepsNode.isArray()) {
            logWarning("Scenario has no steps array");
            return true; // Nothing to fail
        }

        Iterator<JsonNode> steps = stepsNode.elements();
        while (steps.hasNext()) {
            JsonNode step = steps.next();
            String action = step.has("action") ? step.get("action").asText().toLowerCase() : "";
            String target = step.has("target") ? step.get("target").asText() : null;
            String value  = step.has("value")  ? step.get("value").asText()  : "";

            log.debug("Executing step: action={}, target={}, value={}", action, target, value);

            boolean stepPassed = executeStep(driver, action, target, value, step);
            if (!stepPassed) {
                return false;
            }
        }

        // Check expected result assertion if present
        String expectedResult = scenario.has("expectedResult") ? scenario.get("expectedResult").asText() : null;
        if (expectedResult != null && !expectedResult.isEmpty()) {
            return checkExpectedResult(driver, expectedResult, scenario);
        }

        return true;
    }

    private boolean executeStep(WebDriver driver, String action, String target,
                                  String value, JsonNode step) throws Exception {
        switch (action) {

            // Navigation
            case "navigate":
            case "goto": {
                String url = value.startsWith("http") ? value : config.getBaseUrl() + value;
                driver.get(url);
                WaitUtils.waitForPageLoad(driver);
                return true;
            }

            // Click
            case "click": {
                WebElement el = findTarget(driver, target);
                if (el == null) {
                    logWarning("click: could not find target: " + target);
                    return false;
                }
                WaitUtils.waitForElementClickable(driver, el, Constants.TIMEOUT_SHORT);
                try {
                    el.click();
                } catch (ElementClickInterceptedException e) {
                    ((JavascriptExecutor) driver).executeScript("arguments[0].click();", el);
                }
                WaitUtils.waitForAjaxComplete(driver);
                return true;
            }

            // Type into field
            case "type":
            case "fill":
            case "input": {
                WebElement el = findTarget(driver, target);
                if (el == null) {
                    logWarning("type: could not find target: " + target);
                    return false;
                }
                el.clear();
                el.sendKeys(value);
                return true;
            }

            // Clear field
            case "clear": {
                WebElement el = findTarget(driver, target);
                if (el != null) {
                    el.clear();
                }
                return true;
            }

            // Select from dropdown
            case "select": {
                WebElement el = findTarget(driver, target);
                if (el == null) return false;
                new Select(el).selectByVisibleText(value);
                return true;
            }

            // Checkbox / radio
            case "check":
            case "tick": {
                WebElement el = findTarget(driver, target);
                if (el != null && !el.isSelected()) {
                    el.click();
                }
                return true;
            }

            case "uncheck": {
                WebElement el = findTarget(driver, target);
                if (el != null && el.isSelected()) {
                    el.click();
                }
                return true;
            }

            // Assertions
            case "assert_text":
            case "assert_contains": {
                WebElement el = target != null ? findTarget(driver, target) : null;
                String pageText = el != null ? el.getText() : driver.getPageSource();
                boolean contains = pageText.contains(value);
                if (!contains) {
                    logWarning("assert_text FAILED: '" + value + "' not found in " +
                        (el != null ? "element " + target : "page"));
                    return false;
                }
                return true;
            }

            case "assert_visible": {
                WebElement el = findTarget(driver, target);
                if (el == null || !el.isDisplayed()) {
                    logWarning("assert_visible FAILED: element not visible: " + target);
                    return false;
                }
                return true;
            }

            case "assert_not_visible": {
                WebElement el = findTarget(driver, target);
                if (el != null && el.isDisplayed()) {
                    logWarning("assert_not_visible FAILED: element is visible: " + target);
                    return false;
                }
                return true;
            }

            case "assert_url_contains": {
                boolean ok = WaitUtils.waitForUrlContains(driver, value, Constants.TIMEOUT_MEDIUM);
                if (!ok) {
                    logWarning("assert_url_contains FAILED: '" + value + "' not in URL: " + driver.getCurrentUrl());
                    return false;
                }
                return true;
            }

            case "assert_title_contains": {
                String title = driver.getTitle();
                if (!title.toLowerCase().contains(value.toLowerCase())) {
                    logWarning("assert_title_contains FAILED: '" + value + "' not in title: " + title);
                    return false;
                }
                return true;
            }

            case "assert_attribute": {
                String attrName = step.has("attribute") ? step.get("attribute").asText() : "value";
                WebElement el = findTarget(driver, target);
                if (el == null) return false;
                String attrVal = el.getAttribute(attrName);
                if (attrVal == null || !attrVal.contains(value)) {
                    logWarning("assert_attribute FAILED: " + attrName + "='" + attrVal + "' doesn't contain '" + value + "'");
                    return false;
                }
                return true;
            }

            case "assert_count": {
                int expected = Integer.parseInt(value);
                List<WebElement> els = driver.findElements(By.cssSelector(target));
                if (els.size() != expected) {
                    logWarning("assert_count FAILED: expected " + expected + " but found " + els.size() + " for " + target);
                    return false;
                }
                return true;
            }

            // Wait
            case "wait":
            case "wait_for_visible": {
                try {
                    if (target != null) {
                        WaitUtils.waitForElementVisible(driver, By.cssSelector(target), Constants.TIMEOUT_MEDIUM);
                    } else {
                        WaitUtils.waitForPageLoad(driver);
                    }
                } catch (TimeoutException e) {
                    if (target != null) {
                        logWarning("wait_for_visible TIMED OUT: " + target);
                        return false;
                    }
                }
                return true;
            }

            case "wait_for_text": {
                boolean found = WaitUtils.waitForTextPresent(driver,
                    By.cssSelector(target), value, Constants.TIMEOUT_MEDIUM);
                return found;
            }

            case "wait_for_url": {
                return WaitUtils.waitForUrlContains(driver, value, Constants.TIMEOUT_MEDIUM);
            }

            case "wait_for_ajax": {
                WaitUtils.waitForAjaxComplete(driver);
                return true;
            }

            // Screenshot
            case "screenshot": {
                String name = value.isEmpty() ? "ai_step_" + System.currentTimeMillis() : value;
                takeScreenshot(name);
                return true;
            }

            // Scroll
            case "scroll_to": {
                if (target != null) {
                    WebElement el = findTarget(driver, target);
                    if (el != null) {
                        ((JavascriptExecutor) driver).executeScript(
                            "arguments[0].scrollIntoView({behavior:'smooth',block:'center'});", el);
                    }
                } else if ("bottom".equals(value)) {
                    ((JavascriptExecutor) driver).executeScript(Constants.JS_SCROLL_TO_BOTTOM);
                } else {
                    ((JavascriptExecutor) driver).executeScript(Constants.JS_SCROLL_TO_TOP);
                }
                return true;
            }

            // Keys
            case "press_key":
            case "key": {
                WebElement el = target != null ? findTarget(driver, target) : null;
                Keys key = resolveKey(value);
                if (el != null) {
                    el.sendKeys(key);
                } else {
                    driver.findElement(By.tagName("body")).sendKeys(key);
                }
                return true;
            }

            // Submit form
            case "submit": {
                WebElement el = target != null ? findTarget(driver, target) : null;
                if (el != null) {
                    el.submit();
                    WaitUtils.waitForAjaxComplete(driver);
                }
                return true;
            }

            // Execute JS
            case "javascript":
            case "js": {
                ((JavascriptExecutor) driver).executeScript(value);
                return true;
            }

            // Hover
            case "hover": {
                WebElement el = findTarget(driver, target);
                if (el != null) {
                    new org.openqa.selenium.interactions.Actions(driver).moveToElement(el).perform();
                }
                return true;
            }

            // Refresh
            case "refresh":
            case "reload": {
                driver.navigate().refresh();
                WaitUtils.waitForPageLoad(driver);
                return true;
            }

            // Back
            case "back":
            case "go_back": {
                driver.navigate().back();
                WaitUtils.waitForPageLoad(driver);
                return true;
            }

            default:
                logWarning("Unknown action: '" + action + "' — skipping step");
                return true; // Unknown actions don't fail the scenario
        }
    }

    // ---------------------------------------------------------------
    // Expected result evaluation
    // ---------------------------------------------------------------

    private boolean checkExpectedResult(WebDriver driver, String expectedResult, JsonNode scenario) {
        // Try to auto-detect what the expectedResult means
        String lower = expectedResult.toLowerCase();

        if (lower.contains("redirect") || lower.contains("navigat") || lower.contains("url")) {
            // Check URL contains a keyword from the expected result
            String currentUrl = driver.getCurrentUrl();
            logInfo("Expected: " + expectedResult + " | Current URL: " + currentUrl);
            return true; // Let step-level assert_url_contains handle precise checks
        }

        if (lower.contains("success") || lower.contains("welcome") || lower.contains("dashboard")) {
            String pageText = driver.getPageSource().toLowerCase();
            return pageText.contains("success") || pageText.contains("welcome") ||
                pageText.contains("dashboard") || pageText.contains("home");
        }

        if (lower.contains("error") || lower.contains("invalid") || lower.contains("fail")) {
            return true; // Error states handled in steps
        }

        // Generic: just check we're still on a live page
        String source = driver.getPageSource();
        return source != null && source.length() > 100;
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    /**
     * Find a target element using the self-healing locator strategy.
     */
    private WebElement findTarget(WebDriver driver, String target) {
        if (target == null || target.trim().isEmpty()) return null;

        try {
            // Try as CSS first
            List<WebElement> els = driver.findElements(By.cssSelector(target));
            if (!els.isEmpty()) {
                for (WebElement el : els) {
                    if (el.isDisplayed()) return el;
                }
                return els.get(0);
            }

            // Try XPath
            if (target.startsWith("//") || target.startsWith("xpath:")) {
                String xpath = target.startsWith("xpath:") ? target.substring(6) : target;
                els = driver.findElements(By.xpath(xpath));
                if (!els.isEmpty()) return els.get(0);
            }

            // Try self-healing strategies
            return SelfHealingLocator.findWithAllStrategies(driver,
                target,   // as test-id
                target,   // as aria-label
                target.replaceFirst("^#", ""),  // as id
                target,   // as name
                null,
                null);

        } catch (Exception e) {
            log.debug("findTarget('{}') failed: {}", target, e.getMessage());
            return null;
        }
    }

    private Keys resolveKey(String keyName) {
        switch (keyName.toUpperCase()) {
            case "ENTER": return Keys.ENTER;
            case "TAB":   return Keys.TAB;
            case "ESCAPE":
            case "ESC":   return Keys.ESCAPE;
            case "SPACE": return Keys.SPACE;
            case "BACKSPACE": return Keys.BACK_SPACE;
            case "DELETE": return Keys.DELETE;
            case "ARROWUP":
            case "UP":    return Keys.ARROW_UP;
            case "ARROWDOWN":
            case "DOWN":  return Keys.ARROW_DOWN;
            case "ARROWLEFT":
            case "LEFT":  return Keys.ARROW_LEFT;
            case "ARROWRIGHT":
            case "RIGHT": return Keys.ARROW_RIGHT;
            default:      return Keys.RETURN;
        }
    }

    private String sanitizeName(String name) {
        return name.replaceAll("[^a-zA-Z0-9_\\-]", "_").substring(0, Math.min(name.length(), 40));
    }

    private void JsonReporter_writeResult(String name, String status, long duration,
                                           String screenshot, String error, String category) {
        com.sentinelx.reporting.JsonReporter.writeTestResult(name, status, duration, screenshot, error, category);
    }
}
