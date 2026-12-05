// 设计令牌 —— 简约白底模板
export interface ThemeTokens {
  // --- 颜色 ---
  colorTextPrimary: string;      // '#1a1a1a'  主标题、姓名
  colorTextSecondary: string;    // '#4a4a4a'  职位、公司名
  colorTextTertiary: string;     // '#6b6b6b'  正文、描述
  colorTextMuted: string;        // '#999999'  标签文字
  colorBorder: string;           // '#d0d0d0'  分割线
  colorBorderLight: string;      // '#eeeeee'  浅分割线
  colorBg: string;               // '#ffffff'  纸张背景
  colorAccent: string;           // '#2c2c2c'  强调色

  // --- 字体 ---
  fontFamily: string;
  fontSizeH1: string;            // '26px'  姓名
  fontSizeH2: string;            // '16px'  模块标题
  fontSizeBody: string;          // '13px'  正文
  fontSizeSmall: string;         // '12px'  标签、日期
  fontWeightBold: number;        // 600
  fontWeightMedium: number;      // 500
  fontWeightNormal: number;      // 400

  // --- 间距 ---
  spacingXs: string;             // '4px'
  spacingSm: string;             // '8px'
  spacingMd: string;             // '12px'
  spacingLg: string;             // '16px'
  spacingXl: string;             // '24px'
  sectionGap: string;            // '20px'

  // --- 行高 ---
  lineHeightTight: number;       // 1.3
  lineHeightNormal: number;      // 1.6
  lineHeightRelaxed: number;     // 1.8
}

export const defaultTheme: ThemeTokens = {
  colorTextPrimary: '#1a1a1a',
  colorTextSecondary: '#4a4a4a',
  colorTextTertiary: '#6b6b6b',
  colorTextMuted: '#999999',
  colorBorder: '#d0d0d0',
  colorBorderLight: '#eeeeee',
  colorBg: '#ffffff',
  colorAccent: '#2c2c2c',

  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Helvetica, Arial, sans-serif',
  fontSizeH1: '26px',
  fontSizeH2: '16px',
  fontSizeBody: '13px',
  fontSizeSmall: '12px',
  fontWeightBold: 600,
  fontWeightMedium: 500,
  fontWeightNormal: 400,

  spacingXs: '4px',
  spacingSm: '8px',
  spacingMd: '12px',
  spacingLg: '16px',
  spacingXl: '24px',
  sectionGap: '20px',

  lineHeightTight: 1.3,
  lineHeightNormal: 1.6,
  lineHeightRelaxed: 1.8,
};
