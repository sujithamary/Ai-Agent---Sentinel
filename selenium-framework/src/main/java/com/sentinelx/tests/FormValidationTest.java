package com.sentinelx.tests;

import com.sentinelx.config.Constants;
import com.sentinelx.pages.DynamicPage;
import com.sentinelx.reporting.BugReport;
import com.sentinelx.utils.ConsoleErrorCaptor;
import com.sentinelx.utils.WaitUtils;
import org.openqa.selenium.*;
import org.openqa.selenium.support.ui.Select;
import org.testng.annotations.Test;

import java.util.List;
import java.util.Map;

/**
 * Form validation tests: empty submission, invalid email/password, SQL injection, XSS, max length.
 */
public class FormValidationTest extends BaseTest {

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    private DynamicPage getDynamicPage() {
        return new DynamicPage(getDriver());
    }

    /**
     * Check if a validation message appeared after submitting a form.
     * Looks for common validation message patterns.
     */
    private boolean hasValidationMessage(WebDriver driver) {
        List<WebElement> errors = driver.findElements(By.cssSelector(Constants.SEL_ERROR_MSG));
        for (WebElement err : errors) {
            if (err.isDisplayed() && !err.getText().trim().isEmpty()) {
                logInfo("Validation message: " + err.getText().trim());
                return true;
            }
        }

        // Check HTML5 validation (input:invalid)
        List<WebElement> invalidInputs = driver.findElements(By.cssSelector("input:invalid"));
        if (!invalidInputs.isEmpty()) return true;

        // Check for aria-invalid
        List<WebElement> ariaInvalid = driver.findElements(By.cssSelector("[aria-invalid='true']"));
        return !ariaInvalid.isEmpty();
    }

    private boolean isOnSamePage(String urlBefore, WebDriver driver) {
        return driver.getCurrentUrl().equals(urlBefore)
            || driver.getCurrentUrl().startsWith(urlBefore);
    }

    // ---------------------------------------------------------------
    // Tests
    // ---------------------------------------------------------------

    @Test(description = "Submitting forms without required fields shows validation messages")
    public void testEmptyFormSubmission() {
        WebDriver driver = getDriver();
        DynamicPage page = getDynamicPage();

        driver.get(config.getBaseUrl());
        WaitUtils.waitForPageLoad(driver);

        List<Map<String, Object>> forms = page.discoverForms();

        if (forms.isEmpty()) {
            logInfo("No forms found on the page — navigating to known routes to find forms");
            String[] formRoutes = {"/login", "/register", "/signup", "/contact", "/form"};
            for (String route : formRoutes) {
                driver.get(config.getBaseUrl() + route);
                WaitUtils.waitForPageLoad(driver);
                forms = page.discoverForms();
                if (!forms.isEmpty()) break;
            }
        }

        if (forms.isEmpty()) {
            logInfo("No forms discovered on this application — skipping empty form test");
            return;
        }

        for (Map<String, Object> formData : forms) {
            logInfo("Testing form: " + formData.get("id") + " with " + formData.get("fieldCount") + " fields");
            String urlBefore = driver.getCurrentUrl();

            try {
                // Find and click submit without filling anything
                List<WebElement> submitBtns = driver.findElements(By.cssSelector(Constants.SEL_SUBMIT_BUTTON));
                if (submitBtns.isEmpty()) {
                    submitBtns = driver.findElements(By.cssSelector("button[type='submit'], button:not([type])"));
                }

                if (submitBtns.isEmpty()) {
                    logInfo("No submit button found for form: " + formData.get("id"));
                    continue;
                }

                WebElement submitBtn = submitBtns.get(0);
                if (submitBtn.isDisplayed() && submitBtn.isEnabled()) {
                    submitBtn.click();
                    WaitUtils.waitForAjaxComplete(driver);

                    boolean hasValidation = hasValidationMessage(driver);
                    boolean stayedOnPage = isOnSamePage(urlBefore, driver);

                    if (!hasValidation && !stayedOnPage) {
                        String screenshot = takeScreenshot("empty_form_submission");
                        emitBugDetected(getBugReport()
                            .severity(Constants.SEVERITY_HIGH)
                            .category(Constants.CATEGORY_FORM)
                            .module("FormValidation")
                            .description("Form can be submitted empty without validation errors")
                            .expected("Validation errors shown, form not submitted")
                            .actual("Form submitted without any validation feedback")
                            .reproStep("Navigate to " + urlBefore)
                            .reproStep("Click submit without filling any fields")
                            .hypothesis("Missing required field validation")
                            .suggestion("Add required attributes and client-side validation")
                            .screenshot(screenshot)
                            .confidence(90)
                            .build());
                    } else if (hasValidation || stayedOnPage) {
                        logPass("Form correctly prevents empty submission (validation shown or stayed on page)");
                    }
                }
            } catch (Exception e) {
                logWarning("Error testing empty form: " + e.getMessage());
            }
        }
    }

