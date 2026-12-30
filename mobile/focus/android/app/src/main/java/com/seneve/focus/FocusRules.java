package com.seneve.focus;
import java.time.*;
import java.util.*;

public final class FocusRules {
    public static final int[] DURATIONS = {30, 60, 120, 240};
    public static final String[][] APPS = {
        {"YouTube","com.google.android.youtube","com.google.android.apps.youtube.music"},
        {"Facebook","com.facebook.katana","com.facebook.lite"},
        {"TikTok","com.zhiliaoapp.musically","com.ss.android.ugc.trill","com.zhiliaoapp.musically.go"},
        {"Instagram","com.instagram.android","com.instagram.lite"},
        {"Snapchat","com.snapchat.android"},
        {"X","com.twitter.android"}
    };
    private FocusRules() {}
    public static int duration(int value) {
        for (int d : DURATIONS) if (value == d) return d;
        return 120;
    }
    public static Set<String> selectedPackages(Set<String> labels) {
        Set<String> result = new HashSet<>();
        for (String[] app : APPS) if (labels.contains(app[0])) {
            for (int i=1;i<app.length;i++) result.add(app[i]);
        }
        return result;
    }
    public static boolean shouldBlock(String pkg, Set<String> labels, long activeUntil, long now) {
        return activeUntil > now && pkg != null && selectedPackages(labels).contains(pkg);
    }
    // Daily schedule follows the device's local zone; DST gaps shift to the next valid instant.
    public static long recurringUntil(long now, ZoneId zone, boolean enabled, int hour, int minute, int minutes, long skippedUntil) {
        if (!enabled || hour < 0 || hour > 23 || minute < 0 || minute > 59) return 0;
        ZonedDateTime current = Instant.ofEpochMilli(now).atZone(zone);
        for (int offset=0;offset<=1;offset++) {
            ZonedDateTime start = current.toLocalDate().minusDays(offset).atTime(hour, minute).atZone(zone);
            long begin=start.toInstant().toEpochMilli(), end=start.plusMinutes(duration(minutes)).toInstant().toEpochMilli();
            if (now >= begin && now < end && skippedUntil <= now) return end;
        }
        return 0;
    }
    public static long activeUntil(long now, long manualUntil, long recurringUntil) {
        return Math.max(manualUntil>now?manualUntil:0, recurringUntil>now?recurringUntil:0);
    }
}
