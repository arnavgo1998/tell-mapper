import SwiftUI

@main
struct TellMapperApp: App {
    var body: some Scene {
        WindowGroup {
            WebContainer()
                .ignoresSafeArea()
                .background(Color(red: 0.043, green: 0.165, blue: 0.129))
                .preferredColorScheme(.dark)
                .statusBarHidden(false)
        }
    }
}
