package com.sentinelx.utils;

import com.sentinelx.config.Constants;
import org.openqa.selenium.*;
import org.openqa.selenium.support.ui.ExpectedCondition;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.FluentWait;
import org.openqa.selenium.support.ui.WebDriverWait;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;
import java.util.List;

/**
 * Smart wait utilities. Zero Thread.sleep — all waits are condition-based.
 */
public class WaitUtils {

    private static final Logger log = LoggerFactory.getLogger(WaitUtils.class);

    private WaitUtils() {
        // Static utility
    }

    // ---------------------------------------------------------------
    // Core wait builders
    // ---------------------------------------------------------------

    public static WebDriverWait wait(WebDriver driver, int seconds) {
        return new WebDriverWait(driver, Duration.ofSeconds(seconds));
    }

    public static FluentWait<WebDriver> fluentWait(WebDriver driver, int seconds) {
        return new FluentWait<>(driver)
            .withTimeout(Duration.ofSeconds(seconds))
            .pollingEvery(Duration.ofMillis(Constants.POLL_INTERVAL_MS))
            .ignoring(NoSuchElementException.class)
            .ignoring(StaleElementReferenceException.class);
    }

    // ---------------------------------------------------------------
    // Element visibility
    // ---------------------------------------------------------------

    /**
     * Wait for an element to be visible. Returns the element.
     */
    public static WebElement waitForElementVisible(WebDriver driver, By locator, int seconds) {
        log.debug("Waiting for element visible: {}", locator);
        try {
            return wait(driver, seconds).until(ExpectedConditions.visibilityOfElementLocated(locator));
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for element visible: {}", locator);
            throw e;
        }
    }

    /**
     * Wait for element visible with default explicit wait.
     */
    public static WebElement waitForElementVisible(WebDriver driver, By locator) {
        return waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
    }

    /**
     * Wait for element to be invisible (disappear).
     */
    public static boolean waitForElementInvisible(WebDriver driver, By locator, int seconds) {
        log.debug("Waiting for element invisible: {}", locator);
        try {
            return wait(driver, seconds).until(ExpectedConditions.invisibilityOfElementLocated(locator));
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for element invisible: {}", locator);
            return false;
        }
    }

    // ---------------------------------------------------------------
    // Element clickability
    // ---------------------------------------------------------------

    /**
     * Wait for an element to be clickable. Returns the element.
     */
    public static WebElement waitForElementClickable(WebDriver driver, By locator, int seconds) {
        log.debug("Waiting for element clickable: {}", locator);
        try {
            return wait(driver, seconds).until(ExpectedConditions.elementToBeClickable(locator));
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for element clickable: {}", locator);
            throw e;
        }
    }

    public static WebElement waitForElementClickable(WebDriver driver, By locator) {
        return waitForElementClickable(driver, locator, Constants.TIMEOUT_MEDIUM);
    }

    public static WebElement waitForElementClickable(WebDriver driver, WebElement element, int seconds) {
        return wait(driver, seconds).until(ExpectedConditions.elementToBeClickable(element));
    }

    // ---------------------------------------------------------------
    // Element presence
    // ---------------------------------------------------------------

    public static WebElement waitForElementPresent(WebDriver driver, By locator, int seconds) {
        log.debug("Waiting for element present: {}", locator);
        return wait(driver, seconds).until(ExpectedConditions.presenceOfElementLocated(locator));
    }

    public static List<WebElement> waitForElementsPresent(WebDriver driver, By locator, int seconds) {
        return wait(driver, seconds).until(ExpectedConditions.presenceOfAllElementsLocatedBy(locator));
    }

    // ---------------------------------------------------------------
    // Page load
    // ---------------------------------------------------------------

    /**
     * Wait for document.readyState === 'complete'.
     */
    public static void waitForPageLoad(WebDriver driver) {
        waitForPageLoad(driver, Constants.TIMEOUT_PAGE_LOAD);
    }

    public static void waitForPageLoad(WebDriver driver, int seconds) {
        log.debug("Waiting for page load...");
        try {
            wait(driver, seconds).until((ExpectedCondition<Boolean>) d -> {
                JavascriptExecutor js = (JavascriptExecutor) d;
                return "complete".equals(js.executeScript(Constants.JS_DOCUMENT_READY));
            });
            log.debug("Page load complete");
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for page load after {}s", seconds);
        }
    }

    // ---------------------------------------------------------------
    // AJAX / jQuery
    // ---------------------------------------------------------------

    /**
     * Wait for AJAX calls to complete. Checks jQuery.active and fetch/XHR state.
     */
    public static void waitForAjaxComplete(WebDriver driver) {
        waitForAjaxComplete(driver, Constants.TIMEOUT_AJAX);
    }

    public static void waitForAjaxComplete(WebDriver driver, int seconds) {
        log.debug("Waiting for AJAX to complete...");
        try {
            fluentWait(driver, seconds).until(d -> {
                JavascriptExecutor js = (JavascriptExecutor) d;
                try {
                    // Check jQuery
                    Boolean jQueryDone = (Boolean) js.executeScript(Constants.JS_JQUERY_ACTIVE);
                    // Check document ready
                    Boolean docReady = "complete".equals(js.executeScript(Constants.JS_DOCUMENT_READY));
                    return jQueryDone && docReady;
                } catch (JavascriptException e) {
                    return true; // JS not available, consider done
                }
            });
        } catch (TimeoutException e) {
            log.debug("AJAX wait timeout (may be intentional for long requests)");
        }
    }

