package com.seneve.focus;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.*;
import java.util.*;

final class FocusStore {
    final SharedPreferences p;
    FocusStore(Context c) { p=c.getSharedPreferences("seneve_focus", Context.MODE_PRIVATE); }
    Set<String> selected() { return new HashSet<>(p.getStringSet("apps",new HashSet<>(Arrays.asList("YouTube","Facebook","TikTok","Instagram")))); }
    void selected(Set<String> apps){p.edit().putStringSet("apps",new HashSet<>(apps)).apply();}
    int minutes(){return FocusRules.duration(p.getInt("minutes",120));}
    int hour(){return p.getInt("hour",5);}
    int minute(){return p.getInt("minute",0);}
    boolean daily(){return p.getBoolean("daily",false);}
    boolean consent(){return p.getBoolean("consent",false);}
    void consent(boolean value){p.edit().putBoolean("consent",value).apply();}
    void config(int minutes,int hour,int minute,boolean daily){
        p.edit().putInt("minutes",FocusRules.duration(minutes)).putInt("hour",hour).putInt("minute",minute).putBoolean("daily",daily).apply();
    }
    void start(long now, int minutes){p.edit().putLong("manual",now+FocusRules.duration(minutes)*60000L).apply();}
    long recurring(long now){
        return FocusRules.recurringUntil(now,ZoneId.systemDefault(),daily(),hour(),minute(),minutes(),p.getLong("skip",0));
    }
    long activeUntil(long now){
        return consent()&&!selected().isEmpty()?FocusRules.activeUntil(now,p.getLong("manual",0),recurring(now)):0;
    }
    void stop(long now){
        p.edit().putLong("manual",0).putLong("skip",Math.max(p.getLong("skip",0),recurring(now))).apply();
    }
    String day(){return LocalDate.now().toString();}
    long todaySeconds(){return day().equals(p.getString("stats_day",""))?p.getLong("stats_seconds",0):0;}
    void addSeconds(long seconds){
        if(seconds<=0 || seconds>60)return;
        p.edit().putString("stats_day",day()).putLong("stats_seconds",todaySeconds()+seconds).apply();
    }
}
