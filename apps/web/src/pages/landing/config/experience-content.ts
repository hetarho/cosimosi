import type { Mood } from '@cosimosi/emotion'

import type { Locale } from '../../../shared/i18n/index.ts'

import type {
  EarlierMemory,
  ExperienceContent,
  ExperienceDay,
  ExperienceScene,
} from '../model/experience.ts'

/**
 * The `/about` experience's authored content (MKT-18): three ordinary days, each split ahead of time
 * into its scenes, and the dim earlier memories already in the sky. Authored as a locale-free
 * structure half (moods, neuron keys, day offsets) and a per-locale text half, so both languages tell
 * the same story by construction. Fixture content, never anyone's data, and no coordinate anywhere
 * (INV-5): where a memory stands is the scene's staging.
 *
 * Every scene shares exactly one neuron key with exactly one earlier memory, so whichever new memory
 * the visitor touches finds its link. The link is never written down as a pair: it is read off the
 * key intersection (LINK-2), and `experience.test.ts` proves each intersection.
 */
// Concrete shared things (a person, a place, an object), never a feeling or a date (UI-60).
type ExperienceNeuronKey =
  | 'sister'
  | 'auditorium'
  | 'bicycle'
  | 'river'
  | 'library'
  | 'umbrella'
  | 'old_flat'
  | 'boxes'
  | 'dad'
  | 'camera'
  | 'bakery'
  | 'shed'
  | 'notebook'
  | 'phone'
  | 'photo'
  | 'dog'
  | 'message'

interface StructureOf {
  readonly mood: Mood
  readonly neurons: readonly ExperienceNeuronKey[]
  readonly dayOffset: number
}

// The earlier memories' moods differ from one another, so the recalled one's feeling is a territory
// of its own that visibly widens (MOOD-5).
const EARLIER_STRUCTURE: readonly StructureOf[] = [
  { mood: 'GRATITUDE', neurons: ['sister', 'auditorium'], dayOffset: 0 },
  { mood: 'EXCITEMENT', neurons: ['bicycle', 'river'], dayOffset: 3 },
  { mood: 'CALM', neurons: ['library', 'umbrella'], dayOffset: 6 },
  { mood: 'SAD', neurons: ['old_flat', 'boxes'], dayOffset: 9 },
  { mood: 'LOVE', neurons: ['dad', 'camera'], dayOffset: 12 },
]

// Scene day offsets count from the experience's today: every scene was written on the picked day.
const DAY_STRUCTURE: readonly (readonly StructureOf[])[] = [
  [
    { mood: 'JOY', neurons: ['sister', 'bakery'], dayOffset: 0 },
    { mood: 'CALM', neurons: ['bicycle', 'shed'], dayOffset: 0 },
  ],
  [
    { mood: 'CALM', neurons: ['library', 'notebook'], dayOffset: 0 },
    { mood: 'LOVE', neurons: ['dad', 'phone'], dayOffset: 0 },
  ],
  [
    { mood: 'GRATITUDE', neurons: ['photo', 'old_flat'], dayOffset: 0 },
    { mood: 'CALM', neurons: ['river', 'dog'], dayOffset: 0 },
    { mood: 'JOY', neurons: ['sister', 'message'], dayOffset: 0 },
  ],
]

/** How many new memories each authored day splits into, in day order. */
export const EXPERIENCE_SCENE_COUNTS: readonly number[] = DAY_STRUCTURE.map((day) => day.length)

interface SceneText {
  readonly name: string
  readonly text: string
}

interface DayText {
  readonly label: string
  readonly diaryText: string
  readonly scenes: readonly SceneText[]
}

interface EarlierText extends SceneText {
  readonly reconsolidatedText: string
}

interface ExperienceText {
  readonly days: readonly DayText[]
  readonly earlier: readonly EarlierText[]
  readonly neuronLabels: Readonly<Record<ExperienceNeuronKey, string>>
}

