package com.sentinelx.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.util.Properties;

/**
 * Configuration manager that reads config.properties with typed getters.
 * System properties override config file values.
 */
public class Config {

    private static final Logger log = LoggerFactory.getLogger(Config.class);
    private static Config instance;
    private final Properties properties;

    private Config() {
        properties = new Properties();
        try (InputStream is = getClass().getClassLoader().getResourceAsStream("config.properties")) {
            if (is != null) {
                properties.load(is);
                log.info("Loaded config.properties");
            } else {
                log.warn("config.properties not found on classpath, using defaults");
            }
        } catch (IOException e) {
            log.error("Failed to load config.properties", e);
        }
    }

    public static synchronized Config getInstance() {
        if (instance == null) {
            instance = new Config();
        }
        return instance;
    }

    /**
     * Get property value. System properties take precedence over config file.
     */
    private String get(String key, String defaultValue) {
        String sysProp = System.getProperty(key);
        if (sysProp != null && !sysProp.trim().isEmpty()) {
            return sysProp.trim();
        }
        return properties.getProperty(key, defaultValue);
    }

    private String get(String key) {
        return get(key, null);
    }

    // ---------------------------------------------------------------
    // Typed getters
    // ---------------------------------------------------------------

    public String getBaseUrl() {
        String url = get("baseUrl", get("base.url", "http://localhost:3000"));
        // Normalise trailing slash
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    public String getBrowser() {
        return get("browser", "chrome").toLowerCase();
    }

    public boolean isHeadless() {
        String val = get("headless", "true");
        return Boolean.parseBoolean(val);
    }

    public int getImplicitWait() {
        try {
            return Integer.parseInt(get("implicit.wait", "10"));
        } catch (NumberFormatException e) {
            return 10;
        }
    }

    public int getExplicitWait() {
        try {
            return Integer.parseInt(get("explicit.wait", "30"));
        } catch (NumberFormatException e) {
            return 30;
        }
    }

    public int getPageLoadTimeout() {
        try {
            return Integer.parseInt(get("page.load.timeout", "60"));
        } catch (NumberFormatException e) {
            return 60;
        }
    }

    public String getScreenshotDir() {
        return get("screenshot.dir", "./screenshots");
    }

    public String getReportDir() {
        return get("report.dir", "./reports");
    }

    public boolean isScreenshotOnFailure() {
        return Boolean.parseBoolean(get("screenshot.on.failure", "true"));
    }

    public int getRetryCount() {
        try {
            return Integer.parseInt(get("retry.count", "3"));
        } catch (NumberFormatException e) {
            return 3;
        }
    }

    public String getDesktopViewport() {
        return get("viewport.desktop", "1920x1080");
    }

    public String getTabletViewport() {
        return get("viewport.tablet", "768x1024");
    }

    public String getMobileViewport() {
        return get("viewport.mobile", "375x812");
    }

    public int[] parseViewport(String viewport) {
        String[] parts = viewport.split("x");
        if (parts.length == 2) {
            try {
                return new int[]{Integer.parseInt(parts[0].trim()), Integer.parseInt(parts[1].trim())};
            } catch (NumberFormatException e) {
                log.warn("Invalid viewport format: {}", viewport);
            }
        }
        return new int[]{1920, 1080};
    }

    public int[] getDesktopViewportDimensions() {
        return parseViewport(getDesktopViewport());
    }

    public int[] getTabletViewportDimensions() {
        return parseViewport(getTabletViewport());
    }

    public int[] getMobileViewportDimensions() {
        return parseViewport(getMobileViewport());
    }

    /** Raw property access for custom lookups */
    public String getRawProperty(String key, String defaultValue) {
        return get(key, defaultValue);
    }
}
