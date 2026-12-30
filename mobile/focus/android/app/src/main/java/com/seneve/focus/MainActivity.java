package com.seneve.focus;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.util.*;

public final class MainActivity extends Activity {
    private static final int GREEN=0xff164e3b, DARK=0xff203a32, MUTED=0xff526b61, BG=0xfff5f4ec;
    private FocusStore store;
    private LinearLayout body;
    private TextView status, remaining, stats;
    private Button authorize, start, stop, scheduleTime;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable tick=new Runnable(){public void run(){refresh();handler.postDelayed(this,1000);}};
    @Override public void onCreate(Bundle state){
        super.onCreate(state);store=new FocusStore(this);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
        body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);body.setPadding(dp(22),dp(20),dp(22),dp(24));
        scroll.addView(body);setContentView(scroll);
        scroll.setOnApplyWindowInsetsListener((v,i)->{body.setPadding(dp(22)+i.getSystemWindowInsetLeft(),dp(20)+i.getSystemWindowInsetTop(),dp(22)+i.getSystemWindowInsetRight(),dp(24)+i.getSystemWindowInsetBottom());return i;});
        add(text("SÉNEVÉ  ·  FOCUS",13,GREEN,true));
        add(text("Maîtrise ton temps.",32,DARK,true));
        add(text("Un moment pour la prière, la lecture, la famille ou le travail. Tu choisis les distractions à mettre en pause.",16,MUTED,false));
        LinearLayout hero=card(GREEN);
        status=text("Prêt à commencer",16,0xffeff7ea,true);hero.addView(status);
        remaining=text("02:00:00",44,0xfff1d78b,true);hero.addView(remaining);
        stats=text("",14,Color.WHITE,false);hero.addView(stats);
        authorize=button("Autoriser le blocage",false,()->consentDialog());hero.addView(authorize);
        start=button("Commencer maintenant",true,()->{if(!permission()){consentDialog();return;}store.start(System.currentTimeMillis(),store.minutes());refresh();});hero.addView(start);
        stop=button("Interrompre la séance",false,()->{store.stop(System.currentTimeMillis());refresh();});hero.addView(stop);
        LinearLayout apps=card(Color.WHITE);apps.addView(text("Applications à mettre en pause",20,DARK,true));
        apps.addView(text("Seules les applications sélectionnées seront bloquées.",14,MUTED,false));
        for(String[] a:FocusRules.APPS){
            CheckBox box=new CheckBox(this);box.setText(a[0]);box.setTextSize(17);box.setPadding(0,dp(5),0,dp(5));box.setChecked(store.selected().contains(a[0]));
            box.setOnCheckedChangeListener((b,checked)->{Set<String>s=store.selected();if(checked)s.add(a[0]);else s.remove(a[0]);store.selected(s);refresh();});
            apps.addView(box);
        }
        apps.addView(text("Toujours accessibles : WhatsApp, Messenger, SMS, appels, SÉNEVÉ et autres applications non choisies.",14,GREEN,false));
        LinearLayout settings=card(Color.WHITE);
        settings.addView(text("Durée et programmation",20,DARK,true));
        RadioGroup radio=new RadioGroup(this);radio.setOrientation(RadioGroup.VERTICAL);
        for(int d:FocusRules.DURATIONS){RadioButton r=new RadioButton(this);r.setId(View.generateViewId());r.setTag(d);r.setText(d<60?d+" minutes":(d/60)+" h");radio.addView(r);if(store.minutes()==d)radio.check(r.getId());}
        radio.setOnCheckedChangeListener((g,id)->{View v=g.findViewById(id);if(v!=null){store.config((Integer)v.getTag(),store.hour(),store.minute(),store.daily());refresh();}});
        settings.addView(radio);
        Switch daily=new Switch(this);daily.setText("Répéter tous les jours");daily.setTextSize(17);daily.setChecked(store.daily());
        daily.setOnCheckedChangeListener((b,checked)->{store.config(store.minutes(),store.hour(),store.minute(),checked);refresh();});
        settings.addView(daily);
        scheduleTime=button(scheduleLabel(),false,()->new TimePickerDialog(this,(v,h,m)->{store.config(store.minutes(),h,m,store.daily());scheduleTime.setText(scheduleLabel());refresh();},store.hour(),store.minute(),true).show());
        settings.addView(scheduleTime);
        settings.addView(text("Le blocage quotidien commence à l’heure choisie et se termine automatiquement. Les heures suivent l’heure locale du téléphone.",14,MUTED,false));
        add(button("Ouvrir SÉNEVÉ",false,()->{try{startActivity(new Intent(Intent.ACTION_VIEW,android.net.Uri.parse("https://drjustintshims.com/seneve/app")));}catch(ActivityNotFoundException e){Toast.makeText(this,"Aucun navigateur disponible.",Toast.LENGTH_SHORT).show();}}));
        add(text("Confidentialité : aucun message, historique de navigation ou contenu d’écran n’est lu. Toutes les préférences restent sur cet appareil. Les sites web ouverts dans un navigateur ne sont pas bloqués par cette version. Tu peux désactiver Focus à tout moment.",13,MUTED,false));
        refresh();
    }
    String scheduleLabel(){return String.format(Locale.FRANCE,"Heure de début : %02d:%02d",store.hour(),store.minute());}
    private boolean permission(){
        String s=Settings.Secure.getString(getContentResolver(),Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        if(s==null)return false;
        ComponentName wanted=new ComponentName(this,FocusService.class);
        for(String part:s.split(":"))if(wanted.equals(ComponentName.unflattenFromString(part)))return true;
        return false;
    }
    private void consentDialog(){
        new AlertDialog.Builder(this).setTitle("Autoriser SÉNEVÉ Focus")
            .setMessage("Pour afficher un écran de pause sur les applications sélectionnées, Focus utilise le service d’accessibilité Android. Il identifie seulement l’application ouverte, sans lire ton écran, tes messages ou tes saisies. Aucune donnée n’est envoyée. L’autorisation est facultative et révocable dans les réglages. Veux-tu l’activer ?")
            .setNegativeButton("Pas maintenant",null).setPositiveButton("Continuer",(d,w)->{store.consent(true);try{startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));}catch(ActivityNotFoundException e){Toast.makeText(this,"Ouvre les paramètres d’accessibilité.",Toast.LENGTH_LONG).show();}}).show();
    }
    private void refresh(){
        boolean enabled=permission()&&store.consent();
        long now=System.currentTimeMillis(), until=store.activeUntil(now);
        boolean active=enabled&&until>now;
        status.setText(!enabled?"Autorisation nécessaire":active?"Séance Focus en cours":store.daily()?"Programme quotidien prêt":"Prêt à commencer");
        remaining.setText(FocusService.timeLeft(active?until-now:store.minutes()*60000L));
        stats.setText("Temps Focus suivi aujourd’hui : "+(store.todaySeconds()/60)+" min");
        authorize.setVisibility(enabled?View.GONE:View.VISIBLE);
        start.setEnabled(enabled&&!active&&!store.selected().isEmpty());
        stop.setVisibility(active?View.VISIBLE:View.GONE);
    }
    @Override protected void onResume(){super.onResume();refresh();handler.removeCallbacks(tick);handler.post(tick);}
    @Override protected void onPause(){handler.removeCallbacks(tick);super.onPause();}
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private TextView text(String value,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(null,Typeface.BOLD);t.setPadding(0,dp(7),0,dp(7));return t;}
    private void add(View v){body.addView(v,new LinearLayout.LayoutParams(-1,-2));}
    private GradientDrawable rounded(int color,int radius){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(radius));return d;}
    private LinearLayout card(int color){LinearLayout c=new LinearLayout(this);c.setOrientation(LinearLayout.VERTICAL);c.setBackground(rounded(color,20));c.setPadding(dp(18),dp(14),dp(18),dp(16));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(14);body.addView(c,lp);return c;}
    private Button button(String label,boolean primary,Runnable action){Button b=new Button(this);b.setText(label);b.setTextSize(16);b.setAllCaps(false);b.setTextColor(primary?GREEN:DARK);b.setBackground(rounded(primary?0xfff1d78b:0xffe5eee4,12));b.setPadding(dp(8),dp(10),dp(8),dp(10));LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(52));lp.topMargin=dp(8);lp.bottomMargin=dp(4);b.setLayoutParams(lp);b.setOnClickListener(v->action.run());return b;}
}
