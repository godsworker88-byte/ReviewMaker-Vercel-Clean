const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store"
};

const DEFAULT_SCRAPER_API_URL = "https://reviewmaker-ai.onrender.com";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function cleanBaseUrl(rawValue) {
  const raw = String(rawValue || DEFAULT_SCRAPER_API_URL)
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/\/+$/, "");

  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) return "";
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

function cleanProductUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : "";
  } catch {
    return "";
  }
}

export default async function handler(req) {
  if (req.method !== "POST") return json({ error: "POST 요청만 지원합니다." }, 405);

  const requestId = crypto.randomUUID();
  const base = cleanBaseUrl(process.env.SCRAPER_API_URL);
  if (!base) {
    console.error("EXTRACT_PROXY_CONFIG_ERROR", { requestId, value: process.env.SCRAPER_API_URL });
    return json({
      error: "상품 추출 서버 주소 설정이 올바르지 않습니다.",
      hint: "Vercel의 SCRAPER_API_URL 값을 확인해 주세요.",
      requestId
    }, 500);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "요청 형식 오류", requestId }, 400);
  }

  const productUrl = cleanProductUrl(body?.url);
  if (!productUrl) return json({ error: "올바른 상품 URL을 입력해 주세요.", requestId }, 400);

  const endpoint = `${base}/extract`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 70000);

  console.log("EXTRACT_PROXY_START", { requestId, endpoint, productUrl });

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Accept": "application/json",
        "X-Request-Id": requestId
      },
      body: JSON.stringify({ url: productUrl })
    });

    const text = await response.text();
    let payload;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = {
        error: "상품 추출 서버가 올바르지 않은 응답을 반환했습니다.",
        detail: text.slice(0, 500)
      };
    }

    payload.requestId ||= requestId;
    console.log("EXTRACT_PROXY_END", { requestId, status: response.status, ok: response.ok });
    return json(payload, response.status);
  } catch (error) {
    console.error("EXTRACT_PROXY_ERROR", {
      requestId,
      name: error?.name,
      message: error?.message,
      endpoint
    });
    return json({
      error: error?.name === "AbortError"
        ? "상품 정보 불러오기 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요."
        : "상품 추출 서버에 연결하지 못했습니다.",
      detail: error?.message || String(error),
      requestId
    }, 502);
  } finally {
    clearTimeout(timeout);
  }
}
