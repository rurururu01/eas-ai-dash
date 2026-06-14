export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { messages, prompt } = req.body;

  // Mengambil API key dari Vercel Environment Variables
  const groqApiKey = process.env.GROQ_API_KEY;

  if (!groqApiKey) {
    return res.status(500).json({ error: 'GROQ_API_KEY is not set in Vercel Environment Variables' });
  }

  try {
    // Jika ada 'messages', berarti ini request Chat. Jika ada 'prompt', berarti request biasa.
    const groqReqBody = messages ? {
      model: 'llama-3.1-8b-instant',
      messages: messages,
      max_tokens: 800,
      temperature: 0.3
    } : {
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: 'Kamu adalah analis bisnis yang memberi insight singkat, praktis, dan langsung ke poin. Gunakan Bahasa Indonesia.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: 500,
      temperature: 0.3
    };

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${groqApiKey}`
      },
      body: JSON.stringify(groqReqBody)
    });

    const data = await response.json();
    if (!response.ok) return res.status(response.status).json(data);
    
    return res.status(200).json({ content: data.choices[0].message.content });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
