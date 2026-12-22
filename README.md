# My AI Studio 1.0 — 나만의 AI 체험실

티처블 머신에서 학습한 모델을 학생들이 직접 체험하고 작품으로 소개하는 정적 웹앱입니다. 이미지, 소리, 자세 인식을 지원합니다. 로그인, 데이터베이스, 외부 AI API 없이 브라우저에서 예측합니다.

## 지금 PC에서 실행 (Node.js 설치된 경우)
1. ZIP 압축을 풉니다.
2. Windows에서는 START-WINDOWS.bat을 실행합니다. 또는 터미널에서 `node start-local.mjs`를 실행합니다.
3. 브라우저에서 http://localhost:4173 을 엽니다. 창을 닫거나 Ctrl+C로 서버를 종료합니다.
4. dist는 이미 빌드되어 있으므로 로컬 실행 시 npm install이 필요하지 않습니다. index.html을 더블클릭하는 file:// 방식은 지원하지 않습니다.

## 학교 크롬북에서 쓰는 방법 — Vercel 배포
1. 압축을 푼 폴더의 소스(README, src, public, index.html, package.json, package-lock.json, vite.config.ts, vercel.json, tsconfig.json, .npmrc 등)를 GitHub의 새 저장소로 옮깁니다. node_modules는 넣지 않습니다. (dist는 제공된 사전 빌드 결과로서 생략해도 됩니다.)
2. Vercel에서 Add New → Project → 해당 저장소 Import.
3. Framework Preset Vite, Build Command npm run build, Output Directory dist. vercel.json에 설정되어 있습니다. Node.js 22.12 이상을 사용합니다.
4. Deploy 후 생성된 HTTPS 주소를 교사용 PC에서 먼저 검증합니다. 학교 크롬북에서 카메라·마이크 사용, Google 모델 다운로드 도메인 허용 상태를 확인한 다음 학교 절차에 따라 사용합니다.
5. 실제 배포 및 도메인 설정은 이 패키지에 포함된 상태가 아니며 Vercel 계정에서 별도로 진행해야 합니다.

## 작품 만들기
- 티처블 머신에서 학습 후 모델 내보내기 → TensorFlow.js → 모델 업로드 주소 또는 모델 다운로드 ZIP을 준비합니다.
- 모델 링크 탭에 공식 https://teachablemachine.withgoogle.com/models/…/ 주소를 입력하거나, 파일 열기에서 모델 ZIP을 선택합니다.
- 작품 제목, 소개, 4개 테마, 인식 결과 표시 기준, 클래스별 메시지를 설정합니다.
- AI 체험 시작 후 카메라/마이크 권한을 허용합니다. 중지하면 입력을 끕니다.
- 작품 파일 저장: 모델 파일과 설정을 포함한 .aistudio.zip 다운로드. 카메라 영상, 음성, 인식 기록은 작품 파일에 포함하지 않습니다.
- 작품 파일을 친구에게 전달하면 파일 열기에서 다시 불러올 수 있습니다. 모델과 메타데이터 공개·공유 권한은 제작자가 확인합니다.
- 발표 모드는 설정 패널과 도입부를 숨겨 체험에 집중합니다. ESC 또는 발표 종료 버튼으로 돌아갑니다.
- 저장하지 않고 새로고침하면 작업이 사라집니다.

## 보안 및 개인정보
- URL 모드에서 공식 티처블 머신 공유 URL만 입력받으며, 확인된 Google Cloud Storage 공개 모델 버킷(https://storage.googleapis.com/tm-model/)의 정확한 경로로 변환하여 모델 JSON/가중치 파일만 GET 요청합니다. credentials omit, no-referrer, redirect error를 유지합니다. 임의의 다른 저장소는 허용하지 않습니다.
- ZIP 모드는 압축을 브라우저 메모리에서 풀며, 모델 파일을 서버에 전송하지 않습니다. 압축/해제 크기는 각각 128MB 제한, 300개 파일 제한, 가중치 경로 검증을 적용합니다.
- TensorFlow.js, Teach­able Machine 이미지·자세 라이브러리, Speech Commands, JSZip을 빌드에 포함합니다. 기본 자세 모델의 PoseNet 가중치도 public/models/posenet에 포함합니다. 외부 CDN 실행 스크립트는 쓰지 않습니다.
- CSP는 외부 스크립트, 프레임, 임의 연결 등을 제한합니다. seedrandom 의존성의 전역 객체 탐지 eval을 빌드 플러그인에서 globalThis로 바꿔 unsafe-eval 허용 없이 실행합니다.
- 앱은 로그인, DB, 스트리밍 전송, 분석/추적, localStorage, sessionStorage, IndexedDB, 자동저장 기능을 구현하지 않습니다. 카메라/마이크 권한은 명시적으로 시작할 때 요청합니다.
- 웹 호스팅 및 Google 모델 다운로드 서버는 요청 IP/접근 기록을 자체적으로 보관할 수 있으며, 브라우저/OS 수준의 캐시·권한 기록·진단은 앱이 제어하지 못합니다. 앱 코드 수준의 데이터 최소화와 별개로 학교 운영 절차와 서비스 약관 검토가 필요합니다.
- 학생 얼굴·음성으로 모델을 학습하거나 공개 링크를 생성하는 티처블 머신 외부 활동은 이 앱의 통제 범위가 아닙니다. 사물, 그림, 비식별 데이터 사용을 권장합니다.
- 자세 인식은 티처블 머신 기본 PoseNet(MobileNetV1, output stride 16, multiplier 0.75) 구성을 지원합니다. 비표준 PoseNet 백본은 지원하지 않습니다. 인식 결과의 예측 확률은 정확도 보증이 아닙니다.

## 개발
Node.js 22.12 이상.
```
npm ci
npm run dev
npm run build
npm run preview
```
프로젝트: React / TypeScript / Vite / CSS / TensorFlow.js.
테스트: `npx tsc --noEmit` 및 `npm run build`. scripts/test.mjs는 Playwright와 Chromium(테스트 머신에 별도 설치)이 필요한 통합 테스트이며, 포트 4173에서 preview가 실행되어 있어야 합니다. CHROME_BIN 환경변수로 Chromium 실행 파일 지정.
2026-12-22 통합 테스트: 가상 카메라/마이크 및 합성 시험 모델로 공식 URL 요청 모의 응답, ZIP 이미지/음성/자세 실행, 작품 다운로드 및 다시 불러오기, 발표/중지, GET 요청 목적지, localStorage/sessionStorage 미사용 확인. 학교 실기기와 실제 학생 모델, 실서비스 Vercel 배포 환경 검증은 별도로 필요합니다.

## 사용한 오픈소스
Google Creative Lab Teachable Machine community (Apache-2.0): https://github.com/googlecreativelab/teachablemachine-community
TensorFlow.js 및 PoseNet, Speech Commands (Apache-2.0): https://github.com/tensorflow/tfjs-models
PoseNet 모델 파일: https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/float/075/model-stride16.json
React (MIT), Vite (MIT), JSZip (MIT/GPL-3.0 선택 라이선스), 기타 npm 의존성의 라이선스는 THIRD_PARTY_LICENSES.txt 참고.
