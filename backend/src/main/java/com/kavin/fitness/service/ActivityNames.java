package com.kavin.fitness.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Arrays;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Runs, walks, swims and timed holds are logged under a plain name ("Run", "Plank") with the
 * distance and time in their own columns. A name typed with the numbers in it ("Run 3 miles 27:44")
 * would make every run a new exercise, so {@link #split} takes them out. The app's
 * utils/activity.js does the same before saving; keep the two in step.
 */
public final class ActivityNames {

    private ActivityNames() {}

    /** A plain name plus the distance and time that were typed into it. */
    public record Split(String name, BigDecimal distanceMeters, Integer durationSeconds) {}

    private static final Map<String, Double> METERS_PER_UNIT =
            Map.ofEntries(
                    Map.entry("mile", 1609.344),
                    Map.entry("miles", 1609.344),
                    Map.entry("mi", 1609.344),
                    Map.entry("kilometer", 1000.0),
                    Map.entry("kilometers", 1000.0),
                    Map.entry("km", 1000.0),
                    Map.entry("k", 1000.0),
                    Map.entry("meter", 1.0),
                    Map.entry("meters", 1.0),
                    Map.entry("m", 1.0),
                    Map.entry("yard", 0.9144),
                    Map.entry("yards", 0.9144),
                    Map.entry("yd", 0.9144),
                    Map.entry("yds", 0.9144));

    private static final Pattern DISTANCE =
            Pattern.compile(
                    "(\\d+(?:\\.\\d+)?)\\s*(miles?|mi|kilometers?|km|k|meters?|m|yards?|yds?)\\b",
                    Pattern.CASE_INSENSITIVE);
    private static final Pattern CLOCK = Pattern.compile("\\b(\\d+):(\\d{2})(?::(\\d{2}))?\\b");
    private static final Pattern TIME_UNIT =
            Pattern.compile(
                    "(\\d+(?:\\.\\d+)?)\\s*(hours?|hrs?|h|minutes?|mins?|seconds?|secs?|s)\\b",
                    Pattern.CASE_INSENSITIVE);

    /** "ran" → "run": the plain word for each way people type an activity. */
    private static final Map<String, String> VERB_FORMS =
            Map.ofEntries(
                    Map.entry("ran", "run"),
                    Map.entry("running", "run"),
                    Map.entry("runs", "run"),
                    Map.entry("jogging", "jog"),
                    Map.entry("jogged", "jog"),
                    Map.entry("walked", "walk"),
                    Map.entry("walking", "walk"),
                    Map.entry("swam", "swim"),
                    Map.entry("swimming", "swim"),
                    Map.entry("biked", "bike"),
                    Map.entry("biking", "bike"),
                    Map.entry("cycling", "bike"),
                    Map.entry("hiked", "hike"),
                    Map.entry("hiking", "hike"),
                    Map.entry("rowing", "row"),
                    Map.entry("rowed", "row"));

    /** Activities logged by distance. */
    private static final Set<String> DISTANCE_WORDS =
            Set.of("run", "jog", "walk", "swim", "bike", "hike", "ride", "row");

    /** Activities logged by time. */
    private static final Set<String> TIMED_WORDS =
            Set.of("plank", "hang", "hold", "sit", "l-sit", "rope", "elliptical", "stairmaster");

    /**
     * Words that can sit beside an activity ("Treadmill Run", "Side Plank"). Any other word makes
     * the name a lift ("Walking Lunges 20m", "Sled Push 20m"), which is left as typed.
     */
    private static final Set<String> EXTRAS =
            Set.of(
                    "treadmill",
                    "trail",
                    "easy",
                    "long",
                    "tempo",
                    "outdoor",
                    "indoor",
                    "pool",
                    "hill",
                    "incline",
                    "dead",
                    "wall",
                    "hollow",
                    "side",
                    "forearm",
                    "jump",
                    "front",
                    "-");

    private static final Set<String> FILLER = Set.of("in", "for", "of", "at", ",");

    /**
     * The plain name with the distance and time taken out, or null when the name has no numbers to
     * take out or isn't an activity ("Bicep Curls 21s", "Walking Lunges 20m"). On a hold, a bare
     * "m" means minutes ("Plank 2m").
     */
    public static Split split(String typed) {
        if (typed == null) return null;
        String rest = typed.trim();

        BigDecimal meters = null;
        Integer holdMinutes = null;
        Matcher d = DISTANCE.matcher(rest);
        if (d.find()) {
            double number = Double.parseDouble(d.group(1));
            String unit = d.group(2).toLowerCase();
            meters =
                    BigDecimal.valueOf(number * METERS_PER_UNIT.get(unit))
                            .setScale(1, RoundingMode.HALF_UP);
            if (unit.equals("m")) holdMinutes = (int) Math.round(number * 60);
            rest = cut(rest, d);
        }

        Integer seconds = null;
        Matcher c = CLOCK.matcher(rest);
        if (c.find()) {
            int a = Integer.parseInt(c.group(1));
            int b = Integer.parseInt(c.group(2));
            seconds =
                    c.group(3) == null
                            ? a * 60 + b
                            : a * 3600 + b * 60 + Integer.parseInt(c.group(3));
            rest = cut(rest, c);
        }
        Matcher t;
        while ((t = TIME_UNIT.matcher(rest)).find()) {
            double value = Double.parseDouble(t.group(1));
            char unit = Character.toLowerCase(t.group(2).charAt(0));
            int factor = unit == 'h' ? 3600 : unit == 'm' ? 60 : 1;
            seconds = (seconds == null ? 0 : seconds) + (int) Math.round(value * factor);
            rest = cut(rest, t);
        }

        if (meters == null && seconds == null) return null;
        String name = plainName(rest);
        if (name.isEmpty() || !isActivity(name)) return null;
        if (meters != null && words(name).noneMatch(DISTANCE_WORDS::contains)) {
            // A distance on a hold: "Plank 2m" is two minutes; "Plank 3k" makes no sense.
            if (holdMinutes == null) return null;
            seconds = (seconds == null ? 0 : seconds) + holdMinutes;
            meters = null;
        }
        return new Split(name, meters, seconds);
    }

    /**
     * The name an activity is saved under, so every run lands on one exercise: "Running" and "ran"
     * → "Run", "Treadmill Running" → "Treadmill Run". The numbers come out too ("Run 3 miles" →
     * "Run"). Anything that isn't an activity is returned as typed.
     */
    public static String savedName(String typed) {
        Split split = split(typed);
        if (split != null) return split.name();
        if (typed == null || !isActivity(typed)) return typed;
        String plain = plainName(typed.trim());
        return plain.isEmpty() ? typed : plain;
    }

    /** True for a run or jog, the only activity on the Runs boards. */
    public static boolean isRun(String name) {
        return words(name).anyMatch(w -> w.equals("run") || w.equals("jog"));
    }

    /** Names an activity, and every other word is one that can sit beside it. */
    private static boolean isActivity(String name) {
        return words(name).anyMatch(w -> DISTANCE_WORDS.contains(w) || TIMED_WORDS.contains(w))
                && words(name)
                        .allMatch(
                                w ->
                                        DISTANCE_WORDS.contains(w)
                                                || TIMED_WORDS.contains(w)
                                                || EXTRAS.contains(w));
    }

    private static java.util.stream.Stream<String> words(String name) {
        return Arrays.stream(name.toLowerCase().split("[^a-z-]+"))
                .filter(w -> !w.isEmpty())
                .map(w -> VERB_FORMS.getOrDefault(w, w));
    }

    private static String cut(String s, Matcher m) {
        return (s.substring(0, m.start()) + " " + s.substring(m.end())).trim();
    }

    /** Filler words dropped, verb forms made plain, each word capitalised: "ran in" → "Run". */
    private static String plainName(String rest) {
        String name =
                Arrays.stream(rest.split("\\s+"))
                        .filter(w -> !w.isEmpty() && !FILLER.contains(w.toLowerCase()))
                        .map(w -> VERB_FORMS.getOrDefault(w.toLowerCase(), w))
                        .map(
                                w ->
                                        w.isEmpty()
                                                ? w
                                                : Character.toUpperCase(w.charAt(0))
                                                        + w.substring(1))
                        .collect(Collectors.joining(" "));
        // A dash or comma left dangling at the end ("Run -") goes too.
        return name.replaceAll("[\\s,\\-]+$", "").trim();
    }
}
