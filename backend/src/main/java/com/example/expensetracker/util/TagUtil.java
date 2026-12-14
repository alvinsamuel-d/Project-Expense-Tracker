package com.example.expensetracker.util;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Tags are written inside the note, for example "Taxi to client #office #trip". */
public final class TagUtil {

    private static final Pattern TAG = Pattern.compile("(?<![\\p{L}\\p{N}_])#([\\p{L}\\p{N}_]{1,30})");

    private TagUtil() { }

    /** Lower-case tags without the #, in order of first appearance, no duplicates. */
    public static List<String> extract(String note) {
        if (note == null || note.isEmpty()) {
            return List.of();
        }
        Set<String> out = new LinkedHashSet<>();
        Matcher m = TAG.matcher(note);
        while (m.find()) {
            out.add(m.group(1).toLowerCase(Locale.ROOT));
        }
        return new ArrayList<>(out);
    }

    public static boolean hasTag(String note, String tag) {
        if (tag == null || tag.isBlank()) {
            return true;
        }
        String t = tag.startsWith("#") ? tag.substring(1) : tag;
        return extract(note).contains(t.toLowerCase(Locale.ROOT));
    }
}
