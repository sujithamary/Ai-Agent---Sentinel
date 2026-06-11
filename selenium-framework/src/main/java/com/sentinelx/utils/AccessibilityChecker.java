package com.sentinelx.utils;

import com.sentinelx.config.Constants;
import org.openqa.selenium.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Accessibility checks: images alt text, form labels, contrast, keyboard nav, ARIA roles.
 */
public class AccessibilityChecker {

    private static final Logger log = LoggerFactory.getLogger(AccessibilityChecker.class);

    public static class A11yIssue {
        private final String type;
        private final String severity;
        private final String element;
        private final String description;
        private final String suggestion;

        public A11yIssue(String type, String severity, String element, String description, String suggestion) {
            this.type = type;
            this.severity = severity;
            this.element = element;
            this.description = description;
            this.suggestion = suggestion;
        }

        public String getType()        { return type; }
        public String getSeverity()    { return severity; }
        public String getElement()     { return element; }
        public String getDescription() { return description; }
        public String getSuggestion()  { return suggestion; }

        @Override
        public String toString() {
            return "[" + severity + "] " + type + ": " + description + " | Element: " + element;
        }
    }

    private AccessibilityChecker() {
        // Static utility
    }

    // ---------------------------------------------------------------
    // Image alt text
    // ---------------------------------------------------------------

