// config.js
// Ganti AI_PROVIDER ke 'gemini', 'groq', atau 'ollama' sesuai ketersediaan

const CONFIG = {
  // Pilihan: 'gemini', 'ollama', atau 'groq'
  AI_PROVIDER: 'groq',

  // Vercel Serverless API Proxy
  VERCEL_API_URL: '/api/chat',

  // Groq settings (Dipindah ke server Vercel)
  GROQ_MODEL: 'llama-3.1-8b-instant',

  // Gemini settings (Abaikan jika tidak dipakai)
  GEMINI_MODEL: 'gemini-1.5-flash', 

  // Ollama settings 
  OLLAMA_URL: 'https://ai-dashboard.kubela.id/ollama-proxy.php?endpoint=api/generate',
  OLLAMA_MODEL: 'gemma3:latest',


  // Bahasa respons
  LANGUAGE: 'Indonesian'
};