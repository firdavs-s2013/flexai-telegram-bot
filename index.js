/**
 * FlexAI Pro — Telegram Bot
 * ─────────────────────────────────────────────
 * Funksiyalar: AI Chat, IELTS (Speaking/Writing), DTM testlari
 *
 * Render.com / Railway uchun tayyor.
 * Environment Variables (ENV) orqali sozlanadi — kalitlar kodga yozilmaydi.
 */

const TelegramBot = require("node-telegram-bot-api");
const express = require("express");
const fetch = require("node-fetch");

// ─────────────────────────────────────────────
// ENV o'zgaruvchilar (Render.com Dashboard'da kiritiladi)
// ─────────────────────────────────────────────
const BOT_TOKEN = process.env.BOT_TOKEN;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const PORT = process.env.PORT || 3000;

if (!BOT_TOKEN || !GROQ_API_KEY) {
  console.error("❌ BOT_TOKEN va GROQ_API_KEY environment variables kerak!");
  process.exit(1);
}

const bot = new TelegramBot(BOT_TOKEN, { polling: true });
const app = express();

// Render.com bo'sh portni "uyg'oq" tutish uchun (health check)
app.get("/", (req, res) => res.send("FlexAI Pro Bot ishlayapti ✅"));
app.listen(PORT, () => console.log(`Server ${PORT} portda ishga tushdi`));

// ─────────────────────────────────────────────
// Foydalanuvchi holati (xotirada — oddiy versiya)
// ─────────────────────────────────────────────
const userState = {}; // { chatId: { mode, history } }

function getState(chatId) {
  if (!userState[chatId]) {
    userState[chatId] = { mode: "chat", history: [] };
  }
  return userState[chatId];
}

// ─────────────────────────────────────────────
// Groq API chaqiruvi
// ─────────────────────────────────────────────
async function askAI(messages, systemPrompt, maxTokens = 700) {
  const apiMessages = systemPrompt
    ? [{ role: "system", content: systemPrompt }, ...messages]
    : messages;

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: apiMessages,
      max_tokens: maxTokens,
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Groq xato: ${res.status}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || "Javob topilmadi.";
}

// ─────────────────────────────────────────────
// DTM savollar bazasi (qisqartirilgan, kerak bo'lsa kengaytiriladi)
// ─────────────────────────────────────────────
const dtmQuestions = [
  { q: "Qaysi so'zda apostrof to'g'ri ishlatilgan?", opts: ["o'qimoq", "oʻqimoq", "o`qimoq", "о'qimoq"], ans: 1 },
  { q: "\"Kitobning\" so'zida qaysi kelishik qo'shimchasi bor?", opts: ["Bosh kelishik", "-ning (qaratqich)", "-ni (tushum)", "-da (o'rin-payt)"], ans: 1 },
  { q: "Fe'lning hozirgi zamoni qaysi qo'shimcha bilan yasaladi?", opts: ["-di", "-moqda", "-adi", "-gan"], ans: 1 },
  { q: "Qaysi so'z sifat?", opts: ["yugurmoq", "tez", "maktab", "besh"], ans: 1 },
  { q: "Sifatning qiyosiy darajasi qanday yasaladi?", opts: ["-roq qo'shimchasi", "-li qo'shimchasi", "-dek qo'shimchasi", "-cha qo'shimchasi"], ans: 0 },
  { q: "Antonim nima?", opts: ["Ma'nosi yaqin so'zlar", "Ma'nosi qarama-qarshi so'zlar", "Ko'p ma'noli so'zlar", "Shakli o'xshash so'zlar"], ans: 1 },
  { q: "\"Men\" qaysi olmosh?", opts: ["Ko'rsatish olmoshi", "So'roq olmoshi", "Shaxs olmoshi", "Belgilash olmoshi"], ans: 2 },
  { q: "Qaysi so'z fe'l?", opts: ["baland", "kitob", "yugurmoq", "tez"], ans: 2 },
];

function pickRandomQuestions(n = 5) {
  return [...dtmQuestions].sort(() => Math.random() - 0.5).slice(0, n);
}

// ─────────────────────────────────────────────
// /start — asosiy menyu
// ─────────────────────────────────────────────
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  userState[chatId] = { mode: "chat", history: [] };

  bot.sendMessage(
    chatId,
    `👋 Assalomu alaykum! *FlexAI Pro* botiga xush kelibsiz!\n\n` +
      `Men sizga yordam beraman:\n` +
      `🧠 AI Chat — har qanday savolga javob\n` +
      `📝 IELTS — Writing/Speaking mashqlari\n` +
      `🇺🇿 DTM — test savollari\n\n` +
      `Quyidagi tugmalardan birini tanlang 👇`,
    {
      parse_mode: "Markdown",
      reply_markup: {
        keyboard: [
          ["🧠 AI Chat", "📝 IELTS"],
          ["🇺🇿 DTM Test", "ℹ️ Yordam"],
        ],
        resize_keyboard: true,
      },
    }
  );
});