    // ---------------------------------------------------------------
    // URL conditions
    // ---------------------------------------------------------------

    /**
     * Wait for URL to contain the given text.
     */
    public static boolean waitForUrlContains(WebDriver driver, String text) {
        return waitForUrlContains(driver, text, Constants.TIMEOUT_MEDIUM);
    }

    public static boolean waitForUrlContains(WebDriver driver, String text, int seconds) {
        log.debug("Waiting for URL to contain: {}", text);
        try {
            return wait(driver, seconds).until(ExpectedConditions.urlContains(text));
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for URL to contain: {}", text);
            return false;
        }
    }

    public static boolean waitForUrlToBe(WebDriver driver, String url, int seconds) {
        try {
            return wait(driver, seconds).until(ExpectedConditions.urlToBe(url));
        } catch (TimeoutException e) {
            return false;
        }
    }

    // ---------------------------------------------------------------
    // Text conditions
    // ---------------------------------------------------------------

    /**
     * Wait for an element to contain specific text.
     */
    public static boolean waitForTextPresent(WebDriver driver, By locator, String text) {
        return waitForTextPresent(driver, locator, text, Constants.TIMEOUT_MEDIUM);
    }

    public static boolean waitForTextPresent(WebDriver driver, By locator, String text, int seconds) {
        log.debug("Waiting for text '{}' in element: {}", text, locator);
        try {
            return wait(driver, seconds).until(ExpectedConditions.textToBePresentInElementLocated(locator, text));
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for text '{}' in: {}", text, locator);
            return false;
        }
    }

    public static boolean waitForTextNotEmpty(WebDriver driver, By locator, int seconds) {
        try {
            return wait(driver, seconds).until(d -> {
                try {
                    String text = d.findElement(locator).getText();
                    return text != null && !text.trim().isEmpty();
                } catch (NoSuchElementException | StaleElementReferenceException e) {
                    return false;
                }
            });
        } catch (TimeoutException e) {
            return false;
        }
    }

    // ---------------------------------------------------------------
    // Element count
    // ---------------------------------------------------------------

    /**
     * Wait for a specific number of elements to be present.
     */
    public static boolean waitForElementCount(WebDriver driver, By locator, int count) {
        return waitForElementCount(driver, locator, count, Constants.TIMEOUT_MEDIUM);
    }

    public static boolean waitForElementCount(WebDriver driver, By locator, int count, int seconds) {
        log.debug("Waiting for {} elements: {}", count, locator);
        try {
            wait(driver, seconds).until(d -> {
                List<WebElement> elements = d.findElements(locator);
                return elements.size() == count;
            });
            return true;
        } catch (TimeoutException e) {
            log.warn("Timeout waiting for {} elements at {}", count, locator);
            return false;
        }
    }

    public static boolean waitForMinElementCount(WebDriver driver, By locator, int minCount, int seconds) {
        try {
            wait(driver, seconds).until(d -> d.findElements(locator).size() >= minCount);
            return true;
        } catch (TimeoutException e) {
            return false;
        }
    }

    // ---------------------------------------------------------------
    // Attribute conditions
    // ---------------------------------------------------------------

    public static boolean waitForAttributeContains(WebDriver driver, By locator, String attribute,
                                                    String value, int seconds) {
        try {
            return wait(driver, seconds).until(
                ExpectedConditions.attributeContains(locator, attribute, value));
        } catch (TimeoutException e) {
            return false;
        }
    }

    public static boolean waitForAttributeToBeNotEmpty(WebDriver driver, By locator,
                                                        String attribute, int seconds) {
        try {
            return wait(driver, seconds).until(
                ExpectedConditions.attributeToBeNotEmpty(driver.findElement(locator), attribute));
        } catch (TimeoutException | NoSuchElementException e) {
            return false;
        }
    }

    // ---------------------------------------------------------------
    // Loading indicator
    // ---------------------------------------------------------------

    /**
     * Wait for loading spinners / skeleton screens to disappear.
     */
    public static void waitForLoadingToDisappear(WebDriver driver) {
        By loadingBy = By.cssSelector(Constants.SEL_LOADING);
        try {
            // First wait for it to appear (short), then wait for it to disappear
            List<WebElement> loaders = driver.findElements(loadingBy);
            if (!loaders.isEmpty()) {
                waitForElementInvisible(driver, loadingBy, Constants.TIMEOUT_LONG);
            }
        } catch (Exception e) {
            log.debug("No loading indicator found or already gone");
        }
    }

    // ---------------------------------------------------------------
    // Frame / Alert
    // ---------------------------------------------------------------

    public static Alert waitForAlert(WebDriver driver, int seconds) {
        return wait(driver, seconds).until(ExpectedConditions.alertIsPresent());
    }

    public static boolean waitForFrameAndSwitch(WebDriver driver, By frameLocator, int seconds) {
        try {
            wait(driver, seconds).until(ExpectedConditions.frameToBeAvailableAndSwitchToIt(frameLocator));
            return true;
        } catch (TimeoutException e) {
            return false;
        }
    }
}
