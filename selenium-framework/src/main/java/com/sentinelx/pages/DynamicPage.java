package com.sentinelx.pages;

import com.sentinelx.config.Constants;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.*;
import org.openqa.selenium.support.ui.Select;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.*;

/**
 * Dynamic page analyser. Discovers interactive elements, forms, navigation, and DOM structure
 * without any hard-coded selectors.
 */
public class DynamicPage extends BasePage {

    private static final Logger log = LoggerFactory.getLogger(DynamicPage.class);

    public DynamicPage(WebDriver driver) {
        super(driver);
    }

    // ---------------------------------------------------------------
    // Interactive element discovery
    // ---------------------------------------------------------------

    /**
     * Find all visible interactive elements: buttons, inputs, links, selects, textareas.
     */
    public List<WebElement> discoverInteractiveElements() {
        List<WebElement> result = new ArrayList<>();
        String[] selectors = {
            "button:not([disabled])",
            "input:not([type='hidden']):not([disabled])",
            "a[href]",
            "select:not([disabled])",
            "textarea:not([disabled])",
            "[role='button']:not([disabled])",
            "[role='link']",
            "[tabindex]:not([tabindex='-1'])"
        };

        Set<String> seen = new HashSet<>();
        for (String sel : selectors) {
            try {
                List<WebElement> found = driver.findElements(By.cssSelector(sel));
                for (WebElement el : found) {
                    try {
                        if (el.isDisplayed()) {
                            String key = el.getTagName() + "|" + el.getAttribute("id") + "|" + el.getAttribute("name");
                            if (seen.add(key)) {
                                result.add(el);
                            }
                        }
                    } catch (StaleElementReferenceException ignored) {
                        // Element gone, skip
                    }
                }
            } catch (Exception e) {
                log.debug("Selector '{}' failed: {}", sel, e.getMessage());
            }
        }

        log.info("Discovered {} interactive elements", result.size());
        return result;
    }

    // ---------------------------------------------------------------
    // Form discovery
    // ---------------------------------------------------------------

    /**
     * Discover all forms on the page and return structured data about each.
     *
     * @return List of maps describing each form:
     *         {id, action, method, fields: [{name, type, required}], submitButton}
     */
    public List<Map<String, Object>> discoverForms() {
        List<Map<String, Object>> forms = new ArrayList<>();
        List<WebElement> formElements = driver.findElements(By.tagName("form"));

        for (WebElement form : formElements) {
            try {
                Map<String, Object> formData = new LinkedHashMap<>();
                formData.put("id", form.getAttribute("id"));
                formData.put("action", form.getAttribute("action"));
                formData.put("method", form.getAttribute("method"));

                List<Map<String, String>> fields = new ArrayList<>();
                List<WebElement> inputs = form.findElements(By.cssSelector(
                    "input:not([type='hidden']), textarea, select"));

                for (WebElement input : inputs) {
                    Map<String, String> field = new LinkedHashMap<>();
                    field.put("type",     safeAttr(input, "type", input.getTagName()));
                    field.put("name",     safeAttr(input, "name", ""));
                    field.put("id",       safeAttr(input, "id", ""));
                    field.put("required", safeAttr(input, "required", "false"));
                    field.put("placeholder", safeAttr(input, "placeholder", ""));
                    field.put("label",    resolveLabel(form, input));
                    fields.add(field);
                }
                formData.put("fields", fields);

                // Find submit button
                List<WebElement> submits = form.findElements(
                    By.cssSelector("button[type='submit'], input[type='submit'], button:not([type])"));
                if (!submits.isEmpty()) {
                    formData.put("submitButton", submits.get(0).getText().trim());
                }

                formData.put("fieldCount", fields.size());
                forms.add(formData);
            } catch (StaleElementReferenceException e) {
                log.debug("Form became stale during discovery");
            }
        }

        // Also check for form-like structures without <form> tag
        if (formElements.isEmpty()) {
            Map<String, Object> pseudoForm = discoverPseudoForm();
            if (pseudoForm != null) forms.add(pseudoForm);
        }

        log.info("Discovered {} forms", forms.size());
        return forms;
    }

