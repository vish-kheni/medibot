const express  = require('express');
const router   = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { sendMessage, getHistory, clearHistory } = require('../controllers/Chatcontroller');

// All routes are protected — user must be logged in
router.use(protect);

// POST /api/chat/send
router.post('/send', sendMessage);

// GET  /api/chat/history
router.get('/history', getHistory);

// DELETE /api/chat/clear
router.delete('/clear', clearHistory);

module.exports = router;