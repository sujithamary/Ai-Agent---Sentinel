package com.sentinelx.utils;

import org.openqa.selenium.JavascriptException;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Captures JavaScript console errors and network errors by injecting
 * listener scripts into the page.
 */
public class ConsoleErrorCaptor {

    private static final Logger log = LoggerFactory.getLogger(ConsoleErrorCaptor.class);

    /** JS that intercepts console.error, console.warn, uncaught exceptions, and unhandled rejections. */
    private static final String INJECT_CAPTOR_SCRIPT =
        "if (!window.__sentinelXErrors) {" +
        "  window.__sentinelXErrors = [];" +
        "  window.__sentinelXNetworkErrors = [];" +
        "  var origError = console.error.bind(console);" +
        "  var origWarn  = console.warn.bind(console);" +
        "  console.error = function() {" +
        "    var args = Array.prototype.slice.call(arguments);" +
        "    window.__sentinelXErrors.push({type:'console.error', message: args.map(String).join(' '), ts: Date.now()});" +
        "    origError.apply(console, arguments);" +
        "  };" +
        "  console.warn = function() {" +
        "    var args = Array.prototype.slice.call(arguments);" +
        "    window.__sentinelXErrors.push({type:'console.warn', message: args.map(String).join(' '), ts: Date.now()});" +
        "    origWarn.apply(console, arguments);" +
        "  };" +
        "  window.addEventListener('error', function(e) {" +
        "    window.__sentinelXErrors.push({type:'uncaught', message: e.message, source: e.filename, line: e.lineno, ts: Date.now()});" +
        "  });" +
        "  window.addEventListener('unhandledrejection', function(e) {" +
        "    window.__sentinelXErrors.push({type:'unhandledRejection', message: String(e.reason), ts: Date.now()});" +
        "  });" +
        "}";

    /** JS that intercepts fetch and XHR to capture network errors. */
    private static final String INJECT_NETWORK_CAPTOR_SCRIPT =
        "if (!window.__sentinelXNetworkErrors) {" +
        "  window.__sentinelXNetworkErrors = [];" +
        "}" +
        "if (!window.__sentinelXNetworkIntercepted) {" +
        "  window.__sentinelXNetworkIntercepted = true;" +
        "  var origFetch = window.fetch;" +
        "  if (origFetch) {" +
        "    window.fetch = function(resource, init) {" +
        "      var url = typeof resource === 'string' ? resource : (resource && resource.url) || String(resource);" +
        "      return origFetch.apply(this, arguments).then(function(response) {" +
        "        if (!response.ok) {" +
        "          window.__sentinelXNetworkErrors.push({type:'fetch', url:url, status:response.status, statusText:response.statusText, ts:Date.now()});" +
        "        }" +
        "        return response;" +
        "      }).catch(function(err) {" +
        "        window.__sentinelXNetworkErrors.push({type:'fetch', url:url, error:String(err), ts:Date.now()});" +
        "        throw err;" +
        "      });" +
        "    };" +
        "  }" +
        "  var origXHROpen = XMLHttpRequest.prototype.open;" +
        "  var origXHRSend = XMLHttpRequest.prototype.send;" +
        "  XMLHttpRequest.prototype.open = function(method, url) {" +
        "    this.__sentinelUrl = url;" +
        "    this.__sentinelMethod = method;" +
        "    return origXHROpen.apply(this, arguments);" +
        "  };" +
        "  XMLHttpRequest.prototype.send = function() {" +
        "    var xhr = this;" +
        "    var origOnreadystatechange = xhr.onreadystatechange;" +
        "    xhr.onreadystatechange = function() {" +
        "      if (xhr.readyState === 4 && xhr.status >= 400) {" +
        "        window.__sentinelXNetworkErrors.push({type:'xhr', url:xhr.__sentinelUrl, method:xhr.__sentinelMethod, status:xhr.status, ts:Date.now()});" +
        "      }" +
        "      if (origOnreadystatechange) origOnreadystatechange.apply(xhr, arguments);" +
        "    };" +
        "    return origXHRSend.apply(this, arguments);" +
        "  };" +
        "}";

    private ConsoleErrorCaptor() {
        // Static utility
    }

    // ---------------------------------------------------------------
    // Injection
    // ---------------------------------------------------------------

