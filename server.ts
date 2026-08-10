import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import DypnsapiClientModule, { SendSmsVerifyCodeRequest } from '@alicloud/dypnsapi20170525';
import { Config as OpenApiConfig } from '@alicloud/openapi-client';
import { Webhook } from 'standardwebhooks';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === 'production';

type AliyunSmsClient = {
  sendSmsVerifyCode(request: SendSmsVerifyCodeRequest): Promise<{
    body?: {
      code?: string;
      message?: string;
      requestId?: string;
      success?: boolean;
      model?: { bizId?: string; requestId?: string };
    };
  }>;
};

const DypnsapiClient = (DypnsapiClientModule as unknown as {
  default: new (config: OpenApiConfig) => AliyunSmsClient;
}).default;

function createAliyunSmsClient() {
  const accessKeyId = process.env.ALIYUN_ACCESS_KEY_ID?.trim();
  const accessKeySecret = process.env.ALIYUN_ACCESS_KEY_SECRET?.trim();
  if (!accessKeyId || !accessKeySecret) {
    throw new Error('Aliyun SMS credentials are not configured');
  }

  return new DypnsapiClient(new OpenApiConfig({
    accessKeyId,
    accessKeySecret,
    endpoint: process.env.ALIYUN_SMS_ENDPOINT?.trim() || 'dypnsapi.aliyuncs.com',
    // Supabase's Send SMS Hook times out quickly; without an explicit ceiling here,
    // a slow/unreachable Aliyun call hangs past that window and the failure shows up
    // to the user as a generic "短信发送服务暂时异常" with no useful log.
    connectTimeout: 3_000,
    readTimeout: 5_000,
  }));
}

function extractSupabaseSmsPayload(body: unknown) {
  const payload = body as {
    phone?: string,
    otp?: string,
    token?: string,
    user?: { phone?: string },
    sms?: { otp?: string, phone?: string },
  };

  return {
    phone: (
      payload.user?.phone ||
      payload.sms?.phone ||
      payload.phone ||
      ''
    ).trim(),
    otp: (
      payload.sms?.otp ||
      payload.otp ||
      payload.token ||
      ''
    ).trim(),
  };
}

function normalizeAliyunMainlandPhone(phone: string) {
  const compact = phone.replace(/[\s-]/g, '');
  if (compact.startsWith('+86')) return compact.slice(1);
  if (compact.startsWith('86') && /^861\d{10}$/.test(compact)) return compact;
  if (/^1\d{10}$/.test(compact)) return `86${compact}`;
  if (compact.startsWith('+')) return compact.slice(1);
  return compact;
}

function maskPhoneForLog(phone: string) {
  return phone.replace(/(\d{2})\d+(\d{4})$/, '$1***$2');
}

function createAliyunSmsTemplateParam(otp: string) {
  const validMinutes = Number(process.env.ALIYUN_SMS_VALID_MINUTES || 10);
  return JSON.stringify({
    code: otp,
    min: Number.isFinite(validMinutes) ? String(validMinutes) : '10',
  });
}

function verifySupabaseSmsHook(req: express.Request) {
  const hookSecret = process.env.SUPABASE_SMS_HOOK_SECRET?.trim();
  if (!hookSecret) {
    throw new Error('SMS hook secret is not configured');
  }
  const webhookSecret = hookSecret.startsWith('v1,whsec_')
    ? hookSecret.slice('v1,whsec_'.length)
    : hookSecret;

  const payload = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
  const headers = Object.fromEntries(
    Object.entries(req.headers).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.join(',') : value || '',
    ])
  );
  return new Webhook(webhookSecret).verify(payload, headers);
}

// Supabase Auth Send SMS Hook -> Aliyun SMS.
// Configure this URL in Supabase Auth Hooks; keep ALIYUN_* secrets server-only.
app.post('/api/auth/sms-hook', express.raw({ type: 'application/json' }), async (req, res) => {
  let payload: unknown;
  try {
    payload = verifySupabaseSmsHook(req);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized SMS hook request';
    const status = message.includes('not configured') ? 500 : 401;
    return res.status(status).json({ error: { message } });
  }

  const signName = process.env.ALIYUN_SMS_SIGN_NAME?.trim();
  const templateCode = process.env.ALIYUN_SMS_TEMPLATE_CODE?.trim();
  if (!signName || !templateCode) {
    return res.status(500).json({ error: { message: 'Aliyun SMS sign/template are not configured' } });
  }

  const { phone, otp } = extractSupabaseSmsPayload(payload);
  if (!phone || !otp) {
    return res.status(400).json({ error: { message: 'Missing phone or otp in SMS hook payload' } });
  }

  try {
    const client = createAliyunSmsClient();
    const normalizedPhone = normalizeAliyunMainlandPhone(phone);
    const phoneNumber = normalizedPhone.startsWith('86') ? normalizedPhone.slice(2) : normalizedPhone;
    const request = new SendSmsVerifyCodeRequest({
      phoneNumber: phoneNumber,
      countryCode: '86',
      signName,
      templateCode,
      templateParam: createAliyunSmsTemplateParam(otp),
      codeLength: otp.length,
      codeType: 1,
      duplicatePolicy: 1,
      interval: 60,
      validTime: 600,
      returnVerifyCode: false,
    });
    const response = await client.sendSmsVerifyCode(request);
    const body = response.body;
    const code = body?.code;
    const failed = body?.success === false || (code && code !== 'OK');
    if (failed) {
      console.error('[sms-hook] Aliyun SMS failed', {
        provider: 'dypnsapi.SendSmsVerifyCode',
        phone: maskPhoneForLog(normalizedPhone),
        code: body?.code,
        message: body?.message,
        requestId: body?.requestId || body?.model?.requestId,
      });
      return res.status(502).json({
        error: {
          message: body?.message || 'Aliyun SMS request failed',
          code: body?.code,
          requestId: body?.requestId || body?.model?.requestId,
        },
      });
    }

    console.info('[sms-hook] Aliyun SMS sent', {
      provider: 'dypnsapi.SendSmsVerifyCode',
      phone: maskPhoneForLog(normalizedPhone),
      requestId: body?.requestId || body?.model?.requestId,
      bizId: body?.model?.bizId,
    });
    return res.json({});
  } catch (error) {
    console.error('[sms-hook] request failed', error);
    return res.status(500).json({ error: { message: 'SMS hook failed' } });
  }
});

