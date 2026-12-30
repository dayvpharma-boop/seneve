import SwiftUI
import Combine
import FamilyControls

@main struct FocusApp: App {
    @StateObject private var model = FocusModel()
    var body: some Scene { WindowGroup { FocusView(model: model) } }
}

struct FocusView: View {
    @ObservedObject var model: FocusModel
    @State private var picker = false
    @State private var confirm = false
    @Environment(\.scenePhase) private var scenePhase
    let clock = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment:.leading,spacing:18) {
                    Text("SÉNEVÉ  ·  FOCUS").font(.caption.weight(.bold)).foregroundStyle(.green)
                    Text("Maîtrise ton temps.").font(.system(size:34,weight:.bold,design:.rounded))
                    Text("Un moment pour la prière, la lecture, la famille ou le travail.").foregroundStyle(.secondary)
                    VStack(alignment:.leading,spacing:14) {
                        Text(!model.permission ? "Autorisation nécessaire" : model.activeUntil == nil ? "Prêt à commencer" : "Séance Focus en cours").font(.headline)
                        Text(timeRemaining).font(.system(size:44,weight:.bold,design:.monospaced)).foregroundStyle(Color(red:0.95,green:0.84,blue:0.54))
                        if !model.permission {
                            Button("Autoriser le blocage") { confirm = true }.buttonStyle(.borderedProminent)
                        } else if model.activeUntil != nil {
                            Button("Interrompre la séance") { model.stop() }.buttonStyle(.borderedProminent)
                        } else {
                            Button("Commencer maintenant") { model.start() }.buttonStyle(.borderedProminent)
                                .disabled(!model.validSelection)
                        }
                    }.padding(22).frame(maxWidth:.infinity,alignment:.leading)
                    .foregroundStyle(.white).background(Color(red:0.086,green:0.306,blue:0.231)).clipShape(RoundedRectangle(cornerRadius:22))
                    VStack(alignment:.leading,spacing:12) {
                        Text("Applications et sites").font(.title3.bold())
                        Button("Choisir les distractions") { picker = true }.disabled(!model.permission)
                        Text("\(model.selection.applicationTokens.count) application(s), \(model.selection.webDomainTokens.count) site(s).")
                        Text("Sélectionne uniquement YouTube, Facebook, TikTok et les distractions voulues. Ne sélectionne pas WhatsApp, Messenger, Téléphone, Messages, SÉNEVÉ ou une catégorie entière.").font(.footnote).foregroundStyle(.secondary)
                        if !model.selection.categoryTokens.isEmpty { Text("Retire les catégories entières avant de commencer.").foregroundStyle(.red) }
                    }.padding(18).frame(maxWidth:.infinity,alignment:.leading).background(.background).clipShape(RoundedRectangle(cornerRadius:20))
                    VStack(alignment:.leading,spacing:12) {
                        Text("Durée et programmation").font(.title3.bold())
                        Picker("Durée",selection:$model.duration) {
                            Text("30 min").tag(30);Text("1 h").tag(60);Text("2 h").tag(120);Text("4 h").tag(240)
                        }.pickerStyle(.segmented)
                        DatePicker("Heure quotidienne",selection:$model.startTime,displayedComponents:.hourAndMinute)
                        Button(model.dailyEnabled ? "Modifier le programme quotidien" : "Programmer chaque jour") { model.scheduleDaily() }
                            .buttonStyle(.borderedProminent).disabled(!model.permission || !model.validSelection)
                        if model.dailyEnabled { Button("Désactiver la répétition") { model.disableDaily() } }
                    }.padding(18).frame(maxWidth:.infinity,alignment:.leading).background(.background).clipShape(RoundedRectangle(cornerRadius:20))
                    Link("Ouvrir SÉNEVÉ",destination:URL(string:"https://drjustintshims.com/seneve/app")!)
                    Text("Autorisation personnelle, révocable. Les choix restent sur cet appareil. Aucun suivi des messages ni transfert de données.").font(.footnote).foregroundStyle(.secondary)
                }.padding(22)
            }.background(Color(red:0.96,green:0.96,blue:0.93)).navigationBarTitleDisplayMode(.inline)
        }
        .tint(Color(red:0.086,green:0.40,blue:0.30))
        .familyActivityPicker(isPresented:$picker,selection:$model.selection)
        .onChange(of: picker) { open in if !open { model.saveSelection() } }
        .onReceive(clock) { _ in model.refresh() }
        .onChange(of:scenePhase) { phase in if phase == .active { model.refresh() } }
        .confirmationDialog("Autoriser SÉNEVÉ Focus ?",isPresented:$confirm,titleVisibility:.visible) {
            Button("Continuer") { Task { await model.authorize() } }
            Button("Annuler",role:.cancel) {}
        } message: {
            Text("Temps d’écran permet de bloquer volontairement les applications et sites sélectionnés. Tu peux retirer cette autorisation à tout moment dans Réglages.")
        }
        .alert("SÉNEVÉ Focus",isPresented:Binding(get:{model.message != nil},set:{if !$0 { model.message = nil }})) {
            Button("OK") { model.message = nil }
        } message: { Text(model.message ?? "") }
    }
    var timeRemaining: String {
        let s = max(0, Int(ceil(model.activeUntil?.timeIntervalSince(model.now) ?? Double(model.duration*60))))
        return String(format:"%02d:%02d:%02d",s/3600,(s%3600)/60,s%60)
    }
}