const EXPERIENCE_TEXT: Readonly<Record<Locale, ExperienceText>> = {
  ko: {
    days: [
      {
        label: '빵집에 간 토요일',
        diaryText:
          '아침에 언니랑 동네 빵집에 가서 소금빵을 하나씩 샀어요. 걸으면서 먹으니까 더 맛있더라고요. 오후엔 창고에서 오래된 자전거를 꺼내 바퀴에 바람을 넣었어요.',
        scenes: [
          {
            name: '언니와 소금빵',
            text: '아침에 언니랑 동네 빵집에 가서 소금빵을 하나씩 샀어요. 걸으면서 먹으니까 더 맛있더라고요.',
          },
          {
            name: '다시 꺼낸 자전거',
            text: '오후엔 창고에서 오래된 자전거를 꺼내 바퀴에 바람을 넣었어요.',
          },
        ],
      },
      {
        label: '비 오던 수요일',
        diaryText:
          '비가 와서 퇴근하고 도서관에 들렀어요. 마감 방송이 나올 때까지 공책에 이것저것 적었어요. 집에 와서 아빠한테 전화했더니 목소리가 밝았어요.',
        scenes: [
          {
            name: '도서관 마감 시간',
            text: '비가 와서 퇴근하고 도서관에 들렀어요. 마감 방송이 나올 때까지 공책에 이것저것 적었어요.',
          },
          {
            name: '아빠와의 통화',
            text: '집에 와서 아빠한테 전화했더니 목소리가 밝았어요.',
          },
        ],
      },
      {
        label: '서랍을 정리한 일요일',
        diaryText:
          '서랍을 정리하다가 예전 집에서 찍은 사진을 찾았어요. 저녁엔 강가를 걷다가 산책 나온 강아지를 만났어요. 자기 전에 언니가 잘 자라고 메시지를 보냈어요.',
        scenes: [
          {
            name: '서랍 속 사진',
            text: '서랍을 정리하다가 예전 집에서 찍은 사진을 찾았어요.',
          },
          {
            name: '강가의 강아지',
            text: '저녁엔 강가를 걷다가 산책 나온 강아지를 만났어요.',
          },
          {
            name: '언니의 메시지',
            text: '자기 전에 언니가 잘 자라고 메시지를 보냈어요.',
          },
        ],
      },
    ],
    earlier: [
      {
        name: '언니의 졸업식',
        text: '언니 졸업식에 꽃다발을 들고 갔어요. 강당이 너무 붐벼서 사진은 한 장밖에 못 찍었어요.',
        reconsolidatedText:
          '언니 졸업식에 꽃다발을 들고 갔어요. 사진은 한 장뿐이었지만 언니는 그 사진을 아직도 아껴요.',
      },
      {
        name: '강가에서 배운 자전거',
        text: '강가 공터에서 처음으로 자전거를 혼자 탔어요. 넘어질 때마다 다시 일어나서 해 질 때까지 탔어요.',
        reconsolidatedText:
          '강가 공터에서 처음으로 자전거를 혼자 탔어요. 넘어진 건 다 잊었고 얼굴에 닿던 바람만 또렷해요.',
      },
      {
        name: '비 오는 날의 도서관',
        text: '우산을 두고 와서 도서관에서 비가 그치길 기다렸어요. 창가 자리에서 읽던 책을 끝까지 다 읽었어요.',
        reconsolidatedText:
          '우산이 없어서 도서관에서 비가 그치길 기다렸어요. 책 제목은 흐릿한데 창밖 빗소리는 아직 들리는 것 같아요.',
      },
      {
        name: '예전 집을 떠나던 날',
        text: '예전 집에서 마지막 상자를 들고 나왔어요. 텅 빈 방에 대고 고맙다고 작게 말했어요.',
        reconsolidatedText:
          '예전 집에서 마지막 상자를 들고 나왔어요. 빈 방이 생각보다 넓어 보여서 잠깐 웃었던 게 기억나요.',
      },
      {
        name: '아빠의 오래된 카메라',
        text: '아빠가 쓰던 필름 카메라를 물려받았어요. 첫 롤을 다 찍기도 전에 아빠 얼굴만 잔뜩 찍었어요.',
        reconsolidatedText:
          '아빠가 쓰던 필름 카메라를 물려받았어요. 아빠는 쑥스러워했지만 사진마다 웃고 있었어요.',
      },
    ],
    neuronLabels: {
      sister: '언니',
      auditorium: '강당',
      bicycle: '자전거',
      river: '강가',
      library: '도서관',
      umbrella: '우산',
      old_flat: '예전 집',
      boxes: '이삿짐 상자',
      dad: '아빠',
      camera: '필름 카메라',
      bakery: '동네 빵집',
      shed: '창고',
      notebook: '공책',
      phone: '전화',
      photo: '사진',
      dog: '강아지',
      message: '메시지',
    },
  },
  en: {
    days: [
      {
        label: 'A Saturday at the bakery',
        diaryText:
          'This morning my sister and I walked to the bakery down the street and bought a salt bread each. It tasted better eaten on the way. In the afternoon I pulled my old bicycle out of the shed and pumped up the tires.',
        scenes: [
          {
            name: 'Salt bread with my sister',
            text: 'This morning my sister and I walked to the bakery down the street and bought a salt bread each. It tasted better eaten on the way.',
          },
          {
            name: 'The bicycle, out again',
            text: 'In the afternoon I pulled my old bicycle out of the shed and pumped up the tires.',
          },
        ],
      },
      {
        label: 'A rainy Wednesday',
        diaryText:
          'It was raining, so I stopped at the library after work. I wrote odds and ends in my notebook until the closing announcement. At home I called Dad, and he sounded cheerful.',
        scenes: [
          {
            name: 'Closing time at the library',
            text: 'It was raining, so I stopped at the library after work. I wrote odds and ends in my notebook until the closing announcement.',
          },
          {
            name: 'A call with Dad',
            text: 'At home I called Dad, and he sounded cheerful.',
          },
        ],
      },
      {
        label: 'A Sunday of tidying',
        diaryText:
          'Tidying a drawer, I found a photo taken at the old flat. In the evening I walked by the river and met a dog out on its walk. Before bed my sister sent a message to say good night.',
        scenes: [
          {
            name: 'The photo in the drawer',
            text: 'Tidying a drawer, I found a photo taken at the old flat.',
          },
          {
            name: 'A dog by the river',
            text: 'In the evening I walked by the river and met a dog out on its walk.',
          },
          {
            name: 'A message from my sister',
            text: 'Before bed my sister sent a message to say good night.',
          },
        ],
      },
    ],
    earlier: [
      {
        name: 'My sister’s graduation',
        text: 'I brought flowers to my sister’s graduation. The auditorium was so crowded that I only managed one photo.',
        reconsolidatedText:
          'I brought flowers to my sister’s graduation. There was only one photo, and she still keeps it close.',
      },
      {
        name: 'Learning to ride by the river',
        text: 'I rode a bicycle on my own for the first time, on the lot by the river. Every time I fell I got back on, until the sun went down.',
        reconsolidatedText:
          'I rode a bicycle on my own for the first time, on the lot by the river. I forget the falls now, only the wind on my face is clear.',
      },
      {
        name: 'The library on a rainy day',
        text: 'I had left my umbrella at home, so I waited out the rain in the library. I finished the whole book at a window seat.',
        reconsolidatedText:
          'Without an umbrella I waited out the rain in the library. The title has blurred, but I can still hear the rain on the window.',
      },
      {
        name: 'Leaving the old flat',
        text: 'I carried the last box out of the old flat. I said a quiet thank you to the empty room.',
        reconsolidatedText:
          'I carried the last box out of the old flat. The empty room looked bigger than I expected, and I remember laughing for a moment.',
      },
      {
        name: 'Dad’s old camera',
        text: 'Dad gave me the film camera he used to carry. Before the first roll was done, it was nearly all pictures of him.',
        reconsolidatedText:
          'Dad gave me the film camera he used to carry. He was shy about it, but he is smiling in every picture.',
      },
    ],
    neuronLabels: {
      sister: 'my sister',
      auditorium: 'the auditorium',
      bicycle: 'the bicycle',
      river: 'the river',
      library: 'the library',
      umbrella: 'the umbrella',
      old_flat: 'the old flat',
      boxes: 'moving boxes',
      dad: 'Dad',
      camera: 'the film camera',
      bakery: 'the bakery',
      shed: 'the shed',
      notebook: 'the notebook',
      phone: 'the phone',
      photo: 'the photo',
      dog: 'the dog',
      message: 'the message',
    },
  },
}