    /**
     * Look for inputs that are grouped together but not inside a <form> element.
     */
    private Map<String, Object> discoverPseudoForm() {
        List<WebElement> inputs = driver.findElements(By.cssSelector(
            "input:not([type='hidden']):not([form])"));
        if (inputs.isEmpty()) return null;

        Map<String, Object> pseudo = new LinkedHashMap<>();
        pseudo.put("id", "pseudo-form");
        pseudo.put("action", "(no form tag)");
        pseudo.put("method", "");
        List<Map<String, String>> fields = new ArrayList<>();
        for (WebElement input : inputs) {
            if (!input.isDisplayed()) continue;
            Map<String, String> field = new LinkedHashMap<>();
            field.put("type", safeAttr(input, "type", "text"));
            field.put("name", safeAttr(input, "name", ""));
            field.put("id",   safeAttr(input, "id", ""));
            fields.add(field);
        }
        pseudo.put("fields", fields);
        pseudo.put("fieldCount", fields.size());
        return fields.isEmpty() ? null : pseudo;
    }

    // ---------------------------------------------------------------
    // Navigation discovery
    // ---------------------------------------------------------------

    /**
     * Find all navigation link hrefs.
     */
    public List<String> discoverNavigation() {
        Set<String> navLinks = new LinkedHashSet<>();

        // Primary nav areas
        String[] navSelectors = {
            "nav a[href]",
            "header a[href]",
            "[role='navigation'] a[href]",
            ".navbar a[href]",
            ".nav a[href]",
            ".menu a[href]",
            "#menu a[href]",
            "#navigation a[href]",
            ".sidebar a[href]"
        };

        for (String sel : navSelectors) {
            try {
                List<WebElement> links = driver.findElements(By.cssSelector(sel));
                for (WebElement link : links) {
                    String href = link.getAttribute("href");
                    if (href != null && !href.isEmpty() && !href.startsWith("javascript:")
                        && !href.startsWith("mailto:") && !href.startsWith("tel:")) {
                        navLinks.add(href);
                    }
                }
            } catch (Exception e) {
                log.debug("Nav selector '{}' failed: {}", sel, e.getMessage());
            }
        }

        log.info("Discovered {} navigation links", navLinks.size());
        return new ArrayList<>(navLinks);
    }

    /**
     * Discover all unique hrefs on the page (not just nav).
     */
    public List<String> discoverAllLinks() {
        Set<String> allLinks = new LinkedHashSet<>();
        List<WebElement> anchors = driver.findElements(By.cssSelector("a[href]"));
        for (WebElement a : anchors) {
            String href = a.getAttribute("href");
            if (href != null && !href.isEmpty()
                && !href.startsWith("javascript:")
                && !href.startsWith("mailto:")
                && !href.startsWith("tel:")
                && !href.startsWith("#")) {
                allLinks.add(href);
            }
        }
        return new ArrayList<>(allLinks);
    }

    // ---------------------------------------------------------------
    // Modal discovery
    // ---------------------------------------------------------------

    /**
     * Find modal triggers (buttons/links that open dialogs) and check for open modals.
     *
     * @return Map with: {hasModal: bool, modalCount: int, modalTriggers: [...]}
     */
    public Map<String, Object> discoverModals() {
        Map<String, Object> result = new LinkedHashMap<>();

        // Check for open modals
        List<WebElement> openModals = driver.findElements(By.cssSelector(
            "[role='dialog']:not([hidden]), .modal.show, .modal.open, [data-modal-open='true']"));
        result.put("hasModal", !openModals.isEmpty());
        result.put("modalCount", openModals.size());

        // Find modal trigger buttons
        List<String> triggers = new ArrayList<>();
        List<WebElement> buttons = driver.findElements(By.cssSelector(
            "[data-toggle='modal'], [data-bs-toggle='modal'], [data-modal], " +
            "button[aria-haspopup='dialog'], [data-opens-modal]"));
        for (WebElement btn : buttons) {
            String text = btn.getText().trim();
            String target = btn.getAttribute("data-target");
            if (target == null) target = btn.getAttribute("data-bs-target");
            triggers.add(text + (target != null ? " -> " + target : ""));
        }
        result.put("modalTriggers", triggers);

        return result;
    }

