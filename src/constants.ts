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
  moodInsights: {
    great: { reason: string; metaphor: string; suitable: string; avoid: string };
    good: { reason: string; metaphor: string; suitable: string; avoid: string };
    neutral: { reason: string; metaphor: string; suitable: string; avoid: string };
    low: { reason: string; metaphor: string; suitable: string; avoid: string };
    bad: { reason: string; metaphor: string; suitable: string; avoid: string };
  };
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
    diet: '可以适当吃些含铁食物（红肉、菠菜），温热、好消化的东西吃着也舒服。',
    workout: '轻度瑜伽、散步、拉伸。避免剧烈运动。',
    supplements: ['维生素B群 (缓解痛经)', '铁剂 (补充流失)'],
    moodInsights: {
      great: {
        reason: '月经期雌激素和孕激素都处于低谷，但你的身体正在完成一次自我更新，有时候这种"清空感"反而带来轻盈。',
        metaphor: '就像手机重启后，系统跑得格外流畅。',
        suitable: '轻柔的自我关怀、听喜欢的音乐、写日记、和亲近的人聊天',
        avoid: '高强度运动、重大决策、高压社交场合',
      },
      good: {
        reason: '月经期身体在修复，你感觉还不错，说明你的身体正在顺利完成这次周期更新。',
        metaphor: '像一场细雨后的清晨，空气格外清新。',
        suitable: '轻度拉伸、整理房间、看喜欢的书或剧',
        avoid: '剧烈运动、熬夜、高咖啡因饮品',
      },
      neutral: {
        reason: '月经期激素水平整体偏低，情绪平稳是很正常的状态，身体在安静地完成它的工作。',
        metaphor: '像冬天的树，看起来平静，其实根系正在积蓄力量。',
        suitable: '例行公事、轻松的独处时光、热水泡脚',
        avoid: '强迫自己"振奋起来"、高压任务',
      },
      low: {
        reason: '月经期前列腺素分泌增加，会引起子宫收缩，同时雌激素骤降会影响大脑血清素水平，低落感是身体真实的信号。',
        metaphor: '就像手机电量只剩 10%，需要先充电，不是你的问题。',
        suitable: '热敷腹部、喝姜茶、允许自己休息、看轻松的内容',
        avoid: '自我批评、强撑着完成高难度任务、冷饮冷食',
      },
      bad: {
        reason: '月经期激素骤降 + 前列腺素引发的身体不适，双重叠加让情绪跌入低谷，这是生理机制在起作用，不是你"太脆弱"。',
        metaphor: '像系统在做大更新，暂时卡顿是正常的，更新完成后会更好。',
        suitable: '充分休息、热水袋、轻柔音乐、告诉身边人你需要安静',
        avoid: '重要会议、激烈争论、高强度运动、强迫社交',
      },
    },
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
    moodInsights: {
      great: {
        reason: '卵泡期雌激素持续上升，大脑多巴胺和血清素分泌增加，你现在的好状态完全有生理依据。',
        metaphor: '就像春天来了，万物开始生长，你的能量正在自然地回升。',
        suitable: '开启新项目、学习新技能、社交、创意工作',
        avoid: '过度消耗——好状态也需要适当储备',
      },
      good: {
        reason: '雌激素上升带来的积极情绪正在发挥作用，你的大脑现在处于一个很好的学习和创造状态。',
        metaphor: '像充好电的手机，续航满满。',
        suitable: '头脑风暴、计划新目标、深度学习',
        avoid: '拖延——这是利用好状态的最佳时机',
      },
      neutral: {
        reason: '卵泡期整体是上升趋势，平稳的情绪说明你的身体在稳步恢复，不必强求"亢奋"。',
        metaphor: '像春日的暖阳，不刺眼，但很舒适。',
        suitable: '稳步推进工作、规律作息、适度运动',
        avoid: '过度焦虑自己"为什么不够兴奋"',
      },
      low: {
        reason: '卵泡期偶尔的低落可能与睡眠、压力或个体差异有关，雌激素虽在上升但每个人的节奏不同。',
        metaphor: '春天也有阴天，不影响花最终会开。',
        suitable: '温和运动、晒太阳、和朋友聊聊天',
        avoid: '孤立自己、过度分析情绪来源',
      },
      bad: {
        reason: '卵泡期出现较差情绪，可能是身体还在从月经期恢复，或者外部压力叠加了进来，给自己多一点时间。',
        metaphor: '种子发芽需要时间，不是每颗都在同一天破土。',
        suitable: '充足睡眠、营养补充、减少外部刺激',
        avoid: '强迫自己"应该状态好"、高压任务',
      },
    },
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
    moodInsights: {
      great: {
        reason: '排卵期雌激素和睾酮同时达到峰值，这是你整个周期中最有魅力和自信的时刻，生理机制在全力支持你。',
        metaphor: '就像正午的太阳，光芒最盛，能量最足。',
        suitable: '重要会议、演讲、约会、谈判、社交活动',
        avoid: '浪费这个黄金窗口——把重要的事安排在这几天',
      },
      good: {
        reason: '排卵期激素峰值让你的语言表达和社交能力处于最佳状态，好心情是身体给你的礼物。',
        metaphor: '像开了美颜滤镜，由内而外的光彩。',
        suitable: '展示自己、表达观点、建立连接',
        avoid: '躲在舒适区——这是突破的好时机',
      },
      neutral: {
        reason: '排卵期整体是高能量期，平稳的情绪说明你的激素波动比较温和，这也是一种稳定的优势。',
        metaphor: '像稳定输出的发动机，不张扬但可靠。',
        suitable: '稳步推进重要项目、保持社交节奏',
        avoid: '过度期待"爆发感"——稳定也是力量',
      },
      low: {
        reason: '排卵期偶尔的低落可能与排卵痛、激素波动敏感度或外部压力有关，每个人的体验不同。',
        metaphor: '即使是晴天，也可能有一朵云飘过。',
        suitable: '温和社交、轻度运动、给自己一些弹性',
        avoid: '强迫自己"必须状态好"、过度自责',
      },
      bad: {
        reason: '排卵期出现较差情绪，可能是排卵痛、激素敏感或外部因素叠加，你的身体可能需要更多支持。',
        metaphor: '有时候引擎需要检修，不是你不够好。',
        suitable: '休息、热敷、减少刺激、推迟非必要社交',
        avoid: '硬撑着参加重要活动、自我批评',
      },
    },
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
    moodInsights: {
      great: {
        reason: '黄体期孕激素上升，有些人会感到平静和专注，这是身体在为可能的孕育做准备，带来的"筑巢感"。',
        metaphor: '像秋天的收获季，沉稳而充实。',
        suitable: '整理收尾、细节工作、独处时光、深度思考',
        avoid: '开启新项目、高压社交',
      },
      good: {
        reason: '黄体期孕激素让你更倾向于内向和专注，好心情说明你的激素转换比较平稳。',
        metaphor: '像傍晚的暖光，柔和而舒适。',
        suitable: '项目收尾、财务整理、阅读、轻度运动',
        avoid: '强迫自己"外向社交"',
      },
      neutral: {
        reason: '黄体期激素波动较大，平稳的情绪说明你的身体在稳定地过渡，这是很好的状态。',
        metaphor: '像平静的湖面，不起波澜也是一种力量。',
        suitable: '规律作息、温和运动、保持节奏',
        avoid: '过度期待"高能量"——这个阶段本就是修复期',
      },
      low: {
        reason: '黄体期孕激素上升、雌激素下降，血清素和多巴胺水平降低，低落感是非常常见的生理反应，不是你的问题。',
        metaphor: '就像手机进入省电模式，是为了保护系统，不是故障。',
        suitable: '允许自己慢下来、热饮、轻柔音乐、减少社交压力',
        avoid: '自我批评、强迫自己"振作"、高咖啡因',
      },
      bad: {
        reason: '黄体后期孕激素骤降 + 雌激素撤退，双重打击让大脑神经递质失衡，易怒、焦虑、悲伤都是 PMS 的典型表现，这是激素在作用，不是你"太情绪化"。',
        metaphor: '像暴风雨前的低气压，不是你的错，是天气系统在变化。',
        suitable: '充分休息、镁补充、热敷、告诉身边人你需要理解',
        avoid: '重要决策、激烈争论、自我否定、高糖高盐（会加重水肿和情绪波动）',
      },
    },
  }
};

