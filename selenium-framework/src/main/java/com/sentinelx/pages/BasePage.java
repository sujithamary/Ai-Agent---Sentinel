package com.sentinelx.pages;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.sentinelx.config.Config;
import com.sentinelx.config.Constants;
import com.sentinelx.utils.SelfHealingLocator;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.*;
import org.openqa.selenium.interactions.Actions;
import org.openqa.selenium.support.ui.Select;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Base Page Object. All page objects extend this class.
 * Provides common interaction methods and JSON event emission.
 */
public abstract class BasePage {

    protected final Logger log = LoggerFactory.getLogger(getClass());
    protected WebDriver driver;
    protected WaitUtils waitUtils;          // Reference to static WaitUtils (kept for semantic clarity)
    protected SelfHealingLocator healer;    // Reference to static SelfHealingLocator

    private static final ObjectMapper mapper = new ObjectMapper()
        .configure(SerializationFeature.FAIL_ON_EMPTY_BEANS, false);
    private static final Config config = Config.getInstance();

    public BasePage(WebDriver driver) {
        this.driver = driver;
        // waitUtils and healer are static utilities; these fields serve as documentation hints
    }

    // ---------------------------------------------------------------
    // Navigation
    // ---------------------------------------------------------------

    public void navigateTo(String url) {
        String fullUrl;
        if (url.startsWith("http://") || url.startsWith("https://")) {
            fullUrl = url;
        } else {
            fullUrl = config.getBaseUrl() + (url.startsWith("/") ? url : "/" + url);
        }
        log.debug("Navigating to: {}", fullUrl);
        driver.get(fullUrl);
        WaitUtils.waitForPageLoad(driver);
    }

    public String getCurrentUrl() {
        return driver.getCurrentUrl();
    }

    public String getTitle() {
        return driver.getTitle();
    }

    public String getPageSource() {
        return driver.getPageSource();
    }

    public void navigateBack() {
        driver.navigate().back();
        WaitUtils.waitForPageLoad(driver);
    }

    public void navigateForward() {
        driver.navigate().forward();
        WaitUtils.waitForPageLoad(driver);
    }

    public void refresh() {
        driver.navigate().refresh();
        WaitUtils.waitForPageLoad(driver);
    }

    // ---------------------------------------------------------------
    // Element interactions
    // ---------------------------------------------------------------

    public boolean isElementPresent(By locator) {
        try {
            List<WebElement> elements = driver.findElements(locator);
            return !elements.isEmpty() && elements.get(0).isDisplayed();
        } catch (Exception e) {
            return false;
        }
    }

    public boolean isElementPresent(By locator, int timeoutSeconds) {
        try {
            WaitUtils.waitForElementVisible(driver, locator, timeoutSeconds);
            return true;
        } catch (TimeoutException e) {
            return false;
        }
    }

    public boolean isElementEnabled(By locator) {
        try {
            return driver.findElement(locator).isEnabled();
        } catch (NoSuchElementException e) {
            return false;
        }
    }

    public String getText(By locator) {
        try {
            WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
            return el.getText().trim();
        } catch (Exception e) {
            log.warn("Could not get text from {}: {}", locator, e.getMessage());
            return "";
        }
    }

