import { PhaseKey } from './types';

export const PHASES: Record<PhaseKey, {
  name: string;
  enName: string;
  days: [number, number];
  description: string;
  color: string;
  bg: string;
  border: string;
  task: string;
  shortAdvice: string;
  diet: string;
  workout: string;
  supplements: string[];
}> = {
  Menstrual: {
    name: '月经期',
    enName: 'Menstrual',
    days: [1, 5],
    description: '能量最低，适合修复',
    color: 'text-rose-800',
    bg: 'bg-rose-50',
    border: 'border-rose-200',
    task: '适合内省、独立工作、例行公事。避免高压决策。',
    shortAdvice: '轻松任务',
    diet: '推荐补铁、暖身食物（姜汤、红肉、菠菜）。',
    workout: '轻度瑜伽、散步、拉伸。避免剧烈运动。',
    supplements: ['维生素B群 (缓解痛经)', '铁剂 (补充流失)'],
  },
  Follicular: {
    name: '卵泡期',
    enName: 'Follicular',
    days: [6, 12],
    description: '能量攀升，适合学习、计划',
    color: 'text-emerald-800',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    task: '创造力爆发，适合头脑风暴、开启新项目、深度学习。',
    shortAdvice: '创意工作',
    diet: '推荐发酵食物、高蛋白、轻盈沙拉（泡菜、鸡胸肉）。',
    workout: '高强度间歇训练（HIIT）、跑步、力量训练。',
    supplements: ['益生菌 (肠道健康)', '维生素C (抗氧化)'],
  },
  Ovulatory: {
    name: '排卵期',
    enName: 'Ovulatory',
    days: [13, 15],
    description: '能量巅峰，适合社交、表现',
    color: 'text-amber-800',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    task: '雌激素达到峰值，语言表达能力和社交魅力处于最高点。建议安排：商务谈判、公开演讲、约会。',
    shortAdvice: '重要会议',
    diet: '推荐抗炎食物、高纤维（三文鱼、牛油果、大量蔬菜）。',
    workout: '高强度力量训练、动感单车、团体运动。',
    supplements: ['镁片 (放松肌肉)', '锌 (支持排卵)'],
  },
  Luteal: {
    name: '黄体期',
    enName: 'Luteal',
    days: [16, 28],
    description: '能量下降，适合复盘、收尾',
    color: 'text-indigo-800',
    bg: 'bg-indigo-50',
    border: 'border-indigo-200',
    task: '适合细节处理、财务报表、项目收尾。避免开启新项目。',
    shortAdvice: '整理收尾',
    diet: '推荐复合碳水（预防暴饮暴食，平稳血糖，如红薯、燕麦）。',
    workout: '黄体后期韧带变软，不宜高强度冲击。推荐普拉提、中低强度力量训练。',
    supplements: ['镁片 (改善睡眠/情绪)', '钙 (缓解PMS)'],
  }
};