    @Test(description = "Invalid email format is rejected with appropriate error message")
    public void testInvalidEmail() {
        WebDriver driver = getDriver();
        String[] invalidEmails = {
            "notanemail",
            "missing@domain",
            "@domain.com",
            "two@@domain.com",
            "space in@email.com",
            "plain text"
        };

        // Navigate to likely form pages
        String[] formRoutes = {"/", "/login", "/register", "/signup", "/contact"};
        WebElement emailField = null;

        for (String route : formRoutes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);
            List<WebElement> fields = driver.findElements(By.cssSelector(Constants.SEL_EMAIL_INPUT));
            if (!fields.isEmpty() && fields.get(0).isDisplayed()) {
                emailField = fields.get(0);
                break;
            }
        }

        if (emailField == null) {
            logInfo("No email field found — skipping invalid email test");
            return;
        }

        for (String invalidEmail : invalidEmails) {
            try {
                emailField = driver.findElement(By.cssSelector(Constants.SEL_EMAIL_INPUT));
                emailField.clear();
                emailField.sendKeys(invalidEmail);

                // Try to submit
                List<WebElement> submits = driver.findElements(By.cssSelector(Constants.SEL_SUBMIT_BUTTON));
                if (!submits.isEmpty() && submits.get(0).isDisplayed()) {
                    submits.get(0).click();
                    WaitUtils.waitForAjaxComplete(driver);

                    boolean hasError = hasValidationMessage(driver);
                    boolean html5Blocked = (Boolean) ((JavascriptExecutor) driver)
                        .executeScript("var el=arguments[0]; return el.validity && !el.validity.valid;", emailField);

                    if (!hasError && !html5Blocked) {
                        logInfo("Invalid email '" + invalidEmail + "' was not rejected by client-side validation");
                        // Not always a bug — server-side validation is also valid
                    } else {
                        logPass("Invalid email '" + invalidEmail + "' correctly rejected");
                    }
                }
            } catch (StaleElementReferenceException e) {
                log.debug("Email field became stale during test, re-navigating");
                driver.navigate().refresh();
                WaitUtils.waitForPageLoad(driver);
            } catch (Exception e) {
                log.debug("Error testing invalid email '{}': {}", invalidEmail, e.getMessage());
            }
        }
    }

    @Test(description = "Short passwords are rejected with appropriate error messages")
    public void testInvalidPassword() {
        WebDriver driver = getDriver();
        String[] shortPasswords = {"a", "ab", "123", "pass", "12345"};

        // Find a form with a password field
        String[] formRoutes = {"/register", "/signup", "/", "/login"};
        WebElement passwordField = null;
        String formRoute = "/";

        for (String route : formRoutes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);
            List<WebElement> fields = driver.findElements(By.cssSelector(Constants.SEL_PASSWORD_INPUT));
            if (!fields.isEmpty() && fields.get(0).isDisplayed()) {
                passwordField = fields.get(0);
                formRoute = route;
                break;
            }
        }

        if (passwordField == null) {
            logInfo("No password field found — skipping invalid password test");
            return;
        }

        for (String shortPass : shortPasswords) {
            try {
                driver.get(config.getBaseUrl() + formRoute);
                WaitUtils.waitForPageLoad(driver);
                passwordField = driver.findElement(By.cssSelector(Constants.SEL_PASSWORD_INPUT));
                passwordField.clear();
                passwordField.sendKeys(shortPass);

                List<WebElement> submits = driver.findElements(By.cssSelector(Constants.SEL_SUBMIT_BUTTON));
                if (!submits.isEmpty() && submits.get(0).isDisplayed()) {
                    String urlBefore = driver.getCurrentUrl();
                    submits.get(0).click();
                    WaitUtils.waitForAjaxComplete(driver);

                    boolean hasError = hasValidationMessage(driver);
                    boolean stayedOnPage = isOnSamePage(urlBefore, driver);

                    if (!hasError && !stayedOnPage) {
                        emitBugDetected(getBugReport()
                            .severity(Constants.SEVERITY_MEDIUM)
                            .category(Constants.CATEGORY_SECURITY)
                            .module("PasswordValidation")
                            .description("Short password '" + shortPass + "' was accepted without error")
                            .expected("Password too short error message")
                            .actual("Form accepted or redirected without validation")
                            .reproStep("Enter password: " + shortPass)
                            .reproStep("Submit form")
                            .suggestion("Enforce minimum password length of 8+ characters")
                            .confidence(75)
                            .build());
                    } else if (hasError) {
                        logPass("Short password '" + shortPass + "' correctly rejected");
                    }
                }
            } catch (Exception e) {
                log.debug("Error testing short password '{}': {}", shortPass, e.getMessage());
            }
        }
    }

    @Test(description = "SQL injection payloads are sanitized and do not cause errors")
    public void testSQLInjection() {
        WebDriver driver = getDriver();
        DynamicPage page = getDynamicPage();

        String[] formRoutes = {"/", "/login", "/search", "/contact", "/register"};
        WebElement testInput = null;

        for (String route : formRoutes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);
            List<WebElement> inputs = driver.findElements(By.cssSelector(
                "input[type='text'], input[type='email'], input[type='search'], textarea"));
            if (!inputs.isEmpty() && inputs.get(0).isDisplayed()) {
                testInput = inputs.get(0);
                break;
            }
        }

        if (testInput == null) {
            logInfo("No suitable input found — skipping SQL injection test");
            return;
        }

        ConsoleErrorCaptor.injectAllCaptors(driver);

        for (String payload : Constants.SQL_INJECTION_PAYLOADS) {
            try {
                testInput = driver.findElements(By.cssSelector(
                    "input[type='text'], input[type='email'], input[type='search'], textarea")).stream()
                    .filter(WebElement::isDisplayed).findFirst().orElse(null);
                if (testInput == null) break;

                testInput.clear();
                testInput.sendKeys(payload);

                List<WebElement> submits = driver.findElements(By.cssSelector(Constants.SEL_SUBMIT_BUTTON));
                if (!submits.isEmpty() && submits.get(0).isDisplayed()) {
                    String urlBefore = driver.getCurrentUrl();
                    submits.get(0).click();
                    WaitUtils.waitForAjaxComplete(driver);

                    String pageSource = driver.getPageSource().toLowerCase();
                    List<String> consoleErrors = ConsoleErrorCaptor.getConsoleErrors(driver);

                    boolean sqlErrorVisible = pageSource.contains("sql") && pageSource.contains("error")
                        || pageSource.contains("syntax error")
                        || pageSource.contains("mysql")
                        || pageSource.contains("postgresql")
                        || pageSource.contains("ora-")
                        || pageSource.contains("sqlite");

                    boolean serverErrorVisible = pageSource.contains("500")
                        || pageSource.contains("internal server error")
                        || pageSource.contains("stack trace");

                    if (sqlErrorVisible || serverErrorVisible) {
                        String screenshot = takeScreenshot("sql_injection_" + System.currentTimeMillis());
                        emitBugDetected(getBugReport()
                            .severity(Constants.SEVERITY_CRITICAL)
                            .category(Constants.CATEGORY_SECURITY)
                            .module("SecurityValidation")
                            .confidence(95)
                            .description("SQL injection payload caused visible database/server error")
                            .expected("Payload safely handled with generic error message")
                            .actual("Database or server error message exposed")
                            .reproStep("Enter payload: " + payload)
                            .reproStep("Submit form")
                            .hypothesis("User input is not sanitized before database query")
                            .suggestion("Use parameterized queries / prepared statements. Never concatenate user input into SQL.")
                            .screenshot(screenshot)
                            .consoleLogs(consoleErrors)
                            .build());
                    } else {
                        logPass("SQL injection payload '" + payload.substring(0, Math.min(20, payload.length())) +
                            "...' handled safely");
                    }
                }

                ConsoleErrorCaptor.clearErrors(driver);
                // Navigate back if needed
                if (!driver.getCurrentUrl().contains(config.getBaseUrl())) {
                    driver.navigate().back();
                    WaitUtils.waitForPageLoad(driver);
                }

            } catch (Exception e) {
                log.debug("Error testing SQL injection payload '{}': {}", payload, e.getMessage());
            }
        }
    }

    @Test(description = "XSS payloads are sanitized and not executed")
    public void testXSSPrevention() {
        WebDriver driver = getDriver();

        // Navigate to a page with inputs
        String[] formRoutes = {"/", "/login", "/search", "/contact"};
        WebElement testInput = null;

        for (String route : formRoutes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);
            List<WebElement> inputs = driver.findElements(By.cssSelector(
                "input[type='text'], input[type='email'], input[type='search'], textarea"));
            if (!inputs.isEmpty() && inputs.get(0).isDisplayed()) {
                testInput = inputs.get(0);
                break;
            }
        }

        if (testInput == null) {
            logInfo("No input found for XSS test — skipping");
            return;
        }

        for (String payload : Constants.XSS_PAYLOADS) {
            try {
                testInput = driver.findElements(By.cssSelector(
                    "input[type='text'], input[type='email'], input[type='search'], textarea")).stream()
                    .filter(WebElement::isDisplayed).findFirst().orElse(null);
                if (testInput == null) break;

                testInput.clear();
                testInput.sendKeys(payload);

                List<WebElement> submits = driver.findElements(By.cssSelector(Constants.SEL_SUBMIT_BUTTON));
                if (!submits.isEmpty() && submits.get(0).isDisplayed()) {
                    submits.get(0).click();
                    WaitUtils.waitForAjaxComplete(driver);
                }

                // Check for alert dialog (XSS executed)
                try {
                    org.openqa.selenium.Alert alert = driver.switchTo().alert();
                    String alertText = alert.getText();
                    alert.dismiss();

                    String screenshot = takeScreenshot("xss_alert_" + System.currentTimeMillis());
                    emitBugDetected(getBugReport()
                        .severity(Constants.SEVERITY_CRITICAL)
                        .category(Constants.CATEGORY_SECURITY)
                        .module("XSS Prevention")
                        .confidence(99)
                        .description("XSS payload executed: JavaScript alert appeared with text: '" + alertText + "'")
                        .expected("Payload escaped/sanitized, no script execution")
                        .actual("JavaScript executed via XSS payload: " + payload)
                        .reproStep("Enter payload: " + payload)
                        .reproStep("Submit form or observe output")
                        .hypothesis("User input is reflected in page without HTML encoding")
                        .suggestion("Escape all user-controlled output using HTML entity encoding. Use Content Security Policy.")
                        .screenshot(screenshot)
                        .build());

                } catch (NoAlertPresentException e) {
                    // Good - no alert means XSS was prevented
                    // Also check if payload appears un-escaped in DOM
                    String pageSource = driver.getPageSource();
                    if (pageSource.contains("<script>") && pageSource.contains("alert")) {
                        emitBugDetected(getBugReport()
                            .severity(Constants.SEVERITY_HIGH)
                            .category(Constants.CATEGORY_SECURITY)
                            .module("XSS Prevention")
                            .confidence(80)
                            .description("XSS payload found un-escaped in DOM (script tag visible in source)")
                            .expected("Payload properly HTML-escaped")
                            .actual("Raw script tags present in page source")
                            .reproStep("Enter payload: " + payload)
                            .hypothesis("Output is not being HTML-encoded")
                            .suggestion("Apply HTML entity encoding to all reflected user input")
                            .build());
                    } else {
                        logPass("XSS payload '" + payload.substring(0, Math.min(20, payload.length())) +
                            "...' was not executed");
                    }
                }

                // Navigate back
                if (!driver.getCurrentUrl().contains(config.getBaseUrl())) {
                    driver.navigate().back();
                    WaitUtils.waitForPageLoad(driver);
                }

            } catch (Exception e) {
                log.debug("Error testing XSS payload: {}", e.getMessage());
            }
        }
    }

    @Test(description = "Form fields respect max length constraints")
    public void testFieldMaxLength() {
        WebDriver driver = getDriver();
        String longString = "A".repeat(1000);

        String[] formRoutes = {"/", "/login", "/register", "/contact"};

        for (String route : formRoutes) {
            driver.get(config.getBaseUrl() + route);
            WaitUtils.waitForPageLoad(driver);

            List<WebElement> inputs = driver.findElements(By.cssSelector(
                "input[type='text'], input[type='email'], textarea"));

            for (WebElement input : inputs) {
                if (!input.isDisplayed()) continue;

                try {
                    String maxLength = input.getAttribute("maxlength");
                    String fieldName = input.getAttribute("name");

                    input.clear();
                    input.sendKeys(longString);

                    String actualValue = input.getAttribute("value");
                    if (actualValue == null) actualValue = "";

                    if (maxLength != null && !maxLength.isEmpty()) {
                        int maxLen = Integer.parseInt(maxLength);
                        if (actualValue.length() > maxLen) {
                            emitBugDetected(getBugReport()
                                .severity(Constants.SEVERITY_MEDIUM)
                                .category(Constants.CATEGORY_FORM)
                                .module("FormValidation/" + route)
                                .description("Input '" + fieldName + "' accepted " + actualValue.length() +
                                    " chars despite maxlength=" + maxLen)
                                .expected("Input truncated to " + maxLen + " characters")
                                .actual("Input contains " + actualValue.length() + " characters")
                                .reproStep("Enter 1000 characters into field: " + fieldName)
                                .suggestion("Enforce maxlength attribute at HTML level and validate server-side")
                                .confidence(90)
                                .build());
                        } else {
                            logPass("Field '" + fieldName + "' correctly truncated to maxlength=" + maxLen);
                        }
                    } else if (actualValue.length() == 1000) {
                        logInfo("Field '" + fieldName + "' on " + route + " has no maxlength — accepted 1000 chars");
                    }
                    input.clear();
                } catch (Exception e) {
                    log.debug("Error testing max length for input on {}: {}", route, e.getMessage());
                }
            }
        }

        logInfo("Field max length test complete");
    }
}
