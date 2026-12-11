// What changed in each released Deckoland desktop build, newest first. Shown in the settings.
export interface ChangeEntry {
  version: string;
  date: string;
  notes: string[];
}

export const CHANGELOG: ChangeEntry[] = [
  {
    version: '1.0.2',
    date: '2026-12-11',
    notes: [
      '작은 집 화면에서 마을 둘러보기를 다시 쓸 수 있어요.',
      '작은 집에서는 설정의 월드 탭에서 내 월드를 열 수 있어요.',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-12-11',
    notes: ['Windows와 macOS 설치 파일을 내려받을 수 있어요.', 'macOS는 Intel과 Apple Silicon을 함께 지원해요.'],
  },
  {
    version: '0.5.0',
    date: '2026-12-11',
    notes: [
      '덱코랜드 데스크톱 첫 베타예요.',
      '앱에서 혼자 마을을 플레이할 수 있어요.',
      'Windows에서는 덱코가 바탕화면을 산책해요.',
    ],
  },
];