    // ---------------------------------------------------------------
    // Full DOM structure analysis
    // ---------------------------------------------------------------

    /**
     * Analyse the full DOM structure and return a map of key page characteristics.
     */
    public Map<String, Object> getPageStructure() {
        Map<String, Object> structure = new LinkedHashMap<>();

        try {
            structure.put("title", driver.getTitle());
            structure.put("url", driver.getCurrentUrl());

            // Heading counts
            Map<String, Integer> headings = new LinkedHashMap<>();
            for (int i = 1; i <= 6; i++) {
                headings.put("h" + i, driver.findElements(By.tagName("h" + i)).size());
            }
            structure.put("headings", headings);

            // Interactive element counts
            structure.put("links", driver.findElements(By.cssSelector("a[href]")).size());
            structure.put("buttons", driver.findElements(By.cssSelector("button, input[type='button'], input[type='submit']")).size());
            structure.put("inputs", driver.findElements(By.cssSelector("input:not([type='hidden'])")).size());
            structure.put("forms", driver.findElements(By.tagName("form")).size());
            structure.put("images", driver.findElements(By.tagName("img")).size());
            structure.put("selects", driver.findElements(By.tagName("select")).size());
            structure.put("textareas", driver.findElements(By.tagName("textarea")).size());
            structure.put("iframes", driver.findElements(By.tagName("iframe")).size());

            // Main content sections
            structure.put("hasMain", !driver.findElements(By.cssSelector("main, [role='main'], #main")).isEmpty());
            structure.put("hasNav", !driver.findElements(By.cssSelector("nav, [role='navigation']")).isEmpty());
            structure.put("hasHeader", !driver.findElements(By.cssSelector("header, [role='banner']")).isEmpty());
            structure.put("hasFooter", !driver.findElements(By.cssSelector("footer, [role='contentinfo']")).isEmpty());
            structure.put("hasSidebar", !driver.findElements(By.cssSelector("aside, [role='complementary']")).isEmpty());

            // Page dimensions from JS
            JavascriptExecutor js = (JavascriptExecutor) driver;
            structure.put("pageHeight", js.executeScript(Constants.JS_GET_PAGE_HEIGHT));
            structure.put("viewportWidth", js.executeScript("return window.innerWidth;"));
            structure.put("viewportHeight", js.executeScript("return window.innerHeight;"));
            structure.put("hasHorizontalScrollbar",
                js.executeScript("return document.documentElement.scrollWidth > document.documentElement.clientWidth;"));

            // Login form detection
            structure.put("loginForm", detectLoginForm());

            // Navigation links
            structure.put("navigationLinks", discoverNavigation());

            // Modals
            structure.put("modals", discoverModals());

        } catch (Exception e) {
            log.warn("Error building page structure: {}", e.getMessage());
            structure.put("error", e.getMessage());
        }

        return structure;
    }

    // ---------------------------------------------------------------
    // Login form detection
    // ---------------------------------------------------------------

