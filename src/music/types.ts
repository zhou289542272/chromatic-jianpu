export type KeySignature =
  | 'C'
  | '#C'
  | 'bD'
  | 'D'
  | '#D'
  | 'bE'
  | 'E'
  | 'F'
  | '#F'
  | 'bG'
  | 'G'
  | '#G'
  | 'bA'
  | 'A'
  | '#A'
  | 'bB'
  | 'B';

export type BarlineKind = '|' | '||' | '|:' | ':|' | '|]';

export interface ScoreNote {
  id: string;
  kind: 'note' | 'rest';
  /** 1..7（休止符为 0） */
  degree: number;
  /** -1 降, 0 自然, +1 升 */
  accidental: number;
  /** 相对无点中音的八度：-1 低一点, 0 无点, +1 高一点 */
  octave: number;
  /** 0 一拍, 1 半拍（底下一根线）, 2 四分之一拍（底下两根线） */
  underlines: number;
  /** 0 或 1 附点 */
  dots: number;
  /** 延长线 '-' 的数量（每根多一拍） */
  dashes: number;
  /** 是否从这个音画一条圆滑弧线到后续指定音（跨几音/跨小节） */
  slurToId?: string;
  /** 原谱为 1=C 时用户是否手动指定写 #3 或 #7（不参与强制改写） */
  explicitEnharmonic?: boolean;
}

export interface ScoreBarline {
  id: string;
  kind: 'barline';
  barline: BarlineKind;
}

export type ScoreItem = ScoreNote | ScoreBarline;

export interface ScoreLine {
  id: string;
  items: ScoreItem[];
}

export interface ScoreDoc {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  sourceKey: KeySignature;
  /** 整体八度微调（极少数情况使用，默认 0） */
  octaveShift: number;
  timeSignature: string;
  bpm: number;
  /** 顺手推键优化：靠近 # 音时把部分 4/1 写成 #3/#7 */
  smartSlideSpell: boolean;
  /** 是否锁定防误触（看谱/试听/存图照常，不可修改内容） */
  locked?: boolean;
  lines: ScoreLine[];
  updatedAt: number;
}

/** 转换后供谱纸渲染、存图和试听使用的最终音符 */
export interface RenderedNote {
  id: string;
  kind: 'note' | 'rest';
  midi: number | null;
  degree: number;
  showSharp: boolean;
  /** 正数为高音点，负数为低音点 */
  octaveDots: number;
  underlines: number;
  dots: number;
  dashes: number;
  beats: number;
  startBeat: number;
  slurToId?: string;
  lineIndex: number;
  itemIndex: number;
}

export interface RenderedBarline {
  id: string;
  kind: 'barline';
  barline: BarlineKind;
}

/** 连续半拍/四分之一拍音符组成的连梁组（横线整根相连！） */
export interface RenderedBeamGroup {
  kind: 'beam';
  id: string;
  notes: RenderedNote[];
  /** 连梁公共下划线层数（一般为 1 或 2） */
  beamLevel: number;
}

export type RenderedSegment = RenderedNote | RenderedBeamGroup | RenderedBarline;

export interface RenderedLine {
  id: string;
  segments: RenderedSegment[];
  notes: RenderedNote[];
}

export interface RenderedScore {
  lines: RenderedLine[];
  allNotes: RenderedNote[];
}
