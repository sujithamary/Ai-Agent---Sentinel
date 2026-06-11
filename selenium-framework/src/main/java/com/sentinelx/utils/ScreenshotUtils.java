package com.sentinelx.utils;

import com.sentinelx.config.Config;
import com.sentinelx.config.Constants;
import org.apache.commons.io.FileUtils;
import org.openqa.selenium.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;

/**
 * Screenshot capture and comparison utilities.
 */
public class ScreenshotUtils {

    private static final Logger log = LoggerFactory.getLogger(ScreenshotUtils.class);
    private static final Config config = Config.getInstance();
    private static final DateTimeFormatter TIMESTAMP_FMT = DateTimeFormatter.ofPattern("yyyyMMdd_HHmmss_SSS");

    private ScreenshotUtils() {
        // Static utility
    }

    // ---------------------------------------------------------------
    // Directory management
    // ---------------------------------------------------------------

    private static Path ensureScreenshotDir() throws IOException {
        Path dir = Paths.get(config.getScreenshotDir()).toAbsolutePath();
        Files.createDirectories(dir);
        return dir;
    }

    private static String sanitizeName(String name) {
        return name.replaceAll("[^a-zA-Z0-9_\\-.]", "_");
    }

    // ---------------------------------------------------------------
    // Basic screenshot
    // ---------------------------------------------------------------

    /**
     * Take a viewport screenshot and save to the screenshots directory.
     *
     * @param driver WebDriver instance
     * @param name   Screenshot name (without extension)
     * @return Absolute path to the saved file, or null on failure
     */
    public static String takeScreenshot(WebDriver driver, String name) {
        try {
            TakesScreenshot ts = (TakesScreenshot) driver;
            byte[] screenshotBytes = ts.getScreenshotAs(OutputType.BYTES);

            Path dir = ensureScreenshotDir();
            String timestamp = LocalDateTime.now().format(TIMESTAMP_FMT);
            String filename = sanitizeName(name) + "_" + timestamp + Constants.SCREENSHOT_EXT;
            Path filePath = dir.resolve(filename);

            Files.write(filePath, screenshotBytes);
            log.info("Screenshot saved: {}", filePath);
            return filePath.toString();
        } catch (IOException e) {
            log.error("Failed to save screenshot '{}': {}", name, e.getMessage());
            return null;
        } catch (Exception e) {
            log.error("Failed to take screenshot '{}': {}", name, e.getMessage());
            return null;
        }
    }

    // ---------------------------------------------------------------
    // Full-page screenshot (scroll-stitch)
    // ---------------------------------------------------------------

