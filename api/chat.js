const MAX_MESSAGE_LENGTH = 12000;

module.exports = async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed." });
  };

  const host = request.headers["x-forwarded-host"] || request.headers.host;
  const origin = request.headers.origin;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return response.status(403).json({ error: "Cross-origin requests are not allowed." });
      }
    } catch {
      return response.status(403).json({ error: "Invalid request origin." });
    }
  }

  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  const openAiApiKey = process.env.OPENAI_API_KEY;
  if (!supabaseUrl || !supabaseAnonKey || !openAiApiKey) {
    return response.status(503).json({ error: "Server services are not configured yet." });
  }

  const authorization = request.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) {
    return response.status(401).json({ error: "Sign in before using AI chat." });
  }

  try {
    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: authorization
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!userResponse.ok) {
      return response.status(401).json({ error: "Your session is invalid or expired. Sign in again." });
    }

    const body = request.body;
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message) return response.status(400).json({ error: "Enter a message first." });
    if (message.length > MAX_MESSAGE_LENGTH) {
      return response.status(413).json({ error: "Messages must be under 12,000 characters." });
    }

    const aiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAiApiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: message }],
        max_tokens: 1200
      }),
      signal: AbortSignal.timeout(45000)
    });
    const result = await aiResponse.json();
    if (!aiResponse.ok) {
      return response.status(502).json({
        error: result.error?.message || "The AI provider could not complete this request."
      });
    }

    const answer = result.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return response.status(502).json({ error: "The AI provider returned an empty response." });
    }
    return response.status(200).json({ answer: answer.trim() });
  } catch (error) {
    const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
    return response.status(timedOut ? 504 : 502).json({
      error: timedOut ? "The request timed out. Please try again." : "Could not reach the configured service."
    });
  }
}
