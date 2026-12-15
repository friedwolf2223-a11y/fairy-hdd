# FAIRY // H.D.D. AI 비서 앱 (완성 패키지)

## 1. 포함된 파일 구성 (총 11개)
- `theme.css` : 색상·말풍선 투명도·글자 크기·스캔라인 등 디자인 변수 전용 파일
- `style.css` : 전체 레이아웃 및 스타일
- `index.html` : 메인 UI 및 설정 모달 구조
- `app.js` : Gemini 대화, 기본 내장 TTS(음높이·속도·성우 조절), 네이티브 정각 알림, UI 스튜디오, 프리 채팅(H-0), 오디오 데크 통합 로직
- `manifest.json` / `sw.js` : PWA 오프라인 및 앱 메타데이터
- `package.json` / `capacitor.config.json` : 안드로이드 APK 빌드 설정 (GitHub Pages 실시간 연동)
- `scripts/prepare-www.js` / `scripts/patch-android.js` : 빌드 및 안드로이드 정각 알림 권한 자동 주입 스크립트
- `.github/workflows/build-apk.yml` : GitHub Actions 무료 클라우드 APK 자동 빌드 설정

## 2. GitHub 업로드 방법
1. 압축 해제 후 안의 파일들을 `friedwolf2223-a11y/fairy-hdd` 저장소 최상위(Root)에 덮어쓰기 업로드합니다.
   - 주의: `.github` 폴더는 숨김 폴더이므로 웹 업로드 시 누락될 수 있습니다. 이미 `.github/workflows/build-apk.yml`이 저장소에 있다면 다시 올리지 않아도 되며, 없다면 `Add file -> Create new file`로 생성해 주세요.
2. 기존에 올린 `기본.mp4`, `한심.mp4`, `사진1.jpg`, `music/` 폴더, `H-0/` 폴더는 삭제하지 말고 그대로 두세요.

## 3. 기본 내장 TTS 사용법
- 메인 화면 우측 상단의 **`🔇 TTS`** 버튼을 터치하면 즉시 음성 출력이 켜집니다 (`🔊 TTS`).
- **`SYS ☰` → `시스템 설정`**에서 한국어 성우 선택, **음높이(Pitch)**, **말하기 속도(Rate)** 조절 및 **`🔊 목소리 테스트`**가 가능합니다.
