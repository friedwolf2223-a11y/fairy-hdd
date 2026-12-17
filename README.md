# FAIRY // H.D.D. AI 비서 앱 (v58 뒤로가기 레이어 & 앨범 커버 원본 화질)

## v58 변경 사항
1. **안드로이드 뒤로가기 레이어 내비게이션 & 종료 확인 토스트**
   - `전체화면 프롬프트` / `수록곡 편집` / `곡정보` / `가사` / `집중 모드` / `의뢰` / `UI 스튜디오` / `프리 설정` / `시스템 설정` / `SYS 메뉴` → `AUDIO DECK`(폴더 상세 → 목록 → 데크 닫기) → `홀로그램 모드` → `프리·오디오 채팅` → `터미널` 순으로 한 단계씩 닫힙니다.
   - `터미널`에서 뒤로가기를 누르면 하단에 `EXIT` 종료 확인 토스트가 2.2초간 표시되며, 그 안에 한 번 더 누르면 앱이 종료됩니다. (음악 재생 중이면 백그라운드 재생을 유지한 채 홈으로 이동)
   - 현재 설치된 APK에서도 `history.pushState` / `popstate` 기반으로 재빌드 없이 바로 동작하며, `scripts/patch-android.js`의 `MainActivity.java`에도 `OnBackPressedCallback` 네이티브 훅을 추가했습니다.
2. **앨범 커버 자동 저화질 압축 해제**
   - `readId3TagsSafe`: MP3 내장 커버를 `180×180 JPEG 0.7`로 축소하던 코드를 제거하고 `FileReader` 원본 Data URL 그대로 `IndexedDB`에 저장합니다.
   - `handleCoverImageSelected`: `커버변경` / 폴더 커버로 고른 갤러리 이미지를 `200×200 JPEG 0.75`로 축소하던 코드를 제거하고 원본 그대로 저장합니다.
   - `fetchItunesArtwork`: `300x300bb` 고정을 `1200x1200bb` → `600x600bb` → `300x300bb` 순차 검증으로 상향했습니다.
   - `NativeMediaBridge.resolveArtwork`: 고화질 `data:` URL이 `200KB`를 넘으면 `사진1.jpg`로 바뀌던 문제를 해결해, 알림 카드 전송용으로만 `512px` JPEG 썸네일을 임시 캐시하고 앱 내부/IndexedDB 원본 화질은 유지합니다.
   - *참고:* `uiTheme.avatar`(프로필 사진)는 용량이 제한된 `localStorage`(~5MB)에 저장되므로 `256px / 0.84`로 안전하게 유지했습니다.

## 적용 방법
1. **현재 APK에서 바로 적용 (재빌드 불필요):** `index.html`, `style.css`, `app.js`, `sw.js` 4개 파일을 `friedwolf2223-a11y/fairy-hdd` 저장소 최상위에 덮어쓰기 업로드합니다.
2. **네이티브 뒤로가기 콜백(`OnBackPressedCallback`)까지 반영하려면:** `scripts/patch-android.js`까지 덮어쓴 뒤 **Actions → Build Android APK → Run workflow**로 새 APK를 빌드해 설치합니다.