    /**
     * Check if the current page has a login form and return details.
     *
     * @return Map: {detected: bool, emailField: str, passwordField: str, submitButton: str}
     */
    public Map<String, Object> detectLoginForm() {
        Map<String, Object> result = new LinkedHashMap<>();

        List<WebElement> passwordFields = driver.findElements(By.cssSelector(Constants.SEL_PASSWORD_INPUT));
        if (passwordFields.isEmpty()) {
            result.put("detected", false);
            return result;
        }

        result.put("detected", true);

        // Find the email/username field near the password field
        List<WebElement> emailFields = driver.findElements(By.cssSelector(Constants.SEL_EMAIL_INPUT));
        if (emailFields.isEmpty()) {
            emailFields = driver.findElements(By.cssSelector(
                "input[type='text'][name*='user'], input[type='text'][name*='login'], " +
                "input[type='text'][id*='user'], input[type='text'][id*='login']"));
        }

        result.put("hasEmailField", !emailFields.isEmpty());
        if (!emailFields.isEmpty()) {
            result.put("emailFieldName", safeAttr(emailFields.get(0), "name", ""));
            result.put("emailFieldId", safeAttr(emailFields.get(0), "id", ""));
        }

        result.put("passwordFieldName", safeAttr(passwordFields.get(0), "name", ""));
        result.put("passwordFieldId", safeAttr(passwordFields.get(0), "id", ""));

        List<WebElement> submits = driver.findElements(By.cssSelector(Constants.SEL_SUBMIT_BUTTON));
        if (!submits.isEmpty()) {
            result.put("submitText", submits.get(0).getText().trim());
        }

        // Check for remember-me checkbox
        List<WebElement> remember = driver.findElements(By.cssSelector(
            "input[type='checkbox'][name*='remember'], input[type='checkbox'][id*='remember']"));
        result.put("hasRememberMe", !remember.isEmpty());

        // Social login buttons
        List<WebElement> socialBtns = driver.findElements(By.cssSelector(
            "[class*='google'], [class*='facebook'], [class*='github'], [class*='oauth'], " +
            "button[data-provider], a[href*='auth/google'], a[href*='auth/facebook']"));
        result.put("hasSocialLogin", !socialBtns.isEmpty());

        return result;
    }

    // ---------------------------------------------------------------
    // Systematic interaction
    // ---------------------------------------------------------------

    /**
     * Click each element in the list systematically. Scrolls to each element first.
     * Returns list of elements that were successfully clicked.
     */
    public List<WebElement> clickAll(List<WebElement> elements) {
        List<WebElement> clicked = new ArrayList<>();
        for (WebElement el : elements) {
            try {
                if (!el.isDisplayed() || !el.isEnabled()) continue;
                scrollToElement(el);
                WaitUtils.waitForAjaxComplete(driver, Constants.TIMEOUT_SHORT);
                el.click();
                WaitUtils.waitForAjaxComplete(driver, Constants.TIMEOUT_SHORT);
                clicked.add(el);
                log.debug("Clicked: {} {}", el.getTagName(), el.getText().trim());
            } catch (StaleElementReferenceException e) {
                log.debug("Element became stale before click");
            } catch (ElementClickInterceptedException e) {
                try {
                    ((JavascriptExecutor) driver).executeScript("arguments[0].click();", el);
                    clicked.add(el);
                } catch (Exception e2) {
                    log.debug("JS click also failed for element: {}", e2.getMessage());
                }
            } catch (Exception e) {
                log.debug("Could not click element: {}", e.getMessage());
            }
        }
        return clicked;
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    private String safeAttr(WebElement el, String attr, String defaultVal) {
        try {
            String val = el.getAttribute(attr);
            return (val != null) ? val : defaultVal;
        } catch (Exception e) {
            return defaultVal;
        }
    }

    /**
     * Attempt to find the label text associated with an input element.
     */
    private String resolveLabel(WebElement form, WebElement input) {
        try {
            String id = input.getAttribute("id");
            String ariaLabel = input.getAttribute("aria-label");
            if (ariaLabel != null && !ariaLabel.isEmpty()) return ariaLabel;

            if (id != null && !id.isEmpty()) {
                List<WebElement> labels = form.findElements(By.cssSelector("label[for='" + id + "']"));
                if (!labels.isEmpty()) return labels.get(0).getText().trim();
            }

            // Try wrapping label
            try {
                WebElement label = input.findElement(By.xpath("./ancestor::label[1]"));
                return label.getText().trim().replace(input.getAttribute("value"), "").trim();
            } catch (NoSuchElementException ignored) {
                // Not in a label
            }
        } catch (Exception ignored) {
            // Best-effort
        }
        return "";
    }
}
