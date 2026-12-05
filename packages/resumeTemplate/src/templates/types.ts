import type { ResumeData } from '../data/types'
import type { Typography } from '../layout/fit'

/**
 * 模板契约：任何一套模板都必须满足三条，否则排版引擎会失灵。
 *
 * 1. 一个文件自己画完整张 A4，不 import 别的模板、不共享样式
 * 2. 只吃这两个参数：内容 + 排版档位
 * 3. 每条要点必须带 data-cut="job:0:2"，否则「舍」量不出它占多高
 */
export type TemplateProps = {
  data: ResumeData
  typo: Typography
}
