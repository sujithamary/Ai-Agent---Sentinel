package com.sentinelx.reporting;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.sentinelx.config.Constants;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Writes JSON event lines to stdout for consumption by the Node.js backend.
 * Protocol: {"event":"<eventName>","data":{...},"timestamp":"<iso>"}
 */
public class JsonReporter {

    private static final Logger log = LoggerFactory.getLogger(JsonReporter.class);
    private static final ObjectMapper mapper = createMapper();

    private JsonReporter() {
        // Static utility
    }

    private static ObjectMapper createMapper() {
        ObjectMapper m = new ObjectMapper();
        m.configure(SerializationFeature.FAIL_ON_EMPTY_BEANS, false);
        m.setSerializationInclusion(JsonInclude.Include.NON_NULL);
        return m;
    }

    // ---------------------------------------------------------------
    // Core emission
    // ---------------------------------------------------------------

    /**
     * Write a single JSON event line to stdout.
     * Each line is a complete JSON object terminated by a newline.
     */
    private static void emit(String eventName, Object data) {
        try {
            Map<String, Object> envelope = new HashMap<>();
            envelope.put("event", eventName);
            envelope.put("data", data);
            envelope.put("timestamp", Instant.now().toString());

            String json = mapper.writeValueAsString(envelope);
            // Use System.out.println to ensure newline termination
            System.out.println(json);
            System.out.flush();
        } catch (Exception e) {
            log.error("Failed to emit JSON event '{}': {}", eventName, e.getMessage());
            // Fallback minimal output
            System.out.println("{\"event\":\"" + eventName + "\",\"error\":\"serialization_failed\",\"timestamp\":\"" +
                Instant.now() + "\"}");
            System.out.flush();
        }
    }

    // ---------------------------------------------------------------
    // Test result
    // ---------------------------------------------------------------

    /**
     * Write a test:result event.
     */
    public static void writeTestResult(TestResult result) {
        emit(Constants.EVENT_TEST_RESULT, result);
    }

    /**
     * Convenience overload: build and write a test result inline.
     */
    public static void writeTestResult(String testName, String status, long durationMs,
                                        String screenshot, String error, String category) {
        TestResult result = new TestResult(testName, status, durationMs, screenshot, error, category);
        emit(Constants.EVENT_TEST_RESULT, result);
    }

    // ---------------------------------------------------------------
    // Bug detected
    // ---------------------------------------------------------------

    /**
     * Write a bug:detected event.
     */
    public static void writeBugDetected(BugReport bug) {
        emit(Constants.EVENT_BUG_DETECTED, bug);
    }

    // ---------------------------------------------------------------
    // Execution summary
    // ---------------------------------------------------------------

    /**
     * Write an execution:summary event at the end of the suite.
     */
    public static void writeExecutionSummary(ExecutionSummary summary) {
        emit(Constants.EVENT_EXECUTION_SUMMARY, summary);
    }

    // ---------------------------------------------------------------
    // Suite lifecycle events
    // ---------------------------------------------------------------

    public static void writeSuiteStart(String suiteName, String baseUrl, int testCount) {
        Map<String, Object> data = new HashMap<>();
        data.put("suiteName", suiteName);
        data.put("baseUrl", baseUrl);
        data.put("testCount", testCount);
        emit(Constants.EVENT_SUITE_START, data);
    }

    public static void writeSuiteEnd(String suiteName, long durationMs, int passed, int failed, int skipped) {
        Map<String, Object> data = new HashMap<>();
        data.put("suiteName", suiteName);
        data.put("durationMs", durationMs);
        data.put("passed", passed);
        data.put("failed", failed);
        data.put("skipped", skipped);
        data.put("total", passed + failed + skipped);
        emit(Constants.EVENT_SUITE_END, data);
    }

    // ---------------------------------------------------------------
    // Inner DTOs
    // ---------------------------------------------------------------

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class TestResult {
        private final String name;
        private final String status;
        private final long durationMs;
        private final String screenshot;
        private final String error;
        private final String category;
        private final String timestamp;

        public TestResult(String name, String status, long durationMs,
                          String screenshot, String error, String category) {
            this.name = name;
            this.status = status;
            this.durationMs = durationMs;
            this.screenshot = screenshot;
            this.error = error;
            this.category = category;
            this.timestamp = Instant.now().toString();
        }

        public String getName()         { return name; }
        public String getStatus()       { return status; }
        public long getDurationMs()     { return durationMs; }
        public String getScreenshot()   { return screenshot; }
        public String getError()        { return error; }
        public String getCategory()     { return category; }
        public String getTimestamp()    { return timestamp; }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class ExecutionSummary {
        private int total;
        private int passed;
        private int failed;
        private int skipped;
        private int bugsFound;
        private long totalDurationMs;
        private String reportPath;
        private List<String> categories;
        private String baseUrl;
        private String timestamp;

        public ExecutionSummary() {
            this.timestamp = Instant.now().toString();
        }

        public int getTotal()              { return total; }
        public void setTotal(int total)    { this.total = total; }

        public int getPassed()             { return passed; }
        public void setPassed(int passed)  { this.passed = passed; }

        public int getFailed()             { return failed; }
        public void setFailed(int failed)  { this.failed = failed; }

        public int getSkipped()            { return skipped; }
        public void setSkipped(int skipped){ this.skipped = skipped; }

        public int getBugsFound()                  { return bugsFound; }
        public void setBugsFound(int bugsFound)    { this.bugsFound = bugsFound; }

        public long getTotalDurationMs()               { return totalDurationMs; }
        public void setTotalDurationMs(long ms)        { this.totalDurationMs = ms; }

        public String getReportPath()              { return reportPath; }
        public void setReportPath(String path)     { this.reportPath = path; }

        public List<String> getCategories()                { return categories; }
        public void setCategories(List<String> categories) { this.categories = categories; }

        public String getBaseUrl()             { return baseUrl; }
        public void setBaseUrl(String url)     { this.baseUrl = url; }

        public String getTimestamp()           { return timestamp; }
        public void setTimestamp(String ts)    { this.timestamp = ts; }
    }
}