// ─────────────────────────────────────────────
// Tugmalar va matn xabarlarini boshqarish
// ─────────────────────────────────────────────
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;
  if (!text || text.startsWith("/start")) return;

  const state = getState(chatId);

  // ── Menyu tugmalari ──
  if (text === "🧠 AI Chat") {
    state.mode = "chat";
    state.history = [];
    return bot.sendMessage(chatId, "🧠 AI Chat rejimi yoqildi. Savolingizni yozing!");
  }

  if (text === "📝 IELTS") {
    return bot.sendMessage(chatId, "IELTS bo'limini tanlang 👇", {
      reply_markup: {
        keyboard: [
          ["✍️ Writing Task", "🗣️ Speaking Topic"],
          ["⬅️ Orqaga"],
        ],
        resize_keyboard: true,
      },
    });
  }

  if (text === "✍️ Writing Task") {
    state.mode = "ielts_writing";
    return sendWritingTask(chatId);
  }

  if (text === "🗣️ Speaking Topic") {
    state.mode = "ielts_speaking";
    return sendSpeakingTopic(chatId);
  }

  if (text === "🇺🇿 DTM Test") {
    return startDtmTest(chatId, state);
  }

  if (text === "ℹ️ Yordam") {
    return bot.sendMessage(
      chatId,
      `ℹ️ *Yordam*\n\n` +
        `🧠 AI Chat — istalgan savolga javob beraman\n` +
        `📝 IELTS — Writing/Speaking mashqlari, AI baholaydi\n` +
        `🇺🇿 DTM Test — 5 ta savoldan test, natija bilan\n\n` +
        `/start — botni qayta boshlash`,
      { parse_mode: "Markdown" }
    );
  }

  if (text === "⬅️ Orqaga") {
    state.mode = "chat";
    return bot.sendMessage(chatId, "Asosiy menyu 👇", {
      reply_markup: {
        keyboard: [
          ["🧠 AI Chat", "📝 IELTS"],
          ["🇺🇿 DTM Test", "ℹ️ Yordam"],
        ],
        resize_keyboard: true,
      },
    });
  }

  // ── DTM test javobi (A/B/C/D) ──
  if (state.mode === "dtm_test" && /^[1-4]$/.test(text)) {
    return handleDtmAnswer(chatId, state, parseInt(text, 10) - 1);
  }

  // ── IELTS Writing javobi ──
  if (state.mode === "ielts_writing" && state.awaitingAnswer) {
    return checkWritingAnswer(chatId, state, text);
  }

  // ── IELTS Speaking javobi ──
  if (state.mode === "ielts_speaking" && state.awaitingAnswer) {
    return checkSpeakingAnswer(chatId, state, text);
  }

  // ── Oddiy AI Chat ──
  if (state.mode === "chat") {
    await bot.sendChatAction(chatId, "typing");
    try {
      state.history.push({ role: "user", content: text });
      if (state.history.length > 10) state.history = state.history.slice(-10);

      const reply = await askAI(
        state.history,
        "Sen FlexAI Pro — o'zbek tilida gaplashadigan aqlli AI yordamchisan. Qisqa, foydali va do'stona javob ber."
      );

      state.history.push({ role: "assistant", content: reply });
      await bot.sendMessage(chatId, reply);
    } catch (e) {
      await bot.sendMessage(chatId, "⚠️ Xato: " + e.message);
    }
  }
});

// ─────────────────────────────────────────────
// IELTS Writing
// ─────────────────────────────────────────────
async function sendWritingTask(chatId) {
  await bot.sendChatAction(chatId, "typing");
  try {
    const topics = ["bar chart", "line graph", "pie chart", "letter to manager", "essay about technology", "essay about environment"];
    const topic = topics[Math.floor(Math.random() * topics.length)];

    const task = await askAI(
      [{ role: "user", content: `IELTS Writing Task 1/2 uchun "${topic}" mavzusida qisqa topshiriq yarat. O'zbek tilida tushuntir, topshiriq ingliz tilida bo'lsin.` }],
      "Sen IELTS Writing murabbiyisan."
    );

    const state = getState(chatId);
    state.mode = "ielts_writing";
    state.awaitingAnswer = true;
    state.currentTask = task;

    await bot.sendMessage(chatId, `✍️ *Writing Topshirig'i:*\n\n${task}\n\n📝 Javobingizni shu yerga yozing:`, { parse_mode: "Markdown" });
  } catch (e) {
    await bot.sendMessage(chatId, "⚠️ Xato: " + e.message);
  }
}

