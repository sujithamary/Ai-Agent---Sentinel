package com.sentinelx.tests;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sentinelx.config.Constants;
import com.sentinelx.pages.DynamicPage;
import com.sentinelx.reporting.BugReport;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.testng.Assert;
import org.testng.annotations.Test;

import java.util.*;

/**
 * Navigation tests: route loading, titles, broken links, back navigation, breadcrumbs.
 * Routes loaded from system property: -Droutes=["/","/about","/login"]
 */
public class NavigationTest extends BaseTest {

    private List<String> getRoutes() {
        String routesJson = System.getProperty("routes", "[\"/\"]");
        List<String> routes = new ArrayList<>();
        try {
            ObjectMapper mapper = new ObjectMapper();
            routes = mapper.readValue(routesJson, mapper.getTypeFactory().constructCollectionType(List.class, String.class));
        } catch (Exception e) {
            // Try comma-separated fallback
            String[] parts = routesJson.replaceAll("[\\[\\]\"]", "").split(",");
            for (String p : parts) {
                String trimmed = p.trim();
                if (!trimmed.isEmpty()) routes.add(trimmed);
            }
        }
        if (routes.isEmpty()) routes.add("/");
        log.info("Routes to test: {}", routes);
        return routes;
    }

    // ---------------------------------------------------------------
    // Tests
    // ---------------------------------------------------------------

    @Test(description = "All configured routes load without error")
    public void testAllRoutesLoad() {
        List<String> routes = getRoutes();
        List<String> failedRoutes = new ArrayList<>();
        WebDriver driver = getDriver();

        for (String route : routes) {
            String url = config.getBaseUrl() + route;
            logInfo("Testing route: " + url);
            long start = System.currentTimeMillis();

            try {
                driver.get(url);
                WaitUtils.waitForPageLoad(driver);

                String currentUrl = driver.getCurrentUrl();
                String title = driver.getTitle();
                long loadTime = System.currentTimeMillis() - start;

                logInfo("Route " + route + " loaded in " + loadTime + "ms | Title: " + title);

                // Check page is not a 404 or error page
                String pageSource = driver.getPageSource().toLowerCase();
                boolean isErrorPage = pageSource.contains("404") && pageSource.contains("not found")
                    || pageSource.contains("500") && pageSource.contains("server error")
                    || pageSource.contains("503") && pageSource.contains("unavailable");

                if (isErrorPage) {
                    failedRoutes.add(route + " (error page detected)");
                    String screenshot = takeScreenshot("route_error_" + route.replace("/", "_"));
                    emitBugDetected(getBugReport()
                        .severity(Constants.SEVERITY_HIGH)
                        .category(Constants.CATEGORY_NAVIGATION)
                        .module(route)
                        .description("Route " + route + " returns an error page")
                        .expected("Page loads successfully")
                        .actual("Error page content detected")
                        .reproStep("Navigate to " + url)
                        .hypothesis("Route not configured or server error")
                        .suggestion("Check server routing configuration for " + route)
                        .screenshot(screenshot)
                        .confidence(90)
                        .build());
                }

                // Check for excessive load time (> 5 seconds = warn)
                if (loadTime > 5000) {
                    emitBugDetected(getBugReport()
                        .severity(Constants.SEVERITY_MEDIUM)
                        .category(Constants.CATEGORY_PERFORMANCE)
                        .module(route)
                        .description("Route " + route + " took " + loadTime + "ms to load")
                        .expected("Page loads within 3 seconds")
                        .actual("Page took " + loadTime + "ms")
                        .reproStep("Navigate to " + url)
                        .suggestion("Optimize bundle size or add loading optimization")
                        .confidence(80)
                        .build());
                }

            } catch (Exception e) {
                failedRoutes.add(route + " (" + e.getMessage() + ")");
                log.error("Route {} failed: {}", route, e.getMessage());
            }
        }

        if (!failedRoutes.isEmpty()) {
            Assert.fail("Routes failed to load: " + failedRoutes);
        }
        logPass("All " + routes.size() + " routes loaded successfully");
    }

    @Test(description = "All pages have non-empty title tags")
    public void testPageTitles() {
        List<String> routes = getRoutes();
        List<String> titleIssues = new ArrayList<>();
        WebDriver driver = getDriver();

        for (String route : routes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            String title = driver.getTitle();

            if (title == null || title.trim().isEmpty()) {
                titleIssues.add(route + ": empty title");
                emitBugDetected(getBugReport()
                    .severity(Constants.SEVERITY_MEDIUM)
                    .category(Constants.CATEGORY_ACCESSIBILITY)
                    .module(route)
                    .description("Page at route '" + route + "' has no title")
                    .expected("Non-empty <title> element")
                    .actual("Empty or missing title")
                    .reproStep("Navigate to " + config.getBaseUrl() + route)
                    .reproStep("Inspect document.title")
                    .suggestion("Add a descriptive <title> to each page for SEO and accessibility")
                    .confidence(95)
                    .build());
            } else if (title.trim().equalsIgnoreCase("react app")
                || title.trim().equalsIgnoreCase("vue app")
                || title.trim().equalsIgnoreCase("angular app")
                || title.trim().equalsIgnoreCase("vite app")) {
                titleIssues.add(route + ": generic framework title '" + title + "'");
                emitBugDetected(getBugReport()
                    .severity(Constants.SEVERITY_LOW)
                    .category(Constants.CATEGORY_ACCESSIBILITY)
                    .module(route)
                    .description("Page title is a default framework placeholder: '" + title + "'")
                    .expected("Descriptive page title")
                    .actual("Generic title: " + title)
                    .suggestion("Set a meaningful document.title for each route")
                    .confidence(85)
                    .build());
            } else {
                logPass("Route " + route + " title: '" + title + "'");
            }
        }

        if (!titleIssues.isEmpty()) {
            logWarning("Title issues: " + titleIssues);
        } else {
            logPass("All pages have non-empty, non-generic titles");
        }
    }

