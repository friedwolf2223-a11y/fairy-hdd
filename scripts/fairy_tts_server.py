# ============================================================
# FAIRY H.D.D. - GPT-SoVITS 로컬 음성 서버 실행기 (CORS 허용 포함)
# 사용법:
# 1) 이 파일을 GPT-SoVITS 최상위 폴더(api_v2.py가 있는 곳)에 복사합니다.
# 2) GPT_SoVITS/configs/tts_infer.yaml 에서 device: cpu, is_half: false 및
#    Colab에서 학습한 .ckpt / .pth 경로를 지정합니다.
# 3) 터미널에서 실행: python fairy_tts_server.py
# ============================================================

import sys
import uvicorn
from fastapi.middleware.cors import CORSMiddleware

# 기본 포트 9880, 외부 기기(스마트폰) 접속 허용 0.0.0.0
if "-a" not in sys.argv:
    sys.argv.extend(["-a", "0.0.0.0"])
if "-p" not in sys.argv:
    sys.argv.extend(["-p", "9880"])

import api_v2

api_v2.APP.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if __name__ == "__main__":
    print("=== FAIRY GPT-SoVITS Voice Server (CORS Enabled) Starting on 0.0.0.0:9880 ===")
    uvicorn.run(api_v2.APP, host="0.0.0.0", port=9880, workers=1)