// Supplement Database
export const SUPPLEMENT_DATABASE: Record<string, {
  name: string;
  benefits: string[];
  phases: PhaseKey[];
  conditions: string[];
  improvements: string[];
  timing: '早餐前' | '早餐后' | '午后' | '睡前';
}> = {
  'vitamin-d3': {
    name: '维生素D3',
    benefits: ['骨骼健康', '免疫支持', '情绪改善'],
    phases: ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'],
    conditions: ['all'],
    improvements: ['mood', 'energy', 'bone-health'],
    timing: '早餐后',
  },
  'creatine': {
    name: '肌酸 (3-5g/天)',
    benefits: ['肌肉恢复', '情绪改善', '脑部代谢', '肠道健康'],
    phases: ['Follicular', 'Ovulatory', 'Luteal'],
    conditions: ['all'],
    improvements: ['mood', 'energy', 'fitness'],
    timing: '早餐后',
  },
  'omega3': {
    name: 'Omega-3',
    benefits: ['抗炎', '心血管健康', '大脑健康'],
    phases: ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'],
    conditions: ['all', 'endometriosis', 'perimenopause'],
    improvements: ['inflammation', 'mood', 'heart-health'],
    timing: '早餐后',
  },
  'iron': {
    name: '铁剂 (甘氨酸铁/羰基铁)',
    benefits: ['补充月经流失', '改善疲劳', '提升铁蛋白'],
    phases: ['Menstrual', 'Follicular'],
    conditions: ['all'],
    improvements: ['energy', 'fatigue'],
    timing: '早餐前',
  },
  'magnesium': {
    name: '镁片',
    benefits: ['改善睡眠', '缓解PMS', '放松肌肉', '情绪稳定'],
    phases: ['Ovulatory', 'Luteal'],
    conditions: ['all', 'pcos'],
    improvements: ['sleep', 'mood', 'pms'],
    timing: '睡前',
  },
  'calcium': {
    name: '钙',
    benefits: ['缓解PMS', '骨骼健康'],
    phases: ['Luteal'],
    conditions: ['all'],
    improvements: ['pms', 'bone-health'],
    timing: '早餐后',
  },
  'vitamin-b': {
    name: '维生素B群',
    benefits: ['缓解痛经', '能量代谢'],
    phases: ['Menstrual'],
    conditions: ['all'],
    improvements: ['pain', 'energy'],
    timing: '早餐后',
  },
  'probiotics': {
    name: '益生菌',
    benefits: ['肠道健康', '免疫支持'],
    phases: ['Follicular'],
    conditions: ['all', 'pcos'],
    improvements: ['digestion', 'immunity'],
    timing: '早餐前',
  },
  'vitamin-c': {
    name: '维生素C',
    benefits: ['抗氧化', '免疫支持'],
    phases: ['Follicular'],
    conditions: ['all'],
    improvements: ['immunity', 'skin'],
    timing: '早餐后',
  },
  'zinc': {
    name: '锌',
    benefits: ['支持排卵', '免疫健康'],
    phases: ['Ovulatory'],
    conditions: ['all'],
    improvements: ['fertility', 'immunity'],
    timing: '早餐后',
  },
  'coq10': {
    name: '辅酶Q10',
    benefits: ['细胞能量', '抗氧化', '心血管健康'],
    phases: ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'],
    conditions: ['all', 'perimenopause'],
    improvements: ['energy', 'heart-health', 'fatigue'],
    timing: '午后',
  },
  'folic-acid': {
    name: '叶酸',
    benefits: ['细胞生长', '备孕支持', '心血管健康'],
    phases: ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'],
    conditions: ['all'],
    improvements: ['fertility', 'heart-health'],
    timing: '早餐后',
  },
  'collagen': {
    name: '胶原蛋白',
    benefits: ['皮肤弹性', '关节健康', '骨骼支持'],
    phases: ['Menstrual', 'Follicular', 'Ovulatory', 'Luteal'],
    conditions: ['all', 'perimenopause'],
    improvements: ['skin', 'bone-health'],
    timing: '早餐前',
  },
  'melatonin': {
    name: '褪黑素',
    benefits: ['改善睡眠', '调节生物钟'],
    phases: ['Luteal'],
    conditions: ['all', 'perimenopause'],
    improvements: ['sleep'],
    timing: '睡前',
  },
  'evening-primrose': {
    name: '月见草油',
    benefits: ['缓解PMS', '激素平衡', '皮肤健康'],
    phases: ['Luteal'],
    conditions: ['all', 'pcos'],
    improvements: ['pms', 'mood', 'skin'],
    timing: '早餐后',
  },
  'ashwagandha': {
    name: '南非醉茄',
    benefits: ['压力调节', '睡眠支持', '情绪稳定'],
    phases: ['Luteal'],
    conditions: ['all'],
    improvements: ['sleep', 'mood', 'pms'],
    timing: '睡前',
  },
};

