# Flamingo iOS

Native SwiftUI app for Flamingo, using Firebase Authentication and Firestore.

## Build

Open `FlamingoiOS.xcodeproj` in Xcode on macOS and select the `FlamingoiOS`
scheme. The project resolves FirebaseCore, FirebaseAuth, FirebaseFirestore,
and FirebaseFunctions from Swift Package Manager.

The deployment target is iOS 17.0. The Revyl `preview` iOS profile builds an
ad-hoc signed simulator `.app` with Xcode's `iphonesimulator` SDK. It uses a
non-production Firebase placeholder so the cloud build does not need the
ignored local `GoogleService-Info.plist`. Firebase-backed flows won't connect
in that preview build. From this directory, run:

```powershell
revyl config validate
revyl build --build-profile preview --platform ios --remote
```

After the build succeeds, start its simulator session with the returned build
version ID:

```powershell
revyl device start --platform ios --build-version-id <build-version-id>
```
