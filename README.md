# FAIRY // H.D.D. AI 비서 앱 (v55 통합 업데이트)

## 이번에 반영된 4가지 핵심 업데이트
1. **안드로이드 시스템 미디어 플레이어 & 화면 꺼짐 백그라운드 연속 재생 (`scripts/patch-android.js` + `app.js`)**
   - `FairyMediaService` (Android `MediaSession` + `Notification.MediaStyle` + `FOREGROUND_SERVICE_MEDIA_PLAYBACK` + `PARTIAL_WAKE_LOCK`)와 `FairyMediaPlugin` 네이티브 브릿지 탑재.
   - 노래 재생 시 갤럭시 알림창·잠금화면에 앨범 커버·곡명·재생바·이전/재생/다음 버튼이 시스템 미디어 플레이어 카드로 표시됩니다.
   - `MainActivity`의 WebView 자동재생 제한 해제(`setMediaPlaybackRequiresUserGesture(false)`) 및 백그라운드 타이머 유지, 다음 곡 사전 캐시로 화면이 꺼진 상태에서도 다음 곡이 끊김 없이 자동 재생됩니다.
2. **프리 채팅 전체화면 편집 & 플러그인 저장/교체 시스템**
   - `프리 설정`에 `⛶ 전체화면 편집` 버튼 추가.
   - 프롬프트 + H-0 감정 태그 매핑을 하나의 **플러그인**으로 저장(`💾 새저장`), 덮어쓰기(`🔄 덮어쓰기`), 즉시 적용(`⚡ 적용`), 개별 코드 내보내기/불러오기 가능.
   - 프리 채팅 상단 배너의 드롭다운에서 터치 한 번으로 다른 플러그인으로 즉시 교체 가능.
3. **의뢰 채팅 → 터미널 통합**
   - 상단 탭을 `터미널` / `🎵오디오` 2개로 단순화하고, 오늘의 의뢰 요약 배너(`📡 브리핑`, `📅 의뢰관리`)와 일정 추가·완료·알림 메시지를 모두 `터미널` 채팅에 통합.
4. **FAIRY AI DJ → 오디오 채팅 통합**
   - `🎵오디오` 채팅에서 "신나는 노래 틀어줘", "새벽 감성 곡 대기열에 넣어줘"처럼 말하면 보유 음원 DB에서 선곡해 `[MUSIC_ACTION:PLAY|...]` / `[MUSIC_ACTION:QUEUE|...]` 프로토콜로 자동 대기열 추가 및 재생 실행.

## GitHub 적용 및 APK 재빌드 방법
1. 압축 해제 후 **`index.html`, `style.css`, `app.js`, `scripts/patch-android.js`, `package.json`**을 `friedwolf2223-a11y/fairy-hdd` 저장소에 덮어쓰기 업로드합니다.
2. `.github/workflows/build-apk.yml`이 Java 21 + `--legacy-peer-deps`로 되어 있는지 확인한 뒤, **Actions → Build Android APK → Run workflow**로 새 APK를 빌드해 설치합니다.
   - **중요:** 1번 기능(시스템 미디어 플레이어 + 화면 꺼짐 연속 재생)은 네이티브 안드로이드 서비스가 추가되었으므로 **반드시 새 APK를 한 번 다시 빌드해 설치**해야 적용됩니다!
