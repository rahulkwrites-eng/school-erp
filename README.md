# Gyanodaya ERP — Android app

A native Android app for the school ERP. The screens are packed inside the APK and the records come
from the school's database through its API, so the app and the website always show the same data.
The app saves files to Downloads, prints with Android's print service, reads text aloud, takes
photos with the camera and uses the back button.

- Download: [`apk/gyanodaya-erp.apk`](apk/gyanodaya-erp.apk) (built by GitHub Actions)
- Build log: [`apk/build.log`](apk/build.log)
- A new web release goes into the app when the workflow **Android app** is run again
  (Actions → Android app → Run workflow, or push to this branch).

The APK is signed with a test key, which is fine for installing it directly. Because that key is new
on every build, uninstall the old app before installing a newer one (nothing is lost: the data is in
the database). For the Play Store, or for updates that install over the old app, a permanent signing
key has to be made and kept safe.
