// Value taxonomy: each value has a color, Korean/English copy, and CLIP prompts.
// Prompts describe what a photo looks like when the moment mattered for that value.
export const VALUES = [
  {
    id: 'connection', color: '#FF2E63',
    ko: { name: '연결', line: '사람과 함께 있는 순간이 당신을 채웁니다.' },
    en: { name: 'Connection', line: 'Moments with other people fill you up.' },
    prompts: ['a photo of friends together', 'a group of people laughing', 'a selfie with friends', 'people at a party', 'a couple together', 'people eating together at a table'],
  },
  {
    id: 'care', color: '#FF5FA2',
    ko: { name: '돌봄', line: '아끼는 존재를 지켜보고 챙기는 데서 의미를 찾습니다.' },
    en: { name: 'Care', line: 'You find meaning in looking after who you love.' },
    prompts: ['a photo of a pet dog', 'a photo of a pet cat', 'a baby or small child', 'a family photo with parents and kids', 'an elderly person smiling'],
  },
  {
    id: 'savor', color: '#FFB000',
    ko: { name: '음미', line: '맛과 향, 감각을 천천히 즐길 때 살아 있다고 느낍니다.' },
    en: { name: 'Savoring', line: 'You feel most alive when you slow down and savor.' },
    prompts: ['a photo of food on a plate', 'a cup of coffee in a cafe', 'a dessert or cake', 'a restaurant meal', 'a drink or cocktail'],
  },
  {
    id: 'awe', color: '#00B8FF',
    ko: { name: '경외', line: '나보다 큰 풍경 앞에서 마음이 고요해집니다.' },
    en: { name: 'Awe', line: 'Things bigger than you quiet your mind.' },
    prompts: ['a beautiful sunset sky', 'a mountain landscape', 'the ocean and a beach', 'a forest or nature scene', 'the night sky or the moon', 'clouds in the sky'],
  },
  {
    id: 'discovery', color: '#7A3CFF',
    ko: { name: '발견', line: '처음 가보는 곳, 처음 보는 것에 끌립니다.' },
    en: { name: 'Discovery', line: 'New places and first times pull you in.' },
    prompts: ['a famous landmark while traveling', 'a street in a foreign city', 'an airplane window view', 'a tourist attraction', 'a train or airport'],
  },
  {
    id: 'growth', color: '#2257FF',
    ko: { name: '성장', line: '어제보다 나아지는 감각이 당신을 움직입니다.' },
    en: { name: 'Growth', line: 'Getting better than yesterday is what drives you.' },
    prompts: ['a study desk with books and notes', 'a laptop on a work desk', 'a gym or workout', 'a running or sports activity', 'a certificate, trophy or medal', 'a whiteboard with plans'],
  },
  {
    id: 'beauty', color: '#FF3DCB',
    ko: { name: '아름다움', line: '아름다운 것을 알아보고 만드는 사람입니다.' },
    en: { name: 'Beauty', line: 'You notice beauty, and you make it.' },
    prompts: ['flowers close up', 'an art exhibition or painting', 'a beautifully designed interior', 'a musical instrument or concert', 'a drawing or handmade craft'],
  },
  {
    id: 'self', color: '#FFE14D',
    ko: { name: '나다움', line: '나를 표현하고 기록하는 일이 중요합니다.' },
    en: { name: 'Self-expression', line: 'Expressing and recording yourself matters to you.' },
    prompts: ['a selfie of one person', 'a mirror selfie showing an outfit', 'a portrait of a single person posing', 'fashion clothes and shoes'],
  },
  {
    id: 'curiosity', color: '#00D68F',
    ko: { name: '호기심', line: '알고 싶은 것을 모으고 기억하려 합니다.' },
    en: { name: 'Curiosity', line: 'You collect what you want to know and remember.' },
    prompts: ['a page of an open book', 'a chart or diagram', 'a museum exhibit', 'a photo of a sign or information board', 'a science experiment or gadget'],
  },
  {
    id: 'comfort', color: '#9B7BFF',
    ko: { name: '안식', line: '편안한 일상과 나만의 공간이 당신을 지켜줍니다.' },
    en: { name: 'Comfort', line: 'A calm routine and your own space keep you whole.' },
    prompts: ['a cozy bedroom', 'a living room at home', 'a quiet window with sunlight', 'a person relaxing on a sofa', 'a home kitchen'],
  },
];

// Photos that may be private and should be left out before analysis.
// The page excludes them automatically; the person can put any of them back.
export const FLAGS = [
  'a photo of an identification card',
  'a photo of a passport',
  'a photo of a credit card or bank card',
  'a paper document with printed text',
  'a printed receipt',
  'a screenshot of chat messages on a phone',
  'a screenshot of a phone screen',
  'a screenshot of a computer screen',
  'a QR code or barcode',
  'a medical prescription or hospital paper',
];
