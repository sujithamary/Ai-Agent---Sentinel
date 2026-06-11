package com.sentinelx.reporting;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Bug report POJO with builder pattern.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public class BugReport {

    private String id;
    private String severity;
    private String category;
    private int confidence;
    private String module;
    private String description;
    private List<String> reproSteps;
    private String expected;
    private String actual;
    private String hypothesis;
    private String suggestion;
    private String screenshot;
    private List<String> consoleLogs;
    private List<String> networkErrors;
    private String timestamp;

    public BugReport() {
        this.id = UUID.randomUUID().toString();
        this.timestamp = Instant.now().toString();
        this.reproSteps = new ArrayList<>();
        this.consoleLogs = new ArrayList<>();
        this.networkErrors = new ArrayList<>();
        this.confidence = 80;
    }

    // ---------------------------------------------------------------
    // Getters and Setters
    // ---------------------------------------------------------------

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSeverity() { return severity; }
    public void setSeverity(String severity) { this.severity = severity; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public int getConfidence() { return confidence; }
    public void setConfidence(int confidence) { this.confidence = confidence; }

    public String getModule() { return module; }
    public void setModule(String module) { this.module = module; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public List<String> getReproSteps() { return reproSteps; }
    public void setReproSteps(List<String> reproSteps) { this.reproSteps = reproSteps; }

    public String getExpected() { return expected; }
    public void setExpected(String expected) { this.expected = expected; }

    public String getActual() { return actual; }
    public void setActual(String actual) { this.actual = actual; }

    public String getHypothesis() { return hypothesis; }
    public void setHypothesis(String hypothesis) { this.hypothesis = hypothesis; }

    public String getSuggestion() { return suggestion; }
    public void setSuggestion(String suggestion) { this.suggestion = suggestion; }

    public String getScreenshot() { return screenshot; }
    public void setScreenshot(String screenshot) { this.screenshot = screenshot; }

    public List<String> getConsoleLogs() { return consoleLogs; }
    public void setConsoleLogs(List<String> consoleLogs) { this.consoleLogs = consoleLogs; }

    public List<String> getNetworkErrors() { return networkErrors; }
    public void setNetworkErrors(List<String> networkErrors) { this.networkErrors = networkErrors; }

    public String getTimestamp() { return timestamp; }
    public void setTimestamp(String timestamp) { this.timestamp = timestamp; }

    // ---------------------------------------------------------------
    // Fluent helper methods
    // ---------------------------------------------------------------

    public BugReport addReproStep(String step) {
        if (this.reproSteps == null) this.reproSteps = new ArrayList<>();
        this.reproSteps.add(step);
        return this;
    }

    public BugReport addConsoleLog(String log) {
        if (this.consoleLogs == null) this.consoleLogs = new ArrayList<>();
        this.consoleLogs.add(log);
        return this;
    }

    public BugReport addNetworkError(String error) {
        if (this.networkErrors == null) this.networkErrors = new ArrayList<>();
        this.networkErrors.add(error);
        return this;
    }

    // ---------------------------------------------------------------
    // Builder
    // ---------------------------------------------------------------

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private final BugReport bug;

        public Builder() {
            this.bug = new BugReport();
        }

        public Builder id(String id) {
            bug.setId(id);
            return this;
        }

        public Builder severity(String severity) {
            bug.setSeverity(severity);
            return this;
        }

        public Builder category(String category) {
            bug.setCategory(category);
            return this;
        }

        public Builder confidence(int confidence) {
            bug.setConfidence(confidence);
            return this;
        }

        public Builder module(String module) {
            bug.setModule(module);
            return this;
        }

        public Builder description(String description) {
            bug.setDescription(description);
            return this;
        }

        public Builder reproSteps(List<String> steps) {
            bug.setReproSteps(steps);
            return this;
        }

        public Builder reproStep(String step) {
            bug.addReproStep(step);
            return this;
        }

        public Builder expected(String expected) {
            bug.setExpected(expected);
            return this;
        }

        public Builder actual(String actual) {
            bug.setActual(actual);
            return this;
        }

        public Builder hypothesis(String hypothesis) {
            bug.setHypothesis(hypothesis);
            return this;
        }

        public Builder suggestion(String suggestion) {
            bug.setSuggestion(suggestion);
            return this;
        }

        public Builder screenshot(String screenshot) {
            bug.setScreenshot(screenshot);
            return this;
        }

        public Builder consoleLogs(List<String> logs) {
            bug.setConsoleLogs(logs);
            return this;
        }

        public Builder networkErrors(List<String> errors) {
            bug.setNetworkErrors(errors);
            return this;
        }

        public BugReport build() {
            return bug;
        }
    }

    @Override
    public String toString() {
        return "BugReport{id=" + id + ", severity=" + severity + ", category=" + category +
               ", description=" + description + "}";
    }
}
