# FAIRY // H.D.D. AI 비서 앱 (v57 ZZZ × P5/P3R UI 전면 개편)

## v57 새로 바뀐 UI/UX 디자인
- **ZZZ × Persona 5 / P3R 스트리트 인더스트리얼 디자인 (`theme.css`, `style.css`, `index.html`, `app.js`)**
  - 기존 얇은 네온 외곽선(Wireframe) 대신 두꺼운 단색 면, 깎인 모서리(`clip-path`), 솔리드 블랙 그림자, 하저드 사선 띠 적용
  - 기본 팔레트: 애시드 라임(`#D2FF00`), 사이버 시안(`#00E5FF`), 하저드 오렌지(`#FF4E00`), 딥 카본(`#0C0E14`), 오프화이트(`#F4F5F0`)
  - 타이포그래피: `Pretendard` (한글) + `Chakra Petch` (디스플레이) + `IBM Plex Mono` (수치·인덱스)
  - OS 기본 이모지를 커스텀 스텐실 SVG 아이콘(애니메이션 EQ TTS, 셔터 아이, 카세트 듀얼 릴, 메카닉 톤암, `SYS` 9종 타일 아이콘)으로 교체
  - 오디오 데크: 4코너 육각 나사 + `WARNING` 리본 브러시드 메탈 턴테이블 + 세그먼트 LED 블록 비주얼라이저 + 카세트 미니 플레이어 진행 바
  - `SYS` 메뉴: 블루프린트 격자 + 시안/오렌지/라임 컬러 백플레이트를 둔 3×3 오프화이트 기울기 포스터 타일
  - UI 스튜디오 프리셋 5종 (`ZZZ 라임`, `페어리 × P3R`, `P5 크림슨`, `사이버 핑크`, `모노 미니멀`) — 기존 어두운 저장 테마가 덮어쓰지 않도록 `fairy_ui_theme_v2`로 분리
  - 버그 수정: 한글 단어 중간 줄바꿈(`word-break: keep-all`), 의뢰 모달 제목 줄바꿈(`로컬 알/림`), 목표 시각 드롭다운 화살표 겹침(`padding-right: 26px` + 날짜/시각 2행 분리)

## 유지되는 기존 v56 네이티브 기능
- 집중 모드 앱 차단기(`FairyFocusAccessibilityService` + `FairyFocusPrefs` + `FairyFocusPlugin`) 및 AI 허락 협상(`[FOCUS_ACTION:...]`)
- 안드로이드 시스템 미디어 플레이어(`FairyMediaService` + `Notification.MediaStyle`) 및 화면 꺼짐 다음 곡 연속 재생
- `사진1.jpg` 자동 앱 아이콘 교체 & `@capacitor-community/text-to-speech` 3중 한국어 TTS
- 프리 채팅(`H-0`) 전체화면 편집·플러그인 관리, `터미널` 통합 일정·로컬 알림, `오디오` 채팅 내 `FAIRY AI DJ`

## 적용 방법
1. **이미 v56 APK가 설치되어 있다면 (APK 재빌드 불필요)**
   - `theme.css`, `style.css`, `index.html`, `app.js`, `sw.js` 5개 파일을 `friedwolf2223-a11y/fairy-hdd` 저장소 최상위에 덮어쓰기 업로드합니다.
   - 1~2분 뒤 `Actions`의 `pages build and deployment`가 완료되면 앱을 완전히 종료했다가 다시 실행합니다. (기존 `기본.mp4`, `한심.mp4`, `사진1.jpg`, `music/`, `H-0/` 폴더는 그대로 유지)
2. **v56 이전 APK이거나 신규 설치라면**
   - 위 5개 파일과 `scripts/patch-android.js`까지 모두 덮어쓴 뒤 **Actions → Build Android APK → Run workflow**로 새 APK를 빌드해 설치합니다.