async function checkWritingAnswer(chatId, state, answer) {
  await bot.sendChatAction(chatId, "typing");
  state.awaitingAnswer = false;
  try {
    const feedback = await askAI(
      [{ role: "user", content: `Topshiriq:\n${state.currentTask}\n\nTalaba javobi:\n${answer}\n\nIELTS bo'yicha 1-9 ball ber, xatolarni ko'rsat, qisqa tavsiya ber. O'zbek tilida javob ber.` }],
      "Sen QATTIQ IELTS Writing examinerisan."
    );
    await bot.sendMessage(chatId, `📊 *Natija:*\n\n${feedback}\n\nYangi topshiriq uchun "✍️ Writing Task" ni bosing.`, { parse_mode: "Markdown" });
  } catch (e) {
    await bot.sendMessage(chatId, "⚠️ Xato: " + e.message);
  }
}

// ─────────────────────────────────────────────
// IELTS Speaking
// ─────────────────────────────────────────────
const speakingTopics = [
  "Describe your hometown and what you like about it.",
  "Talk about a person who has influenced your life.",
  "Describe a memorable trip you have taken.",
  "Talk about your favourite hobby.",
  "Talk about your future plans.",
];

async function sendSpeakingTopic(chatId) {
  const topic = speakingTopics[Math.floor(Math.random() * speakingTopics.length)];
  const state = getState(chatId);
  state.mode = "ielts_speaking";
  state.awaitingAnswer = true;
  state.currentTask = topic;

  await bot.sendMessage(
    chatId,
    `🗣️ *Speaking mavzusi:*\n\n${topic}\n\n🎤 Javobingizni matn shaklida yozing (ovozli xabar tushunmaydi, hozircha faqat matn):`,
    { parse_mode: "Markdown" }
  );
}

async function checkSpeakingAnswer(chatId, state, answer) {
  await bot.sendChatAction(chatId, "typing");
  state.awaitingAnswer = false;
  try {
    const feedback = await askAI(
      [{ role: "user", content: `Speaking topic: ${state.currentTask}\n\nStudent's spoken answer (transcribed): ${answer}\n\nEvaluate strictly like a real IELTS examiner. Give Band score 1-9. Point out grammar/vocabulary mistakes directly. Respond mixing English corrections with O'zbek tili explanations.` }],
      "You are a STRICT IELTS Speaking examiner. Be direct about mistakes."
    );
    await bot.sendMessage(chatId, `🎓 *Examiner natijasi:*\n\n${feedback}\n\nYangi mavzu uchun "🗣️ Speaking Topic" ni bosing.`, { parse_mode: "Markdown" });
  } catch (e) {
    await bot.sendMessage(chatId, "⚠️ Xato: " + e.message);
  }
}

// ─────────────────────────────────────────────
// DTM Test
// ─────────────────────────────────────────────
function startDtmTest(chatId, state) {
  state.mode = "dtm_test";
  state.dtmQuestions = pickRandomQuestions(5);
  state.dtmIndex = 0;
  state.dtmScore = 0;
  sendDtmQuestion(chatId, state);
}

function sendDtmQuestion(chatId, state) {
  const q = state.dtmQuestions[state.dtmIndex];
  const optsText = q.opts.map((o, i) => `${i + 1}. ${o}`).join("\n");
  bot.sendMessage(
    chatId,
    `🇺🇿 *Savol ${state.dtmIndex + 1}/${state.dtmQuestions.length}:*\n\n${q.q}\n\n${optsText}\n\n👉 Javobni raqam bilan yozing (1-4)`,
    { parse_mode: "Markdown" }
  );
}

function handleDtmAnswer(chatId, state, answerIdx) {
  const q = state.dtmQuestions[state.dtmIndex];
  const correct = answerIdx === q.ans;
  if (correct) state.dtmScore++;

  bot.sendMessage(chatId, correct ? "✅ To'g'ri!" : `❌ Noto'g'ri. To'g'ri javob: ${q.opts[q.ans]}`);

  state.dtmIndex++;
  if (state.dtmIndex < state.dtmQuestions.length) {
    setTimeout(() => sendDtmQuestion(chatId, state), 800);
  } else {
    const pct = Math.round((state.dtmScore / state.dtmQuestions.length) * 100);
    setTimeout(() => {
      bot.sendMessage(chatId, `🏁 *Test tugadi!*\n\nNatija: ${state.dtmScore}/${state.dtmQuestions.length} (${pct}%)\n\nQayta urinish uchun "🇺🇿 DTM Test" ni bosing.`, { parse_mode: "Markdown" });
      state.mode = "chat";
    }, 800);
  }
}

console.log("🤖 FlexAI Pro Telegram Bot ishga tushdi!");