    /**
     * Take a full-page screenshot by scrolling and stitching viewport shots.
     * Falls back to a normal screenshot if stitching fails.
     *
     * @param driver WebDriver
     * @param name   Base filename
     * @return Absolute path to saved file
     */
    public static String takeFullPageScreenshot(WebDriver driver, String name) {
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;

            // Scroll to top first
            js.executeScript(Constants.JS_SCROLL_TO_TOP);
            WaitUtils.waitForPageLoad(driver);

            // Get total page height and viewport dimensions
            long pageHeight = (Long) js.executeScript(Constants.JS_GET_PAGE_HEIGHT);
            long viewportHeight = (Long) js.executeScript("return window.innerHeight;");
            long viewportWidth = (Long) js.executeScript("return window.innerWidth;");

            if (pageHeight <= viewportHeight) {
                // Single screenshot is sufficient
                return takeScreenshot(driver, name);
            }

            BufferedImage fullImage = new BufferedImage(
                (int) viewportWidth, (int) pageHeight, BufferedImage.TYPE_INT_RGB);
            java.awt.Graphics2D g2d = fullImage.createGraphics();

            long scrollY = 0;
            while (scrollY < pageHeight) {
                js.executeScript("window.scrollTo(0, " + scrollY + ");");
                WaitUtils.waitForAjaxComplete(driver);

                TakesScreenshot ts = (TakesScreenshot) driver;
                byte[] bytes = ts.getScreenshotAs(OutputType.BYTES);
                BufferedImage viewportImage = ImageIO.read(new ByteArrayInputStream(bytes));

                int drawY = (int) scrollY;
                int drawHeight = (int) Math.min(viewportHeight, pageHeight - scrollY);
                g2d.drawImage(viewportImage, 0, drawY,
                    (int) viewportWidth, drawY + drawHeight,
                    0, 0, (int) viewportWidth, drawHeight, null);

                scrollY += viewportHeight;
            }
            g2d.dispose();

            // Scroll back to top
            js.executeScript(Constants.JS_SCROLL_TO_TOP);

            Path dir = ensureScreenshotDir();
            String timestamp = LocalDateTime.now().format(TIMESTAMP_FMT);
            String filename = sanitizeName(name) + "_fullpage_" + timestamp + Constants.SCREENSHOT_EXT;
            Path filePath = dir.resolve(filename);

            ImageIO.write(fullImage, "PNG", filePath.toFile());
            log.info("Full-page screenshot saved: {}", filePath);
            return filePath.toString();

        } catch (Exception e) {
            log.warn("Full-page screenshot failed, falling back to viewport shot: {}", e.getMessage());
            return takeScreenshot(driver, name);
        }
    }

    // ---------------------------------------------------------------
    // Visual comparison
    // ---------------------------------------------------------------

    /**
     * Compare two PNG screenshots pixel-by-pixel.
     *
     * @param baselinePath Path to the baseline image
     * @param currentPath  Path to the current image
     * @return Percentage of pixels that differ (0.0 = identical, 100.0 = completely different).
     *         Returns -1.0 if comparison is impossible.
     */
    public static double compareScreenshots(String baselinePath, String currentPath) {
        try {
            File baselineFile = new File(baselinePath);
            File currentFile = new File(currentPath);

            if (!baselineFile.exists()) {
                log.warn("Baseline screenshot not found: {}", baselinePath);
                return -1.0;
            }
            if (!currentFile.exists()) {
                log.warn("Current screenshot not found: {}", currentPath);
                return -1.0;
            }

            BufferedImage baseline = ImageIO.read(baselineFile);
            BufferedImage current = ImageIO.read(currentFile);

            if (baseline == null || current == null) {
                log.warn("Could not decode one of the images");
                return -1.0;
            }

            // If dimensions differ, scale current to baseline size
            if (baseline.getWidth() != current.getWidth() || baseline.getHeight() != current.getHeight()) {
                log.debug("Image dimensions differ: baseline={}x{}, current={}x{}. Scaling current.",
                    baseline.getWidth(), baseline.getHeight(),
                    current.getWidth(), current.getHeight());
                java.awt.Image scaled = current.getScaledInstance(
                    baseline.getWidth(), baseline.getHeight(), java.awt.Image.SCALE_SMOOTH);
                BufferedImage scaledBuf = new BufferedImage(
                    baseline.getWidth(), baseline.getHeight(), BufferedImage.TYPE_INT_RGB);
                java.awt.Graphics2D g = scaledBuf.createGraphics();
                g.drawImage(scaled, 0, 0, null);
                g.dispose();
                current = scaledBuf;
            }

            int width = baseline.getWidth();
            int height = baseline.getHeight();
            long diffPixels = 0;
            long totalPixels = (long) width * height;

            for (int y = 0; y < height; y++) {
                for (int x = 0; x < width; x++) {
                    int bRgb = baseline.getRGB(x, y);
                    int cRgb = current.getRGB(x, y);
                    if (bRgb != cRgb) {
                        // Weighted difference by channel
                        int bR = (bRgb >> 16) & 0xFF;
                        int bG = (bRgb >> 8) & 0xFF;
                        int bB = bRgb & 0xFF;
                        int cR = (cRgb >> 16) & 0xFF;
                        int cG = (cRgb >> 8) & 0xFF;
                        int cB = cRgb & 0xFF;
                        int dist = Math.abs(bR - cR) + Math.abs(bG - cG) + Math.abs(bB - cB);
                        if (dist > 30) { // threshold to avoid anti-aliasing noise
                            diffPixels++;
                        }
                    }
                }
            }

            double diffPct = (diffPixels * 100.0) / totalPixels;
            log.info("Screenshot comparison: {}% difference ({} / {} pixels)",
                String.format("%.2f", diffPct), diffPixels, totalPixels);
            return diffPct;

        } catch (IOException e) {
            log.error("Error comparing screenshots: {}", e.getMessage());
            return -1.0;
        }
    }

    /**
     * Save a baseline screenshot (overwrites if exists).
     */
    public static String saveBaseline(WebDriver driver, String testName) {
        try {
            Path dir = Paths.get(config.getScreenshotDir(), "baselines").toAbsolutePath();
            Files.createDirectories(dir);

            TakesScreenshot ts = (TakesScreenshot) driver;
            byte[] bytes = ts.getScreenshotAs(OutputType.BYTES);
            String filename = sanitizeName(testName) + "_baseline" + Constants.SCREENSHOT_EXT;
            Path filePath = dir.resolve(filename);
            Files.write(filePath, bytes);
            log.info("Baseline saved: {}", filePath);
            return filePath.toString();
        } catch (Exception e) {
            log.error("Failed to save baseline for '{}': {}", testName, e.getMessage());
            return null;
        }
    }

    public static String getBaselinePath(String testName) {
        return Paths.get(config.getScreenshotDir(), "baselines",
            sanitizeName(testName) + "_baseline" + Constants.SCREENSHOT_EXT)
            .toAbsolutePath().toString();
    }

    // ---------------------------------------------------------------
    // Base64 encoding
    // ---------------------------------------------------------------

    /**
     * Encode a screenshot file to a Base64 string (for embedding in reports/JSON).
     *
     * @param filePath Absolute path to the screenshot
     * @return Base64-encoded string, or null on failure
     */
    public static String encodeToBase64(String filePath) {
        if (filePath == null) return null;
        try {
            File file = new File(filePath);
            if (!file.exists()) {
                log.warn("Screenshot file not found for encoding: {}", filePath);
                return null;
            }
            // Check file size
            if (file.length() > Constants.MAX_SCREENSHOT_SIZE) {
                log.warn("Screenshot too large for Base64 encoding: {} bytes", file.length());
                return null;
            }
            byte[] bytes = FileUtils.readFileToByteArray(file);
            return Base64.getEncoder().encodeToString(bytes);
        } catch (IOException e) {
            log.error("Failed to encode screenshot to Base64: {}", e.getMessage());
            return null;
        }
    }

    /**
     * Take a screenshot and immediately return it as a Base64 string.
     */
    public static String takeScreenshotAsBase64(WebDriver driver) {
        try {
            TakesScreenshot ts = (TakesScreenshot) driver;
            return ts.getScreenshotAs(OutputType.BASE64);
        } catch (Exception e) {
            log.error("Failed to take Base64 screenshot: {}", e.getMessage());
            return null;
        }
    }

    // ---------------------------------------------------------------
    // Element screenshot
    // ---------------------------------------------------------------

    /**
     * Take a screenshot of a specific element only.
     */
    public static String takeElementScreenshot(WebDriver driver, WebElement element, String name) {
        try {
            byte[] bytes = element.getScreenshotAs(OutputType.BYTES);
            Path dir = ensureScreenshotDir();
            String timestamp = LocalDateTime.now().format(TIMESTAMP_FMT);
            String filename = sanitizeName(name) + "_element_" + timestamp + Constants.SCREENSHOT_EXT;
            Path filePath = dir.resolve(filename);
            Files.write(filePath, bytes);
            log.info("Element screenshot saved: {}", filePath);
            return filePath.toString();
        } catch (Exception e) {
            log.error("Failed to take element screenshot: {}", e.getMessage());
            return null;
        }
    }
}
