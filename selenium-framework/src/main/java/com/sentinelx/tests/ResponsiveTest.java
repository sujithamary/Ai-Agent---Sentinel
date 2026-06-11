package com.sentinelx.tests;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sentinelx.config.Constants;
import com.sentinelx.driver.WebDriverFactory;
import com.sentinelx.pages.DynamicPage;
import com.sentinelx.reporting.BugReport;
import com.sentinelx.utils.ScreenshotUtils;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.*;
import org.testng.annotations.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Responsive layout tests for desktop (1920x1080), tablet (768x1024), and mobile (375x812).
 */
public class ResponsiveTest extends BaseTest {

    // ---------------------------------------------------------------
    // Viewport helpers
    // ---------------------------------------------------------------

    private void setViewport(int width, int height) {
        WebDriverFactory.setViewport(width, height);
        logInfo("Set viewport: " + width + "x" + height);
    }

    private void resetToDesktop() {
        int[] dims = config.getDesktopViewportDimensions();
        setViewport(dims[0], dims[1]);
    }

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
    // Layout checks
    // ---------------------------------------------------------------

    /**
     * Run all layout checks for the current viewport on all configured routes.
     * Returns a list of bug reports found.
     */
    private List<BugReport> checkLayoutForViewport(String viewportName, int width, int height) {
        List<BugReport> bugs = new ArrayList<>();
        WebDriver driver = getDriver();
        DynamicPage page = new DynamicPage(driver);
        List<String> routes = getTestRoutes();

        setViewport(width, height);

        for (String route : routes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            String pageKey = viewportName + "_" + route.replace("/", "_").replaceAll("^_", "home");
            String screenshot = ScreenshotUtils.takeScreenshot(driver, pageKey);

            // 1. Horizontal overflow check
            try {
                boolean hasHOverflow = (Boolean) ((JavascriptExecutor) driver).executeScript(
                    "return document.documentElement.scrollWidth > document.documentElement.clientWidth;");
                if (hasHOverflow) {
                    long scrollWidth = (Long) ((JavascriptExecutor) driver).executeScript(
                        "return document.documentElement.scrollWidth;");
                    long clientWidth = (Long) ((JavascriptExecutor) driver).executeScript(
                        "return document.documentElement.clientWidth;");

                    bugs.add(getBugReport()
                        .severity(Constants.SEVERITY_MEDIUM)
                        .category(Constants.CATEGORY_RESPONSIVE)
                        .module(route + " @ " + viewportName)
                        .description("Horizontal overflow at " + viewportName + " (" + width + "x" + height +
                            "): scrollWidth=" + scrollWidth + " > clientWidth=" + clientWidth)
                        .expected("No horizontal scrollbar at " + viewportName + " viewport")
                        .actual("Page wider than viewport by " + (scrollWidth - clientWidth) + "px")
                        .reproStep("Set viewport to " + width + "x" + height)
                        .reproStep("Navigate to " + config.getBaseUrl() + route)
                        .reproStep("Observe horizontal scrollbar")
                        .hypothesis("Fixed-width element or non-responsive CSS")
                        .suggestion("Use max-width: 100%, overflow-x: hidden, or responsive CSS units (%, vw)")
                        .screenshot(screenshot)
                        .confidence(90)
                        .build());
                }
            } catch (Exception e) {
                log.debug("Overflow check failed for {}: {}", route, e.getMessage());
            }

            // 2. Content clipping check (text overflows container)
            try {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> overflowElements = (List<Map<String, Object>>)
                    ((JavascriptExecutor) driver).executeScript(
                        "var clipped = [];" +
                        "var els = document.querySelectorAll('p,h1,h2,h3,h4,h5,h6,button,a,span,li');" +
                        "for (var i = 0; i < Math.min(els.length, 30); i++) {" +
                        "  var el = els[i];" +
                        "  if (!el.offsetParent) continue;" +
                        "  if (el.scrollWidth > el.clientWidth && el.clientWidth > 0) {" +
                        "    clipped.push({tag: el.tagName, text: el.textContent.substring(0,50)});" +
                        "  }" +
                        "}" +
                        "return clipped;");

                if (overflowElements != null && !overflowElements.isEmpty()) {
                    StringBuilder desc = new StringBuilder("Text clipping detected at " + viewportName + ":\n");
                    int limit = Math.min(3, overflowElements.size());
                    for (int i = 0; i < limit; i++) {
                        Map<String, Object> el = overflowElements.get(i);
                        desc.append("  <").append(el.get("tag")).append(">: ").append(el.get("text")).append("\n");
                    }

                    bugs.add(getBugReport()
                        .severity(Constants.SEVERITY_LOW)
                        .category(Constants.CATEGORY_RESPONSIVE)
                        .module(route + " @ " + viewportName)
                        .description(desc.toString())
                        .expected("All text fits within its container at " + viewportName)
                        .actual(overflowElements.size() + " element(s) have text overflow")
                        .reproStep("Set viewport to " + width + "x" + height)
                        .reproStep("Navigate to " + route)
                        .suggestion("Add overflow: hidden or text-overflow: ellipsis, or use responsive font sizes")
                        .screenshot(screenshot)
                        .confidence(70)
                        .build());
                }
            } catch (Exception e) {
                log.debug("Clipping check error: {}", e.getMessage());
            }

            // 3. Navigation check
            try {
                List<WebElement> navElements = driver.findElements(By.cssSelector(
                    "nav, [role='navigation'], .navbar"));

                if (!navElements.isEmpty()) {
                    WebElement nav = navElements.get(0);
                    if (nav.isDisplayed()) {
                        logPass("Navigation visible at " + viewportName + " on " + route);
                    } else {
                        // On mobile, a hamburger menu is expected — look for it
                        List<WebElement> hamburger = driver.findElements(By.cssSelector(
                            ".hamburger, .menu-toggle, [aria-label*='menu'], [data-toggle='collapse'], " +
                            "button.navbar-toggler, .nav-toggle"));
                        if (hamburger.isEmpty()) {
                            bugs.add(getBugReport()
                                .severity(Constants.SEVERITY_MEDIUM)
                                .category(Constants.CATEGORY_RESPONSIVE)
                                .module(route + " @ " + viewportName)
                                .description("Navigation is hidden at " + viewportName + " with no visible hamburger menu")
                                .expected("Either navigation visible or hamburger menu present")
                                .actual("Navigation hidden and no hamburger toggle found")
                                .reproStep("Set viewport to " + width + "x" + height)
                                .reproStep("Navigate to " + route)
                                .suggestion("Implement responsive navigation with hamburger menu for mobile viewports")
                                .screenshot(screenshot)
                                .confidence(75)
                                .build());
                        }
                    }
                }
            } catch (Exception e) {
                log.debug("Nav check error on {}: {}", route, e.getMessage());
            }

            // 4. Images within bounds
            try {
                @SuppressWarnings("unchecked")
                List<Map<String, Object>> oversizedImages = (List<Map<String, Object>>)
                    ((JavascriptExecutor) driver).executeScript(
                        "var oversized = [];" +
                        "var imgs = document.querySelectorAll('img');" +
                        "for (var i = 0; i < imgs.length; i++) {" +
                        "  var img = imgs[i];" +
                        "  if (img.offsetWidth > window.innerWidth) {" +
                        "    oversized.push({src: img.src ? img.src.substring(0,80) : '', w: img.offsetWidth});" +
                        "  }" +
                        "}" +
                        "return oversized;");

                if (oversizedImages != null && !oversizedImages.isEmpty()) {
                    bugs.add(getBugReport()
                        .severity(Constants.SEVERITY_MEDIUM)
                        .category(Constants.CATEGORY_RESPONSIVE)
                        .module(route + " @ " + viewportName)
                        .description("Image(s) wider than viewport at " + viewportName)
                        .expected("Images fit within " + width + "px viewport")
                        .actual(oversizedImages.size() + " image(s) exceed viewport width")
                        .reproStep("Set viewport to " + width + "x" + height)
                        .reproStep("Navigate to " + route)
                        .suggestion("Add max-width: 100% to img elements, or use responsive images with srcset")
                        .screenshot(screenshot)
                        .confidence(85)
                        .build());
                }
            } catch (Exception e) {
                log.debug("Image check error: {}", e.getMessage());
            }

            // 5. Font size legibility on mobile
            if (viewportName.equals("mobile")) {
                try {
                    @SuppressWarnings("unchecked")
                    List<Map<String, Object>> smallText = (List<Map<String, Object>>)
                        ((JavascriptExecutor) driver).executeScript(
                            "var small = [];" +
                            "var els = document.querySelectorAll('p, li, span, a');" +
                            "for (var i = 0; i < Math.min(els.length, 20); i++) {" +
                            "  var el = els[i];" +
                            "  if (!el.offsetParent) continue;" +
                            "  var fs = parseFloat(window.getComputedStyle(el).fontSize);" +
                            "  if (fs < 12) small.push({tag: el.tagName, size: fs, text: el.textContent.substring(0,30)});" +
                            "}" +
                            "return small;");

                    if (smallText != null && !smallText.isEmpty()) {
                        bugs.add(getBugReport()
                            .severity(Constants.SEVERITY_LOW)
                            .category(Constants.CATEGORY_RESPONSIVE)
                            .module(route + " @ mobile")
                            .description("Text smaller than 12px on mobile viewport")
                            .expected("Text at least 14-16px on mobile for legibility")
                            .actual(smallText.size() + " element(s) have font-size < 12px")
                            .suggestion("Use minimum 14px font size on mobile. Consider using rem units.")
                            .screenshot(screenshot)
                            .confidence(80)
                            .build());
                    }
                } catch (Exception e) {
                    log.debug("Font size check error: {}", e.getMessage());
                }
            }
        }

        return bugs;
    }

