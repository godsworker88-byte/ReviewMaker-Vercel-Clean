이 폴더에는 Vercel 배포에 필요한 파일만 있습니다.

구조:
index.html
vercel.json
api/
  extract.mjs
  generate.mjs

새 GitHub 저장소를 만든 뒤 이 폴더 안의 파일 3개와 api 폴더만 업로드하세요.
기존 저장소의 package.json, server.mjs, Dockerfile, netlify.toml은 절대 넣지 마세요.

Vercel 환경 변수:
GEMINI_API_KEY = 본인의 Gemini API 키
SCRAPER_API_URL = https://reviewmaker-ai.onrender.com
