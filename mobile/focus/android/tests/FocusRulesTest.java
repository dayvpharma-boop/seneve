package com.seneve.focus;
import java.time.*;
import java.util.*;

public class FocusRulesTest {
    static int tests=0;
    static void equal(Object actual,Object expected){
        tests++;if(!Objects.equals(actual,expected))throw new AssertionError("Expected "+expected+" got "+actual);
    }
    static long t(String time){return Instant.parse("2026-12-30T"+time+":00Z").toEpochMilli();}
    public static void main(String[] args){
        ZoneId kinshasa=ZoneId.of("Africa/Kinshasa");
        Set<String> apps=new HashSet<>(Arrays.asList("YouTube","Facebook","TikTok","Instagram"));
        equal(FocusRules.duration(0),120);equal(FocusRules.duration(240),240);
        equal(FocusRules.recurringUntil(t("04:00"),kinshasa,true,5,0,120,0),t("06:00"));
        equal(FocusRules.recurringUntil(t("05:59"),kinshasa,true,5,0,120,0),t("06:00"));
        equal(FocusRules.recurringUntil(t("06:00"),kinshasa,true,5,0,120,0),0L);
        equal(FocusRules.recurringUntil(t("03:59"),kinshasa,true,5,0,120,0),0L);
        equal(FocusRules.recurringUntil(t("04:01"),kinshasa,false,5,0,120,0),0L);
        equal(FocusRules.recurringUntil(t("04:01"),kinshasa,true,5,0,120,t("06:00")),0L);
        equal(FocusRules.recurringUntil(t("00:00"),kinshasa,true,23,0,240,0),t("02:00"));
        equal(FocusRules.recurringUntil(t("04:00"),kinshasa,true,25,0,120,0),0L);
        equal(FocusRules.activeUntil(100,200,300),300L);equal(FocusRules.activeUntil(100,99,100),0L);
        for(String blocked: new String[]{"com.google.android.youtube","com.facebook.katana","com.facebook.lite","com.zhiliaoapp.musically","com.instagram.android"})
            equal(FocusRules.shouldBlock(blocked,apps,200,100),true);
        for(String exempt: new String[]{"com.whatsapp","com.whatsapp.w4b","com.facebook.orca","com.android.dialer","com.google.android.dialer","com.android.messaging","com.android.settings","com.android.chrome","com.seneve.focus","com.twitter.android"})
            equal(FocusRules.shouldBlock(exempt,apps,200,100),false);
        equal(FocusRules.shouldBlock("com.google.android.youtube",apps,100,100),false);
        equal(FocusRules.shouldBlock("com.google.android.youtube",Collections.emptySet(),200,100),false);
        equal(FocusRules.shouldBlock(null,apps,200,100),false);
        System.out.println(tests+" tests OK");
    }
}