    @Test(description = "Verify all href links on the page are not broken")
    public void testLinksNotBroken() {
        WebDriver driver = getDriver();
        DynamicPage page = new DynamicPage(driver);

        driver.get(config.getBaseUrl() + "/");
        WaitUtils.waitForPageLoad(driver);

        List<String> allLinks = page.discoverAllLinks();
        List<String> brokenLinks = new ArrayList<>();
        String baseUrl = config.getBaseUrl();

        logInfo("Checking " + allLinks.size() + " links...");

        for (String href : allLinks) {
            // Only check internal links to avoid external network calls in CI
            if (!href.startsWith(baseUrl) && !href.startsWith("/")) continue;

            try {
                String fullUrl = href.startsWith("http") ? href : baseUrl + href;
                driver.get(fullUrl);
                WaitUtils.waitForPageLoad(driver);

                String source = driver.getPageSource().toLowerCase();
                boolean looks404 = source.contains("404") && (source.contains("not found") || source.contains("page not found"));
                boolean looks500 = source.contains("500") && source.contains("error");

                if (looks404) {
                    brokenLinks.add(href + " -> 404");
                    emitBugDetected(getBugReport()
                        .severity(Constants.SEVERITY_HIGH)
                        .category(Constants.CATEGORY_NAVIGATION)
                        .description("Broken link detected: " + href)
                        .expected("Link navigates to a valid page")
                        .actual("404 Not Found")
                        .reproStep("Click link with href=" + href)
                        .suggestion("Fix or remove the broken link")
                        .confidence(85)
                        .build());
                } else if (looks500) {
                    brokenLinks.add(href + " -> 500");
                }
            } catch (Exception e) {
                log.debug("Could not check link {}: {}", href, e.getMessage());
            }
        }

        if (!brokenLinks.isEmpty()) {
            logWarning("Broken links found: " + brokenLinks);
        } else {
            logPass("All checked internal links are reachable");
        }
    }

    @Test(description = "Browser back navigation works correctly")
    public void testBackNavigation() {
        List<String> routes = getRoutes();
        if (routes.size() < 2) {
            logInfo("Only one route configured, skipping back navigation test");
            return;
        }

        WebDriver driver = getDriver();

        String firstRoute = routes.get(0);
        String secondRoute = routes.get(1);

        driver.get(config.getBaseUrl() + firstRoute);
        WaitUtils.waitForPageLoad(driver);
        String firstUrl = driver.getCurrentUrl();

        driver.get(config.getBaseUrl() + secondRoute);
        WaitUtils.waitForPageLoad(driver);

        // Navigate back
        driver.navigate().back();
        WaitUtils.waitForPageLoad(driver);

        String backUrl = driver.getCurrentUrl();
        logInfo("After back: " + backUrl + " (expected: " + firstUrl + ")");

        boolean backWorked = backUrl.contains(firstRoute.replaceFirst("^/", ""))
            || backUrl.equals(firstUrl)
            || (firstRoute.equals("/") && backUrl.equals(config.getBaseUrl() + "/"))
            || (firstRoute.equals("/") && backUrl.equals(config.getBaseUrl()));

        if (!backWorked) {
            emitBugDetected(getBugReport()
                .severity(Constants.SEVERITY_MEDIUM)
                .category(Constants.CATEGORY_NAVIGATION)
                .description("Browser back navigation did not return to expected route")
                .expected("Back navigation returns to " + firstUrl)
                .actual("Landed on " + backUrl)
                .reproStep("Navigate to " + firstRoute)
                .reproStep("Navigate to " + secondRoute)
                .reproStep("Click browser back")
                .suggestion("Check history.pushState/replaceState usage in routing code")
                .confidence(70)
                .build());
            logWarning("Back navigation may not be working correctly");
        } else {
            logPass("Browser back navigation works correctly");
        }
    }

    @Test(description = "Breadcrumb navigation is present and functional on non-root pages")
    public void testBreadcrumbs() {
        List<String> routes = getRoutes();
        WebDriver driver = getDriver();
        DynamicPage page = new DynamicPage(driver);
        int pagesWithBreadcrumbs = 0;
        int nonRootPages = 0;

        for (String route : routes) {
            if (route.equals("/")) continue;
            nonRootPages++;

            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            List<WebElement> breadcrumbs = driver.findElements(By.cssSelector(Constants.SEL_BREADCRUMB));
            if (!breadcrumbs.isEmpty()) {
                pagesWithBreadcrumbs++;
                // Verify breadcrumb links are clickable
                List<WebElement> breadcrumbLinks = driver.findElements(
                    By.cssSelector(Constants.SEL_BREADCRUMB + " a"));
                logInfo("Route " + route + " has breadcrumb with " + breadcrumbLinks.size() + " links");

                for (WebElement link : breadcrumbLinks) {
                    try {
                        String href = link.getAttribute("href");
                        if (href != null && !href.isEmpty()) {
                            logPass("Breadcrumb link valid: " + link.getText() + " -> " + href);
                        }
                    } catch (Exception e) {
                        log.debug("Breadcrumb link check failed: {}", e.getMessage());
                    }
                }
            }
        }

        if (nonRootPages > 0 && pagesWithBreadcrumbs == 0) {
            logInfo("No breadcrumb navigation found on non-root pages. This may be intentional for this app.");
        } else if (nonRootPages > 0) {
            logPass("Breadcrumbs found on " + pagesWithBreadcrumbs + " of " + nonRootPages + " non-root pages");
        } else {
            logInfo("No non-root pages configured for breadcrumb testing");
        }
    }
}
