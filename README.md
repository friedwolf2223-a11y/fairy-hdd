# FAIRY // H.D.D. 네이티브 안드로이드 앱 패키지

## 1. 폴더 구성
- `theme.css` : 색상·글자 크기·투명도·둥글기 등 디자인 변수 전용 파일
- `style.css` : 화면 배치 및 컴포넌트 스타일
- `index.html` : 화면 구조(HTML)
- `app.js` : AI 대화·프리 채팅(H-0)·오디오 데크·네이티브 로컬 알림 엔진
- `capacitor.config.json` & `package.json` : 안드로이드 네이티브 앱(APK) 설정
- `.github/workflows/build-apk.yml` : PC에 안드로이드 스튜디오 없이 GitHub에서 무료로 APK 자동 빌드

## 2. GitHub 업로드 및 APK 발급 방법
1. 이 압축 파일의 모든 내용물을 `friedwolf2223-a11y/fairy-hdd` 저장소 최상위(Root)에 업로드합니다.
   - 주의: `.github/workflows/build-apk.yml` 파일도 함께 올라가야 합니다. (GitHub 웹에서 폴더째 드래그하거나 `Add file -> Create new file`로 경로에 `.github/workflows/build-apk.yml`을 직접 입력해 만들 수 있습니다.)
2. 저장소 상단 **Actions** 탭 → 왼쪽 **Build Android APK** 클릭 → 우측 **Run workflow** 실행.
3. 약 3~5분 후 빌드가 초록색 체크(✓)로 완료되면 해당 빌드 페이지 하단 **Artifacts**에서 `fairy-hdd-apk`를 다운로드해 압축을 풀고 `app-debug.apk`를 스마트폰에 설치합니다.

## 3. UI 편집 방법 (APK 재설치 불필요)
- **방법 A (스마트폰에서 실시간 편집):** 앱 내 `SYS ☰` → **`UI 스튜디오`**에서 색상·투명도·글자 크기·프로필 사진을 실시간으로 조절 후 저장.
- **방법 B (코드로 영구 반영):** GitHub에서 `theme.css` 파일만 수정 후 커밋하면, 이미 설치된 APK가 자동으로 최신 디자인을 불러옵니다.

## 4. 자체 로컬 알림 확인
- APK 설치 후 `SYS ☰` → `의뢰·알림` → 우측 상단 **`🔔 3초 알림 테스트`**를 누르고 앱을 닫아보세요.
- 최초 1회 안드로이드 알림 권한 및 '알람 및 리마인더' 허용을 켜주면 앱이 꺼져 있어도 정각에 울립니다.