    /**
     * Find all img elements that lack a meaningful alt attribute.
     */
    public static List<A11yIssue> checkImagesHaveAlt(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            List<WebElement> images = driver.findElements(By.tagName("img"));
            for (WebElement img : images) {
                String alt = img.getAttribute("alt");
                String role = img.getAttribute("role");
                String ariaHidden = img.getAttribute("aria-hidden");

                // Decorative images should have role="presentation" or aria-hidden="true"
                if ("true".equals(ariaHidden) || "presentation".equals(role) || "none".equals(role)) {
                    continue; // Intentionally decorative
                }

                if (alt == null) {
                    String src = img.getAttribute("src");
                    issues.add(new A11yIssue(
                        "MISSING_ALT",
                        Constants.SEVERITY_HIGH,
                        "img[src='" + truncate(src, 60) + "']",
                        "Image missing alt attribute",
                        "Add descriptive alt text or alt=\"\" for decorative images"
                    ));
                } else if (alt.trim().isEmpty()) {
                    // Empty alt is valid for decorative images — skip unless suspicious
                    String src = img.getAttribute("src");
                    if (src != null && src.contains("icon")) {
                        // Icons with empty alt might be fine
                        continue;
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Error checking image alt text: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // Form labels
    // ---------------------------------------------------------------

    /**
     * Check that every visible form input has an associated label.
     */
    public static List<A11yIssue> checkFormLabels(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            List<WebElement> inputs = driver.findElements(By.cssSelector(
                "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']):not([type='image'])," +
                "textarea, select"));

            for (WebElement input : inputs) {
                if (!input.isDisplayed()) continue;

                String id = input.getAttribute("id");
                String name = input.getAttribute("name");
                String ariaLabel = input.getAttribute("aria-label");
                String ariaLabelledby = input.getAttribute("aria-labelledby");
                String title = input.getAttribute("title");
                String placeholder = input.getAttribute("placeholder");
                String inputType = input.getAttribute("type");

                // Check explicit label
                boolean hasLabel = false;
                if (ariaLabel != null && !ariaLabel.trim().isEmpty()) {
                    hasLabel = true;
                } else if (ariaLabelledby != null && !ariaLabelledby.trim().isEmpty()) {
                    hasLabel = true;
                } else if (title != null && !title.trim().isEmpty()) {
                    hasLabel = true;
                } else if (id != null && !id.trim().isEmpty()) {
                    List<WebElement> labels = driver.findElements(By.cssSelector("label[for='" + id + "']"));
                    if (!labels.isEmpty()) {
                        hasLabel = true;
                    }
                }

                // Check wrapping label
                if (!hasLabel) {
                    try {
                        WebElement parent = input.findElement(By.xpath("./ancestor::label[1]"));
                        if (parent != null) hasLabel = true;
                    } catch (NoSuchElementException ignored) {
                        // Not wrapped in label
                    }
                }

                if (!hasLabel) {
                    String desc = (placeholder != null && !placeholder.isEmpty())
                        ? "Input has placeholder '" + placeholder + "' but no accessible label"
                        : "Input[type=" + inputType + "] has no accessible label";

                    issues.add(new A11yIssue(
                        "MISSING_LABEL",
                        Constants.SEVERITY_HIGH,
                        describeInput(input),
                        desc,
                        "Add a <label for=\"" + (id != null ? id : name) + "\"> or aria-label attribute"
                    ));
                }
            }
        } catch (Exception e) {
            log.warn("Error checking form labels: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // Heading structure
    // ---------------------------------------------------------------

    /**
     * Validate heading hierarchy (h1 exists, no skipped levels).
     */
    public static List<A11yIssue> checkHeadingStructure(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            List<WebElement> headings = driver.findElements(By.cssSelector(Constants.SEL_HEADING));
            if (headings.isEmpty()) {
                issues.add(new A11yIssue(
                    "NO_HEADINGS",
                    Constants.SEVERITY_MEDIUM,
                    "page",
                    "Page has no heading elements",
                    "Add at least one h1 to define the main topic"
                ));
                return issues;
            }

            boolean hasH1 = false;
            int prevLevel = 0;
            for (WebElement h : headings) {
                if (!h.isDisplayed()) continue;
                String tag = h.getTagName().toLowerCase();
                int level = Integer.parseInt(tag.substring(1));
                if (level == 1) hasH1 = true;

                if (prevLevel > 0 && level > prevLevel + 1) {
                    issues.add(new A11yIssue(
                        "SKIPPED_HEADING_LEVEL",
                        Constants.SEVERITY_MEDIUM,
                        tag,
                        "Heading jumps from h" + prevLevel + " to h" + level + " (skipped level)",
                        "Use sequential heading levels (h" + prevLevel + " -> h" + (prevLevel + 1) + ")"
                    ));
                }
                prevLevel = level;
            }

            if (!hasH1) {
                issues.add(new A11yIssue(
                    "MISSING_H1",
                    Constants.SEVERITY_MEDIUM,
                    "page",
                    "Page has no h1 element",
                    "Add exactly one h1 per page to describe the main content"
                ));
            }
        } catch (Exception e) {
            log.warn("Error checking heading structure: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // Color contrast (heuristic via JS)
    // ---------------------------------------------------------------

    /**
     * Basic contrast check via computed styles. Flags text elements with potentially
     * low contrast ratios (uses a simplified check — not WCAG-precise).
     */
    public static List<A11yIssue> checkColorContrast(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;

            @SuppressWarnings("unchecked")
            List<Map<String, Object>> results = (List<Map<String, Object>>) js.executeScript(
                "var issues = [];" +
                "var textElements = document.querySelectorAll('p,span,a,button,label,h1,h2,h3,h4,h5,h6,li');" +
                "var checked = 0;" +
                "for (var i = 0; i < Math.min(textElements.length, 50); i++) {" +
                "  var el = textElements[i];" +
                "  if (!el.offsetParent && el.tagName !== 'BODY') continue;" +
                "  var style = window.getComputedStyle(el);" +
                "  var color = style.color;" +
                "  var bg = style.backgroundColor;" +
                "  var fontSizePx = parseFloat(style.fontSize);" +
                "  var fontWeight = style.fontWeight;" +
                "  if (color === bg) {" +
                "    issues.push({element: el.tagName, issue: 'Text color equals background color', color: color, bg: bg});" +
                "  }" +
                "  if (color === 'rgba(0, 0, 0, 0)' || color === 'transparent') {" +
                "    issues.push({element: el.tagName, issue: 'Transparent text color detected', color: color, bg: bg});" +
                "  }" +
                "}" +
                "return issues;");

            if (results != null) {
                for (Map<String, Object> r : results) {
                    issues.add(new A11yIssue(
                        "COLOR_CONTRAST",
                        Constants.SEVERITY_HIGH,
                        String.valueOf(r.get("element")),
                        String.valueOf(r.get("issue")),
                        "Ensure text meets WCAG 2.1 AA contrast ratio (4.5:1 normal, 3:1 large text)"
                    ));
                }
            }
        } catch (Exception e) {
            log.warn("Error checking color contrast: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // Keyboard navigation
    // ---------------------------------------------------------------

    /**
     * Check that interactive elements are reachable via Tab key.
     */
    public static List<A11yIssue> checkKeyboardNavigation(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            // Find all focusable elements
            List<WebElement> focusable = driver.findElements(By.cssSelector(
                "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), " +
                "select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])"));

            for (WebElement el : focusable) {
                if (!el.isDisplayed()) continue;

                String tabindex = el.getAttribute("tabindex");
                // tabindex="-1" means not keyboard-focusable
                if ("-1".equals(tabindex)) {
                    String tag = el.getTagName();
                    if ("a".equals(tag) || "button".equals(tag)) {
                        issues.add(new A11yIssue(
                            "KEYBOARD_NOT_FOCUSABLE",
                            Constants.SEVERITY_HIGH,
                            describeElement(el),
                            "Interactive " + tag + " element has tabindex=-1 and is not keyboard-accessible",
                            "Remove tabindex=-1 or provide an alternative keyboard-accessible path"
                        ));
                    }
                }

                // Check buttons and links have meaningful text
                String tag = el.getTagName().toLowerCase();
                if ("a".equals(tag) || "button".equals(tag)) {
                    String text = el.getText().trim();
                    String ariaLabel = el.getAttribute("aria-label");
                    String ariaLabelledby = el.getAttribute("aria-labelledby");
                    String title = el.getAttribute("title");
                    if (text.isEmpty() && (ariaLabel == null || ariaLabel.isEmpty())
                        && (ariaLabelledby == null || ariaLabelledby.isEmpty())
                        && (title == null || title.isEmpty())) {
                        issues.add(new A11yIssue(
                            "EMPTY_INTERACTIVE_LABEL",
                            Constants.SEVERITY_HIGH,
                            describeElement(el),
                            "Interactive " + tag + " has no visible text or accessible name",
                            "Add descriptive text, aria-label, or title attribute"
                        ));
                    }
                }
            }

            // Check for focus indicator styles via JS
            try {
                JavascriptExecutor js = (JavascriptExecutor) driver;
                Boolean noOutline = (Boolean) js.executeScript(
                    "var style = document.styleSheets;" +
                    "var hasOutlineNone = false;" +
                    "for (var i = 0; i < style.length; i++) {" +
                    "  try {" +
                    "    var rules = style[i].cssRules || style[i].rules || [];" +
                    "    for (var j = 0; j < rules.length; j++) {" +
                    "      var rule = rules[j];" +
                    "      if (rule.selectorText && rule.selectorText.indexOf(':focus') !== -1) {" +
                    "        if (rule.style && (rule.style.outline === 'none' || rule.style.outline === '0')) {" +
                    "          hasOutlineNone = true;" +
                    "        }" +
                    "      }" +
                    "    }" +
                    "  } catch(e) {}" +
                    "}" +
                    "return hasOutlineNone;");
                if (Boolean.TRUE.equals(noOutline)) {
                    issues.add(new A11yIssue(
                        "FOCUS_INDICATOR_REMOVED",
                        Constants.SEVERITY_HIGH,
                        "CSS",
                        "CSS contains :focus { outline: none } which removes keyboard focus indicator",
                        "Provide a custom focus indicator or remove outline:none from :focus styles"
                    ));
                }
            } catch (Exception e) {
                log.debug("CSS rule inspection failed: {}", e.getMessage());
            }
        } catch (Exception e) {
            log.warn("Error checking keyboard navigation: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // ARIA roles
    // ---------------------------------------------------------------

    /**
     * Validate that elements using ARIA roles use valid, appropriate roles.
     */
    public static List<A11yIssue> checkAriaRoles(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            Set<String> validRoles = new HashSet<>(Arrays.asList(Constants.VALID_ARIA_LANDMARK_ROLES));
            validRoles.addAll(Arrays.asList(Constants.VALID_ARIA_WIDGET_ROLES));
            // Add structural roles
            validRoles.addAll(Arrays.asList(
                "article", "cell", "columnheader", "definition", "directory", "document",
                "feed", "figure", "group", "heading", "img", "list", "listitem", "math",
                "none", "note", "presentation", "row", "rowgroup", "rowheader", "separator",
                "table", "term", "toolbar", "tooltip", "tree", "treegrid"
            ));

            List<WebElement> roleElements = driver.findElements(By.cssSelector("[role]"));
            for (WebElement el : roleElements) {
                String role = el.getAttribute("role");
                if (role == null || role.trim().isEmpty()) continue;

                for (String singleRole : role.split("\\s+")) {
                    if (!validRoles.contains(singleRole.toLowerCase())) {
                        issues.add(new A11yIssue(
                            "INVALID_ARIA_ROLE",
                            Constants.SEVERITY_MEDIUM,
                            describeElement(el),
                            "Element has invalid ARIA role: '" + singleRole + "'",
                            "Use a valid WAI-ARIA role from https://www.w3.org/TR/wai-aria/"
                        ));
                    }
                }

                // Check required ARIA properties
                if ("checkbox".equals(role) || "radio".equals(role) || "switch".equals(role)) {
                    String checked = el.getAttribute("aria-checked");
                    if (checked == null) {
                        issues.add(new A11yIssue(
                            "MISSING_ARIA_STATE",
                            Constants.SEVERITY_MEDIUM,
                            describeElement(el),
                            "Element with role='" + role + "' missing required aria-checked state",
                            "Add aria-checked='true' or aria-checked='false'"
                        ));
                    }
                }
            }

            // Check for elements with aria-required but no form association
            List<WebElement> requiredInputs = driver.findElements(By.cssSelector("[required], [aria-required='true']"));
            for (WebElement el : requiredInputs) {
                String ariaRequired = el.getAttribute("aria-required");
                String required = el.getAttribute("required");
                if ("true".equals(ariaRequired) && required == null) {
                    // aria-required used without native required — acceptable but worth noting
                    log.debug("Element uses aria-required without native required: {}", describeElement(el));
                }
            }

        } catch (Exception e) {
            log.warn("Error checking ARIA roles: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // Focus indicators
    // ---------------------------------------------------------------

    /**
     * Check that visible focus indicators are present on interactive elements.
     */
    public static List<A11yIssue> checkFocusIndicators(WebDriver driver) {
        List<A11yIssue> issues = new ArrayList<>();
        try {
            List<WebElement> interactive = driver.findElements(By.cssSelector(
                "a[href], button:not([disabled]), input:not([disabled]):not([type='hidden']), " +
                "select:not([disabled]), textarea:not([disabled])"));

            // Limit to first 20 to avoid excessive focus calls
            int checked = 0;
            JavascriptExecutor js = (JavascriptExecutor) driver;

            for (WebElement el : interactive) {
                if (checked >= 20) break;
                if (!el.isDisplayed()) continue;

                try {
                    // Get outline before focus
                    String outlineBefore = (String) js.executeScript(
                        "return window.getComputedStyle(arguments[0]).outline;", el);

                    js.executeScript("arguments[0].focus();", el);
                    WaitUtils.waitForAjaxComplete(driver, 1);

                    String outlineAfter = (String) js.executeScript(
                        "return window.getComputedStyle(arguments[0]).outline;", el);

                    // Check if focus changed anything visible
                    boolean hasVisibleFocus =
                        (outlineAfter != null && !outlineAfter.equals("none") &&
                         !outlineAfter.equals("0px none rgb(0, 0, 0)") &&
                         !outlineAfter.equals("currentcolor none 0px") &&
                         !outlineAfter.trim().isEmpty());

                    if (!hasVisibleFocus) {
                        // Also check box-shadow (common custom focus indicator)
                        String boxShadow = (String) js.executeScript(
                            "return window.getComputedStyle(arguments[0]).boxShadow;", el);
                        if (boxShadow == null || boxShadow.equals("none")) {
                            issues.add(new A11yIssue(
                                "NO_FOCUS_INDICATOR",
                                Constants.SEVERITY_HIGH,
                                describeElement(el),
                                "Interactive element has no visible focus indicator when focused",
                                "Add CSS :focus styles with outline or box-shadow"
                            ));
                        }
                    }
                    checked++;
                } catch (Exception e) {
                    log.debug("Could not check focus for element: {}", e.getMessage());
                }
            }
        } catch (Exception e) {
            log.warn("Error checking focus indicators: {}", e.getMessage());
        }
        return issues;
    }

    // ---------------------------------------------------------------
    // Full report
    // ---------------------------------------------------------------

    /**
     * Run all accessibility checks and return a combined list of issues.
     */
    public static List<A11yIssue> generateA11yReport(WebDriver driver) {
        List<A11yIssue> all = new ArrayList<>();
        all.addAll(checkImagesHaveAlt(driver));
        all.addAll(checkFormLabels(driver));
        all.addAll(checkHeadingStructure(driver));
        all.addAll(checkColorContrast(driver));
        all.addAll(checkKeyboardNavigation(driver));
        all.addAll(checkAriaRoles(driver));
        log.info("Accessibility report: {} issues found", all.size());
        return all;
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    private static String describeElement(WebElement el) {
        try {
            String tag = el.getTagName();
            String id = el.getAttribute("id");
            String cls = el.getAttribute("class");
            String text = el.getText();
            StringBuilder sb = new StringBuilder(tag);
            if (id != null && !id.isEmpty()) sb.append("#").append(id);
            if (cls != null && !cls.isEmpty()) {
                String firstClass = cls.split("\\s+")[0];
                sb.append(".").append(firstClass);
            }
            if (text != null && !text.isEmpty()) sb.append("[\"").append(truncate(text, 30)).append("\"]");
            return sb.toString();
        } catch (Exception e) {
            return "element";
        }
    }

    private static String describeInput(WebElement el) {
        try {
            String type = el.getAttribute("type");
            String name = el.getAttribute("name");
            String id = el.getAttribute("id");
            return "input[type=" + type + "][name=" + name + "][id=" + id + "]";
        } catch (Exception e) {
            return "input";
        }
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "...";
    }
}
