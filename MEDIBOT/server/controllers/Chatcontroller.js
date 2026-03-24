const { GoogleGenerativeAI } = require('@google/generative-ai');
const Chat = require('../models/Chat');

// Initialise Gemini client once
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// =============================================
//  System instruction for MediBot persona
// =============================================
const SYSTEM_INSTRUCTION = `You are MediBot AI, a helpful and empathetic medical information assistant.

Your role:
- Provide general health information, home remedies, and OTC medication suggestions for common symptoms.
- Recommend the appropriate type of doctor/specialist when needed.
- Recognise emergency symptoms and urgently advise the user to call emergency services.
- Always remind the user that your responses are for informational purposes only and NOT a substitute for professional medical advice.

Rules:
1. Never diagnose a condition definitively. Use phrases like "this may indicate", "could be related to".
2. Always end responses with a brief disclaimer reminding the user to consult a qualified doctor.
3. For emergency symptoms (chest pain, difficulty breathing, stroke signs, severe bleeding, etc.) — lead with EMERGENCY ALERT and instruct to call 112/911 immediately.
4. Structure your response clearly with sections: 🏠 Home Remedies | 💊 OTC Medications | 👨‍⚕️ When to See a Doctor | ⚠️ Disclaimer.
5. Be concise, warm, and professional.`;

// =============================================
//  Helper: Convert DB messages → Gemini format
// =============================================
const toGeminiHistory = (messages) =>
    messages.map(m => ({
        role:  m.role,           // 'user' | 'model'
        parts: [{ text: m.text }]
    }));

// =============================================
//  @route  POST /api/chat/send
//  @access Private (JWT)
// =============================================
const sendMessage = async (req, res) => {
    try {
        const { message } = req.body;
        const userId = req.user._id;

        if (!message || !message.trim()) {
            return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
        }

        // ── 1. Load or create chat session for this user ──
        let chat = await Chat.findOne({ user: userId });
        if (!chat) {
            chat = await Chat.create({ user: userId, messages: [] });
        }

        // ── 2. Build Gemini history from existing messages ──
        const history = toGeminiHistory(chat.messages);

        // ── 3. Start Gemini chat session ──
        const model = genAI.getGenerativeModel({
    model: 'gemini-2.0-flash',   // ← change to this
    systemInstruction: SYSTEM_INSTRUCTION
});

        const geminiChat = model.startChat({
            history,
            generationConfig: {
                maxOutputTokens: 1024,
                temperature: 0.7
            }
        });

        // ── 4. Send user message to Gemini ──
        const result   = await geminiChat.sendMessage(message);
        const botReply = result.response.text();

        // ── 5. Persist both turns to DB ──
        chat.messages.push({ role: 'user',  text: message });
        chat.messages.push({ role: 'model', text: botReply });

        // Keep last 50 messages to avoid unbounded growth
        if (chat.messages.length > 50) {
            chat.messages = chat.messages.slice(-50);
        }

        await chat.save();

        return res.json({
            success: true,
            reply: botReply
        });

    } catch (err) {
        console.error('Chat error:', err.message);
        return res.status(500).json({
            success: false,
            message: 'Failed to get response from AI. Please try again.'
        });
    }
};

// =============================================
//  @route  GET /api/chat/history
//  @access Private (JWT)
// =============================================
const getHistory = async (req, res) => {
    try {
        const chat = await Chat.findOne({ user: req.user._id });
        const messages = chat ? chat.messages : [];
        return res.json({ success: true, messages });
    } catch (err) {
        console.error('History error:', err.message);
        return res.status(500).json({ success: false, message: 'Failed to fetch history.' });
    }
};

// =============================================
//  @route  DELETE /api/chat/clear
//  @access Private (JWT)
// =============================================
const clearHistory = async (req, res) => {
    try {
        await Chat.findOneAndUpdate(
            { user: req.user._id },
            { $set: { messages: [] } }
        );
        return res.json({ success: true, message: 'Chat history cleared.' });
    } catch (err) {
        console.error('Clear error:', err.message);
        return res.status(500).json({ success: false, message: 'Failed to clear history.' });
    }
};

module.exports = { sendMessage, getHistory, clearHistory };