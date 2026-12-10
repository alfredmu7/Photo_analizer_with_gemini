export const generateGeminiText = async (parts) => {
  const apiKey = process.env.VITE_GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Falta configurar VITE_GEMINI_API_KEY en Netlify");
  }

  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }]
      })
    }
  );
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error?.message || `Gemini respondió con HTTP ${response.status}`);
  }

  return result.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim() || "";
};
