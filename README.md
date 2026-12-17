# FAIRY // H.D.D. AI 비서 앱 (v56 집중 모드 업데이트)

## v56 새로 추가된 기능 (방식 A: AccessibilityService 기반 집중 모드 앱 차단기)
- **실시간 앱 차단 (`FairyFocusAccessibilityService` + `FairyFocusPrefs` + `FairyFocusPlugin`)**
  - 순정 삼성 One UI 홈 화면을 그대로 유지하면서 집중 모드 ON & 오늘 미완료 일정이 1건 이상 남아 있을 때 유튜브 등 지정 앱 실행을 감지해 즉시 홈으로 내리고 페어리 터미널로 복귀시킵니다.
  - `FairyFocusPrefs`(`SharedPreferences`)를 통해 앱이 백그라운드에 있거나 꺼져 있어도 미완료 일정 수(`pendingCount`), 차단 앱 목록, 임시 허용 시간(`allowMap`)을 네이티브가 직접 확인합니다.
- **AI 잔소리 & 임시 허락 협상 프로토콜 (`[FOCUS_ACTION:...]`)**
  - 차단된 앱을 열려고 하면 자동으로 `[감정:한심]` 배경과 함께 남은 의뢰를 짚어 주는 일침을 출력합니다 (TTS 활성 시 음성 출력).
  - 설득해 AI가 허락하면 `[FOCUS_ACTION:ALLOW|패키지명|허용분]` 태그를 파싱해 해당 시간 동안 잠금을 해제하고 앱을 실행시켜 줍니다 (임시 허용 카운트다운 및 즉시 재잠금 버튼 제공).
- **집중 모드 전용 UI (`#focus-modal`, 터미널 상단 배너, `SYS ☰` 빠른 토글 바)**
  - 접근성/제한된 설정 허용/다른 앱 위에 표시/배터리 제한 없음 권한 상태 확인 및 설정 바로가기 버튼 제공.
  - 폰에 실제 설치된 앱 목록 불러오기(`QUERY_ALL_PACKAGES`), 차단 앱 검색·선택, 패키지명 직접 추가, `[⚡ 차단 테스트]` 시뮬레이션 지원.

## 기존 핵심 기능 유지
- 안드로이드 시스템 미디어 플레이어(`FairyMediaService` + `Notification.MediaStyle`) 및 화면 꺼짐 다음 곡 연속 재생
- `사진1.jpg` 자동 앱 아이콘 교체 & `@capacitor-community/text-to-speech` 3중 한국어 TTS
- 프리 채팅(`H-0`) 전체화면 편집 & 플러그인 저장/빠른 교체
- `터미널` 통합 일정·로컬 알림(`LocalNotifications`) & `🎵오디오` 채팅 내 `FAIRY AI DJ`

## 적용 및 APK 재빌드 방법
1. `friedwolf2223-a11y/fairy-hdd` 저장소에 **`index.html`, `style.css`, `app.js`, `scripts/patch-android.js`**(및 필요 시 `.github/workflows/build-apk.yml`)를 덮어쓰기 업로드합니다.
   - 기존 `기본.mp4`, `한심.mp4`, `사진1.jpg`, `music/`, `H-0/` 폴더는 그대로 유지합니다.
2. **Actions → Build Android APK → Run workflow**로 새 APK를 빌드해 설치합니다. (네이티브 `AccessibilityService`가 추가되었으므로 반드시 APK 재빌드·설치가 필요합니다.)
3. **갤럭시 S26 울트라 권한 설정 순서**
   - `설정 → 애플리케이션 → Fairy HDD → 우측 상단 ⋮ → 제한된 설정 허용`
   - `설정 → 접근성 → 설치된 앱 → Fairy HDD 집중 모드 차단기 ON`
   - 앱 내 `🛡️ 집중` 모달에서 `다른 앱 위에 표시`, `배터리 제한 없음` 허용 확인