// Special Condition Modifications
export const SPECIAL_CONDITIONS = {
  pcos: {
    name: 'PCOS (多囊卵巢综合征)',
    workoutOverride: {
      Menstrual: '轻度瑜伽、散步。避免剧烈运动。',
      Follicular: '高强度间歇训练（HIIT）、力量训练 - 改善胰岛素抵抗的最佳方式。',
      Ovulatory: '高强度力量训练、HIIT。建立骨骼肌改善代谢。',
      Luteal: '力量训练、中等强度有氧。避免空腹训练。',
    },
    dietOverride: {
      Menstrual: '含铁食物（红肉、菠菜），温热、好消化的日常饮食。',
      Follicular: '高纤维植物性饮食、全食物、优质蛋白。避免超加工食品。',
      Ovulatory: '高纤维、优质蛋白（三文鱼、牛油果、大量蔬菜）。',
      Luteal: '复合碳水（红薯、燕麦）。避免超加工食品。',
    },
    notes: '不建议空腹训练。睡眠和减压很重要。具体方案建议与医生沟通。',
  },
  endometriosis: {
    name: '子宫内膜异位症',
    workoutOverride: {
      Menstrual: '极轻度拉伸、休息为主。如疼痛严重请完全休息。',
      Follicular: '温和有氧、瑜伽、普拉提。避免高冲击运动。',
      Ovulatory: '中等强度力量训练、游泳。避免跳跃类运动。',
      Luteal: '温和瑜伽、散步、拉伸。减少运动强度。',
    },
    dietOverride: {
      Menstrual: '均衡饮食、高纤维果蔬，温热、好消化为主。',
      Follicular: '均衡饮食、高纤维、优质蛋白。',
      Ovulatory: '彩色蔬果、优质蛋白，避免超加工食品。',
      Luteal: '均衡饮食、复合碳水，避免高糖高盐。',
    },
    notes: '如疼痛影响日常生活，请及时就医。饮食和运动方案建议咨询医生后调整。',
  },
  perimenopause: {
    name: '围绝经期',
    workoutOverride: {
      Menstrual: '轻度瑜伽、散步、拉伸。',
      Follicular: '高强度间歇训练（HIIT）、跳跃训练（保护骨密度）。',
      Ovulatory: '重力训练、增强式训练（Plyometrics）。',
      Luteal: '力量训练3次/周 + 有氧2-4次/周。更短、更高质量。',
    },
    dietOverride: {
      Menstrual: '含铁食物、温热好消化。',
      Follicular: '高蛋白（每餐均匀分配）、多样蔬果。',
      Ovulatory: '均衡饮食、高蛋白、多样蔬果。',
      Luteal: '高蛋白、复合碳水、多吃蔬菜。',
    },
    notes: '蛋白质摄入可以适当增加。避免长时间低强度有氧。',
  },
};

// Improvement Goals Mapping
export const IMPROVEMENT_GOALS = {
  sleep: '改善睡眠',
  mood: '情绪稳定',
  energy: '提升能量',
  pms: '缓解PMS',
  pain: '缓解疼痛',
  inflammation: '抗炎',
  digestion: '肠道健康',
  immunity: '免疫支持',
  fitness: '运动表现',
  'bone-health': '骨骼健康',
  'heart-health': '心血管健康',
  fertility: '生育支持',
  fatigue: '改善疲劳',
  skin: '皮肤健康',
};