    public String getAttribute(By locator, String attr) {
        try {
            WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_SHORT);
            return el.getAttribute(attr);
        } catch (Exception e) {
            return null;
        }
    }

    public void click(By locator) {
        log.debug("Clicking: {}", locator);
        WebElement el = WaitUtils.waitForElementClickable(driver, locator, Constants.TIMEOUT_MEDIUM);
        try {
            el.click();
        } catch (ElementClickInterceptedException e) {
            log.debug("Direct click intercepted, using JS click for: {}", locator);
            ((JavascriptExecutor) driver).executeScript("arguments[0].click();", el);
        }
        WaitUtils.waitForAjaxComplete(driver);
    }

    public void click(WebElement element) {
        try {
            WaitUtils.waitForElementClickable(driver, element, Constants.TIMEOUT_SHORT);
            element.click();
        } catch (ElementClickInterceptedException e) {
            ((JavascriptExecutor) driver).executeScript("arguments[0].click();", element);
        }
    }

    public void jsClick(By locator) {
        WebElement el = WaitUtils.waitForElementPresent(driver, locator, Constants.TIMEOUT_SHORT);
        ((JavascriptExecutor) driver).executeScript("arguments[0].click();", el);
        WaitUtils.waitForAjaxComplete(driver);
    }

    public void type(By locator, String text) {
        log.debug("Typing '{}' into: {}", text, locator);
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
        el.clear();
        el.sendKeys(text);
    }

    public void typeSlow(By locator, String text) {
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
        el.clear();
        for (char c : text.toCharArray()) {
            el.sendKeys(String.valueOf(c));
        }
    }

    public void clearAndType(By locator, String text) {
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
        el.clear();
        el.sendKeys(Keys.CONTROL + "a");
        el.sendKeys(text);
    }

    public void selectDropdown(By locator, String visibleText) {
        log.debug("Selecting '{}' from dropdown: {}", visibleText, locator);
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
        Select select = new Select(el);
        select.selectByVisibleText(visibleText);
    }

    public void selectDropdownByValue(By locator, String value) {
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
        new Select(el).selectByValue(value);
    }

    public void selectDropdownByIndex(By locator, int index) {
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_MEDIUM);
        new Select(el).selectByIndex(index);
    }

    public void pressKey(By locator, Keys key) {
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_SHORT);
        el.sendKeys(key);
    }

    public void submitForm(By locator) {
        WebElement el = WaitUtils.waitForElementPresent(driver, locator, Constants.TIMEOUT_SHORT);
        el.submit();
        WaitUtils.waitForAjaxComplete(driver);
    }

    // ---------------------------------------------------------------
    // Scroll
    // ---------------------------------------------------------------

    public void scrollToElement(By locator) {
        try {
            WebElement el = driver.findElement(locator);
            ((JavascriptExecutor) driver).executeScript(
                "arguments[0].scrollIntoView({behavior: 'smooth', block: 'center'});", el);
            WaitUtils.waitForAjaxComplete(driver, Constants.TIMEOUT_SHORT);
        } catch (Exception e) {
            log.debug("Could not scroll to element {}: {}", locator, e.getMessage());
        }
    }

    public void scrollToElement(WebElement element) {
        ((JavascriptExecutor) driver).executeScript(
            "arguments[0].scrollIntoView({behavior: 'smooth', block: 'center'});", element);
    }

    public void scrollToTop() {
        ((JavascriptExecutor) driver).executeScript(Constants.JS_SCROLL_TO_TOP);
    }

    public void scrollToBottom() {
        ((JavascriptExecutor) driver).executeScript(Constants.JS_SCROLL_TO_BOTTOM);
    }

    // ---------------------------------------------------------------
    // Hover
    // ---------------------------------------------------------------

    public void hoverOver(By locator) {
        WebElement el = WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_SHORT);
        new Actions(driver).moveToElement(el).perform();
    }

    // ---------------------------------------------------------------
    // JavaScript helpers
    // ---------------------------------------------------------------

    public Object executeJS(String script, Object... args) {
        return ((JavascriptExecutor) driver).executeScript(script, args);
    }

    public boolean hasHorizontalOverflow() {
        try {
            return (Boolean) executeJS(
                "return document.documentElement.scrollWidth > document.documentElement.clientWidth;");
        } catch (Exception e) {
            return false;
        }
    }

    // ---------------------------------------------------------------
    // Waiting helpers (convenience wrappers)
    // ---------------------------------------------------------------

    protected void waitForVisible(By locator) {
        WaitUtils.waitForElementVisible(driver, locator);
    }

    protected void waitForClickable(By locator) {
        WaitUtils.waitForElementClickable(driver, locator);
    }

    protected void waitForText(By locator, String text) {
        WaitUtils.waitForTextPresent(driver, locator, text);
    }

    // ---------------------------------------------------------------
    // JSON event emission (stdout protocol)
    // ---------------------------------------------------------------

    /**
     * Write a JSON event line to stdout for the Node.js backend.
     * Format: {"event":"<event>","data":{...},"timestamp":"<iso>"}
     */
    protected void emit(String event, Object data) {
        try {
            Map<String, Object> envelope = new HashMap<>();
            envelope.put("event", event);
            envelope.put("data", data);
            envelope.put("timestamp", Instant.now().toString());
            String json = mapper.writeValueAsString(envelope);
            System.out.println(json);
            System.out.flush();
        } catch (Exception e) {
            log.error("Failed to emit event '{}': {}", event, e.getMessage());
        }
    }

    // ---------------------------------------------------------------
    // Element discovery helpers
    // ---------------------------------------------------------------

    protected List<WebElement> findAll(By locator) {
        try {
            return driver.findElements(locator);
        } catch (Exception e) {
            return java.util.Collections.emptyList();
        }
    }

    protected WebElement findOne(By locator) {
        return WaitUtils.waitForElementVisible(driver, locator, Constants.TIMEOUT_SHORT);
    }

    protected WebElement findOneOrNull(By locator) {
        List<WebElement> els = driver.findElements(locator);
        return els.isEmpty() ? null : els.get(0);
    }
}