app.use(express.json({ limit: '32kb' }));

app.get('/healthz', (_req, res) => {
  res.json({ ok: true });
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

const PMS_CHAT_RATE_LIMIT = 60;
const PMS_CHAT_RATE_WINDOW_MS = 60 * 60 * 1000;
const pmsChatRateByUser = new Map<string, { count: number; resetAt: number }>();

async function authenticateSupabaseUser(req: express.Request): Promise<string | null> {
  const authHeader = req.header('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)?.trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY)?.trim();
  if (!token || !supabaseUrl || !anonKey) return null;

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: anonKey },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const user = await response.json() as { id?: string };
    return user.id || null;
  } catch {
    return null;
  }
}

function consumePmsChatRateLimit(userId: string): boolean {
  const now = Date.now();
  const current = pmsChatRateByUser.get(userId);
  if (!current || current.resetAt <= now) {
    pmsChatRateByUser.set(userId, { count: 1, resetAt: now + PMS_CHAT_RATE_WINDOW_MS });
    return true;
  }
  if (current.count >= PMS_CHAT_RATE_LIMIT) return false;
  current.count += 1;
  return true;
}

function isValidPmsChatRequest(body: unknown): body is PMSChatRequest {
  if (!body || typeof body !== 'object') return false;
  const input = body as Partial<PMSChatRequest>;
  if (!['faze', 'trehole', 'bailang'].includes(input.bestieType || '')) return false;
  if (!Number.isInteger(input.turnCount) || (input.turnCount ?? -1) < 0 || (input.turnCount ?? 31) > 30) return false;
  if (!Array.isArray(input.messages) || input.messages.length > 60) return false;
  let totalLength = 0;
  for (const message of input.messages) {
    if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') return false;
    const length = message.content.trim().length;
    if (length === 0 || length > 2_000) return false;
    totalLength += length;
  }
  return totalLength <= 20_000;
}

app.post('/api/pms-chat', async (req, res) => {
  const userId = await authenticateSupabaseUser(req);
  if (!userId) return res.status(401).json({ ok: false, error: '请先登录后使用 PMS Bestie' });
  if (!consumePmsChatRateLimit(userId)) {
    return res.status(429).json({ ok: false, error: '请求太频繁，请稍后再试' });
  }
  if (!isValidPmsChatRequest(req.body)) {
    return res.status(400).json({ ok: false, error: 'Invalid PMS chat request' });
  }
  const { bestieType, messages, turnCount } = req.body;

  const deepseekApiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!deepseekApiKey) {
    return res.status(500).json({ ok: false, error: 'DEEPSEEK_API_KEY not configured' });
  }

  let systemPrompt = BESTIE_PROMPTS[bestieType];

  // If approaching turn limit, append wrap-up note
  if (turnCount >= 27) {
    systemPrompt += '\n\n【注意】对话即将结束，请自然地给这次聊天画个温暖的句号，让用户感到被陪伴过。';
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30_000);

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekApiKey}`,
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
      console.error('[pms-chat] DeepSeek API error', response.status, errText);
      return res.status(502).json({ ok: false, error: 'DeepSeek API request failed' });
    }

    const data = await response.json() as {
      choices: { message: { content: string } }[];
    };

    const content = data.choices?.[0]?.message?.content || '';
    if (!content) {
      return res.status(502).json({ ok: false, error: 'DeepSeek returned an empty response' });
    }
    return res.json({ ok: true, content });
  } catch (e: unknown) {
    const error = e as Error;
    const message = error.name === 'AbortError' ? 'DeepSeek request timed out' : 'PMS chat backend error';
    console.error('[pms-chat] request failed', error);
    return res.status(500).json({ ok: false, error: message });
  } finally {
    clearTimeout(timeoutId);
  }
});

if (isProduction) {
  const distDir = path.join(__dirname, 'dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, '0.0.0.0', () => console.log(`CycleFlow server → http://0.0.0.0:${PORT}`));