    // ---------------------------------------------------------------
    // Tests
    // ---------------------------------------------------------------

    @Test(description = "Desktop layout (1920x1080) has no overflow or layout issues")
    public void testDesktopLayout() {
        List<BugReport> bugs = checkLayoutForViewport("desktop",
            Constants.DESKTOP_WIDTH, Constants.DESKTOP_HEIGHT);

        if (!bugs.isEmpty()) {
            bugs.forEach(this::emitBugDetected);
            logWarning("Desktop layout: " + bugs.size() + " issue(s) found");
        } else {
            logPass("Desktop layout check passed — no overflow or clipping issues");
        }

        resetToDesktop();
    }

    @Test(description = "Tablet layout (768x1024) has no overflow or layout issues")
    public void testTabletLayout() {
        List<BugReport> bugs = checkLayoutForViewport("tablet",
            Constants.TABLET_WIDTH, Constants.TABLET_HEIGHT);

        if (!bugs.isEmpty()) {
            bugs.forEach(this::emitBugDetected);
            logWarning("Tablet layout: " + bugs.size() + " issue(s) found");
        } else {
            logPass("Tablet layout check passed — no overflow or clipping issues");
        }

        resetToDesktop();
    }

    @Test(description = "Mobile layout (375x812) has no overflow or layout issues")
    public void testMobileLayout() {
        List<BugReport> bugs = checkLayoutForViewport("mobile",
            Constants.MOBILE_WIDTH, Constants.MOBILE_HEIGHT);

        if (!bugs.isEmpty()) {
            bugs.forEach(this::emitBugDetected);
            logWarning("Mobile layout: " + bugs.size() + " issue(s) found");
        } else {
            logPass("Mobile layout check passed — no overflow or clipping issues");
        }

        resetToDesktop();
    }
}
