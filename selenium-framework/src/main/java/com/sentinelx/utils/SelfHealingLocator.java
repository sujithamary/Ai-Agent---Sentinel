package com.sentinelx.utils;

import org.openqa.selenium.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Self-healing locator that tries multiple strategies in priority order:
 * data-testid > aria-label > id > name > css > text > xpath
 */
public class SelfHealingLocator {

    private static final Logger log = LoggerFactory.getLogger(SelfHealingLocator.class);

    // ---------------------------------------------------------------
    // Multi-strategy find
    // ---------------------------------------------------------------

    /**
     * Try multiple CSS/XPath locator strings in order, return the first match found.
     *
     * @param driver   WebDriver
     * @param locators Array of locator strings. Strings prefixed with "xpath:" use XPath;
     *                 everything else is treated as CSS.
     * @return WebElement on first success
     * @throws NoSuchElementException if all strategies fail
     */
    public static WebElement findElement(WebDriver driver, String[] locators) {
        List<String> tried = new ArrayList<>();
        for (String locator : locators) {
            if (locator == null || locator.trim().isEmpty()) continue;
            tried.add(locator);
            Optional<WebElement> found = tryLocator(driver, locator);
            if (found.isPresent()) {
                if (tried.size() > 1) {
                    recordHealing(locators[0], locator);
                }
                return found.get();
            }
        }
        throw new NoSuchElementException(
            "Self-healing locator exhausted all strategies. Tried: " + String.join(", ", tried));
    }

    /**
     * Try multiple By locators in order.
     */
    public static WebElement findElement(WebDriver driver, By[] locators) {
        List<String> tried = new ArrayList<>();
        for (By by : locators) {
            if (by == null) continue;
            tried.add(by.toString());
            try {
                WebElement el = driver.findElement(by);
                if (el != null && el.isDisplayed()) {
                    if (tried.size() > 1) {
                        recordHealing(locators[0].toString(), by.toString());
                    }
                    return el;
                }
            } catch (NoSuchElementException | StaleElementReferenceException ignored) {
                // Try next
            }
        }
        throw new NoSuchElementException(
            "Self-healing locator exhausted all By strategies. Tried: " + String.join(", ", tried));
    }

    /**
     * Find all elements using the first strategy that returns any results.
     */
    public static List<WebElement> findElements(WebDriver driver, String[] locators) {
        for (String locator : locators) {
            if (locator == null || locator.trim().isEmpty()) continue;
            List<WebElement> elements = tryLocatorAll(driver, locator);
            if (!elements.isEmpty()) {
                return elements;
            }
        }
        return new ArrayList<>();
    }

    // ---------------------------------------------------------------
    // Specific strategies
    // ---------------------------------------------------------------

    /**
     * Find by data-testid attribute (highest priority — stable, intentional selector).
     */
    public static Optional<WebElement> tryByTestId(WebDriver driver, String testId) {
        return tryLocator(driver, "[data-testid='" + testId + "']");
    }

    /**
     * Find by aria-label attribute.
     */
    public static Optional<WebElement> tryByAriaLabel(WebDriver driver, String label) {
        // Exact match first
        Optional<WebElement> exact = tryLocator(driver, "[aria-label='" + label + "']");
        if (exact.isPresent()) return exact;
        // Case-insensitive partial via XPath
        return tryLocator(driver, "xpath://*[contains(translate(@aria-label,'ABCDEFGHIJKLMNOPQRSTUVWXYZ'," +
            "'abcdefghijklmnopqrstuvwxyz'),'" + label.toLowerCase() + "')]");
    }

    /**
     * Find by element id.
     */
    public static Optional<WebElement> tryById(WebDriver driver, String id) {
        return tryLocator(driver, "#" + id);
    }

    /**
     * Find by name attribute.
     */
    public static Optional<WebElement> tryByName(WebDriver driver, String name) {
        return tryLocator(driver, "[name='" + name + "']");
    }

    /**
     * Find by CSS selector.
     */
    public static Optional<WebElement> tryByCss(WebDriver driver, String css) {
        return tryLocator(driver, css);
    }

    /**
     * Find by visible text content (case-insensitive partial match).
     */
    public static Optional<WebElement> tryByText(WebDriver driver, String text) {
        // Exact text
        Optional<WebElement> exact = tryLocator(driver, "xpath://*[normalize-space(text())='" + text + "']");
        if (exact.isPresent()) return exact;
        // Partial text
        return tryLocator(driver, "xpath://*[contains(text(),'" + text + "')]");
    }

    /**
     * Find by XPath.
     */
    public static Optional<WebElement> tryByXPath(WebDriver driver, String xpath) {
        return tryLocator(driver, "xpath:" + xpath);
    }

    /**
     * Full priority chain: testId -> ariaLabel -> id -> name -> css -> text.
     * Provide any subset of hints; null/empty strings are skipped.
     */
    public static WebElement findWithAllStrategies(WebDriver driver,
                                                    String testId,
                                                    String ariaLabel,
                                                    String id,
                                                    String name,
                                                    String css,
                                                    String text) {
        List<String> locators = new ArrayList<>();

        if (testId != null && !testId.isEmpty())
            locators.add("[data-testid='" + testId + "']");
        if (ariaLabel != null && !ariaLabel.isEmpty())
            locators.add("[aria-label='" + ariaLabel + "']");
        if (id != null && !id.isEmpty())
            locators.add("#" + id);
        if (name != null && !name.isEmpty())
            locators.add("[name='" + name + "']");
        if (css != null && !css.isEmpty())
            locators.add(css);
        if (text != null && !text.isEmpty())
            locators.add("xpath://*[contains(text(),'" + text + "')]");

        return findElement(driver, locators.toArray(new String[0]));
    }

    // ---------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------

    private static Optional<WebElement> tryLocator(WebDriver driver, String locator) {
        try {
            By by = toBy(locator);
            WebElement el = driver.findElement(by);
            return Optional.ofNullable(el);
        } catch (NoSuchElementException | InvalidSelectorException e) {
            return Optional.empty();
        } catch (Exception e) {
            log.debug("Locator '{}' threw: {}", locator, e.getMessage());
            return Optional.empty();
        }
    }

    private static List<WebElement> tryLocatorAll(WebDriver driver, String locator) {
        try {
            By by = toBy(locator);
            return driver.findElements(by);
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    /**
     * Convert a string locator to a By. Strings starting with "xpath:" use XPath.
     */
    public static By toBy(String locator) {
        if (locator.startsWith("xpath:")) {
            return By.xpath(locator.substring(6));
        }
        return By.cssSelector(locator);
    }

    /**
     * Log a healing event when a fallback locator was used.
     */
    public static void recordHealing(String original, String healed) {
        log.warn("[SELF-HEALING] Primary locator '{}' failed. Used fallback: '{}'", original, healed);
    }

    // ---------------------------------------------------------------
    // Convenience: check existence without throwing
    // ---------------------------------------------------------------

    public static boolean existsByTestId(WebDriver driver, String testId) {
        return tryByTestId(driver, testId).isPresent();
    }

    public static boolean existsByCss(WebDriver driver, String css) {
        return tryByCss(driver, css).isPresent();
    }

    public static boolean existsByText(WebDriver driver, String text) {
        return tryByText(driver, text).isPresent();
    }
}
