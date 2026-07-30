const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";

const schema = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    summary: { type: "ARRAY", items: { type: "STRING" } },
    intro: { type: "STRING" },
    recommended_for: { type: "ARRAY", items: { type: "STRING" } },
    overview: { type: "STRING" },
    features: { type: "STRING" },
    pros: { type: "ARRAY", items: { type: "STRING" } },
    cons: { type: "ARRAY", items: { type: "STRING" } },
    checklist: { type: "ARRAY", items: { type: "STRING" } },
    faq: { type: "ARRAY", items: { type: "OBJECT", properties: { q: { type: "STRING" }, a: { type: "STRING" } }, required: ["q", "a"] } },
    conclusion: { type: "STRING" },
    cta_top: { type: "STRING" },
    cta_middle: { type: "STRING" },
    cta_bottom: { type: "STRING" },
    disclosure: { type: "STRING" },
    tags: { type: "ARRAY", items: { type: "STRING" } }
  },
  required: ["title","summary","intro","recommended_for","overview","features","pros","cons","checklist","faq","conclusion","cta_top","cta_middle","cta_bottom","disclosure","tags"]
};

const CATEGORY_GUIDE = {
  "생활가전": "성능, 용량, 소비전력, 소음, 설치 공간, 관리 편의성, A/S 확인 포인트를 우선한다.",
  "디지털": "핵심 사양, 성능, 배터리, 화면, 연결성, 호환성, 휴대성, 사용 목적별 적합성을 우선한다.",
  "생활용품": "사용 편의성, 소재·구성, 내구성, 관리법, 보관성, 반복 사용 가치와 주의점을 우선한다.",
  "식품": "맛과 식감은 확인된 정보 범위에서만 다루고, 원재료, 영양정보, 보관법, 구성, 섭취 편의성을 우선한다."
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export default async function handler(req) {
  if (req.method !== "POST") return json({ error: "POST 요청만 지원합니다." }, 405);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: "Vercel 환경 변수 GEMINI_API_KEY가 없습니다." }, 500);

  let p;
  try { p = await req.json(); } catch { return json({ error: "요청 형식 오류" }, 400); }
  if (!p.name || !p.features) return json({ error: "상품명과 핵심 특징이 필요합니다." }, 400);

  const category = CATEGORY_GUIDE[p.category] ? p.category : "생활가전";
  const prompt = `당신은 네이버 블로그 제휴마케팅 콘텐츠를 작성하는 전문 카피라이터다. 목표는 과장 없이 검색 의도에 답하고 구매 판단을 돕는 것이다.

상품명: ${p.name}
브랜드: ${p.brand || "미입력"}
가격: ${p.price || "미입력"}
카테고리: ${category}
상품 URL: ${p.url || "미입력"}
핵심 검색어: ${p.keyword || p.name}
주요 구매 대상: ${p.audience || "일반 소비자"}
확인된 특징: ${p.features}
문체: ${p.tone || "친근하고 신뢰감 있게"}

카테고리 작성 기준:
${CATEGORY_GUIDE[category]}

필수 원칙:
- 전체 본문 분량은 공백 포함 약 1,600~1,800자로 작성한다.
- 제공되지 않은 사양, 후기, 사용 경험, 할인, 최저가, 인증, 효과를 지어내지 않는다.
- 실제 사용한 것처럼 표현하지 않는다.
- 확인되지 않은 내용은 단정하지 말고 구매 전 확인 항목으로 돌린다.
- 첫 부분은 문제 상황, 적합 대상, 핵심 이점을 자연스럽게 담는다.
- 문단은 2~3문장으로 짧게 쓴다.
- 장점과 아쉬운 점을 균형 있게 제시한다.
- 추천 대상, 장점, 아쉬운 점, 체크리스트는 각각 3~5개다.
- FAQ는 정확히 3개다.
- CTA는 허위 긴급성 없이 상품 정보와 현재 가격 확인을 유도한다.
- 제목에는 핵심 검색어를 자연스럽게 포함한다.
- 이모지는 체크리스트에만 사용하고 본문에는 남발하지 않는다.
- 제휴 고지문은 정확히 다음 문구를 사용한다:
※ 본 포스팅은 제휴마케팅 활동의 일환으로 일정액의 수수료를 받을 수 있는 링크가 포함되어 있습니다.
- HTML이나 마크다운을 만들지 말고 지정된 JSON 스키마로만 출력한다.`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55000);

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.55,
          maxOutputTokens: 4000,
          responseMimeType: "application/json",
          responseSchema: schema
        }
      })
    });
    const raw = await response.json();
    if (!response.ok) return json({ error: raw?.error?.message || "Gemini API 오류" }, response.status);
    const text = raw?.candidates?.[0]?.content?.parts?.map((x) => x.text || "").join("");
    if (!text) return json({ error: "Gemini 응답이 비어 있습니다." }, 502);
    return json(JSON.parse(text));
  } catch (error) {
    return json({ error: error?.name === "AbortError" ? "생성 시간이 초과되었습니다." : "응답 처리 오류" }, 500);
  } finally {
    clearTimeout(timeout);
  }
}
