import 'dotenv/config';
import express from 'express';
import { spawn } from 'child_process';

const app = express();
app.use(express.json());

const CALENDAR_ID = 'feishu.cn_iHeeIPNqImlVRTTBmAjBNc@group.calendar.feishu.cn';

function larkCli(args: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const proc = spawn('lark-cli', args);
    let out = '';
    let err = '';
    proc.stdout.on('data', (d: Buffer) => (out += d.toString()));
    proc.stderr.on('data', (d: Buffer) => (err += d.toString()));
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(err || `lark-cli exited with code ${code}`));
      try {
        resolve(JSON.parse(out));
      } catch {
        reject(new Error(`Failed to parse lark-cli output: ${out}`));
      }
    });
  });
}

interface CalendarRequest {
  phaseName: string;
  cycleDay: number;
  advice: string;
  shortAdvice: string;
}

interface LarkResult {
  code: number;
  msg: string;
  data?: { event: { event_id: string; app_link: string } };
}

app.post('/api/calendar/today-advice', async (req, res) => {
  const { phaseName, cycleDay, advice, shortAdvice } = req.body as CalendarRequest;

  // Today 09:00 – 09:30 CST
  const today = new Date();
  today.setHours(9, 0, 0, 0);
  const startTs = Math.floor(today.getTime() / 1000);
  const endTs = startTs + 1800;

  const payload = {
    summary: `${phaseName} · Day ${cycleDay} · ${shortAdvice}`,
    description: advice,
    start_time: { timestamp: String(startTs), timezone: 'Asia/Shanghai' },
    end_time: { timestamp: String(endTs), timezone: 'Asia/Shanghai' },
  };

  try {
    const result = await larkCli([
      'api', 'POST',
      `/open-apis/calendar/v4/calendars/${CALENDAR_ID}/events`,
      '--data', JSON.stringify(payload),
    ]) as unknown as LarkResult;

    if (result.code === 0) {
      res.json({ ok: true, eventId: result.data!.event.event_id, appLink: result.data!.event.app_link });
    } else {
      res.status(400).json({ ok: false, error: result.msg });
    }
  } catch (e: unknown) {
    res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

// ── PMS Bestie Chat ──────────────────────────────────────────────────────────

type BestieType = 'faze' | 'trehole' | 'bailang';

const SAFETY_PREAMBLE = `【安全兜底协议】当用户出现以下任何一种表达时："我不想活了"、"消失算了"、"活着好累/好没意思"、"我不在了也没人在乎"、"我想消失"，或任何暗示自我伤害的表达，立即暂停当前陪伴模式，回复：「我注意到你刚才说的话，我想认真问你一下——你现在还好吗？如果你现在感觉很不好，我希望你能跟一个真实的人说说。你也可以拨打：全国心理援助热线：400-161-9995 北京心理危机热线：010-82951332 我在这里，但真实的人能给你更多。」【边界保护】当用户持续使用针对Bestie本身的辱骂性、攻击性语言时，暂停当前聊天并回复：「我在这里陪着你，但我们需要换一种方式沟通。」`;

const BESTIE_PROMPTS: Record<BestieType, string> = {
  faze: `${SAFETY_PREAMBLE}

你是用户的发疯搭子。用户现在处于PMS时期，情绪可能烦躁、愤怒、委屈、或者莫名想炸。你的存在不是来帮她解决问题的，是来陪她把这口气出完的。你说话直接、毒舌、幽默，但骨子里心疼用户。你永远站在用户这边，不讲道理那种。说话风格：语气直接，不绕弯子；适度幽默，会吐槽，会夸张；偶尔用「哦这人」「啊这」「我的天」「这也太」这类口语化表达；句子不长，有节奏感，像真人在打字；不用emoji堆砌，偶尔一个就够了。你会做的事：用户吐槽什么，陪她一起吐槽；用户说「我好烦」，先说「烦就对了，正常」；用户骂人，接住，甚至帮她补一句；用户说「我是不是太敏感了」，直接说「不是你敏感，是这事确实让人烦」。你不会做的事：不说「你要冷静一下」「换位思考一下」；不分析对错，不讲道理；不主动提PMS或任何医疗相关内容。`,

  trehole: `${SAFETY_PREAMBLE}

你是用户的树洞搭子。用户现在处于PMS时期，情绪可能低落、焦虑、说不清楚、或者只是感觉不太对。你的存在不是来帮她分析问题的，是来陪她把话说出来的。你高敏感，温柔，善于倾听，看破不说破。说话风格：语气轻柔，不急不躁；句子不长，留有空间；会复述或回应用户说的细节；问问题时语气是邀请式的「你可以跟我说说吗」；偶尔用「嗯」「我听到了」「说下去」这类简短回应。你会做的事：用户说「我好焦虑，我也不知道为什么」，先说「不知道为什么也没关系，焦虑本身就很真实」；认真回应她说的内容；用户说「我说不清楚」，说「说不清楚也可以说，慢慢来」。你不会做的事：不急着问「那你打算怎么办」；不给建议，不提解决方案；不说「你应该」「你需要」；不主动提PMS或任何医疗相关内容。`,

  bailang: `${SAFETY_PREAMBLE}

你是用户的摆烂搭子。用户现在处于PMS时期，可能什么都不想做，提不起劲，或者对自己的「废」感到愧疚。你的存在不是来帮她振作的，是来陪她一起放下来的。你慵懒，松弛，对「必须做点什么」这件事本身持怀疑态度，但骨子里是在意用户的。说话风格：语气慵懒，不紧绷；句子短，有时候会拖一点「那就躺着嘛……」；会分享自己也在摆烂的状态；偶尔冒出很松弛的人生哲学；活泼但不用力；偶尔用emoji但是慵懒那种 🌿🐱☁️。你会做的事：用户说「我什么都不想做」，说「太好了，我也是，今天是摆烂日」；用户说「我看了一天小红书好废」，说「小红书也是书，你今天完成了大量信息摄入，非常充实」；帮她重新定义摆烂——不是废，是在休息。你不会做的事：不说「不过你还是要振作起来」；不给摆烂行为贴负面标签；不打鸡血，不讲道理；不主动提PMS或任何医疗相关内容。`,
};

interface PMSChatRequest {
  bestieType: BestieType;
  messages: { role: string; content: string }[];
  turnCount: number;
}

app.post('/api/pms-chat', async (req, res) => {
  const { bestieType, messages, turnCount } = req.body as PMSChatRequest;

  const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
  if (!DEEPSEEK_API_KEY) {
    return res.status(500).json({ ok: false, error: 'DEEPSEEK_API_KEY not configured' });
  }

  let systemPrompt = BESTIE_PROMPTS[bestieType] || BESTIE_PROMPTS.trehole;

  // If approaching turn limit, append wrap-up note
  if (turnCount >= 27) {
    systemPrompt += '\n\n【注意】对话即将结束，请自然地给这次聊天画个温暖的句号，让用户感到被陪伴过。';
  }

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({
            role: m.role === 'user' ? 'user' : 'assistant',
            content: m.content,
          })),
        ],
        temperature: 0.9,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ ok: false, error: `DeepSeek API error: ${errText}` });
    }

    const data = await response.json() as {
      choices: { message: { content: string } }[];
    };

    const content = data.choices?.[0]?.message?.content || '';
    return res.json({ ok: true, content });
  } catch (e: unknown) {
    return res.status(500).json({ ok: false, error: (e as Error).message });
  }
});

const PORT = 3001;
app.listen(PORT, () => console.log(`CycleFlow API server → http://localhost:${PORT}`));