    /**
     * Inject the console error captor into the current page.
     * Safe to call multiple times — the captor checks for existing injection.
     */
    public static void injectErrorCaptor(WebDriver driver) {
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            js.executeScript(INJECT_CAPTOR_SCRIPT);
            log.debug("Console error captor injected");
        } catch (JavascriptException e) {
            log.warn("Failed to inject console error captor: {}", e.getMessage());
        } catch (Exception e) {
            log.debug("Could not inject error captor (page may not be ready): {}", e.getMessage());
        }
    }

    /**
     * Inject the network error interceptor. Should be called after page load but
     * before actions that trigger network requests.
     */
    public static void injectNetworkCaptor(WebDriver driver) {
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            js.executeScript(INJECT_NETWORK_CAPTOR_SCRIPT);
            log.debug("Network error captor injected");
        } catch (JavascriptException e) {
            log.warn("Failed to inject network error captor: {}", e.getMessage());
        } catch (Exception e) {
            log.debug("Could not inject network captor: {}", e.getMessage());
        }
    }

    /**
     * Inject both console and network captors.
     */
    public static void injectAllCaptors(WebDriver driver) {
        injectErrorCaptor(driver);
        injectNetworkCaptor(driver);
    }

    // ---------------------------------------------------------------
    // Retrieval
    // ---------------------------------------------------------------

    /**
     * Retrieve all captured console errors and warnings from the current page.
     *
     * @return List of error message strings
     */
    @SuppressWarnings("unchecked")
    public static List<String> getConsoleErrors(WebDriver driver) {
        List<String> errors = new ArrayList<>();
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            Object result = js.executeScript("return window.__sentinelXErrors || [];");
            if (result instanceof List) {
                List<?> rawList = (List<?>) result;
                for (Object item : rawList) {
                    if (item instanceof Map) {
                        Map<String, Object> map = (Map<String, Object>) item;
                        String type = String.valueOf(map.getOrDefault("type", "unknown"));
                        String message = String.valueOf(map.getOrDefault("message", ""));
                        errors.add("[" + type + "] " + message);
                    } else if (item != null) {
                        errors.add(item.toString());
                    }
                }
            }
        } catch (Exception e) {
            log.debug("Could not retrieve console errors: {}", e.getMessage());
        }
        return errors;
    }

    /**
     * Retrieve all captured network errors (4xx/5xx responses, fetch/XHR failures).
     *
     * @return List of network error descriptions
     */
    @SuppressWarnings("unchecked")
    public static List<String> getNetworkErrors(WebDriver driver) {
        List<String> errors = new ArrayList<>();
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            Object result = js.executeScript("return window.__sentinelXNetworkErrors || [];");
            if (result instanceof List) {
                List<?> rawList = (List<?>) result;
                for (Object item : rawList) {
                    if (item instanceof Map) {
                        Map<String, Object> map = (Map<String, Object>) item;
                        String type = String.valueOf(map.getOrDefault("type", "network"));
                        String url = String.valueOf(map.getOrDefault("url", "unknown"));
                        String status = String.valueOf(map.getOrDefault("status", ""));
                        String errMsg = String.valueOf(map.getOrDefault("error", ""));
                        String desc = "[" + type.toUpperCase() + "] " + url;
                        if (!status.isEmpty() && !"null".equals(status)) desc += " (HTTP " + status + ")";
                        if (!errMsg.isEmpty() && !"null".equals(errMsg)) desc += " - " + errMsg;
                        errors.add(desc);
                    }
                }
            }
        } catch (Exception e) {
            log.debug("Could not retrieve network errors: {}", e.getMessage());
        }
        return errors;
    }

    /**
     * Get only errors of a specific type: "console.error", "uncaught", "unhandledRejection".
     */
    @SuppressWarnings("unchecked")
    public static List<String> getErrorsByType(WebDriver driver, String type) {
        List<String> errors = new ArrayList<>();
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            Object result = js.executeScript(
                "return (window.__sentinelXErrors || []).filter(function(e){return e.type==='" + type + "'});");
            if (result instanceof List) {
                List<?> rawList = (List<?>) result;
                for (Object item : rawList) {
                    if (item instanceof Map) {
                        Map<String, Object> map = (Map<String, Object>) item;
                        errors.add(String.valueOf(map.getOrDefault("message", "")));
                    }
                }
            }
        } catch (Exception e) {
            log.debug("Could not retrieve errors by type {}: {}", type, e.getMessage());
        }
        return errors;
    }

    // ---------------------------------------------------------------
    // Clear
    // ---------------------------------------------------------------

    /**
     * Clear all captured console errors for the current page.
     */
    public static void clearErrors(WebDriver driver) {
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            js.executeScript(
                "window.__sentinelXErrors = [];" +
                "window.__sentinelXNetworkErrors = [];");
            log.debug("Cleared captured errors");
        } catch (Exception e) {
            log.debug("Could not clear captured errors: {}", e.getMessage());
        }
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    /**
     * Returns true if there are any console errors captured.
     */
    public static boolean hasConsoleErrors(WebDriver driver) {
        return !getConsoleErrors(driver).isEmpty();
    }

    /**
     * Returns true if there are any network errors captured.
     */
    public static boolean hasNetworkErrors(WebDriver driver) {
        return !getNetworkErrors(driver).isEmpty();
    }

    /**
     * Get a count of captured errors.
     */
    public static int getErrorCount(WebDriver driver) {
        try {
            JavascriptExecutor js = (JavascriptExecutor) driver;
            Object result = js.executeScript("return (window.__sentinelXErrors || []).length;");
            return result instanceof Long ? ((Long) result).intValue() : 0;
        } catch (Exception e) {
            return 0;
        }
    }
}
