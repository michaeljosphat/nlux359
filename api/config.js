module.exports = function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Method not allowed." });
  };

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return response.status(200).json({ configured: false });
  }

  return response.status(200).json({
    configured: true,
    supabaseUrl: supabaseUrl.replace(/\/+$/, ""),
    supabaseAnonKey
  });
}
