package com.sentinelx.config;

/**
 * Framework-wide constants: test categories, common selectors, timeouts, viewport sizes.
 */
public final class Constants {

    private Constants() {
        // Utility class
    }

    // ---------------------------------------------------------------
    // Test Categories
    // ---------------------------------------------------------------
    public static final String CATEGORY_NAVIGATION    = "Navigation";
    public static final String CATEGORY_FORM          = "FormValidation";
    public static final String CATEGORY_RESPONSIVE    = "Responsive";
    public static final String CATEGORY_ACCESSIBILITY = "Accessibility";
    public static final String CATEGORY_SECURITY      = "Security";
    public static final String CATEGORY_PERFORMANCE   = "Performance";
    public static final String CATEGORY_AI_GENERATED  = "AIGenerated";
    public static final String CATEGORY_VISUAL        = "Visual";

    // ---------------------------------------------------------------
    // Bug Severities
    // ---------------------------------------------------------------
    public static final String SEVERITY_CRITICAL = "Critical";
    public static final String SEVERITY_HIGH     = "High";
    public static final String SEVERITY_MEDIUM   = "Medium";
    public static final String SEVERITY_LOW      = "Low";

    // ---------------------------------------------------------------
    // Test Status
    // ---------------------------------------------------------------
    public static final String STATUS_PASSED  = "passed";
    public static final String STATUS_FAILED  = "failed";
    public static final String STATUS_SKIPPED = "skipped";
    public static final String STATUS_ERROR   = "error";

    // ---------------------------------------------------------------
    // Event Names (stdout protocol)
    // ---------------------------------------------------------------
    public static final String EVENT_TEST_RESULT    = "test:result";
    public static final String EVENT_BUG_DETECTED   = "bug:detected";
    public static final String EVENT_SUITE_START    = "suite:start";
    public static final String EVENT_SUITE_END      = "suite:end";
    public static final String EVENT_EXECUTION_SUMMARY = "execution:summary";

    // ---------------------------------------------------------------
    // Common CSS/XPath Selectors
    // ---------------------------------------------------------------
    public static final String SEL_ALL_LINKS      = "a[href]";
    public static final String SEL_ALL_BUTTONS    = "button, input[type='button'], input[type='submit']";
    public static final String SEL_ALL_INPUTS     = "input:not([type='hidden']), textarea, select";
    public static final String SEL_ALL_IMAGES     = "img";
    public static final String SEL_ALL_FORMS      = "form";
    public static final String SEL_NAV_LINKS      = "nav a, header a, [role='navigation'] a";
    public static final String SEL_MODAL          = "[role='dialog'], .modal, [data-modal]";
    public static final String SEL_ERROR_MSG      = "[class*='error'], [class*='Error'], [role='alert'], .alert-danger";
    public static final String SEL_SUCCESS_MSG    = "[class*='success'], [class*='Success'], .alert-success";
    public static final String SEL_LOADING        = "[class*='loading'], [class*='spinner'], [class*='skeleton']";
    public static final String SEL_HEADING        = "h1, h2, h3, h4, h5, h6";
    public static final String SEL_MAIN_CONTENT   = "main, [role='main'], #main, #content, .main-content";
    public static final String SEL_SKIP_LINK      = "a[href='#main'], a[href='#content'], .skip-link, [class*='skip']";
    public static final String SEL_BREADCRUMB     = "nav[aria-label*='breadcrumb'], .breadcrumb, [class*='breadcrumb']";

    // Login form selectors (heuristic)
    public static final String SEL_LOGIN_FORM       = "form[action*='login'], form[id*='login'], form[class*='login']";
    public static final String SEL_EMAIL_INPUT      = "input[type='email'], input[name*='email'], input[id*='email']";
    public static final String SEL_PASSWORD_INPUT   = "input[type='password']";
    public static final String SEL_SUBMIT_BUTTON    = "button[type='submit'], input[type='submit']";

    // ---------------------------------------------------------------
    // Timeouts (seconds)
    // ---------------------------------------------------------------
    public static final int TIMEOUT_SHORT        = 5;
    public static final int TIMEOUT_MEDIUM       = 15;
    public static final int TIMEOUT_LONG         = 30;
    public static final int TIMEOUT_PAGE_LOAD    = 60;
    public static final int TIMEOUT_AJAX         = 10;
    public static final int TIMEOUT_ANIMATION    = 2;
    public static final int POLL_INTERVAL_MS     = 500;

    // ---------------------------------------------------------------
    // Viewport Sizes
    // ---------------------------------------------------------------
    public static final int DESKTOP_WIDTH  = 1920;
    public static final int DESKTOP_HEIGHT = 1080;
    public static final int TABLET_WIDTH   = 768;
    public static final int TABLET_HEIGHT  = 1024;
    public static final int MOBILE_WIDTH   = 375;
    public static final int MOBILE_HEIGHT  = 812;

    // ---------------------------------------------------------------
    // Security Test Payloads
    // ---------------------------------------------------------------
    public static final String[] SQL_INJECTION_PAYLOADS = {
        "' OR '1'='1",
        "'; DROP TABLE users; --",
        "1; SELECT * FROM users",
        "' UNION SELECT null, username, password FROM users--",
        "admin'--"
    };

    public static final String[] XSS_PAYLOADS = {
        "<script>alert('xss')</script>",
        "<img src=x onerror=alert('xss')>",
        "javascript:alert('xss')",
        "<svg onload=alert('xss')>",
        "'\"><script>alert('xss')</script>"
    };

    // ---------------------------------------------------------------
    // ARIA Roles (valid HTML5 WAI-ARIA roles)
    // ---------------------------------------------------------------
    public static final String[] VALID_ARIA_LANDMARK_ROLES = {
        "banner", "complementary", "contentinfo", "form", "main",
        "navigation", "region", "search"
    };

    public static final String[] VALID_ARIA_WIDGET_ROLES = {
        "button", "checkbox", "gridcell", "link", "menuitem",
        "menuitemcheckbox", "menuitemradio", "option", "radio", "scrollbar",
        "searchbox", "separator", "slider", "spinbutton", "switch",
        "tab", "tabpanel", "textbox", "treeitem"
    };

    // ---------------------------------------------------------------
    // Report & Screenshot
    // ---------------------------------------------------------------
    public static final String SCREENSHOT_EXT      = ".png";
    public static final String REPORT_FILE_NAME    = "sentinel-x-report.html";
    public static final int    MAX_SCREENSHOT_SIZE = 5 * 1024 * 1024; // 5MB
    public static final double DIFF_THRESHOLD_PCT  = 5.0; // visual regression tolerance

    // ---------------------------------------------------------------
    // JavaScript snippets (injected via JavascriptExecutor)
    // ---------------------------------------------------------------
    public static final String JS_SCROLL_TO_BOTTOM =
        "window.scrollTo(0, document.body.scrollHeight);";

    public static final String JS_SCROLL_TO_TOP =
        "window.scrollTo(0, 0);";

    public static final String JS_GET_PAGE_HEIGHT =
        "return Math.max(document.body.scrollHeight, document.documentElement.scrollHeight, " +
        "document.body.offsetHeight, document.documentElement.offsetHeight, " +
        "document.body.clientHeight, document.documentElement.clientHeight);";

    public static final String JS_CHECK_OVERFLOW =
        "var el = arguments[0]; " +
        "return el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight;";

    public static final String JS_JQUERY_ACTIVE =
        "return typeof jQuery !== 'undefined' ? jQuery.active === 0 : true;";

    public static final String JS_DOCUMENT_READY =
        "return document.readyState === 'complete';";
}
