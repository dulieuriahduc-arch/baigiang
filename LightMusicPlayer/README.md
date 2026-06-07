# LightMusicPlayer (Android)

Ung dung nghe nhac Android nhe, de dung, tap trung vao cac tinh nang co ban:
- Chon file nhac tu bo nho may bang SAF (khong can MANAGE_EXTERNAL_STORAGE)
- Phat/Pause, Next/Previous, tua seek
- Lap: Khong lap / Lap 1 bai / Lap tat ca
- Tao nhom bai hat
- Choi theo nhom dang chon
- Sap xep theo ten, ngay them, thoi luong (tang/giam)

## Yeu cau
- Android Studio Iguana tro len (hoac IDE tuong duong)
- Android SDK 35
- JDK 17

## Chay bang Android Studio
1. Mo thu muc `LightMusicPlayer` trong Android Studio.
2. Cho Gradle sync xong.
3. Bam Run de cai app len may/emu Android.

## Build APK debug
Cach 1 (de nhat):
- Android Studio -> Build -> Build APK(s)

Cach 2 (command line, khi da co Gradle wrapper):
- `gradlew.bat assembleDebug`

APK debug tao ra tai:
- `app/build/outputs/apk/debug/app-debug.apk`

## Ghi chu ky thuat
- Du lieu bai hat + nhom duoc luu local bang SharedPreferences JSON.
- Khi import bai, app xin quyen doc URI theo SAF va luu persistable permission.
- De app nhe, project khong dung database va khong them service phuc tap.
