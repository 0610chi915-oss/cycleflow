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

const PORT = 3001;
app.listen(PORT, () => console.log(`CycleFlow API server → http://localhost:${PORT}`));