function resolve(locale: Locale): ExperienceContent {
  const text = EXPERIENCE_TEXT[locale]
  const days = DAY_STRUCTURE.map((structure, dayIndex): ExperienceDay => {
    const dayText = text.days[dayIndex]
    if (dayText === undefined || dayText.scenes.length !== structure.length) {
      throw new Error(
        `experience content: day ${dayIndex} text does not match its split (${locale})`,
      )
    }
    return {
      label: dayText.label,
      diaryText: dayText.diaryText,
      scenes: structure.map((scene, sceneIndex): ExperienceScene => ({
        ...scene,
        ...dayText.scenes[sceneIndex],
      })),
    }
  })
  const earlier = EARLIER_STRUCTURE.map((structure, index): EarlierMemory => {
    const earlierText = text.earlier[index]
    if (earlierText === undefined) {
      throw new Error(`experience content: earlier memory ${index} has no text (${locale})`)
    }
    return { ...structure, ...earlierText }
  })
  return { days, earlier, neuronLabels: text.neuronLabels }
}

const EXPERIENCE_CONTENT: Readonly<Record<Locale, ExperienceContent>> = {
  ko: resolve('ko'),
  en: resolve('en'),
}

export function experienceContent(locale: Locale): ExperienceContent {
  return EXPERIENCE_CONTENT[locale]
}
