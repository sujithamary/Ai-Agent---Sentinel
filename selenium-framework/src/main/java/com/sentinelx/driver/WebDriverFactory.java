package com.sentinelx.driver;

import com.sentinelx.config.Config;
import com.sentinelx.config.Constants;
import io.github.bonigarcia.wdm.WebDriverManager;
import org.openqa.selenium.Dimension;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.firefox.FirefoxDriver;
import org.openqa.selenium.firefox.FirefoxOptions;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

/**
 * Thread-safe WebDriver factory using ThreadLocal for parallel test execution.
 * Supports Chrome and Firefox with configurable options.
 */
public class WebDriverFactory {

    private static final Logger log = LoggerFactory.getLogger(WebDriverFactory.class);
    private static final ThreadLocal<WebDriver> driverThreadLocal = new ThreadLocal<>();
    private static final Config config = Config.getInstance();

    private WebDriverFactory() {
        // Static utility
    }

    /**
     * Get the WebDriver for the current thread, creating one if it does not exist.
     */
    public static WebDriver getDriver() {
        if (driverThreadLocal.get() == null) {
            WebDriver driver = createDriver(config.getBrowser(), config.isHeadless());
            driverThreadLocal.set(driver);
            log.info("Created {} driver for thread {}", config.getBrowser(), Thread.currentThread().getName());
        }
        return driverThreadLocal.get();
    }

    /**
     * Get driver with a specific viewport size.
     */
    public static WebDriver getDriver(int width, int height) {
        WebDriver driver = getDriver();
        driver.manage().window().setSize(new Dimension(width, height));
        log.debug("Set viewport to {}x{}", width, height);
        return driver;
    }

    /**
     * Get driver with named viewport: desktop, tablet, mobile.
     */
    public static WebDriver getDriverForViewport(String viewportName) {
        int[] dims;
        switch (viewportName.toLowerCase()) {
            case "tablet":
                dims = config.getTabletViewportDimensions();
                break;
            case "mobile":
                dims = config.getMobileViewportDimensions();
                break;
            case "desktop":
            default:
                dims = config.getDesktopViewportDimensions();
                break;
        }
        return getDriver(dims[0], dims[1]);
    }

    /**
     * Resize the current driver window.
     */
    public static void setViewport(int width, int height) {
        WebDriver driver = driverThreadLocal.get();
        if (driver != null) {
            driver.manage().window().setSize(new Dimension(width, height));
            log.debug("Resized viewport to {}x{}", width, height);
        }
    }

    /**
     * Quit the WebDriver for the current thread and remove from ThreadLocal.
     */
    public static void quitDriver() {
        WebDriver driver = driverThreadLocal.get();
        if (driver != null) {
            try {
                driver.quit();
                log.info("Quit driver for thread {}", Thread.currentThread().getName());
            } catch (Exception e) {
                log.warn("Error quitting driver: {}", e.getMessage());
            } finally {
                driverThreadLocal.remove();
            }
        }
    }

    /**
     * Check if a driver instance exists for the current thread.
     */
    public static boolean hasDriver() {
        return driverThreadLocal.get() != null;
    }

    // ---------------------------------------------------------------
    // Private factory methods
    // ---------------------------------------------------------------

    private static WebDriver createDriver(String browser, boolean headless) {
        switch (browser.toLowerCase()) {
            case "firefox":
                return createFirefoxDriver(headless);
            case "chrome":
            default:
                return createChromeDriver(headless);
        }
    }

    private static WebDriver createChromeDriver(boolean headless) {
        WebDriverManager.chromedriver().setup();

        ChromeOptions options = new ChromeOptions();

        // Core stability options
        options.addArguments("--no-sandbox");
        options.addArguments("--disable-dev-shm-usage");
        options.addArguments("--disable-gpu");
        options.addArguments("--disable-extensions");
        options.addArguments("--disable-infobars");
        options.addArguments("--disable-notifications");
        options.addArguments("--disable-popup-blocking");
        options.addArguments("--disable-translate");
        options.addArguments("--disable-default-apps");
        options.addArguments("--ignore-certificate-errors");
        options.addArguments("--allow-insecure-localhost");

        // Window size
        int[] desktop = config.getDesktopViewportDimensions();
        options.addArguments("--window-size=" + desktop[0] + "," + desktop[1]);

        if (headless) {
            options.addArguments("--headless=new");
            options.addArguments("--remote-debugging-port=9222");
        }

        // Performance logging for network errors
        Map<String, Object> perfLogPrefs = new HashMap<>();
        perfLogPrefs.put("enableNetwork", true);
        perfLogPrefs.put("enablePage", true);
        options.setExperimentalOption("perfLoggingPrefs", perfLogPrefs);

        // Disable password manager prompts
        Map<String, Object> prefs = new HashMap<>();
        prefs.put("credentials_enable_service", false);
        prefs.put("profile.password_manager_enabled", false);
        prefs.put("profile.default_content_setting_values.notifications", 2);
        options.setExperimentalOption("prefs", prefs);

        ChromeDriver driver = new ChromeDriver(options);
        configureDriver(driver, desktop[0], desktop[1]);
        return driver;
    }

    private static WebDriver createFirefoxDriver(boolean headless) {
        WebDriverManager.firefoxdriver().setup();

        FirefoxOptions options = new FirefoxOptions();
        options.addArguments("--width=1920");
        options.addArguments("--height=1080");

        if (headless) {
            options.addArguments("--headless");
        }

        FirefoxDriver driver = new FirefoxDriver(options);
        int[] desktop = config.getDesktopViewportDimensions();
        configureDriver(driver, desktop[0], desktop[1]);
        return driver;
    }

    private static void configureDriver(WebDriver driver, int width, int height) {
        driver.manage().window().setSize(new Dimension(width, height));
        driver.manage().timeouts().implicitlyWait(Duration.ofSeconds(config.getImplicitWait()));
        driver.manage().timeouts().pageLoadTimeout(Duration.ofSeconds(config.getPageLoadTimeout()));
        driver.manage().timeouts().scriptTimeout(Duration.ofSeconds(Constants.TIMEOUT_LONG));
        log.debug("Driver configured: {}x{}, implicit wait {}s, page load {}s",
            width, height, config.getImplicitWait(), config.getPageLoadTimeout());
    }
}
