package com.seneve.focus;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.widget.*;
import android.content.Intent;

public final class FocusService extends AccessibilityService {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private FocusStore store;
    private WindowManager wm;
    private View shield;
    private TextView timer;
    private String foreground;
    private long lastTick, pendingSeconds;
    private boolean wasActive;
    private final Runnable tick=new Runnable(){public void run(){
        if(store==null)return;
        long now=System.currentTimeMillis(), elapsed=SystemClock.elapsedRealtime();
        long until=store.activeUntil(now);
        if(wasActive && until>now && lastTick>0 && elapsed-lastTick<=2000) pendingSeconds+=(elapsed-lastTick)/1000;
        if(pendingSeconds>=15 || (until<=now && pendingSeconds>0)){store.addSeconds(pendingSeconds);pendingSeconds=0;}
        wasActive=until>now;lastTick=elapsed;
        refresh(now);
        handler.postDelayed(this,1000);
    }};
    @Override protected void onServiceConnected(){
        store=new FocusStore(this);wm=(WindowManager)getSystemService(WINDOW_SERVICE);
        handler.removeCallbacks(tick);handler.post(tick);
    }
    @Override public void onAccessibilityEvent(AccessibilityEvent event){
        if(store==null || event.getEventType()!=AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED)return;
        CharSequence p=event.getPackageName();
        if(p==null)return;
        String pkg=p.toString();
        // Never examine event text, hierarchy, content, notifications or keystrokes.
        // Ignore the focus shield's own window change notifications.
        if(pkg.equals(getPackageName()) && shield!=null)return;
        foreground=pkg;refresh(System.currentTimeMillis());
    }
    private void refresh(long now){
        long until=store.activeUntil(now);
        if(FocusRules.shouldBlock(foreground,store.selected(),until,now)){
            if(shield==null)show(now,until);
            if(timer!=null)timer.setText(timeLeft(until-now));
        }else hide();
    }
    static String timeLeft(long ms){
        long s=Math.max(0,(ms+999)/1000);
        return String.format(java.util.Locale.FRANCE,"%02d:%02d:%02d",s/3600,(s%3600)/60,s%60);
    }
    private void show(long now,long until){
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);box.setPadding(32,32,32,32);
        box.setBackgroundColor(Color.rgb(22,78,59));
        TextView brand=label("SÉNEVÉ FOCUS",16,0xfff1d78b);box.addView(brand);
        box.addView(label("Protège ton temps",32,Color.WHITE));
        box.addView(label("Cette application est en pause. Tu as choisi de consacrer ce temps à l’essentiel.",18,0xffe4eddf));
        timer=label(timeLeft(until-now),42,0xfff1d78b);box.addView(timer);
        Button home=new Button(this);home.setText("Revenir à l’accueil");home.setOnClickListener(v->{if(performGlobalAction(GLOBAL_ACTION_HOME)){foreground=null;hide();}});box.addView(home);
        Button stop=new Button(this);stop.setText("Interrompre le blocage");stop.setOnClickListener(v->{store.stop(System.currentTimeMillis());hide();});box.addView(stop);
        try{
            WindowManager.LayoutParams params=new WindowManager.LayoutParams(-1,-1,WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,android.graphics.PixelFormat.TRANSLUCENT);
            params.gravity=Gravity.CENTER;
            wm.addView(box,params);shield=box;
        }catch(RuntimeException e){timer=null;shield=null;}
    }
    private TextView label(String text,int size,int color){
        TextView v=new TextView(this);v.setText(text);v.setTextColor(color);v.setTextSize(size);v.setGravity(Gravity.CENTER);
        v.setPadding(12,18,12,18);return v;
    }
    private void hide(){if(shield!=null){try{wm.removeView(shield);}catch(RuntimeException ignored){}shield=null;timer=null;}}
    @Override public void onInterrupt(){hide();foreground=null;}
    @Override public boolean onUnbind(Intent intent){cleanup();return super.onUnbind(intent);}
    @Override public void onDestroy(){cleanup();super.onDestroy();}
    private void cleanup(){handler.removeCallbacks(tick);if(store!=null&&pendingSeconds>0)store.addSeconds(pendingSeconds);pendingSeconds=0;hide();store=null;}
}
